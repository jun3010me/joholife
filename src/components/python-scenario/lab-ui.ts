// Pythonシナリオレッスンの画面。CodeMirror 5・Pyodide は既存のプログラミングレッスンと同じCDN・同じ版を使う。
import { TRACER_PY, explainError, type PyValue, type RunResult } from '../../utils/python-scenario/tracer.ts';
import { UNITS, UNIT_BY_ID, initialDoc, judge, type Step, type Unit } from '../../utils/python-scenario/scenarios.ts';
import { buildSaveData } from '../../utils/python-scenario/submission.ts';
import { submitPathFor } from '../../utils/python-scenario/tasks.ts';
import { readUnitStates, upgradeOldPython, writeUnitState, type UnitState } from '../../utils/python-scenario/progress.ts';
import { browserStorage } from '../../utils/joholife-storage/keys.ts';
import { readProgress as readScenarioProgress } from '../../utils/joholife-storage/progress.ts';
import { readScenarioParams, withScenario } from '../../utils/joholife-storage/scenario-url.ts';
import { mountKirokuMenu } from '../quiz/kiroku-menu.ts';
import { quizBackHtml } from '../quiz/quiz-back.ts';

declare global {
  interface Window { CodeMirror: any; loadPyodide: any; downloadFileShared?: (blob: Blob, fileName: string) => Promise<void> }
}

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.24.1/full/';
const CM = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.2/';

type Progress = Record<string, UnitState>;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

// 進み具合は、共通ルール §4 の記録（joholife:python-scenario:v1:progress）に単元ごとにしまう（utils/python-scenario/progress.ts）
const store = browserStorage();

const TYPE_LABEL: Record<string, string> = {
  int: '数値（整数）', float: '数値（小数）', str: '文字列', bool: '真偽', list: 'リスト', tuple: 'タプル', NoneType: 'なし', function: '関数',
};

