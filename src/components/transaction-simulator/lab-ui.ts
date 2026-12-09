// トランザクションシミュレーターの画面。
// 動き・判定は src/utils/transaction-simulator/（UI非依存）にあり、この画面はそれを呼んで表示するだけ。
//   🛒 排他制御モード：スマホ2台（Aさん・Bさん）＋データベースの在庫＋タイムライン
//   🏦 障害回復モード：データベース・ログ・バックアップ＋これから行う処理
// シナリオは左の引き出し（スマホでは上の帯から開く）、選ぶ問題は作業台の上に出す。
import { Shop, CLIENTS, type Client, type ShopEvent } from '../../utils/transaction-simulator/shop.ts';
import { Bank, DEFAULT_BANK, type LogRecord, type RecoveryAction } from '../../utils/transaction-simulator/bank.ts';
import {
  TX_SCENARIOS, scenarioById, judgeDo, answerQuiz, currentStep, sameOrderCart,
  type TxScenario, type TxMode, type StepContext, type ShopSetup,
} from '../../utils/transaction-simulator/scenarios.ts';
import { buildSaveData, readSaveData, readTxRecord, recordProgress, TX_TOOL_ID } from '../../utils/transaction-simulator/record.ts';
import { readScenarioParams, withScenario } from '../../utils/joholife-storage/scenario-url.ts';
import { quizBackHtml } from '../quiz/quiz-back.ts';
import { mountKirokuMenu } from '../quiz/kiroku-menu.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const yen = (n: number) => `${n.toLocaleString()}円`;
const store = (): Storage | null => {
  try { return window.localStorage; } catch { return null; }
};
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const TICK_MS = 650;
const PLAY_MS = 900;

/** 自由モードの排他制御：1つの商品・セット販売 */
const FREE_ONE: ShopSetup = { lock: false, stock: { 限定キーホルダー: 1 }, carts: { A: ['限定キーホルダー'], B: ['限定キーホルダー'] } };
const FREE_SET: ShopSetup = { lock: true, stock: { キーホルダー: 1, ステッカー: 1 }, carts: { A: ['キーホルダー', 'ステッカー'], B: ['ステッカー', 'キーホルダー'] }, orderSwitch: true };

const PRICE: Record<string, number> = { 限定キーホルダー: 500, キーホルダー: 500, ステッカー: 200 };
const ICON: Record<string, string> = { 限定キーホルダー: '🔑', キーホルダー: '🔑', ステッカー: '🏷️' };

export function mountTransactionLab(): void {
  const root = $('tx-app');
  if (!root) return;
  new Lab(root);
}

class Lab {
  // シナリオ（null なら自由モード）
  sc: TxScenario | null = null;
  freeKind: TxMode = 'lock';
  fromQuiz = false;
  done: boolean[] = [];
  misses = 0;
  /** 正解した直後の説明（「次へ」を押すまで出しておく） */
  ack: { step: number; message: string } | null = null;
  /** 選ぶ問題でまちがえたときの助言 */
  quizMsg: { choice: number; message: string } | null = null;
  /** 操作の手順の助言 */
  advice: string | null = null;
  /** クリアした手順を開いて見直す */
  openStep: number | null = null;
  /** 選ぶ問題の選択肢の並び（手順ごと。シナリオを開くたびに並べかえる） */
  private orders = new Map<number, number[]>();
  sideOpen = false;

  // 排他制御
  shop!: Shop;
  freeLock = false;
  freeSet = false;
  sameOrder = false;
  private tickTimer: number | null = null;
  private judgedKey = '';

  // 障害回復
  bank!: Bank;
  bankMsg: { ok: boolean; text: string } | null = null;
  private playTimer: number | null = null;
  private prevDb: Record<string, number> | null = null;

  constructor(private root: HTMLElement) {
    const p = readScenarioParams(location.search);
    this.fromQuiz = p.fromQuiz;
    this.buildSelect();
    this.bindBar();
    const sc = scenarioById(p.scenario);
    if (sc) this.openScenario(sc, false);
    else this.openFree('lock', false);
  }

