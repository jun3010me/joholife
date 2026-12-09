// トランザクションシミュレーター：障害回復モードの動き（UI非依存）
//
// 銀行の振込を、1こまずつ進める。こまごとに「ログ（更新前・更新後の値）に書く → データベースを書き換える」。
// とちゅうで障害を起こし、ログとバックアップを使って復旧する。
//   ・システム障害（⚡）：データベースは残る。COMMITしていない振込が途中のまま → ロールバック（更新前の値で取り消す）
//   ・ディスク故障（💥）：データベースが読めなくなる → バックアップから戻す → ロールフォワード（COMMIT済みを更新後の値でやり直す）
// ログは、データベースとは別のディスクにあるので、どちらの障害でも残る。

export interface Transfer {
  /** T1・T2… */
  id: string;
  from: string;
  to: string;
  amount: number;
}

export type LogKind = 'begin' | 'update' | 'commit' | 'abort' | 'redo';

export interface LogRecord {
  /** ログの通し番号 */
  no: number;
  tx: string;
  kind: LogKind;
  account?: string;
  before?: number;
  after?: number;
}

export type BankStatus = 'running' | 'finished' | 'crashed' | 'disk-failed' | 'recovered';

export type RecoveryAction = 'rollback' | 'restore' | 'rollforward';

export interface BankConfig {
  accounts: Record<string, number>;
  transfers: Transfer[];
}

/** シナリオの判定に使う、今の状態のまとめ */
export interface BankSummary {
  status: BankStatus;
  /** 起きた障害（まだなら null） */
  failure: 'system' | 'disk' | null;
  /** 障害が起きたとき、COMMITを終えていた振込 */
  committedAtFailure: string[];
  /** 障害が起きたとき、途中だった（BEGINしたがCOMMITしていない）振込と、それまでに書き換えた口座の数 */
  inFlightAtFailure: { tx: string; updates: number } | null;
  /** 行った復旧（順番どおり） */
  actions: RecoveryAction[];
  /** 今のデータベース（ディスク故障で読めなければ null） */
  db: Record<string, number> | null;
  /** 正しく復旧できた（データベースが「COMMITした振込だけが全部反映された状態」になっている） */
  consistent: boolean;
  /** 合計金額 */
  total: number | null;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

const sum = (o: Record<string, number> | null) => (o ? Object.values(o).reduce((a, b) => a + b, 0) : null);

/** 1こま分の処理 */
type Plan =
  | { kind: 'begin'; tx: Transfer }
  | { kind: 'update'; tx: Transfer; account: string; delta: number }
  | { kind: 'commit'; tx: Transfer };

export class Bank {
  readonly cfg: BankConfig;
  /** データベース（ディスク故障のときは null） */
  db: Record<string, number> | null;
  /** バックアップ（振込を始める前にとったもの） */
  readonly backup: Record<string, number>;
  log: LogRecord[] = [];
  status: BankStatus = 'running';
  /** 次に行う処理の番号 */
  cursor = 0;
  readonly plan: Plan[];
  failure: 'system' | 'disk' | null = null;
  actions: RecoveryAction[] = [];
  restored = false;
  private committedAtFailure: string[] = [];
  private inFlightAtFailure: { tx: string; updates: number } | null = null;

  constructor(cfg: BankConfig) {
    this.cfg = { accounts: { ...cfg.accounts }, transfers: cfg.transfers.map((t) => ({ ...t })) };
    this.db = { ...cfg.accounts };
    this.backup = { ...cfg.accounts };
    this.plan = [];
    for (const tx of this.cfg.transfers) {
      this.plan.push({ kind: 'begin', tx });
      this.plan.push({ kind: 'update', tx, account: tx.from, delta: -tx.amount });
      this.plan.push({ kind: 'update', tx, account: tx.to, delta: tx.amount });
      this.plan.push({ kind: 'commit', tx });
    }
  }

  /** 処理の説明（画面の「これから行う処理」に使う） */
  planText(i: number): string {
    const p = this.plan[i];
    if (!p) return '';
    if (p.kind === 'begin') return `${p.tx.id} 開始：${p.tx.from}さん → ${p.tx.to}さんへ ${p.tx.amount.toLocaleString()}円 振込`;
    if (p.kind === 'update') return `${p.tx.id} ${p.account}さんの口座を ${p.delta > 0 ? '+' : ''}${p.delta.toLocaleString()}円`;
    return `${p.tx.id} COMMIT（振込を確定する）`;
  }

  private add(r: Omit<LogRecord, 'no'>) {
    this.log.push({ no: this.log.length + 1, ...r });
  }

  /** 1こま進める。進めたら true */
  step(): boolean {
    if (this.status !== 'running' || !this.db) return false;
    const p = this.plan[this.cursor];
    if (!p) {
      this.status = 'finished';
      return false;
    }
    if (p.kind === 'begin') this.add({ tx: p.tx.id, kind: 'begin' });
    else if (p.kind === 'commit') this.add({ tx: p.tx.id, kind: 'commit' });
    else {
      // 先にログに書いてから、データベースを書き換える（ログ先行書き込み）
      const before = this.db[p.account];
      const after = before + p.delta;
      this.add({ tx: p.tx.id, kind: 'update', account: p.account, before, after });
      this.db[p.account] = after;
    }
    this.cursor++;
    if (this.cursor >= this.plan.length) this.status = 'finished';
    return true;
  }

