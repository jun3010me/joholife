// 情報の仕分けシミュレータの画面。
// 動き・判定は src/utils/info-sort/（UI非依存）にあり、この画面はそれを呼んで表示するだけ。
//   カードをタップして選び、入れたい箱をタップして仕分ける（ドラッグはしない。スマホでも同じ操作）
// シナリオは左の引き出し（スマホでは上の帯から開く）、問題は作業台の上に出す。作りは豆電球の合図シミュレータにそろえた。
// 手順に grid があるときは、箱を表（③の同期・非同期×対面・リモートの2×2）に並べる。
import {
  SORT_SCENARIOS, scenarioById, answerSort, answerQuiz, currentStep, solvedPlacement,
  type SortScenario, type SortStep, type Placement,
} from '../../utils/info-sort/scenarios.ts';
import { buildSaveData, readSaveData, readSortRecord, recordProgress, SORT_TOOL_ID } from '../../utils/info-sort/record.ts';
import { readScenarioParams, withScenario } from '../../utils/joholife-storage/scenario-url.ts';
import { quizBackHtml } from '../quiz/quiz-back.ts';
import { mountKirokuMenu } from '../quiz/kiroku-menu.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const store = (): Storage | null => {
  try { return window.localStorage; } catch { return null; }
};
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const shuffled = (n: number): number[] => {
  const a = Array.from({ length: n }, (_, k) => k);
  for (let k = a.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    [a[k], a[j]] = [a[j], a[k]];
  }
  return a;
};

export function mountInfoSortLab(): void {
  const root = $('sr-app');
  if (!root) return;
  new Lab();
}

class Lab {
  sc: SortScenario = SORT_SCENARIOS[0];
  fromQuiz = false;
  done: boolean[] = [];
  misses = 0;
  /** 正解した直後（説明を出して「次へ」を待つ） */
  ack: { step: number; message: string } | null = null;
  /** まちがえたときの助言 */
  wrong: { message: string; choice?: number } | null = null;
  openStep: number | null = null;
  sideOpen = false;
  private orders = new Map<number, number[]>();

  /** 今の仕分けの置き場所と、選んでいるカード */
  placement: Placement = {};
  selected: string | null = null;
  /** 答え合わせでまちがっていたカード（置き直すと消える） */
  marked = new Set<string>();

  constructor() {
    const p = readScenarioParams(location.search);
    this.fromQuiz = p.fromQuiz;
    this.buildSelect();
    this.bindBar();
    // 何もつけずに開いたら、シナリオ①（記録があれば続きから）
    this.openScenario(scenarioById(p.scenario) ?? SORT_SCENARIOS[0], false);
  }

  // ---------- 引き出し（シナリオ） ----------
  private buildSelect() {
    const sel = $<HTMLSelectElement>('sr-scenario');
    sel.innerHTML = SORT_SCENARIOS.map((s) => `<option value="${s.id}">${esc(s.title)}</option>`).join('');
    sel.addEventListener('change', () => {
      const sc = scenarioById(sel.value);
      if (sc) this.openScenario(sc, true);
    });
    $('sr-stepbar').addEventListener('click', () => {
      this.sideOpen = !this.sideOpen;
      this.renderSide();
    });
  }

