// トランザクションシミュレーター：排他制御モードの動き（UI非依存）
//
// ネットショップで、Aさん・Bさんの2人が同じ商品を買う。在庫を「確かめる（読む）」→ 支払い処理（少し時間がかかる）→
// 在庫を「減らす（書く）」の順に進む。ロックを使うと、商品を読む前に鍵をかけ、ほかの人はその鍵が外れるまで待つ。
//
// 時間は tick（1こま）で進む。画面はタイマーで tick() を呼び、テストは tick() を直接呼ぶ。
// 1こまの中では、Aさん → Bさんの順に1つずつ処理を進める（毎回同じ結果になるように）。

export type Client = 'A' | 'B';
export const CLIENTS: Client[] = ['A', 'B'];

export type ClientStatus =
  | 'idle'       // まだ押していない
  | 'running'    // 処理中
  | 'waiting'    // ロックが外れるのを待っている
  | 'bought'     // 買えた
  | 'soldout'    // 売り切れで買えなかった
  | 'cancelled'; // 取り消した（ロールバック）

export interface ShopConfig {
  /** ロックを使うか */
  lock: boolean;
  /** 商品の名前と、最初の在庫 */
  stock: Record<string, number>;
  /** それぞれが買う商品（ロックをかける順） */
  carts: Record<Client, string[]>;
  /** 支払い処理にかかるこま数（この間に、もう1人が割りこめる） */
  payTicks?: number;
}

type Op =
  | { kind: 'lock'; item: string }
  | { kind: 'read'; item: string }
  | { kind: 'pay' }
  | { kind: 'write' }
  | { kind: 'unlock' };

export type EventKind = 'start' | 'lock' | 'wait' | 'read' | 'pay' | 'write' | 'soldout' | 'unlock' | 'bought' | 'deadlock' | 'cancel';

export interface ShopEvent {
  /** 何こま目か */
  t: number;
  who: Client | null;
  kind: EventKind;
  item?: string;
  /** 読んだ在庫・書く前の在庫 */
  before?: number;
  /** 書いたあとの在庫 */
  after?: number;
  /** 画面に出す文 */
  text: string;
}

export interface ClientState {
  status: ClientStatus;
  /** 次に行う処理の番号 */
  pc: number;
  /** 支払い処理の残りこま数 */
  payLeft: number;
  /** 読んだ在庫（商品ごと） */
  seen: Record<string, number>;
  /** 押したこま */
  startedAt: number | null;
}

/** 1回の買い物（押してから全員が終わるまで）のまとめ。シナリオの判定に使う */
export interface RoundSummary {
  lock: boolean;
  /** 押した人 */
  buyers: Client[];
  /** それぞれの結果 */
  results: Partial<Record<Client, ClientStatus>>;
  /** 買えた人の数 */
  boughtCount: number;
  /** 最後の在庫 */
  stock: Record<string, number>;
  /** 最初の在庫 */
  initialStock: Record<string, number>;
  /** 在庫がマイナスになった */
  negative: boolean;
  /** ロック待ちが起きた */
  waited: boolean;
  /** デッドロックが起きた */
  deadlock: boolean;
  /** 取り消した人 */
  cancelled: Client[];
  /** 2人のロックの順番が同じ（商品が2つ以上のとき） */
  sameOrder: boolean;
  /** 2人とも、もう1人が在庫を書き換える前に在庫を読んだ（割りこみが起きた） */
  interleaved: boolean;
  /** 全員が終わった（デッドロックで止まっているときは false） */
  ended: boolean;
}

const DEFAULT_PAY = 3;
const EVENT_LIMIT = 200;

export class Shop {
  readonly cfg: ShopConfig;
  stock: Record<string, number>;
  readonly initialStock: Record<string, number>;
  locks: Record<string, Client | null> = {};
  clients: Record<Client, ClientState>;
  events: ShopEvent[] = [];
  t = 0;
  deadlock = false;
  private everDeadlock = false;
  private everWaited = false;
  private programs: Record<Client, Op[]>;

