// 豆電球の合図シミュレータの画面。
// 動き・判定は src/utils/bit-signal/（UI非依存）にあり、この画面はそれを呼んで表示するだけ。
//   電球の列（タップでつく・消える）、見つけた合図のノート、全部の光り方、電球の数と合図の数の表
// シナリオは左の引き出し（スマホでは上の帯から開く）、問題は作業台の上に出す。作りはトランザクションシミュレーターにそろえた。
import { Board, DENSE_FROM, MAX_BULBS, MIN_BULBS, allPatterns, patternCount, sumText, weightOf } from '../../utils/bit-signal/board.ts';
import {
  BIT_SCENARIOS, scenarioById, judgeDo, answerQuiz, answerNum, answerBulbs, answerMake, currentStep, meter, placeRows,
  type BitScenario, type BitEvent, type StepContext, type PlaceTable,
} from '../../utils/bit-signal/scenarios.ts';
import { buildSaveData, readSaveData, readBitRecord, recordProgress, BIT_TOOL_ID } from '../../utils/bit-signal/record.ts';
import { readScenarioParams, withScenario } from '../../utils/joholife-storage/scenario-url.ts';
import { quizBackHtml } from '../quiz/quiz-back.ts';
import { mountKirokuMenu } from '../quiz/kiroku-menu.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const store = (): Storage | null => {
  try { return window.localStorage; } catch { return null; }
};
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** 小さな電球の並び（ノート・全部の光り方で使う） */
const mini = (key: string, bits: boolean) =>
  `<span class="bs-mini" aria-label="${[...key].map((c) => (c === '1' ? 'つく' : '消える')).join('・')}">${[...key].map((c) => `<i class="${c === '1' ? 'bs-on' : ''}"></i>`).join('')}${bits ? `<code>${key}</code>` : ''}</span>`;

/** 位の表：桁の重み・数字（・かけ算と合計）。10進数の「123」も2進数の「1011」も同じ形で見せる */
const placeHtml = (t: PlaceTable) => {
  const r = placeRows(t);
  const cells = (xs: (string | number)[]) => xs.map((x) => `<td>${x}</td>`).join('');
  return `<table class="bs-place"><caption>${t.base}進数の「${t.digits}」</caption>
    <tr><th>位の重み</th>${cells(r.weights)}</tr>
    <tr class="bs-place-d"><th>数字</th>${cells(r.digits)}</tr>
    ${t.products ? `<tr><th>数字×重み</th>${cells(r.products)}</tr>` : ''}
  </table>`;
};

export function mountBitSignalLab(): void {
  const root = $('bs-app');
  if (!root) return;
  new Lab();
}

class Lab {
  sc: BitScenario | null = null;
  fromQuiz = false;
  done: boolean[] = [];
  misses = 0;
  ack: { step: number; message: string } | null = null;
  /** 問題でまちがえたときの助言 */
  wrong: { message: string; choice?: number } | null = null;
  /** 操作の手順の助言 */
  advice: string | null = null;
  openStep: number | null = null;
  private orders = new Map<number, number[]>();
  sideOpen = false;

  board = new Board(1);
  showBits = false;
  showAll = false;
  /** 自由モードの「🔢 10進数で見る」 */
  showNum = false;
  /** 電球の下に出す、いまの操作の結果 */
  boardMsg: { ok: boolean; text: string } | null = null;
  /** 数で答える欄に書きかけの文字（描き直しても消えないように） */
  private draft = '';

  constructor() {
    const p = readScenarioParams(location.search);
    this.fromQuiz = p.fromQuiz;
    this.buildSelect();
    this.bindBar();
    // 何もつけずに開いたら、シナリオ①（記録があれば続きから）
    const sc = scenarioById(p.scenario) ?? (location.search.includes('mode=free') ? null : BIT_SCENARIOS[0]);
    if (sc) this.openScenario(sc, false);
    else this.openFree(false);
  }