  private bindBar() {
    $('sr-btn-save').addEventListener('click', () => this.save());
    $('sr-btn-load').addEventListener('click', () => $<HTMLInputElement>('sr-file').click());
    $<HTMLInputElement>('sr-file').addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      const f = input.files?.[0];
      input.value = '';
      if (f) this.load(f);
    });
    const kiroku = document.getElementById('sr-btn-kiroku');
    if (kiroku) mountKirokuMenu(kiroku, { onImported: () => location.reload() });
  }

  private setUrl() {
    try { history.replaceState(null, '', withScenario(location.href, this.sc.id)); } catch { /* 何もしない */ }
  }

  openScenario(sc: SortScenario, userAction: boolean) {
    this.sc = sc;
    if (userAction) this.fromQuiz = false;
    const rec = readSortRecord(store(), sc.id);
    const saved = rec ? readSaveData(rec.state, sc.id) : null;
    this.done = saved ? saved.done : sc.steps.map(() => false);
    this.misses = saved ? saved.misses : 0;
    $<HTMLSelectElement>('sr-scenario').value = sc.id;
    if (userAction) this.setUrl();
    this.resetUi();
    this.render();
  }

  private resetUi() {
    this.orders.clear();
    $('sr-toast').classList.remove('sr-show');
    this.ack = null;
    this.wrong = null;
    this.openStep = null;
    this.resetBoard();
  }

  private resetBoard() {
    this.placement = {};
    this.selected = null;
    this.marked.clear();
  }

  private get stepIndex(): number {
    return this.ack ? this.ack.step : currentStep(this.done);
  }

  private orderOf(i: number, n: number): number[] {
    let o = this.orders.get(i);
    if (!o || o.length !== n) {
      o = shuffled(n);
      this.orders.set(i, o);
    }
    return o;
  }

  // ---------- 仕分け ----------
  private pick(cardId: string) {
    this.selected = this.selected === cardId ? null : cardId;
    this.render();
  }

  private put(binId: string) {
    if (!this.selected) return;
    this.placement[this.selected] = binId;
    this.marked.delete(this.selected);
    this.selected = null;
    if (!this.marked.size) this.wrong = null;
    this.render();
  }

  private unplace(cardId: string) {
    delete this.placement[cardId];
    this.marked.delete(cardId);
    this.selected = cardId;
    this.render();
  }

  private checkBoard() {
    const i = currentStep(this.done);
    const r = answerSort(this.sc, this.done, i, this.placement);
    if (r.correct) {
      this.marked.clear();
      this.selected = null;
      this.afterAnswer(i, r);
      return;
    }
    if (r.wrong && r.wrong.length) {
      this.marked = new Set(r.wrong);
      this.misses++;
      this.record();
    }
    this.wrong = { message: r.message };
    this.render();
  }

  // ---------- 問題 ----------
  private answerChoice(choice: number) {
    const i = currentStep(this.done);
    this.afterAnswer(i, answerQuiz(this.sc, this.done, i, choice), choice);
  }

  private afterAnswer(i: number, r: { correct: boolean; message: string }, choice?: number) {
    if (r.correct) {
      this.wrong = null;
      this.ack = { step: i, message: r.message };
      this.record();
      this.toast(`✅ 手順${i + 1}「${this.sc.steps[i].text}」クリア！`);
      if (this.done.every(Boolean)) this.toast(this.sc.doneText, 6000);
    } else if (r.message) {
      this.misses++;
      this.wrong = { message: r.message, choice };
      this.record();
    }
    this.render();
  }

  private record() {
    recordProgress(store(), this.sc.id, this.done, this.misses);
  }

  // ---------- 保存・読込 ----------
  private save() {
    const data = buildSaveData(this.sc.id, this.done, this.misses);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `info-sort_${this.sc.id}_${new Date().toISOString().slice(0, 10)}.json`;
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
      if (!sc || !r) { alert('情報の仕分けシミュレータの「💾 保存」で出したファイルではないようです。'); return; }
      this.sc = sc;
      this.done = r.done;
      this.misses = r.misses;
      this.record();
      $<HTMLSelectElement>('sr-scenario').value = sc.id;
      this.setUrl();
      this.resetUi();
      this.render();
      this.toast(`📁 「${sc.title}」の進み具合を読み込みました。`);
    };
    rd.readAsText(f);
  }

  // ---------- 表示 ----------
  private toastTimer: number | null = null;
  toast(text: string, ms = 2600) {
    const el = $('sr-toast');
    el.textContent = text;
    el.classList.add('sr-show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('sr-show'), ms);
  }

  render() {
    this.renderSide();
    this.renderQuiz();
    this.renderStage();
  }

  renderSide() {
    const sc = this.sc;
    $('sr-side').classList.toggle('sr-open', this.sideOpen);
    $('sr-desc').textContent = sc.desc;
    const now = this.stepIndex;
    $('sr-progress').textContent = `${this.done.filter(Boolean).length}/${sc.steps.length}`;
    const list = $('sr-steps');
    list.innerHTML = sc.steps.map((st, i) => {
      const isDone = this.done[i];
      const cls = isDone ? 'sr-done' : i === now ? 'sr-now' : '';
      const open = i === now || this.openStep === i;
      const hint = isDone ? st.explain : st.kind === 'sort' ? st.hint : '上の「📝 問題」に答えましょう。';
      const mark = st.kind === 'sort' ? '🃏 ' : '📝 ';
      return `<li class="${cls}">
        <button type="button" class="sr-steprow" data-step="${i}" ${isDone ? '' : 'disabled'}>
          <span class="sr-num">${isDone ? '✓' : i + 1}</span><span>${mark}${esc(st.text)}</span>
        </button>
        ${open ? `<div class="sr-hint">${esc(hint)}</div>` : ''}
      </li>`;
    }).join('');
    list.querySelectorAll<HTMLButtonElement>('.sr-steprow').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.step);
      this.openStep = this.openStep === i ? null : i;
      this.renderSide();
    }));
    const finished = this.done.every(Boolean);
    const next = sc.next ? `<a class="sr-btn sr-btn-primary" href="${esc(sc.next.href)}">${esc(sc.next.label)}</a>` : '';
    $('sr-done').innerHTML = finished
      ? `<div class="sr-donebox"><p>${esc(sc.doneText)}</p>${quizBackHtml(this.fromQuiz, SORT_TOOL_ID, sc.id)}${next}
         <button type="button" class="sr-btn sr-btn-sm" id="sr-again">↺ このシナリオを最初からやり直す</button></div>`
      : '';
    document.getElementById('sr-again')?.addEventListener('click', () => {
      if (!confirm('このシナリオの進み具合を消して、最初からやり直しますか？')) return;
      this.done = sc.steps.map(() => false);
      this.misses = 0;
      this.record();
      this.resetUi();
      this.render();
    });
    const cur = currentStep(this.done);
    $('sr-stepbar').innerHTML = finished
      ? '<span class="sr-num">✓</span><span><b>シナリオ完了！</b><span>タップして手順を見る</span></span>'
      : `<span class="sr-num">${cur + 1}</span><span><b>${esc(sc.steps[cur].text)}</b><span>手順${cur + 1}/${sc.steps.length}・タップしてヒントを見る</span></span>`;
  }

  /** 問題（作業台の上） */
  renderQuiz() {
    const box = $('sr-quiz');
    const i = currentStep(this.done);
    const st = !this.ack && i >= 0 ? this.sc.steps[i] : null;
    const why = this.wrong ? `<p class="sr-why" role="status">💡 ${esc(this.wrong.message)}</p>` : '';
    let html = '';
    if (this.ack) {
      html = `<div class="sr-card sr-quizcard sr-ok"><p class="sr-q-title">✅ 正解！</p><p>${esc(this.ack.message)}</p>
        <button type="button" class="sr-btn sr-btn-primary" id="sr-next">${this.done.every(Boolean) ? 'シナリオ完了！' : '次へ'}</button></div>`;
    } else if (st && st.kind === 'quiz') {
      const order = this.orderOf(i, st.choices.length);
      html = `<div class="sr-card sr-quizcard"><p class="sr-q-title">📝 問題（手順${i + 1}）</p><p class="sr-q">${esc(st.question)}</p>
        <div class="sr-choices">${order.map((k) => `<button type="button" class="sr-btn sr-choice ${this.wrong?.choice === k ? 'sr-wrong' : ''}" data-choice="${k}">${esc(st.choices[k].text)}</button>`).join('')}</div>${why}</div>`;
    } else if (st && st.kind === 'sort') {
      html = `<div class="sr-card sr-quizcard"><p class="sr-q-title">🃏 仕分け（手順${i + 1}）</p><p class="sr-q">${esc(st.question)}</p>
        <p class="sr-q-sub">カードをタップして選び、入れたい箱の「⬇ ここに入れる」をタップします。入れたカードをタップすると、取り出せます。</p>${why}</div>`;
    }
    box.innerHTML = html;
    box.querySelectorAll<HTMLButtonElement>('.sr-choice').forEach((b) => b.addEventListener('click', () => this.answerChoice(Number(b.dataset.choice))));
    document.getElementById('sr-next')?.addEventListener('click', () => {
      this.ack = null;
      this.wrong = null;
      this.resetBoard();
      this.render();
    });
  }

  renderStage() {
    const stage = $('sr-stage');
    const i = this.stepIndex;
    const st = i >= 0 ? this.sc.steps[i] : null;
    if (st && st.kind === 'sort') {
      stage.innerHTML = this.ack ? this.boardHtml(st, solvedFrom(st, this.placement), true) : this.boardHtml(st, this.placement, false);
    } else {
      // 問題のあいだは、すぐ前の仕分けの結果を見ながら考えられるようにする
      const prev = this.lastSort(i < 0 ? this.sc.steps.length : i);
      stage.innerHTML = prev ? `<p class="sr-sec">📋 前の仕分け「${esc(prev.text)}」</p>${this.boardHtml(prev, solvedPlacement(prev), true)}` : '';
    }
    stage.querySelectorAll<HTMLButtonElement>('[data-card]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.card!;
      if (b.dataset.placed) this.unplace(id);
      else this.pick(id);
    }));
    stage.querySelectorAll<HTMLButtonElement>('[data-bin]').forEach((b) => b.addEventListener('click', () => this.put(b.dataset.bin!)));
    document.getElementById('sr-check')?.addEventListener('click', () => this.checkBoard());
    document.getElementById('sr-reset')?.addEventListener('click', () => {
      this.resetBoard();
      this.wrong = null;
      this.render();
    });
  }

  /** 手順 before より前で、いちばん近い仕分けの手順 */
  private lastSort(before: number): SortStep | null {
    for (let k = before - 1; k >= 0; k--) {
      const s = this.sc.steps[k];
      if (s.kind === 'sort' && this.done[k]) return s;
    }
    return null;
  }

  /** カード置き場と箱。solved のときは見るだけ（ひとことを出す） */
  private boardHtml(st: SortStep, placement: Placement, solved: boolean): string {
    const idx = this.sc.steps.indexOf(st);
    const order = this.orderOf(idx, st.cards.length).map((k) => st.cards[k]);
    const inBin = (binId: string) => order.filter((c) => placement[c.id] === binId);
    const loose = order.filter((c) => !st.bins.some((b) => b.id === placement[c.id]));
    const card = (c: SortStep['cards'][number], placed: boolean) => {
      const bad = !solved && this.marked.has(c.id);
      const sel = !solved && this.selected === c.id;
      const note = solved && c.note ? `<span class="sr-note">💬 ${esc(c.note)}</span>` : '';
      const miss = bad ? `<span class="sr-miss">${esc(c.miss)}</span>` : '';
      const label = `${placed ? '入れたカード' : 'カード'}「${c.label}」${bad ? '（ちがう箱）' : ''}${sel ? '（選んでいる）' : ''}`;
      const inner = `<span class="sr-c-icon" aria-hidden="true">${c.icon}</span><span class="sr-c-label">${esc(c.label)}</span>${bad ? '<span class="sr-c-mark" aria-hidden="true">❌</span>' : ''}${solved && c.ok.length > 1 ? '<span class="sr-c-mark" title="どちらの箱でも正解">🔀</span>' : ''}`;
      return solved
        ? `<li class="sr-c sr-c-solved ${c.note ? 'sr-c-wide' : ''}"><span class="sr-c-face">${inner}</span>${note}</li>`
        : `<li class="sr-c ${bad ? 'sr-c-bad' : ''} ${sel ? 'sr-c-sel' : ''}"><button type="button" class="sr-c-face" data-card="${c.id}" ${placed ? 'data-placed="1"' : ''} aria-pressed="${sel}" aria-label="${esc(label)}">${inner}</button>${miss}</li>`;
    };
    const tray = solved ? '' : `<div class="sr-card sr-tray">
        <p class="sr-sec">🃏 まだ入れていないカード <small>${loose.length}枚</small></p>
        ${loose.length ? `<ul class="sr-cards">${loose.map((c) => card(c, false)).join('')}</ul>` : '<p class="sr-empty">全部のカードを箱に入れました。「✅ 答え合わせ」を押しましょう。</p>'}
      </div>`;
    const binHtml = (b: SortStep['bins'][number]) => {
      const cards = inBin(b.id);
      return `<section class="sr-card sr-bin ${!solved && this.selected ? 'sr-bin-ready' : ''}" aria-label="${esc(b.label)}の箱">
          <p class="sr-bin-t"><span aria-hidden="true">${b.icon}</span> ${esc(b.label)} <small>${cards.length}</small></p>
          ${b.desc ? `<p class="sr-bin-d">${esc(b.desc)}</p>` : ''}
          ${!solved ? `<button type="button" class="sr-btn sr-put ${this.selected ? 'sr-btn-primary' : ''}" data-bin="${b.id}" ${this.selected ? '' : 'disabled'}>⬇ ここに入れる</button>` : ''}
          ${cards.length ? `<ul class="sr-cards">${cards.map((c) => card(c, true)).join('')}</ul>` : '<p class="sr-empty">まだ入っていません</p>'}
        </section>`;
    };
    const bins = st.grid ? gridHtml(st, binHtml) : `<div class="sr-bins sr-bins-${st.bins.length}">${st.bins.map(binHtml).join('')}</div>`;
    const placedCount = st.cards.length - loose.length;
    const actions = solved ? '' : `<div class="sr-actions">
        <button type="button" class="sr-btn sr-btn-primary" id="sr-check" ${loose.length ? 'disabled' : ''}>✅ 答え合わせ</button>
        <button type="button" class="sr-btn sr-btn-sm" id="sr-reset" ${placedCount ? '' : 'disabled'}>↺ 全部もどす</button>
      </div>`;
    return tray + bins + actions;
  }
}

/** 箱を表（行×列）に並べる。左上の角はあけ、列の見出しを上に、行の見出しを左（たて書き）に出す */
function gridHtml(st: SortStep, binHtml: (b: SortStep['bins'][number]) => string): string {
  const g = st.grid!;
  const cols = g.cols.length;
  const head = `<div class="sr-grid-corner" aria-hidden="true"></div>${g.cols.map((c) => `<div class="sr-grid-col">${esc(c)}</div>`).join('')}`;
  const rows = g.rows.map((r, ri) => `<div class="sr-grid-row"><span>${esc(r)}</span></div>${st.bins.slice(ri * cols, ri * cols + cols).map(binHtml).join('')}`).join('');
  return `<div class="sr-grid" style="--sr-cols: ${cols}">${head}${rows}</div>`;
}

/** 正解したときの置き場所（生徒が置いたとおり。境目のカードは選んだ箱のまま） */
function solvedFrom(st: SortStep, placement: Placement): Placement {
  const base = solvedPlacement(st);
  for (const c of st.cards) if (c.ok.includes(placement[c.id])) base[c.id] = placement[c.id];
  return base;
}