  // ---------- 引き出し（シナリオ） ----------
  private buildSelect() {
    const sel = $<HTMLSelectElement>('tx-scenario');
    const group = (label: string, mode: TxMode) =>
      `<optgroup label="${label}">${TX_SCENARIOS.filter((s) => s.mode === mode).map((s) => `<option value="${s.id}">${esc(s.title)}</option>`).join('')}</optgroup>`;
    sel.innerHTML = group('🛒 排他制御', 'lock') + group('🏦 障害回復', 'recovery') +
      '<optgroup label="🛠️ 自由に試す"><option value="free:lock">自由に試す：排他制御</option><option value="free:recovery">自由に試す：障害回復</option></optgroup>';
    sel.addEventListener('change', () => {
      const v = sel.value;
      if (v.startsWith('free:')) this.openFree(v.slice(5) as TxMode, true);
      else {
        const sc = scenarioById(v);
        if (sc) this.openScenario(sc, true);
      }
    });
    $('tx-stepbar').addEventListener('click', () => {
      this.sideOpen = !this.sideOpen;
      this.renderSide();
    });
  }

  private bindBar() {
    $('tx-btn-save').addEventListener('click', () => this.save());
    $('tx-btn-load').addEventListener('click', () => $<HTMLInputElement>('tx-file').click());
    $<HTMLInputElement>('tx-file').addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      const f = input.files?.[0];
      input.value = '';
      if (f) this.load(f);
    });
    mountKirokuMenu($('tx-btn-kiroku'), { onImported: () => location.reload() });
  }

  private setUrl() {
    try { history.replaceState(null, '', withScenario(location.href, this.sc?.id ?? null)); } catch { /* 何もしない */ }
  }

  openScenario(sc: TxScenario, userAction: boolean) {
    this.stopTimers();
    this.sc = sc;
    if (userAction) this.fromQuiz = false;
    const rec = readTxRecord(store(), sc.id);
    const saved = rec ? readSaveData(rec.state, sc.id) : null;
    this.done = saved ? saved.done : sc.steps.map(() => false);
    this.misses = saved ? saved.misses : 0;
    this.resetUi();
    this.sameOrder = false;
    $<HTMLSelectElement>('tx-scenario').value = sc.id;
    if (userAction) this.setUrl();
    this.newWorld();
  }

  openFree(kind: TxMode, userAction: boolean) {
    this.stopTimers();
    this.sc = null;
    this.freeKind = kind;
    this.done = [];
    this.resetUi();
    $<HTMLSelectElement>('tx-scenario').value = `free:${kind}`;
    if (userAction) this.setUrl();
    this.newWorld();
  }

  private resetUi() {
    this.orders.clear();
    $('tx-toast').classList.remove('tx-show');
    this.ack = null;
    this.quizMsg = null;
    this.advice = null;
    this.openStep = null;
    this.bankMsg = null;
  }

  get mode(): TxMode {
    return this.sc ? this.sc.mode : this.freeKind;
  }

  /** シナリオの最初の状態を作り直す（🔄 もう一度・🔄 最初から） */
  newWorld() {
    this.stopTimers();
    this.judgedKey = '';
    if (this.mode === 'lock') {
      const setup = this.shopSetup();
      this.shop = new Shop({
        lock: setup.lock,
        stock: setup.stock,
        carts: { A: setup.carts.A, B: setup.orderSwitch && this.sameOrder ? sameOrderCart(setup) : setup.carts.B },
      });
    } else {
      this.bank = new Bank(this.sc?.bank ?? DEFAULT_BANK);
      this.prevDb = null;
      this.bankMsg = null;
    }
    this.render();
  }

  private shopSetup(): ShopSetup {
    if (this.sc?.shop) return this.sc.shop;
    const base = this.freeSet ? FREE_SET : FREE_ONE;
    return { ...base, lock: this.freeLock };
  }

  private stopTimers() {
    if (this.tickTimer !== null) { clearInterval(this.tickTimer); this.tickTimer = null; }
    if (this.playTimer !== null) { clearInterval(this.playTimer); this.playTimer = null; }
  }

  // ---------- 判定 ----------
  private judge(ctx: StepContext) {
    if (!this.sc) return;
    if (this.ack) return; // 正解の説明を読んでいる間は判定しない
    const r = judgeDo(this.sc, this.done, ctx);
    if (r.cleared !== null) {
      this.advice = null;
      this.afterClear(r.cleared);
    } else if (r.advice) {
      this.advice = r.advice;
    }
  }

  private afterClear(step: number) {
    this.record();
    const sc = this.sc!;
    this.toast(`✅ 手順${step + 1}「${sc.steps[step].text}」クリア！`);
    if (this.done.every(Boolean)) this.toast(sc.doneText, 6000);
  }

  private record() {
    if (this.sc) recordProgress(store(), this.sc.id, this.done, this.misses);
  }

  private answer(choice: number) {
    if (!this.sc) return;
    const i = currentStep(this.done);
    const r = answerQuiz(this.sc, this.done, i, choice);
    if (r.correct) {
      this.quizMsg = null;
      this.ack = { step: i, message: r.message };
      this.afterClear(i);
    } else if (r.message) {
      this.misses++;
      this.quizMsg = { choice, message: r.message };
      this.record();
    }
    this.render();
  }

  // ---------- 保存・読込 ----------
  private save() {
    if (!this.sc) {
      this.toast('保存できるのはシナリオの進み具合です。左の一覧からシナリオを選んでください。');
      return;
    }
    const data = buildSaveData(this.sc.id, this.done, this.misses);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `transaction_${this.sc.id}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  private load(f: File) {
    const rd = new FileReader();
    rd.onload = () => {
      let data: unknown;
      try { data = JSON.parse(String(rd.result)); } catch { alert('JSONファイルの形式が正しくありません。'); return; }
      const id = (data as { scenario?: { id?: string } })?.scenario?.id;
      const sc = scenarioById(id);
      const r = sc ? readSaveData(data, sc.id) : null;
      if (!sc || !r) { alert('トランザクションシミュレーターの「💾 保存」で出したファイルではないようです。'); return; }
      this.openScenario(sc, true);
      this.done = r.done;
      this.misses = r.misses;
      this.record();
      this.render();
      this.toast(`📁 「${sc.title}」の進み具合を読み込みました。`);
    };
    rd.readAsText(f);
  }

  // ---------- 表示 ----------
  private toastTimer: number | null = null;
  toast(text: string, ms = 2600) {
    const el = $('tx-toast');
    el.textContent = text;
    el.classList.add('tx-show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('tx-show'), ms);
  }

  render() {
    this.renderSide();
    this.renderQuiz();
    if (this.mode === 'lock') this.renderShop();
    else this.renderBank();
  }

  renderSide() {
    const sc = this.sc;
    const side = $('tx-side');
    side.classList.toggle('tx-open', this.sideOpen);
    const bar = $('tx-stepbar');
    const desc = $('tx-desc');
    const list = $('tx-steps');
    const doneBox = $('tx-done');
    if (!sc) {
      desc.textContent = this.freeKind === 'lock'
        ? '自由モード：ロックのあり・なし、商品の数を変えて、2人で同時に買ってみましょう。'
        : '自由モード：好きなところで障害を起こし、ロールバック・バックアップ・ロールフォワードを試してみましょう。';
      list.innerHTML = '';
      doneBox.innerHTML = '';
      bar.innerHTML = `<span class="tx-num">🛠️</span><span><b>自由モード</b><span>タップしてシナリオを選ぶ</span></span>`;
      $('tx-progress').textContent = '';
      return;
    }
    desc.textContent = sc.desc;
    const now = this.ack ? this.ack.step : currentStep(this.done);
    $('tx-progress').textContent = `${this.done.filter(Boolean).length}/${sc.steps.length}`;
    list.innerHTML = sc.steps.map((st, i) => {
      const isDone = this.done[i];
      const cls = isDone ? 'tx-done' : i === now ? 'tx-now' : '';
      const open = i === now || this.openStep === i;
      const hint = st.kind === 'do' ? st.hint : '上の「📝 問題」に答えましょう。';
      return `<li class="${cls}">
        <button type="button" class="tx-steprow" data-step="${i}" ${isDone ? '' : 'disabled'}>
          <span class="tx-num">${isDone ? '✓' : i + 1}</span><span>${st.kind === 'quiz' ? '📝 ' : ''}${esc(st.text)}</span>
        </button>
        ${open ? `<div class="tx-hint">${esc(isDone && st.kind === 'quiz' ? st.explain : hint)}</div>` : ''}
      </li>`;
    }).join('');
    list.querySelectorAll<HTMLButtonElement>('.tx-steprow').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.step);
      this.openStep = this.openStep === i ? null : i;
      this.renderSide();
    }));
    const finished = this.done.every(Boolean);
    doneBox.innerHTML = finished
      ? `<div class="tx-donebox"><p>${esc(sc.doneText)}</p>${quizBackHtml(this.fromQuiz, TX_TOOL_ID, sc.id)}
         <button type="button" class="tx-btn tx-btn-sm" id="tx-again">↺ このシナリオを最初からやり直す</button></div>`
      : '';
    const again = document.getElementById('tx-again');
    if (again) again.addEventListener('click', () => {
      if (!confirm('このシナリオの進み具合を消して、最初からやり直しますか？')) return;
      this.done = sc.steps.map(() => false);
      this.misses = 0;
      this.resetUi();
      this.record();
      this.newWorld();
    });
    const cur = currentStep(this.done);
    bar.innerHTML = finished
      ? `<span class="tx-num">✓</span><span><b>シナリオ完了！</b><span>タップして手順を見る</span></span>`
      : `<span class="tx-num">${cur + 1}</span><span><b>${esc(sc.steps[cur].text)}</b><span>手順${cur + 1}/${sc.steps.length}・タップしてヒントを見る</span></span>`;
  }

  /** 選ぶ問題（作業台の上）と、操作の助言 */
  renderQuiz() {
    const box = $('tx-quiz');
    const sc = this.sc;
    let html = '';
    if (sc && this.ack) {
      html = `<div class="tx-card tx-quizcard tx-ok"><p class="tx-q-title">✅ 正解！</p><p>${esc(this.ack.message)}</p>
        <button type="button" class="tx-btn tx-btn-primary" id="tx-next">${this.done.every(Boolean) ? 'シナリオ完了！' : '次へ'}</button></div>`;
    } else if (sc) {
      const i = currentStep(this.done);
      const st = i >= 0 ? sc.steps[i] : null;
      if (st && st.kind === 'quiz') {
        // 正解がいつも同じ位置にならないよう、選択肢を並べかえて出す（data-choice は元の番号）
        let order = this.orders.get(i);
        if (!order) {
          order = st.choices.map((_, k) => k);
          for (let k = order.length - 1; k > 0; k--) {
            const j = Math.floor(Math.random() * (k + 1));
            [order[k], order[j]] = [order[j], order[k]];
          }
          this.orders.set(i, order);
        }
        html = `<div class="tx-card tx-quizcard"><p class="tx-q-title">📝 問題（手順${i + 1}）</p><p class="tx-q">${esc(st.question)}</p>
          <div class="tx-choices">${order.map((k) => `<button type="button" class="tx-btn tx-choice ${this.quizMsg?.choice === k ? 'tx-wrong' : ''}" data-choice="${k}">${esc(st.choices[k].text)}</button>`).join('')}</div>
          ${this.quizMsg ? `<p class="tx-why" role="status">💡 ${esc(this.quizMsg.message)}</p>` : ''}</div>`;
      } else if (this.advice) {
        html = `<div class="tx-advice" role="status">💡 ${esc(this.advice)}</div>`;
      }
    }
    box.innerHTML = html;
    box.querySelectorAll<HTMLButtonElement>('.tx-choice').forEach((b) => b.addEventListener('click', () => this.answer(Number(b.dataset.choice))));
    const next = document.getElementById('tx-next');
    if (next) next.addEventListener('click', () => {
      this.ack = null;
      this.render();
    });
  }

  // ---------- 🛒 排他制御 ----------
  renderShop() {
    const s = this.shop;
    const setup = this.shopSetup();
    const items = Object.keys(s.stock);
    const free = !this.sc;
    const stage = $('tx-stage');
    const anyStarted = CLIENTS.some((c) => s.clients[c].startedAt !== null);
    const toggles = [
      free ? `<label class="tx-switch"><input type="checkbox" id="tx-lock" ${this.freeLock ? 'checked' : ''}> ロックを使う</label>` : `<span class="tx-tag">${setup.lock ? '🔒 ロックあり' : '🔓 ロックなし'}</span>`,
      free ? `<label class="tx-switch"><input type="checkbox" id="tx-set" ${this.freeSet ? 'checked' : ''}> セット販売（2つの商品）</label>` : '',
      setup.orderSwitch && setup.lock ? `<label class="tx-switch"><input type="checkbox" id="tx-order" ${this.sameOrder ? 'checked' : ''}> ロックの順番をそろえる</label>` : '',
    ].filter(Boolean).join('');
    stage.innerHTML = `
      <div class="tx-card tx-toolbar">
        <button type="button" class="tx-btn tx-btn-primary" id="tx-both" ${s.clients.A.status === 'idle' && s.clients.B.status === 'idle' ? '' : 'disabled'}>⚡ 2人同時に押す</button>
        <button type="button" class="tx-btn" id="tx-again-shop" ${anyStarted ? '' : 'disabled'}>🔄 もう一度（在庫を戻す）</button>
        <span class="tx-toggles">${toggles}</span>
      </div>
      <div class="tx-shop">
        ${this.phoneHtml('A', items)}
        <div class="tx-card tx-db">
          <p class="tx-db-title">🗄️ データベース</p>
          ${items.map((it) => {
            const v = s.stock[it];
            const owner = s.locks[it];
            return `<div class="tx-stock ${v < 0 ? 'tx-neg' : ''}">
              <span class="tx-stock-name">${ICON[it] ?? '📦'} ${esc(it)}</span>
              <span class="tx-stock-v">在庫 <b>${v}</b>個</span>
              <span class="tx-lock ${owner ? 'tx-locked' : ''}">${setup.lock ? (owner ? `🔒 ${owner}さんがロック中` : '🔓 ロックなし') : ''}</span>
            </div>`;
          }).join('')}
          ${s.deadlock ? '<p class="tx-dead">⚠️ デッドロック！</p>' : ''}
          ${this.shopResult()}
        </div>
        ${this.phoneHtml('B', items)}
      </div>
      <div class="tx-card">
        <p class="tx-sec">⏱️ タイムライン</p>
        ${this.timelineHtml(s.events)}
      </div>`;
    $('tx-both').addEventListener('click', () => { s.press('A'); s.press('B'); this.startTicks(); });
    $('tx-again-shop').addEventListener('click', () => { this.advice = null; this.newWorld(); });
    stage.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      if (s.press(b.dataset.buy as Client)) this.startTicks();
    }));
    stage.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach((b) => b.addEventListener('click', () => {
      if (s.cancel(b.dataset.cancel as Client)) {
        this.startTicks();
        this.afterShopChange();
      }
    }));
    const lockSw = document.getElementById('tx-lock') as HTMLInputElement | null;
    if (lockSw) lockSw.addEventListener('change', () => { this.freeLock = lockSw.checked; this.newWorld(); });
    const setSw = document.getElementById('tx-set') as HTMLInputElement | null;
    if (setSw) setSw.addEventListener('change', () => { this.freeSet = setSw.checked; if (this.freeSet) this.freeLock = true; this.newWorld(); });
    const orderSw = document.getElementById('tx-order') as HTMLInputElement | null;
    if (orderSw) orderSw.addEventListener('change', () => { this.sameOrder = orderSw.checked; this.newWorld(); });
    const tl = stage.querySelector('.tx-tl-wrap');
    if (tl) tl.scrollTop = tl.scrollHeight;
  }

  private shopResult(): string {
    const s = this.shop;
    if (!s.isEnded()) return '';
    const r = s.summary();
    const total = Object.values(r.initialStock).reduce((a, b) => a + b, 0);
    if (r.negative) return `<p class="tx-result tx-bad">在庫${total}個なのに${r.boughtCount}人が買えた！在庫が −1個 に…</p>`;
    return `<p class="tx-result">買えた人：${r.boughtCount}人${r.cancelled.length ? `（${r.cancelled.join('・')}さんは取り消し）` : ''}</p>`;
  }

  private phoneHtml(c: Client, items: string[]): string {
    const s = this.shop;
    const st = s.clients[c];
    const last = [...s.events].reverse().find((e) => e.who === c);
    const doing = last ? last.text.replace(`${c}さん：`, '').replace(`${c}さんが`, '') : '';
    let body = '';
    switch (st.status) {
      case 'idle':
        body = `<button type="button" class="tx-buy" data-buy="${c}">購入する</button>`;
        break;
      case 'running':
        body = `<div class="tx-busy"><span class="tx-spin"></span><span>処理中…</span><small>${esc(doing)}</small></div>`;
        break;
      case 'waiting':
        body = `<div class="tx-busy tx-wait"><span class="tx-spin"></span><span>処理待ち…</span><small>${esc(doing)}</small></div>
          ${s.deadlock ? `<button type="button" class="tx-btn tx-cancel" data-cancel="${c}">↩ ${c}さんの処理を取り消す（ロールバック）</button>` : ''}`;
        break;
      case 'bought':
        body = '<div class="tx-res tx-res-ok">✅ 購入完了！<small>ご注文ありがとうございました</small></div>';
        break;
      case 'soldout':
        body = '<div class="tx-res tx-res-ng">😢 売り切れ<small>申し訳ありません</small></div>';
        break;
      case 'cancelled':
        body = '<div class="tx-res tx-res-cancel">↩ 取り消されました<small>もう一度お試しください</small></div>';
        break;
    }
    const seen = items.map((it) => (st.seen[it] === undefined ? '？' : `${st.seen[it]}個`));
    const price = items.reduce((a, it) => a + (PRICE[it] ?? 0), 0);
    return `<div class="tx-phone tx-phone-${c}" aria-label="${c}さんのスマホ">
      <div class="tx-phone-head">📱 ${c}さん</div>
      <div class="tx-phone-screen">
        <div class="tx-goods">${items.map((it) => `<span>${ICON[it] ?? '📦'} ${esc(it)}</span>`).join('')}<b>¥${price.toLocaleString()}</b></div>
        <div class="tx-seen">${c}さんが見た在庫：${seen.join('・')}</div>
        ${body}
      </div>
    </div>`;
  }

  private timelineHtml(events: ShopEvent[]): string {
    if (!events.length) return '<p class="tx-empty">「購入する」を押すと、ここに処理の順番が並びます。</p>';
    const row = (e: ShopEvent, i: number) => {
      const cls = [i === events.length - 1 ? 'tx-latest' : '', e.kind === 'write' ? 'tx-write' : '', e.kind === 'deadlock' ? 'tx-deadrow' : '', e.kind === 'wait' ? 'tx-waitrow' : ''].join(' ');
      const text = (c: Client) => (e.who === c ? esc(e.text.replace(`${c}さん：`, '').replace(`${c}さんが`, '')) : '');
      if (!e.who) return `<tr class="${cls}"><td>${e.t}</td><td colspan="2">${esc(e.text)}</td></tr>`;
      return `<tr class="${cls}"><td>${e.t}</td><td>${text('A')}</td><td>${text('B')}</td></tr>`;
    };
    return `<div class="tx-tl-wrap"><table class="tx-tl"><thead><tr><th>こま</th><th>📱 Aさん</th><th>📱 Bさん</th></tr></thead>
      <tbody>${events.map(row).join('')}</tbody></table></div>`;
  }

  private startTicks() {
    this.render();
    if (this.tickTimer !== null) return;
    this.tickTimer = window.setInterval(() => {
      this.shop.tick();
      this.afterShopChange();
      if (!this.shop.isBusy() || this.shop.deadlock) {
        if (this.tickTimer !== null) { clearInterval(this.tickTimer); this.tickTimer = null; }
      }
      this.render();
    }, TICK_MS);
  }

  /** 買い物が終わった・デッドロックになったときに判定する（同じ状態では1回だけ） */
  private afterShopChange() {
    const s = this.shop;
    const r = s.summary();
    const key = `${r.ended}|${s.deadlock}|${r.cancelled.join()}|${r.buyers.join()}`;
    if (!(r.ended || s.deadlock) || key === this.judgedKey) return;
    this.judgedKey = key;
    this.judge({ shop: r });
  }

  // ---------- 🏦 障害回復 ----------
  renderBank() {
    const b = this.bank;
    const failed = !!b.failure;
    const running = b.status === 'running';
    const stage = $('tx-stage');
    const db = b.db;
    const accounts = Object.keys(b.backup);
    const changed = (k: string) => !!db && !!this.prevDb && this.prevDb[k] !== db[k];
    const total = db ? Object.values(db).reduce((x, y) => x + y, 0) : null;
    const startTotal = Object.values(b.backup).reduce((x, y) => x + y, 0);
    const committed = new Set(b.committed());
    const aborted = new Set(b.log.filter((r) => r.kind === 'abort').map((r) => r.tx));
    const statusText = b.status === 'crashed' ? '<p class="tx-down">⚡ システム障害：止まっています（データベースの中身は残っています）</p>'
      : b.status === 'disk-failed' ? '<p class="tx-down">💥 ディスク故障：データベースが読めません</p>'
        : b.status === 'recovered' ? '<p class="tx-up">🔧 復旧の処理をしました</p>'
          : b.status === 'finished' ? '<p class="tx-up">すべての振込が終わりました</p>' : '';
    stage.innerHTML = `
      <div class="tx-card tx-toolbar">
        <button type="button" class="tx-btn" id="tx-step" ${running ? '' : 'disabled'}>⏭ 1こま進める</button>
        <button type="button" class="tx-btn" id="tx-play" ${running ? '' : 'disabled'}>${this.playTimer !== null ? '⏸ 一時停止' : '▶ 自動で進める'}</button>
        <button type="button" class="tx-btn tx-btn-warn" id="tx-crash" ${failed ? 'disabled' : ''}>⚡ システム障害</button>
        <button type="button" class="tx-btn tx-btn-warn" id="tx-disk" ${failed ? 'disabled' : ''}>💥 ディスク故障</button>
        <button type="button" class="tx-btn" id="tx-reset-bank">🔄 最初から</button>
      </div>
      <div class="tx-card tx-toolbar tx-recover ${failed ? '' : 'tx-dim'}">
        <span class="tx-sec-inline">🔧 復旧：</span>
        <button type="button" class="tx-btn" data-act="rollback" ${failed ? '' : 'disabled'}>↩ ロールバック<small>更新前の値で取り消す</small></button>
        <button type="button" class="tx-btn" data-act="restore" ${failed ? '' : 'disabled'}>📀 バックアップから戻す</button>
        <button type="button" class="tx-btn" data-act="rollforward" ${failed ? '' : 'disabled'}>↪ ロールフォワード<small>更新後の値でやり直す</small></button>
      </div>
      ${this.bankMsg ? `<div class="tx-advice ${this.bankMsg.ok ? 'tx-advice-ok' : ''}" role="status">${this.bankMsg.ok ? '🔧' : '⚠️'} ${esc(this.bankMsg.text)}</div>` : ''}
      <div class="tx-bank">
        <div class="tx-card tx-dbcard ${db ? '' : 'tx-broken'} ${b.status === 'crashed' ? 'tx-crashed' : ''}">
          <p class="tx-sec">🗄️ データベース</p>
          ${db ? `<table class="tx-table"><thead><tr><th>口座</th><th>残高</th></tr></thead><tbody>
            ${accounts.map((k) => `<tr class="${changed(k) ? 'tx-changed' : ''}"><td>${k}さん</td><td>${yen(db[k])}</td></tr>`).join('')}
            </tbody><tfoot><tr><td>合計</td><td class="${total !== startTotal ? 'tx-bad' : ''}">${yen(total!)}</td></tr></tfoot></table>`
            : '<p class="tx-broken-msg">💥 読めません</p>'}
          ${statusText}
        </div>
        <div class="tx-card tx-backup">
          <p class="tx-sec">📀 バックアップ<small>（振込を始める前）</small></p>
          <table class="tx-table"><thead><tr><th>口座</th><th>残高</th></tr></thead><tbody>
          ${accounts.map((k) => `<tr><td>${k}さん</td><td>${yen(b.backup[k])}</td></tr>`).join('')}
          </tbody></table>
        </div>
        <div class="tx-card tx-logcard">
          <p class="tx-sec">📜 ログ<small>（データベースとは別のディスク）</small></p>
          ${this.logHtml(b.log, committed, aborted)}
        </div>
        <div class="tx-card tx-plan">
          <p class="tx-sec">📋 これから行う処理</p>
          <ol>${b.plan.map((_, i) => `<li class="${i < b.cursor ? 'tx-past' : i === b.cursor && running ? 'tx-next' : ''}">${i < b.cursor ? '✓' : i === b.cursor && running ? '▶' : '・'} ${esc(b.planText(i))}</li>`).join('')}</ol>
        </div>
      </div>`;
    $('tx-step').addEventListener('click', () => this.bankStep());
    $('tx-play').addEventListener('click', () => this.togglePlay());
    $('tx-crash').addEventListener('click', () => this.bankFail('system'));
    $('tx-disk').addEventListener('click', () => this.bankFail('disk'));
    $('tx-reset-bank').addEventListener('click', () => { this.advice = null; this.newWorld(); });
    stage.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => btn.addEventListener('click', () => this.bankAction(btn.dataset.act as RecoveryAction)));
    const lw = stage.querySelector('.tx-log-wrap');
    if (lw) lw.scrollTop = lw.scrollHeight;
    this.prevDb = db ? { ...db } : null;
  }

  private logHtml(log: LogRecord[], committed: Set<string>, aborted: Set<string>): string {
    if (!log.length) return '<p class="tx-empty">「⏭ 1こま進める」を押すと、ログが書かれていきます。</p>';
    const kind: Record<string, string> = { begin: '開始', update: '更新', commit: 'COMMIT', abort: '取り消し', redo: 'やり直し' };
    const v = (n?: number) => (n === undefined ? '' : yen(n));
    return `<div class="tx-log-wrap"><table class="tx-table tx-log"><thead><tr><th>#</th><th>振込</th><th>種類</th><th>口座</th><th>更新前</th><th>更新後</th></tr></thead><tbody>
      ${log.map((r) => {
        const st = aborted.has(r.tx) ? 'tx-tx-abort' : committed.has(r.tx) ? 'tx-tx-ok' : 'tx-tx-open';
        return `<tr class="${st} tx-k-${r.kind}"><td>${r.no}</td><td>${r.tx}</td><td>${kind[r.kind]}</td><td>${r.account ? r.account + 'さん' : ''}</td><td>${v(r.before)}</td><td>${v(r.after)}</td></tr>`;
      }).join('')}
      </tbody></table></div>
      <p class="tx-legend"><span class="tx-tx-ok">COMMIT済み</span><span class="tx-tx-open">とちゅう</span><span class="tx-tx-abort">取り消し済み</span></p>`;
  }

  private bankStep() {
    if (this.bank.step()) this.bankMsg = null;
    if (this.bank.status !== 'running' && this.playTimer !== null) { clearInterval(this.playTimer); this.playTimer = null; }
    this.render();
  }

  private togglePlay() {
    if (this.playTimer !== null) {
      clearInterval(this.playTimer);
      this.playTimer = null;
    } else {
      this.playTimer = window.setInterval(() => this.bankStep(), PLAY_MS);
    }
    this.render();
  }

  private bankFail(kind: 'system' | 'disk') {
    if (this.playTimer !== null) { clearInterval(this.playTimer); this.playTimer = null; }
    if (!this.bank.fail(kind)) return;
    this.bankMsg = { ok: false, text: kind === 'system' ? 'システムが止まりました。とちゅうの振込はどうなっている？ 復旧の方法を選びましょう。' : 'データベースのディスクが壊れました。ログとバックアップは無事です。' };
    this.judge({ bank: this.bank.summary() });
    this.render();
  }

  private bankAction(a: RecoveryAction) {
    const r = a === 'rollback' ? this.bank.rollback() : a === 'restore' ? this.bank.restore() : this.bank.rollforward();
    this.bankMsg = { ok: r.ok, text: r.message };
    if (r.ok) this.judge({ bank: this.bank.summary(), action: a });
    this.render();
  }
}