  // ---------- 引き出し（シナリオ） ----------
  private buildSelect() {
    const sel = $<HTMLSelectElement>('bs-scenario');
    sel.innerHTML = `<optgroup label="💡 シナリオ">${BIT_SCENARIOS.map((s) => `<option value="${s.id}">${esc(s.title)}</option>`).join('')}</optgroup>
      <optgroup label="🛠️ 自由に試す"><option value="free">自由に試す</option></optgroup>`;
    sel.addEventListener('change', () => {
      const sc = scenarioById(sel.value);
      if (sc) this.openScenario(sc, true);
      else this.openFree(true);
    });
    $('bs-stepbar').addEventListener('click', () => {
      this.sideOpen = !this.sideOpen;
      this.renderSide();
    });
  }

  private bindBar() {
    $('bs-btn-save').addEventListener('click', () => this.save());
    $('bs-btn-load').addEventListener('click', () => $<HTMLInputElement>('bs-file').click());
    $<HTMLInputElement>('bs-file').addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      const f = input.files?.[0];
      input.value = '';
      if (f) this.load(f);
    });
    const kiroku = document.getElementById('bs-btn-kiroku');
    if (kiroku) mountKirokuMenu(kiroku, { onImported: () => location.reload() });
  }

  private setUrl() {
    try { history.replaceState(null, '', withScenario(location.href, this.sc?.id ?? null)); } catch { /* 何もしない */ }
  }

  openScenario(sc: BitScenario, userAction: boolean) {
    this.sc = sc;
    if (userAction) this.fromQuiz = false;
    const rec = readBitRecord(store(), sc.id);
    const saved = rec ? readSaveData(rec.state, sc.id) : null;
    this.done = saved ? saved.done : sc.steps.map(() => false);
    this.misses = saved ? saved.misses : 0;
    $<HTMLSelectElement>('bs-scenario').value = sc.id;
    if (userAction) this.setUrl();
    this.newBoard();
  }

  openFree(userAction: boolean) {
    this.sc = null;
    this.done = [];
    $<HTMLSelectElement>('bs-scenario').value = 'free';
    if (userAction) this.setUrl();
    this.newBoard();
  }

  /** 電球を最初の状態にする。前のシナリオでわかったことと、クリアした手順でわかったことは表に出す */
  private newBoard() {
    const sc = this.sc;
    this.board = new Board(sc ? sc.start : 3);
    const known = new Set(sc ? sc.known ?? [] : [1, 2, 3]);
    if (sc) sc.steps.forEach((st, i) => { if (this.done[i] && st.kind === 'do' && st.teaches) known.add(st.teaches); });
    this.board.revealed = [...known];
    this.showBits = !sc || !!sc.bitsOn;
    this.showAll = false;
    this.showNum = false;
    this.resetUi();
    this.render();
  }

  private resetUi() {
    this.orders.clear();
    $('bs-toast').classList.remove('bs-show');
    this.ack = null;
    this.wrong = null;
    this.advice = null;
    this.openStep = null;
    this.boardMsg = null;
    this.draft = '';
  }

  private get step() {
    const i = currentStep(this.done);
    return this.sc && i >= 0 ? this.sc.steps[i] : null;
  }

  private get numberMode(): boolean {
    return this.sc?.mode === 'number';
  }

  /** 電球の上に重み（1, 2, 4, 8…）を出すか */
  private get showWeights(): boolean {
    const sc = this.sc;
    if (!sc) return this.showNum;
    if (sc.weightsFrom === undefined) return false;
    const i = currentStep(this.done);
    return i < 0 || i >= sc.weightsFrom;
  }

  /** 電球の下に、光り方を10進数にした数を出すか（「表示なし」の問題のあいだは出さない） */
  private get showValue(): boolean {
    const sc = this.sc;
    if (!sc) return this.showNum;
    const st = this.step;
    return !!sc.showValue && !(!this.ack && st && (st.kind === 'num' || st.kind === 'make') && st.hideValue);
  }

  private get counterOn(): boolean {
    return this.sc ? !!this.sc.counter : this.showNum;
  }

  private get canReveal(): boolean {
    const sc = this.sc;
    if (this.numberMode) return false;
    if (!sc || sc.revealFrom === undefined) return true;
    const i = currentStep(this.done);
    return i < 0 || i >= sc.revealFrom;
  }

  private get showTotal(): boolean {
    return !this.sc || !!this.sc.showTotal;
  }

  // ---------- 電球の操作 ----------
  private act(event: BitEvent) {
    if (this.showAll && this.canReveal) this.board.reveal();
    this.judge(event);
    this.render();
  }

  private ctx(event: BitEvent): StepContext {
    const b = this.board;
    return { event, count: b.count, key: b.key, found: b.found.length, foundAll: b.foundAll, missing: b.missing(), revealed: [...b.revealed], showBits: this.showBits, value: b.value, singles: [...b.singles] };
  }

  private judge(event: BitEvent) {
    if (!this.sc || this.ack) return;
    const r = judgeDo(this.sc, this.done, this.ctx(event));
    if (r.cleared !== null) {
      this.advice = null;
      this.afterClear(r.cleared);
    } else if (r.advice) {
      this.advice = r.advice;
    } else if (event !== 'toggle') {
      this.advice = null;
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

  private labelOf(i: number): string {
    const names = this.sc?.labels?.[this.board.count];
    return names?.[i] ?? `合図${i + 1}`;
  }

  private register() {
    const b = this.board;
    if (b.foundAll) {
      this.boardMsg = { ok: true, text: `電球${b.count}個の光り方は、もう全部合図にしました。` };
      this.act('dup');
      return;
    }
    const r = b.register();
    if (r === 'dup') {
      const at = b.found.indexOf(b.key);
      this.boardMsg = { ok: false, text: `その光り方は、もう「${this.labelOf(at)}」に使っています。電球をタップして、ちがう光り方にしましょう。` };
      this.act('dup');
      return;
    }
    const name = this.labelOf(b.found.length - 1);
    this.boardMsg = b.foundAll
      ? { ok: true, text: `✨「${name}」を合図にしました。電球${b.count}個の光り方は、これで全部です（${b.total}通り）。` }
      : { ok: true, text: `📌「${name}」を合図にしました。` };
    this.act('register');
  }

  // ---------- 問題に答える ----------
  private answerChoice(choice: number) {
    if (!this.sc) return;
    const i = currentStep(this.done);
    this.afterAnswer(i, answerQuiz(this.sc, this.done, i, choice), choice);
  }

  private answerText(text: string) {
    if (!this.sc) return;
    const i = currentStep(this.done);
    const r = answerNum(this.sc, this.done, i, text);
    if (!r.correct && r.message === '数字で答えましょう（例：10）。') {
      this.wrong = { message: r.message };
      this.render();
      return;
    }
    this.afterAnswer(i, r);
  }

  private answerCount() {
    if (!this.sc) return;
    const i = currentStep(this.done);
    this.afterAnswer(i, answerBulbs(this.sc, this.done, i, this.board.count));
  }

  private answerKey() {
    if (!this.sc) return;
    const i = currentStep(this.done);
    this.afterAnswer(i, answerMake(this.sc, this.done, i, this.board.key));
  }

  /** 「➕1 次の数」 */
  private increment() {
    const b = this.board;
    const before = b.key;
    const wrap = b.increment();
    this.boardMsg = wrap
      ? { ok: false, text: `電球${b.count}個では、${patternCount(b.count) - 1}（${before}）の次の${patternCount(b.count)}は表せません。桁があふれて、全部消えました。` }
      : null;
    this.act(wrap ? 'wrap' : 'inc');
  }

  private afterAnswer(i: number, r: { correct: boolean; message: string }, choice?: number) {
    if (r.correct) {
      this.wrong = null;
      this.draft = '';
      this.ack = { step: i, message: r.message };
      this.afterClear(i);
    } else if (r.message) {
      this.misses++;
      this.wrong = { message: r.message, choice };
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
    a.download = `bit-signal_${this.sc.id}_${new Date().toISOString().slice(0, 10)}.json`;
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
      if (!sc || !r) { alert('豆電球の合図シミュレータの「💾 保存」で出したファイルではないようです。'); return; }
      this.sc = sc;
      this.done = r.done;
      this.misses = r.misses;
      this.record();
      $<HTMLSelectElement>('bs-scenario').value = sc.id;
      this.setUrl();
      this.newBoard();
      this.toast(`📁 「${sc.title}」の進み具合を読み込みました。`);
    };
    rd.readAsText(f);
  }

  // ---------- 表示 ----------
  private toastTimer: number | null = null;
  toast(text: string, ms = 2600) {
    const el = $('bs-toast');
    el.textContent = text;
    el.classList.add('bs-show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('bs-show'), ms);
  }

  render() {
    this.renderSide();
    this.renderQuiz();
    this.renderStage();
  }

  renderSide() {
    const sc = this.sc;
    const side = $('bs-side');
    side.classList.toggle('bs-open', this.sideOpen);
    const bar = $('bs-stepbar');
    const desc = $('bs-desc');
    const list = $('bs-steps');
    const doneBox = $('bs-done');
    if (!sc) {
      desc.textContent = '自由モード：電球の数を変えたり、光り方を合図にしたりして、自由に試してみましょう。「0と1で書く」で、光り方を2進数で見られます。「🔢 10進数で見る」をオンにすると、➕1で数えたり、電球の重みと10進数を見たりできます。';
      list.innerHTML = '';
      doneBox.innerHTML = '';
      bar.innerHTML = '<span class="bs-num">🛠️</span><span><b>自由モード</b><span>タップしてシナリオを選ぶ</span></span>';
      $('bs-progress').textContent = '';
      return;
    }
    desc.textContent = sc.desc;
    const now = this.ack ? this.ack.step : currentStep(this.done);
    $('bs-progress').textContent = `${this.done.filter(Boolean).length}/${sc.steps.length}`;
    list.innerHTML = sc.steps.map((st, i) => {
      const isDone = this.done[i];
      const cls = isDone ? 'bs-done' : i === now ? 'bs-now' : '';
      const open = i === now || this.openStep === i;
      const hint = st.kind === 'do' ? st.hint : isDone ? st.explain : st.kind === 'quiz' ? '上の「📝 問題」に答えましょう。' : st.hint;
      const mark = st.kind === 'do' ? '' : '📝 ';
      return `<li class="${cls}">
        <button type="button" class="bs-steprow" data-step="${i}" ${isDone ? '' : 'disabled'}>
          <span class="bs-num">${isDone ? '✓' : i + 1}</span><span>${mark}${esc(st.text)}</span>
        </button>
        ${open ? `<div class="bs-hint">${esc(hint)}</div>` : ''}
      </li>`;
    }).join('');
    list.querySelectorAll<HTMLButtonElement>('.bs-steprow').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.step);
      this.openStep = this.openStep === i ? null : i;
      this.renderSide();
    }));
    const finished = this.done.every(Boolean);
    const next = sc.next ? `<a class="bs-btn bs-btn-primary bs-next" href="${esc(sc.next.href)}">${esc(sc.next.label)}</a>` : '';
    doneBox.innerHTML = finished
      ? `<div class="bs-donebox"><p>${esc(sc.doneText)}</p>${quizBackHtml(this.fromQuiz, BIT_TOOL_ID, sc.id)}${next}
         <button type="button" class="bs-btn bs-btn-sm" id="bs-again">↺ このシナリオを最初からやり直す</button></div>`
      : '';
    const again = document.getElementById('bs-again');
    if (again) again.addEventListener('click', () => {
      if (!confirm('このシナリオの進み具合を消して、最初からやり直しますか？')) return;
      this.done = sc.steps.map(() => false);
      this.misses = 0;
      this.record();
      this.newBoard();
    });
    const cur = currentStep(this.done);
    bar.innerHTML = finished
      ? '<span class="bs-num">✓</span><span><b>シナリオ完了！</b><span>タップして手順を見る</span></span>'
      : `<span class="bs-num">${cur + 1}</span><span><b>${esc(sc.steps[cur].text)}</b><span>手順${cur + 1}/${sc.steps.length}・タップしてヒントを見る</span></span>`;
  }

  /** 問題（作業台の上）と、操作の助言 */
  renderQuiz() {
    const box = $('bs-quiz');
    const sc = this.sc;
    let html = '';
    const st = this.step;
    const i = currentStep(this.done);
    const why = this.wrong ? `<p class="bs-why" role="status">💡 ${esc(this.wrong.message)}</p>` : '';
    if (sc && this.ack) {
      html = `<div class="bs-card bs-quizcard bs-ok"><p class="bs-q-title">✅ 正解！</p><p>${esc(this.ack.message)}</p>
        <button type="button" class="bs-btn bs-btn-primary" id="bs-next">${this.done.every(Boolean) ? 'シナリオ完了！' : '次へ'}</button></div>`;
    } else if (st && st.kind === 'quiz') {
      let order = this.orders.get(i);
      if (!order) {
        order = st.choices.map((_, k) => k);
        for (let k = order.length - 1; k > 0; k--) {
          const j = Math.floor(Math.random() * (k + 1));
          [order[k], order[j]] = [order[j], order[k]];
        }
        this.orders.set(i, order);
      }
      html = `<div class="bs-card bs-quizcard"><p class="bs-q-title">📝 問題（手順${i + 1}）</p><p class="bs-q">${esc(st.question)}</p>
        ${st.place ? placeHtml(st.place) : ''}
        <div class="bs-choices">${order.map((k) => `<button type="button" class="bs-btn bs-choice ${this.wrong?.choice === k ? 'bs-wrong' : ''}" data-choice="${k}">${esc(st.choices[k].text)}</button>`).join('')}</div>${why}</div>`;
    } else if (st && st.kind === 'num') {
      html = `<div class="bs-card bs-quizcard"><p class="bs-q-title">📝 問題（手順${i + 1}）</p><p class="bs-q">${esc(st.question)}</p>
        ${st.place ? placeHtml(st.place) : ''}
        <form class="bs-numform" id="bs-numform" autocomplete="off">
          <input class="bs-input ${st.unit.includes('2進数') ? 'bs-input-wide' : ''}" id="bs-numin" type="text" inputmode="numeric" maxlength="10" aria-label="答え" value="${esc(this.draft)}">
          <span class="bs-unit">${esc(st.unit)}</span>
          <button type="submit" class="bs-btn bs-btn-primary">答える</button>
        </form>
        <p class="bs-q-sub">下の電球を使って試してから答えてもかまいません。</p>${why}</div>`;
    } else if (st && st.kind === 'make') {
      html = `<div class="bs-card bs-quizcard"><p class="bs-q-title">📝 問題（手順${i + 1}）</p><p class="bs-q">${esc(st.question)}</p>
        <p class="bs-q-sub">下の電球をタップして光り方を決めたら、「✅ この光り方で答える」を押しましょう。</p>${why}</div>`;
    } else if (st && st.kind === 'bulbs') {
      html = `<div class="bs-card bs-quizcard"><p class="bs-q-title">📝 問題（手順${i + 1}）</p><p class="bs-q">${esc(st.question)}</p>
        <p class="bs-q-sub">下の「−」「＋」で電球の数を変えて、「✅ 電球${this.board.count}個で答える」を押しましょう。</p>${why}</div>`;
    } else if (this.advice) {
      html = `<div class="bs-advice" role="status">💡 ${esc(this.advice)}</div>`;
    }
    box.innerHTML = html;
    box.querySelectorAll<HTMLButtonElement>('.bs-choice').forEach((b) => b.addEventListener('click', () => this.answerChoice(Number(b.dataset.choice))));
    const form = document.getElementById('bs-numform') as HTMLFormElement | null;
    if (form) {
      const input = $<HTMLInputElement>('bs-numin');
      input.addEventListener('input', () => { this.draft = input.value; });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.answerText(input.value);
      });
    }
    const next = document.getElementById('bs-next');
    if (next) next.addEventListener('click', () => {
      this.ack = null;
      this.wrong = null;
      this.render();
    });
  }

  renderStage() {
    const b = this.board;
    const sc = this.sc;
    const st = this.step;
    const asking = !this.ack && st && st.kind === 'bulbs' ? st : null;
    const making = !this.ack && st && st.kind === 'make' ? st : null;
    const numberMode = this.numberMode || (!sc && this.showNum);
    const weights = this.showWeights;
    const bitsSwitch = !sc || sc.bitsSwitch;
    const stage = $('bs-stage');

    const toolbar = `<div class="bs-card bs-toolbar">
        <div class="bs-count" role="group" aria-label="電球の数">
          <button type="button" class="bs-btn bs-round" id="bs-minus" ${b.count <= MIN_BULBS ? 'disabled' : ''} aria-label="電球を減らす">−</button>
          <span class="bs-count-v">電球 <b>${b.count}</b> 個</span>
          <button type="button" class="bs-btn bs-round" id="bs-plus" ${b.count >= MAX_BULBS ? 'disabled' : ''} aria-label="電球を増やす">＋</button>
        </div>
        <span class="bs-toggles">
          ${this.canReveal ? `<label class="bs-switch"><input type="checkbox" id="bs-all" ${this.showAll ? 'checked' : ''}> 👀 全部の光り方を見る</label>` : ''}
          ${bitsSwitch ? `<label class="bs-switch"><input type="checkbox" id="bs-bits" ${this.showBits ? 'checked' : ''}> 0と1で書く</label>` : ''}
          ${!sc ? `<label class="bs-switch"><input type="checkbox" id="bs-num" ${this.showNum ? 'checked' : ''}> 🔢 10進数で見る</label>` : ''}
        </span>
      </div>`;

    const bulbs = b.bulbs.map((on, i) => `<button type="button" class="bs-bulb ${on ? 'bs-on' : ''}" data-i="${i}" aria-pressed="${on}" aria-label="左から${i + 1}番目の電球（${on ? 'ついている' : '消えている'}）">
        ${weights ? `<span class="bs-w" title="この電球の重み">${weightOf(b.count, i)}</span>` : ''}<span class="bs-glass"></span><span class="bs-base"></span>${this.showBits ? `<span class="bs-bit">${on ? 1 : 0}</span>` : ''}</button>`).join('');

    const total = this.showTotal
      ? numberMode
        ? `<p class="bs-total">電球${b.count}個で表せるのは <b>${b.total}</b> 通り（0〜${b.total - 1}）</p>`
        : `<p class="bs-total">電球${b.count}個で送れる合図は <b>${b.total}</b> 通り</p>`
      : '';
    const value = !numberMode ? '' : this.showValue
      ? `<p class="bs-value">10進数で：${weights && b.value > 0 ? `<span>${sumText(b.key)}＝</span>` : ''}<b>${b.value}</b></p>`
      : '<p class="bs-value bs-value-off">10進数の表示は、かくしています</p>';
    const numActions = `<div class="bs-actions">
          ${making ? '<button type="button" class="bs-btn bs-btn-primary" id="bs-make">✅ この光り方で答える</button>' : ''}
          ${this.counterOn ? `<button type="button" class="bs-btn ${making ? '' : 'bs-btn-primary'}" id="bs-inc">➕1 次の数</button>` : ''}
          <button type="button" class="bs-btn bs-btn-sm" id="bs-reset" ${b.bulbs.some(Boolean) ? '' : 'disabled'}>↺ 全部消す（0）</button>
        </div>`;
    const msg = this.boardMsg ? `<p class="bs-msg ${this.boardMsg.ok ? 'bs-msg-ok' : 'bs-msg-ng'}" role="status">${esc(this.boardMsg.text)}</p>` : '';
    const lamp = `<div class="bs-card bs-lamp">
        <div class="bs-bulbs ${b.count > 5 ? 'bs-many' : ''}">${bulbs}</div>
        ${value}
        ${total}
        ${numberMode ? numActions + msg : asking ? this.meterHtml(asking.need) : `<div class="bs-actions">
          <button type="button" class="bs-btn bs-btn-primary" id="bs-reg">📌 この光り方を合図にする</button>
          <button type="button" class="bs-btn bs-btn-sm" id="bs-clear" ${b.found.length ? '' : 'disabled'}>🧹 合図を消す</button>
        </div>${msg}`}
      </div>`;

    const counted = b.counted;
    const countNote = `<div class="bs-card">
        <p class="bs-sec">🔢 数えたノート <small>「➕1」で数えた数</small></p>
        ${counted.length
          ? `<ol class="bs-count-note">${counted.map((v) => `<li><b>${v}</b>${mini(v.toString(2).padStart(b.count, '0'), true)}</li>`).join('')}</ol>`
          : '<p class="bs-empty">「➕1 次の数」を押すと、10進数と2進数（電球の光り方）がここに並びます。</p>'}
      </div>`;
    const note = numberMode ? (this.counterOn ? countNote : '') : asking ? '' : `<div class="bs-card">
        <p class="bs-sec">📒 合図のノート <small>電球${b.count}個・${b.found.length}こ</small></p>
        ${b.found.length
          ? `<ol class="bs-note">${b.found.map((k, i) => `<li>${mini(k, this.showBits)}<span>${esc(this.labelOf(i))}</span></li>`).join('')}</ol>`
          : '<p class="bs-empty">まだ合図はありません。電球をタップして光り方を決め、「📌 この光り方を合図にする」を押しましょう。</p>'}
      </div>`;

    stage.innerHTML = toolbar + lamp + note + (this.showAll && this.canReveal ? this.allHtml() : '') + (numberMode ? '' : this.tableHtml());

    $('bs-minus').addEventListener('click', () => this.changeCount(-1));
    $('bs-plus').addEventListener('click', () => this.changeCount(1));
    stage.querySelectorAll<HTMLButtonElement>('.bs-bulb').forEach((el) => el.addEventListener('click', () => {
      b.toggle(Number(el.dataset.i));
      this.boardMsg = null;
      this.act('toggle');
    }));
    document.getElementById('bs-reg')?.addEventListener('click', () => this.register());
    document.getElementById('bs-clear')?.addEventListener('click', () => {
      b.clearFound();
      this.boardMsg = null;
      this.act('clear');
    });
    document.getElementById('bs-answer')?.addEventListener('click', () => this.answerCount());
    document.getElementById('bs-make')?.addEventListener('click', () => this.answerKey());
    document.getElementById('bs-inc')?.addEventListener('click', () => this.increment());
    document.getElementById('bs-reset')?.addEventListener('click', () => {
      b.resetCount();
      this.boardMsg = null;
      this.act('reset');
    });
    const num = document.getElementById('bs-num') as HTMLInputElement | null;
    num?.addEventListener('change', () => {
      this.showNum = num.checked;
      this.render();
    });
    const all = document.getElementById('bs-all') as HTMLInputElement | null;
    all?.addEventListener('change', () => {
      this.showAll = all.checked;
      this.act(this.showAll ? 'reveal' : 'toggle');
    });
    const bits = document.getElementById('bs-bits') as HTMLInputElement | null;
    bits?.addEventListener('change', () => {
      this.showBits = bits.checked;
      this.act('bits');
    });
  }

  private changeCount(d: number) {
    if (this.board.setCount(this.board.count + d)) {
      this.boardMsg = null;
      this.wrong = this.step?.kind === 'bulbs' ? null : this.wrong;
      this.act('count');
    }
  }

  /** 電球の数で答える問題：送りたい合図の数に、いまの電球の数で足りるか */
  private meterHtml(need: number): string {
    const m = meter(need, this.board.count);
    const cells = need <= 40
      ? `<div class="bs-cells" aria-hidden="true">${Array.from({ length: need }, (_, k) => `<i class="${k < m.send ? 'bs-on' : 'bs-lack'}"></i>`).join('')}</div>`
      : '';
    const state = m.enough
      ? `<p class="bs-meter-v bs-msg-ok">✅ 送れます${m.send > need ? `（${m.send - need}通り余ります）` : '（ちょうどです）'}</p>`
      : `<p class="bs-meter-v bs-msg-ng">❌ あと <b>${m.short}</b> パターン足りません</p>`;
    return `<div class="bs-meter">
        <p>🎯 送りたい合図：<b>${need}</b> パターン　／　電球${this.board.count}個で送れる合図：<b>${m.send}</b> パターン</p>
        ${cells}${state}
        <button type="button" class="bs-btn bs-btn-primary" id="bs-answer">✅ 電球${this.board.count}個で答える</button>
      </div>`;
  }

  /** 全部の光り方。左の電球で2つに分けて、「前の合図 × 2」が見えるようにする */
  private allHtml(): string {
    const b = this.board;
    const n = b.count;
    const head = `<p class="bs-sec">👀 電球${n}個の光り方 全部（${patternCount(n)}通り）</p>`;
    const dense = n >= DENSE_FROM;
    // 7個・8個はたくさん並ぶので、2倍になってきた道のりと大きな数を先に見せる
    const big = dense
      ? `<p class="bs-huge">${Array.from({ length: n }, (_, k) => patternCount(k + 1)).map((v, k) => (k === n - 1 ? `<b>${v}</b>` : `<span>${v}</span>`)).join('<i>→</i>')}<small>通り</small></p>`
      : '';
    const pats = allPatterns(n);
    const item = (k: string) => `<li class="${b.found.includes(k) ? 'bs-got' : ''}">${mini(k, this.showBits)}</li>`;
    if (n === 1) return `<div class="bs-card">${head}<ul class="bs-all">${pats.map(item).join('')}</ul></div>`;
    const half = pats.length / 2;
    return `<div class="bs-card ${dense ? 'bs-dense' : ''}">${head}${big}
      <div class="bs-halves">
        <div><p class="bs-half-t">左の電球が<b>消えている</b>（${half}通り）</p><ul class="bs-all">${pats.slice(0, half).map(item).join('')}</ul></div>
        <div><p class="bs-half-t">左の電球が<b>ついている</b>（${half}通り）</p><ul class="bs-all">${pats.slice(half).map(item).join('')}</ul></div>
      </div>
      <p class="bs-empty">右の${n - 1}個の光り方（${half}通り）が、左の電球で2回ずつ出てきます。だから ${half}×2＝${patternCount(n)}通りです。${b.found.length ? '色がついているのは、ノートに書いた合図です。' : ''}</p></div>`;
  }

  /** 電球の数と合図の数の表。わかったところだけ数を出し、2倍になっていくのを棒で見せる */
  private tableHtml(): string {
    const known = new Set(this.board.known());
    const upto = Math.max(3, ...known, this.board.count);
    const maxV = patternCount(upto);
    const rows = Array.from({ length: upto }, (_, k) => k + 1).map((n) => {
      const ok = known.has(n);
      const v = patternCount(n);
      const prev = known.has(n - 1);
      return `<li class="${ok ? '' : 'bs-unknown'}">
          <span class="bs-t-n">電球${n}個</span>
          <span class="bs-t-bar"><i style="width:${ok ? Math.max(3, (v / maxV) * 100) : 0}%"></i></span>
          <span class="bs-t-v">${ok ? `<b>${v}</b>通り` : '？'}</span>
          <span class="bs-t-x">${ok && prev ? '×2' : ''}</span>
        </li>`;
    }).join('');
    return `<div class="bs-card"><p class="bs-sec">📈 電球の数と合図の数 <small>全部見つけたら、ここに出ます</small></p><ol class="bs-table">${rows}</ol></div>`;
  }
}