  /** COMMITした振込（ログから） */
  committed(): string[] {
    return this.log.filter((r) => r.kind === 'commit').map((r) => r.tx);
  }

  /** BEGINしたが、COMMIT・取り消しをしていない振込（ログから） */
  inFlight(): string[] {
    const ended = new Set(this.log.filter((r) => r.kind === 'commit' || r.kind === 'abort').map((r) => r.tx));
    return [...new Set(this.log.filter((r) => r.kind === 'begin').map((r) => r.tx))].filter((t) => !ended.has(t));
  }

  /** 障害を起こす */
  fail(kind: 'system' | 'disk'): boolean {
    if (this.status !== 'running' && this.status !== 'finished') return false;
    this.failure = kind;
    this.committedAtFailure = this.committed();
    const fl = this.inFlight()[0];
    this.inFlightAtFailure = fl ? { tx: fl, updates: this.log.filter((r) => r.tx === fl && r.kind === 'update').length } : null;
    if (kind === 'system') this.status = 'crashed';
    else {
      this.status = 'disk-failed';
      this.db = null;
    }
    return true;
  }

  private canRecover(): ActionResult | null {
    if (!this.failure) return { ok: false, message: '障害はまだ起きていません。' };
    return null;
  }

  /** ロールバック：COMMITしていない振込を、更新前の値で取り消す（ログを後ろからたどる） */
  rollback(): ActionResult {
    const ng = this.canRecover();
    if (ng) return ng;
    if (!this.db) return { ok: false, message: 'データベースのディスクが壊れていて、読み書きできません。先にバックアップから戻しましょう。' };
    this.actions.push('rollback');
    const targets = this.inFlight();
    if (!targets.length) {
      this.status = 'recovered';
      return { ok: true, message: '取り消す振込（COMMITしていないもの）はありませんでした。' };
    }
    for (const r of [...this.log].reverse()) {
      if (r.kind === 'update' && targets.includes(r.tx) && r.account && r.before !== undefined) this.db[r.account] = r.before;
    }
    for (const tx of targets) this.add({ tx, kind: 'abort' });
    this.status = 'recovered';
    return { ok: true, message: `${targets.join('・')} を、ログの更新前の値で取り消しました（ロールバック）。` };
  }

  /** バックアップから戻す */
  restore(): ActionResult {
    const ng = this.canRecover();
    if (ng) return ng;
    this.actions.push('restore');
    this.db = { ...this.backup };
    this.restored = true;
    return { ok: true, message: 'バックアップ（振込を始める前の状態）をデータベースに書き戻しました。' };
  }

  /** ロールフォワード：COMMITした振込を、更新後の値でやり直す（ログを前からたどる） */
  rollforward(): ActionResult {
    const ng = this.canRecover();
    if (ng) return ng;
    if (!this.db) return { ok: false, message: 'データベースのディスクが壊れていて、読み書きできません。先にバックアップから戻しましょう。' };
    this.actions.push('rollforward');
    const done = this.committed();
    if (!done.length) {
      this.status = 'recovered';
      return { ok: true, message: 'やり直す振込（COMMITしたもの）はありませんでした。' };
    }
    for (const r of this.log) {
      if (r.kind === 'update' && done.includes(r.tx) && r.account && r.after !== undefined) this.db[r.account] = r.after;
    }
    for (const tx of done) this.add({ tx, kind: 'redo' });
    this.status = 'recovered';
    return { ok: true, message: `${done.join('・')} を、ログの更新後の値でやり直しました（ロールフォワード）。` };
  }

  /** COMMITした振込だけが反映された、正しいデータベース */
  expected(): Record<string, number> {
    const db = { ...this.backup };
    const done = new Set(this.committed());
    for (const tx of this.cfg.transfers) {
      if (!done.has(tx.id)) continue;
      db[tx.from] -= tx.amount;
      db[tx.to] += tx.amount;
    }
    return db;
  }

  summary(): BankSummary {
    const exp = this.expected();
    const consistent = !!this.db && Object.keys(exp).every((k) => this.db![k] === exp[k]);
    return {
      status: this.status,
      failure: this.failure,
      committedAtFailure: [...this.committedAtFailure],
      inFlightAtFailure: this.inFlightAtFailure ? { ...this.inFlightAtFailure } : null,
      actions: [...this.actions],
      db: this.db ? { ...this.db } : null,
      consistent,
      total: sum(this.db),
    };
  }
}

export const DEFAULT_BANK: BankConfig = {
  accounts: { A: 10000, B: 5000, C: 3000 },
  transfers: [
    { id: 'T1', from: 'A', to: 'B', amount: 3000 },
    { id: 'T2', from: 'B', to: 'C', amount: 2000 },
    { id: 'T3', from: 'C', to: 'A', amount: 1000 },
  ],
};