export function mountPythonScenario() {
  // それまでの場所（pythonScenarioProgress:v1）の記録を写してから読む
  upgradeOldPython(store);
  const progress: Progress = readUnitStates(store);
  /** 学習記録を読み込んだあと、開き直すまで保存を止める（読み込んだ記録を上書きしないように） */
  let savePaused = false;
  /** いまの単元をしまう。まだ何もしていない単元は記録しない（開いただけで「取り組んだ」にならないように） */
  const saveUnit = () => {
    if (savePaused) return;
    const st = state();
    if (!st.done.length && !Object.values(st.typed).some((t) => t.trim()) && !(unit.id in readScenarioProgress(store, 'python-scenario'))) return;
    writeUnitState(store, unit.id, st);
  };
  // 共通ルール §2：?scenario=単元ID（今までの ?unit= も読む）。何もつけないときは、最後に取り組んだ単元（なければ最初の単元）
  const params = readScenarioParams(location.search, 'unit');
  const lastTouched = () => {
    const p = readScenarioProgress(store, 'python-scenario');
    const ids = Object.keys(p).filter((id) => UNIT_BY_ID[id]).sort((a, b) => String(p[b].updatedAt ?? '').localeCompare(String(p[a].updatedAt ?? '')));
    return ids[0] ? UNIT_BY_ID[ids[0]] : undefined;
  };
  let unit: Unit = UNIT_BY_ID[params.scenario ?? ''] ?? lastTouched() ?? UNITS[0];
  let stepIndex = 0;
  let cm: any = null;
  let fixedTop: any = null;
  let fixedBottom: any = null;
  let pyodide: any = null;
  let last: RunResult | null = null;
  let viewAt = -1; // 1行ずつ見ているときの位置（-1＝最後まで実行したあと）
  let hintsOpen = 0;
  let marked: any = null;
  let loading = false;

  const unitSel = $<HTMLSelectElement>('ps-unit');
  const runBtn = $<HTMLButtonElement>('ps-run');
  const out = $('ps-output');
  const boxes = $('ps-boxes');
  const msg = $('ps-message');

  // ---- 単元と手順 ----
  unitSel.innerHTML = UNITS.map((u, i) => `<option value="${u.id}">${i + 1}. ${u.icon} ${esc(u.title)}</option>`).join('');
  unitSel.addEventListener('change', () => openUnit(UNIT_BY_ID[unitSel.value]));

  const state = () => (progress[unit.id] ??= { done: [], typed: {} });
  const isDone = (s: Step) => state().done.includes(s.id);
  /** 前に打った行。まだ何も打っていなければ、最初から入れておく字下げなど */
  const savedOrStart = (s: Step) => (state().typed[s.id]?.trim() ? state().typed[s.id] : s.start ?? '');

  function openUnit(u: Unit) {
    unit = u;
    unitSel.value = u.id;
    try { history.replaceState(null, '', withScenario(location.href, u.id, 'unit')); } catch { /* 変えられなくても困らない */ }
    const at = u.steps.findIndex((s) => s.id === state().at);
    const firstOpen = u.steps.findIndex((s) => !isDone(s));
    openStep(at >= 0 ? at : firstOpen >= 0 ? firstOpen : 0);
  }

  function renderSide() {
    $('ps-desc').textContent = `${unit.lead} ${unit.toSort}`;
    $('ps-steps').innerHTML = unit.steps.map((s, i) => {
      const cls = i === stepIndex ? 'ps-now' : isDone(s) ? 'ps-done' : '';
      return `<li class="${cls}"><button type="button" data-i="${i}"><span class="ps-num">${isDone(s) ? '✓' : i + 1}</span><span>${esc(s.title)}</span></button></li>`;
    }).join('');
    const n = unit.steps.filter(isDone).length;
    $('ps-count').textContent = `${n} / ${unit.steps.length} 完了`;
    const s = unit.steps[stepIndex];
    $<HTMLAnchorElement>('ps-submit-link').href = submitPathFor(unit.id);
    $('ps-stepbar').innerHTML = `<span class="ps-num">${stepIndex + 1}</span><span><b>${esc(s.title)}</b><span>${n} / ${unit.steps.length} 完了（タップで手順一覧）</span></span>`;
  }
  $('ps-steps').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-i]') as HTMLElement | null;
    if (b) { openStep(Number(b.dataset.i)); $('ps-side').classList.remove('ps-open'); }
  });
  $('ps-stepbar').addEventListener('click', () => {
    const open = $('ps-side').classList.toggle('ps-open');
    $('ps-stepbar').setAttribute('aria-expanded', String(open));
  });

  function openStep(i: number) {
    stepIndex = i;
    const s = unit.steps[i];
    state().at = s.id;
    saveUnit();
    hintsOpen = 0;
    last = null;
    viewAt = -1;
    $('ps-task-title').textContent = `${i + 1}. ${s.title}`;
    $('ps-task').textContent = s.task;
    renderHints();
    setMessage(isDone(s) ? 'done-again' : null);
    out.innerHTML = '<div class="ps-out-empty">「▶ 実行」を押すと、ここに結果が出ます</div>';
    renderBoxes();
    renderTrace();
    renderSide();
    loadDoc(savedOrStart(s));
    showTaskOnWide();
  }

  // ---- ヒント ----
  function renderHints() {
    const s = unit.steps[stepIndex];
    const shown = s.hints.slice(0, hintsOpen).map((h, k) => h.code
      ? `<div class="ps-hint"><span class="ps-hint-label">ヒント${k + 1}：この行を打とう</span><pre class="ps-noselect">${esc(h.text)}</pre></div>`
      : `<div class="ps-hint"><span class="ps-hint-label">ヒント${k + 1}</span>${esc(h.text)}</div>`).join('');
    $('ps-hints').innerHTML = shown;
    const btn = $<HTMLButtonElement>('ps-hint-btn');
    btn.hidden = hintsOpen >= s.hints.length;
    btn.textContent = hintsOpen === 0 ? '💡 ヒントを見る' : '💡 次のヒント';
  }
  $('ps-hint-btn').addEventListener('click', () => { hintsOpen++; renderHints(); });

  // ---- エディタ ----
  function loadDoc(typed: string) {
    if (!cm) return;
    const s = unit.steps[stepIndex];
    const { doc, typedLine, typedLines } = initialDoc(s, typed);
    loading = true;
    marked = null;
    cm.setValue(doc);
    cm.clearHistory();
    const lastLine = cm.lastLine();
    fixedTop = typedLine > 0
      ? cm.markText({ line: 0, ch: 0 }, { line: typedLine, ch: 0 }, { readOnly: true, inclusiveLeft: true, inclusiveRight: false })
      : null;
    const endTyped = typedLine + typedLines - 1;
    fixedBottom = endTyped < lastLine
      ? cm.markText({ line: endTyped, ch: cm.getLine(endTyped).length }, { line: lastLine, ch: cm.getLine(lastLine).length }, { readOnly: true, inclusiveLeft: false, inclusiveRight: true })
      : null;
    paintTypedLines();
    loading = false;
    cm.setCursor({ line: endTyped, ch: cm.getLine(endTyped).length });
    // PC では、カーソルを置くときにページをスクロールさせない（cm.focus() だとエディタが画面に入るまで下へスクロールし、
    // 上の「やること」が見えなくなるため）。スマホは今までどおり、エディタが見える位置までスクロールする
    if (isWide()) cm.getInputField().focus({ preventScroll: true });
    else cm.focus();
  }

  /** 3列・2列で表示している、PCくらいの広さの画面か（CSSの 860px の切り替えと合わせる） */
  function isWide() {
    return window.matchMedia('(min-width: 861px)').matches;
  }

  /** PC で手順を切り替えたとき、「やること」が画面の上に隠れていたら、見える位置まで戻す */
  function showTaskOnWide() {
    if (!isWide()) return;
    const card = document.querySelector('.ps-task-card') as HTMLElement | null;
    if (!card) return;
    const top = card.getBoundingClientRect().top;
    if (top < 90) window.scrollTo({ top: Math.max(0, window.scrollY + top - 100), behavior: 'smooth' });
  }

  /** 生徒が打つ行（固定の行のあいだ）に青い帯をつける。Enter で行が増えても帯がのびるよう、変更のたびに塗り直す */
  function paintTypedLines() {
    if (!cm) return;
    const top = fixedTop?.find();
    const bottom = fixedBottom?.find();
    const from = top ? top.to.line : 0;
    const to = bottom ? bottom.from.line : cm.lastLine();
    for (let l = 0; l <= cm.lastLine(); l++) {
      if (l >= from && l <= to) cm.addLineClass(l, 'background', 'ps-typed-line');
      else cm.removeLineClass(l, 'background', 'ps-typed-line');
    }
  }

  /** 生徒が打った行（固定の行を除く） */
  function typedText(): string {
    const top = fixedTop?.find();
    const bottom = fixedBottom?.find();
    const from = top ? top.to : { line: 0, ch: 0 };
    const to = bottom ? bottom.from : { line: cm.lastLine(), ch: cm.getLine(cm.lastLine()).length };
    return cm.getRange(from, to).replace(/^\n+|\n+$/g, '');
  }

  async function initEditor() {
    await loadScript(`${CM}codemirror.min.js`);
    await loadScript(`${CM}mode/python/python.min.js`);
    await loadScript(`${CM}addon/edit/closebrackets.min.js`);
    cm = window.CodeMirror($('ps-editor'), {
      value: '', mode: 'python', theme: 'material-darker', lineNumbers: true, indentUnit: 4,
      autoCloseBrackets: true, lineWrapping: true, viewportMargin: Infinity, inputStyle: 'contenteditable',
      extraKeys: {
        'Ctrl-Enter': () => run(),
        'Cmd-Enter': () => run(),
        // Tab：次の字下げの位置（空白4つの倍数）まで空白を入れる。選んでいるときは、選んだ行をまとめて1段字下げ
        Tab: (c: any) => {
          if (c.somethingSelected()) { c.indentSelection('add'); return; }
          const ch = c.getCursor().ch;
          c.replaceSelection(' '.repeat(4 - (ch % 4)), 'end', '+input');
        },
        // Shift+Tab：今の行（選んだ行）の字下げを1段戻す
        'Shift-Tab': (c: any) => c.indentSelection('subtract'),
        // 行頭の空白の中では、字下げ1段（空白4つ）ずつ消す。1つずつ消えて字下げがずれるのを防ぐ
        Backspace: (c: any) => {
          if (c.somethingSelected()) return window.CodeMirror.Pass;
          const cur = c.getCursor();
          const head = c.getLine(cur.line).slice(0, cur.ch);
          if (cur.ch === 0 || /[^ ]/.test(head)) return window.CodeMirror.Pass;
          const to = (Math.ceil(cur.ch / 4) - 1) * 4;
          c.replaceRange('', { line: cur.line, ch: to }, cur, '+delete');
        },
      },
    });
    // 自分で打つ練習なので、貼り付け・ドロップはしない
    cm.on('beforeChange', (_c: any, ch: any) => {
      if (ch.origin === 'paste' || ch.origin === 'drop') { ch.cancel(); toast('貼り付けは使えません。自分で打ってみよう'); }
    });
    cm.on('change', () => {
      if (!cm || loading) return;
      paintTypedLines();
      state().typed[unit.steps[stepIndex].id] = typedText();
      saveUnit();
      if (marked !== null) { cm.removeLineClass(marked, 'background', 'ps-run-line'); marked = null; }
    });
    // 行の頭の空白に、字下げ1段（空白4つ）ごとの縦線を出す
    cm.addOverlay({
      token: (stream: any) => {
        if (/^ *$/.test(stream.string.slice(0, stream.pos)) && stream.peek() === ' ') {
          let n = 0;
          while (n < 4 && stream.peek() === ' ') { stream.next(); n++; }
          return n === 4 ? 'ps-indent' : null;
        }
        stream.skipToEnd();
        return null;
      },
    });
    // カーソルのある行の字下げを表示する
    const showIndent = () => {
      const line = cm.getLine(cm.getCursor().line) ?? '';
      const sp = (/^ */.exec(line) ?? [''])[0].length;
      $('ps-indent').textContent = sp === 0 ? 'この行の字下げ：なし' : `この行の字下げ：空白${sp}つ${sp % 4 === 0 ? `（${sp / 4}段）` : '（4の倍数になっていません）'}`;
      $('ps-indent').classList.toggle('ps-indent-bad', sp % 4 !== 0);
    };
    cm.on('cursorActivity', showIndent);
    cm.on('change', showIndent);
    const wrap = cm.getWrapperElement();
    wrap.addEventListener('contextmenu', (e: Event) => e.preventDefault());
    wrap.addEventListener('drop', (e: Event) => e.preventDefault(), true);
    loadDoc(savedOrStart(unit.steps[stepIndex]));
  }

  $('ps-reset').addEventListener('click', () => {
    if (!cm) return;
    state().typed[unit.steps[stepIndex].id] = '';
    saveUnit();
    loadDoc(unit.steps[stepIndex].start ?? '');
  });
  $('ps-size').addEventListener('click', () => {
    const page = document.querySelector('.ps-page') as HTMLElement;
    page.classList.toggle('ps-big');
    cm?.refresh();
  });

  // ---- Python ----
  async function initPython() {
    try {
      await loadScript(`${PYODIDE}pyodide.js`);
      pyodide = await window.loadPyodide({ indexURL: PYODIDE });
      pyodide.runPython(TRACER_PY);
      pyodide.runPython(`
import builtins
from js import prompt as _ps_prompt
def _ps_input(p=''):
    r = _ps_prompt(str(p) or '入力してください')
    return '' if r is None else str(r)
builtins.input = _ps_input
`);
      runBtn.disabled = false;
      runBtn.textContent = '▶ 実行';
    } catch (e) {
      runBtn.textContent = 'Pythonを読み込めませんでした';
      out.innerHTML = `<div class="ps-out-err">Pythonの準備に失敗しました。ページを読み込み直してください。（${esc(String(e))}）</div>`;
    }
  }

  function run() {
    if (!pyodide || !cm) return;
    const code = cm.getValue();
    let r: RunResult;
    try {
      r = JSON.parse(pyodide.globals.get('_ps_run')(code, null));
    } catch (e) {
      r = { ok: false, error: { kind: 'Error', message: String(e), line: null }, output: '', vars: {}, steps: [] };
    }
    // データを変えてもう一度動かす（判定用。画面には出さない）
    const rerun = (c: string, inputs: string[]): RunResult => JSON.parse(pyodide.globals.get('_ps_run')(c, inputs.length ? inputs : null));
    const prev = last;
    last = r;
    viewAt = -1;
    const s = unit.steps[stepIndex];
    const typed = typedText();
    const j = judge(s, r, typed, rerun);
    if (j.ok && !isDone(s)) { state().done.push(s.id); saveUnit(); }
    renderOutput();
    renderBoxes(prev);
    renderTrace();
    renderSide();
    if (!r.ok && r.error) setMessage('error', explainError(r.error));
    else if (j.ok) setMessage('ok');
    else setMessage('advice', j.advice ?? '');
  }
  runBtn.addEventListener('click', run);

  // ---- 結果・メッセージ ----
  function renderOutput() {
    if (!last) return;
    const upto = viewAt >= 0 ? last.steps[viewAt].out : last.output.length;
    // 出力の文字と、input() で入力したもの（色を変えて「入力したもの」と添える）を、起きた順に並べる
    const inputs = (last.inputs ?? []).filter((x) => x.at <= upto);
    const textLines = (t: string) => t.replace(/\n$/, '').split('\n').map((l) => `<div>${esc(l) || '&nbsp;'}</div>`).join('');
    let html = '';
    let pos = 0;
    for (const x of inputs) {
      if (x.at > pos) html += textLines(last.output.slice(pos, x.at));
      html += `<div class="ps-out-input">⌨️ ${esc(x.text) || '（空のまま）'} <small>（入力したもの）</small></div>`;
      pos = x.at;
    }
    if (upto > pos) html += textLines(last.output.slice(pos, upto));
    out.innerHTML = (html || '<div class="ps-out-empty">（何も表示されていません）</div>')
      + (last.error && viewAt < 0 ? `<div class="ps-out-err">${esc(last.error.kind)}: ${esc(last.error.message)}</div>` : '');
  }

  function setMessage(kind: 'ok' | 'advice' | 'error' | 'done-again' | null, text = '') {
    const s = unit.steps[stepIndex];
    msg.className = 'ps-message';
    msg.hidden = !kind;
    if (!kind) { msg.innerHTML = ''; return; }
    if (kind === 'ok' || kind === 'done-again') {
      const next = stepIndex + 1 < unit.steps.length;
      const nextUnit = UNITS[UNITS.indexOf(unit) + 1];
      const allDone = unit.steps.every(isDone);
      msg.classList.add('ps-ok');
      msg.innerHTML = `<b>${kind === 'ok' ? '✅ できた！' : '✅ この手順はクリア済みです'}</b><p>${esc(s.done)}</p>`
        + (next ? '<button type="button" class="ps-btn ps-btn-primary" data-go="next">次の手順へ →</button>'
          : allDone ? `<p class="ps-clear">🎉 「${esc(unit.title)}」の単元をクリアしました！</p>`
            + `<p>修了証がほしいときは、<a href="${submitPathFor(unit.id)}">提出ページ</a>で「この端末の記録で判定」を押してください（ほかの端末で出すときは「💾 修了証用に保存」で保存したファイルを出します）。</p>`
            + quizBackHtml(params.fromQuiz, 'python-scenario', unit.id)
            + '<button type="button" class="ps-btn" data-go="save">💾 修了証用に保存</button>'
            + (nextUnit ? `<button type="button" class="ps-btn ps-btn-primary" data-go="unit">次の単元「${esc(nextUnit.title)}」へ →</button>` : '')
          : '<p>まだ終わっていない手順があります。左の一覧から選んでください。</p>');
    } else if (kind === 'error') {
      msg.classList.add('ps-err');
      msg.innerHTML = `<b>⚠️ エラー</b><p>${esc(text)}</p>`;
    } else {
      msg.classList.add('ps-advice');
      msg.innerHTML = `<b>🤔 もう少し</b><p>${esc(text)}</p>`;
    }
  }
  msg.addEventListener('click', (e) => {
    const go = ((e.target as HTMLElement).closest('[data-go]') as HTMLElement | null)?.dataset.go;
    if (go === 'next') openStep(stepIndex + 1);
    if (go === 'unit') openUnit(UNITS[UNITS.indexOf(unit) + 1]);
    if (go === 'save') saveForCertificate();
  });

  // ---- 修了証用に保存 ----
  async function saveForCertificate() {
    const left = unit.steps.filter((s) => !isDone(s)).length;
    if (left && !confirm(`「${unit.title}」には、まだクリアしていない手順が${left}つあります。\nこのまま保存しても、修了証は出ません。保存しますか？`)) return;
    const d = new Date(), pad = (n: number) => String(n).padStart(2, '0');
    const no = UNITS.indexOf(unit) + 1;
    const name = `Pythonレッスン${no}_${unit.id}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.json`;
    const data = buildSaveData(unit, state().done, state().typed, d);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    if (window.downloadFileShared) await window.downloadFileShared(blob, name);
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    toast(`${name} を保存しました`);
  }
  $('ps-save').addEventListener('click', saveForCertificate);

  // ---- 変数の箱 ----
  function valueHtml(v: PyValue, old?: PyValue): string {
    if (v.items) {
      // 前と比べて中身が変わったマスだけ黄色にする（リストの中の入れ替えが見えるように）
      const cellChanged = (k: number) => !!old?.items && old.items[k]?.repr !== v.items![k].repr;
      return `<div class="ps-list">${v.items.map((it, k) => `<div class="ps-cell${cellChanged(k) ? ' ps-cell-changed' : ''}"><span>${esc(it.repr)}</span><small>${k}</small></div>`).join('') || '<span class="ps-sub">（空っぽ）</span>'}</div>`;
    }
    return `<div class="ps-val">${esc(v.repr)}</div>`;
  }

  function renderBoxes(prevRun: RunResult | null = null) {
    if (!last) {
      boxes.innerHTML = '<p class="ps-sub">実行すると、ここに変数の箱が並びます。</p>';
      return;
    }
    const vars = viewAt >= 0 ? last.steps[viewAt].vars : last.vars;
    const before = viewAt > 0 ? last.steps[viewAt - 1].vars : viewAt === 0 ? {} : prevRun?.ok ? prevRun.vars : {};
    const names = Object.keys(vars);
    if (!names.length) {
      boxes.innerHTML = '<p class="ps-sub">変数（箱）はまだありません。</p>';
      return;
    }
    boxes.innerHTML = names.map((n) => {
      const v = vars[n];
      const old = before?.[n];
      const changed = before !== null && (!old || old.repr !== v.repr || old.type !== v.type);
      const was = changed && old ? `<div class="ps-was">前：${esc(old.repr)}</div>` : changed && !old ? '<div class="ps-was">新しくできた</div>' : '';
      return `<div class="ps-box${changed ? ' ps-changed' : ''}"><div class="ps-box-head"><b>${esc(n)}</b><span class="ps-type ps-t-${esc(v.type)}">${esc(TYPE_LABEL[v.type] ?? v.type)}</span></div>${valueHtml(v, old)}${was}</div>`;
    }).join('');
  }

  // ---- 1行ずつ見る ----
  function renderTrace() {
    const bar = $('ps-trace');
    if (!last || !last.steps.length) { bar.hidden = true; highlight(null); return; }
    bar.hidden = false;
    const n = last.steps.length;
    const label = viewAt < 0 ? `最後まで実行したあと（${n}行ぶん実行）` : `${last.steps[viewAt].line}行目を実行したあと（${viewAt + 1} / ${n}）`;
    $('ps-trace-label').textContent = label;
    $<HTMLButtonElement>('ps-prev').disabled = viewAt === 0;
    $<HTMLButtonElement>('ps-next').disabled = viewAt < 0;
    highlight(viewAt >= 0 ? last.steps[viewAt].line - 1 : null);
  }
  function highlight(line: number | null) {
    if (!cm) return;
    if (marked !== null) cm.removeLineClass(marked, 'background', 'ps-run-line');
    marked = line;
    if (line !== null) { cm.addLineClass(line, 'background', 'ps-run-line'); cm.scrollIntoView({ line, ch: 0 }, 40); }
  }
  function moveTrace(to: number) {
    if (!last) return;
    viewAt = to >= last.steps.length ? -1 : Math.max(0, to);
    renderTrace();
    renderBoxes();
    renderOutput();
  }
  $('ps-prev').addEventListener('click', () => moveTrace(viewAt < 0 ? last!.steps.length - 1 : viewAt - 1));
  $('ps-next').addEventListener('click', () => moveTrace(viewAt + 1));
  $('ps-first').addEventListener('click', () => moveTrace(0));

  // ---- そのほか ----
  let toastTimer = 0;
  function toast(text: string) {
    const t = $('ps-toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { t.hidden = true; }, 2500);
  }
  document.querySelectorAll('.ps-noselect-area').forEach((el) => el.addEventListener('copy', (e) => e.preventDefault()));

  // 学習記録の書き出し・読み込み（共通ルール §5）。読み込んだら、保存を止めて開き直す
  const kirokuBtn = document.getElementById('ps-kiroku');
  if (kirokuBtn) mountKirokuMenu(kirokuBtn, { onImported: () => { savePaused = true; location.reload(); } });

  openUnit(unit);
  initEditor().then(() => openStep(stepIndex));
  initPython();
}