  constructor(cfg: ShopConfig) {
    this.cfg = { payTicks: DEFAULT_PAY, ...cfg, stock: { ...cfg.stock }, carts: { A: [...cfg.carts.A], B: [...cfg.carts.B] } };
    this.stock = { ...cfg.stock };
    this.initialStock = { ...cfg.stock };
    for (const item of Object.keys(cfg.stock)) this.locks[item] = null;
    const fresh = (): ClientState => ({ status: 'idle', pc: 0, payLeft: 0, seen: {}, startedAt: null });
    this.clients = { A: fresh(), B: fresh() };
    this.programs = { A: this.program('A'), B: this.program('B') };
  }

  /** 1人ぶんの処理の並び */
  private program(c: Client): Op[] {
    const items = this.cfg.carts[c];
    const ops: Op[] = [];
    for (const item of items) {
      if (this.cfg.lock) ops.push({ kind: 'lock', item });
      ops.push({ kind: 'read', item });
    }
    ops.push({ kind: 'pay' }, { kind: 'write' });
    if (this.cfg.lock) ops.push({ kind: 'unlock' });
    return ops;
  }

  private log(e: Omit<ShopEvent, 't'>) {
    if (this.events.length < EVENT_LIMIT) this.events.push({ t: this.t, ...e });
  }

  private name = (c: Client) => `${c}さん`;
  private itemLabel = (item: string) => (Object.keys(this.stock).length > 1 ? `「${item}」の` : '');

  /** 「購入」を押す。押せたら true（もう1人が終わったあとでも押せる） */
  press(c: Client): boolean {
    const st = this.clients[c];
    if (st.status !== 'idle') return false;
    st.status = 'running';
    st.startedAt = this.t;
    this.log({ who: c, kind: 'start', text: `${this.name(c)}が「購入」を押した` });
    return true;
  }

  /** 動いている人がいる（くるくるを出す） */
  isBusy(): boolean {
    return CLIENTS.some((c) => this.clients[c].status === 'running' || this.clients[c].status === 'waiting');
  }

  /** 押した人が全員終わった */
  isEnded(): boolean {
    const started = CLIENTS.filter((c) => this.clients[c].startedAt !== null);
    return started.length > 0 && !this.isBusy();
  }

  /** 1こま進める */
  tick(): void {
    if (!this.isBusy() || this.deadlock) return;
    this.t++;
    for (const c of CLIENTS) this.step(c);
    this.checkDeadlock();
  }

  private step(c: Client) {
    const st = this.clients[c];
    if (st.status !== 'running' && st.status !== 'waiting') return;
    const op = this.programs[c][st.pc];
    if (!op) return;
    switch (op.kind) {
      case 'lock': {
        const owner = this.locks[op.item];
        if (owner && owner !== c) {
          if (st.status !== 'waiting') {
            st.status = 'waiting';
            this.everWaited = true;
            this.log({ who: c, kind: 'wait', item: op.item, text: `${this.name(c)}：${this.itemLabel(op.item)}ロックが外れるのを待つ（${owner}さんが使用中）` });
          }
          return;
        }
        this.locks[op.item] = c;
        st.status = 'running';
        this.log({ who: c, kind: 'lock', item: op.item, text: `${this.name(c)}：${this.itemLabel(op.item)}在庫にロックをかける🔒` });
        st.pc++;
        return;
      }
      case 'read': {
        const v = this.stock[op.item];
        st.seen[op.item] = v;
        this.log({ who: c, kind: 'read', item: op.item, before: v, text: `${this.name(c)}：${this.itemLabel(op.item)}在庫を確かめる → ${v}個${v > 0 ? '（買える）' : '（売り切れ）'}` });
        st.pc++;
        return;
      }
      case 'pay': {
        const items = this.cfg.carts[c];
        if (items.some((it) => (st.seen[it] ?? 0) <= 0)) {
          // 売り切れなら支払いはしない
          st.pc++;
          return;
        }
        if (st.payLeft === 0) {
          st.payLeft = this.cfg.payTicks ?? DEFAULT_PAY;
          this.log({ who: c, kind: 'pay', text: `${this.name(c)}：支払い処理中…` });
        }
        st.payLeft--;
        if (st.payLeft === 0) st.pc++;
        return;
      }
      case 'write': {
        const items = this.cfg.carts[c];
        if (items.some((it) => (st.seen[it] ?? 0) <= 0)) {
          st.status = 'soldout';
          this.log({ who: c, kind: 'soldout', text: `${this.name(c)}：売り切れで買えなかった` });
        } else {
          for (const it of items) {
            const before = this.stock[it];
            this.stock[it] = before - 1;
            this.log({ who: c, kind: 'write', item: it, before, after: before - 1, text: `${this.name(c)}：${this.itemLabel(it)}在庫を1減らす → ${before}個 から ${before - 1}個 へ` });
          }
          st.status = 'bought';
          this.log({ who: c, kind: 'bought', text: `${this.name(c)}：購入完了！` });
        }
        st.pc++;
        // ロックを使っていなければ、ここで終わり
        if (!this.cfg.lock) return;
        // ロックを使っているときは、続けて unlock（同じこまで外す）
        this.unlockAll(c);
        st.pc++;
        return;
      }
      case 'unlock':
        this.unlockAll(c);
        st.pc++;
        return;
    }
  }

  private unlockAll(c: Client) {
    const mine = Object.keys(this.locks).filter((it) => this.locks[it] === c);
    for (const it of mine) this.locks[it] = null;
    if (mine.length) this.log({ who: c, kind: 'unlock', text: `${this.name(c)}：ロックを外す🔓` });
  }

  /** 2人とも、相手がロックしている商品を待っていたらデッドロック */
  private checkDeadlock() {
    const waitFor = (c: Client): Client | null => {
      const st = this.clients[c];
      if (st.status !== 'waiting') return null;
      const op = this.programs[c][st.pc];
      return op && op.kind === 'lock' ? this.locks[op.item] : null;
    };
    if (waitFor('A') === 'B' && waitFor('B') === 'A') {
      if (!this.deadlock) this.log({ who: null, kind: 'deadlock', text: '⚠️ デッドロック！2人とも、相手のロックが外れるのを待ち続けている' });
      this.deadlock = true;
      this.everDeadlock = true;
    }
  }

  /** 1人の処理を取り消す（ロールバック）。ロックを外し、書いた在庫を元にもどす */
  cancel(c: Client): boolean {
    const st = this.clients[c];
    if (st.status !== 'running' && st.status !== 'waiting') return false;
    this.unlockAll(c);
    st.status = 'cancelled';
    this.log({ who: c, kind: 'cancel', text: `${this.name(c)}：処理を取り消した（ロールバック）。もう一度買い直してもらう` });
    this.deadlock = false;
    // 待っていた人は、次のこまでロックを取りに行く
    return true;
  }

  summary(): RoundSummary {
    const buyers = CLIENTS.filter((c) => this.clients[c].startedAt !== null);
    const results: Partial<Record<Client, ClientStatus>> = {};
    for (const c of buyers) results[c] = this.clients[c].status;
    const [a, b] = [this.cfg.carts.A, this.cfg.carts.B];
    // 割りこみ：A・Bの両方が、もう1人が在庫を書き換える前に、その在庫を読んだ
    const firstWrite = (c: Client) => this.events.find((e) => e.who === c && e.kind === 'write')?.t ?? Infinity;
    const firstRead = (c: Client) => this.events.find((e) => e.who === c && e.kind === 'read')?.t ?? Infinity;
    const interleaved = buyers.length === 2 &&
      firstRead('A') < Infinity && firstRead('B') < Infinity &&
      firstRead('B') <= firstWrite('A') && firstRead('A') <= firstWrite('B');
    return {
      lock: this.cfg.lock,
      buyers,
      results,
      boughtCount: buyers.filter((c) => this.clients[c].status === 'bought').length,
      stock: { ...this.stock },
      initialStock: { ...this.initialStock },
      negative: Object.values(this.stock).some((v) => v < 0),
      waited: this.everWaited,
      deadlock: this.everDeadlock,
      cancelled: buyers.filter((c) => this.clients[c].status === 'cancelled'),
      sameOrder: a.length > 1 && a.join('|') === b.join('|'),
      interleaved,
      ended: this.isEnded(),
    };
  }
}

/** 2人を同じこまで押す（「⚡ 2人同時に押す」） */
export function pressBoth(shop: Shop): void {
  shop.press('A');
  shop.press('B');
}

/** 全員が終わるか、デッドロックになるまで進める（テスト用） */
export function runUntilSettled(shop: Shop, limit = 100): void {
  for (let i = 0; i < limit && shop.isBusy() && !shop.deadlock; i++) shop.tick();
}
