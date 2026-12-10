// データ分析：画面の操作。計算・判定・保存の決まりはすべて utils/data-analysis 側にある。
// 調べ方は2種類：1つの項目（ヒストグラム・箱ひげ図。グループ別の箱ひげ図も）と、2つの項目（散布図・相関係数）。
import { applyFilter, filterOptions, findVariable, groupColumns, pairColumns, readDataset, type Dataset, type RowFilter, type Variable } from '../../utils/data-analysis/csv.ts';
import {
  binWidthOptions, compareMeanMedian, describe as describeStats, formatP, histogram, judgeCorrelation, modalBins, niceTicks, stars,
  QUARTILE_METHODS, type Bin, type CenterComparison, type QuartileMethod,
} from '../../utils/data-analysis/stats.ts';
import { BLANK, SAMPLES, SCENARIO_LIST, canFinishSentence, describeTemplate, groupTemplate, sentenceTemplate, type Kind, type LessonPart, type QuizQuestion, type Sample } from '../../utils/data-analysis/scenarios.ts';
import { AnalysisSession, BUILD_LABEL, type BuildPart, type GroupStat, type Prediction } from '../../utils/data-analysis/session.ts';
import { Autosave, FREE_KEYS, getStorage, upgradeOldAutosave } from '../../utils/data-analysis/autosave.ts';
import { browserStorage } from '../../utils/joholife-storage/keys.ts';
import { readScenarioParams, withScenario } from '../../utils/joholife-storage/scenario-url.ts';
import { mountKirokuMenu } from '../quiz/kiroku-menu.ts';
import { quizBackHtml } from '../quiz/quiz-back.ts';
import { drawLesson, lessonTable } from './lesson-view.ts';
import { scalesTable } from './scale-view.ts';
import { groupValues, shuffleDiffs } from '../../utils/data-analysis/ttest-data.ts';
import { pairTexts, shuffleChi } from '../../utils/data-analysis/chi-data.ts';
import { chiKey, chiTableHtml } from './chi-view.ts';
import { LIMITS, METHODS, MAX_RESULTS, filterLabel, missing, resultNumbers, resultTitle, type ResearchField, type ResearchMethod, type ResearchResult } from '../../utils/data-analysis/research.ts';
import { COMMON } from '../../utils/joholife-storage/keys.ts';
import { drawReport } from './report-image.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
/** 数値の表示（整数は3桁区切り、小数は2桁まで） */
const num = (v: number) => (Number.isInteger(v) ? v.toLocaleString('ja-JP') : v.toLocaleString('ja-JP', { maximumFractionDigits: 2 }));
const FREE: Record<Kind, string> = FREE_KEYS;

const DOTS = (pts: number[][]) => '<g fill="currentColor">' + pts.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.8"/>`).join('') + '</g>';
const LINE = (d: string) => `<path d="${d}" stroke="currentColor" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" fill="none"/>`;
const PREDICTIONS: Record<Kind, { id: Prediction; label: string; icon: string }[]> = {
  correlation: [
    { id: 'pos', label: '正の相関がありそう', icon: LINE('M4 26 L40 4') },
    { id: 'neg', label: '負の相関がありそう', icon: LINE('M4 4 L40 26') },
    { id: 'none', label: '関係なさそう', icon: DOTS([[6, 8], [30, 6], [18, 22], [38, 20], [12, 16], [26, 14]]) },
  ],
  describe: [
    { id: 'mean', label: '平均値のほうが大きそう', icon: '' },
    { id: 'median', label: '中央値のほうが大きそう', icon: '' },
    { id: 'same', label: 'ほぼ同じくらい', icon: '' },
  ],
};
const CENTER_TEXT: Record<CenterComparison, string> = { mean: '平均値のほうが大きい', median: '中央値のほうが大きい', same: '平均値と中央値はほぼ同じ' };

/**
 * シナリオ完了時の案内。次のシナリオへ進むボタンは置かない（保存する前に進んでしまう生徒が多かったため）。
 * 保存してから、生徒が自分でシナリオを選び直す
 */
const nextHint = (nextTitle?: string, back = '') =>
  `<p class="da-note" style="margin:8px 0 0">💾 この記録は、この端末に自動で保存されています。この端末のまま、問題演習で提出できます（ほかの端末で提出するときは、下の「保存・読込」の「保存」でJSONファイルを作ろう）。` +
  (nextTitle ? `次は、「シナリオ」の一覧から「${esc(nextTitle)}」を選んで進もう。` : '') + '</p>' + back;

/** 共通のダウンロード処理（public/scripts/certificate-download.js をページで読み込む） */
const shared = () => window as unknown as { downloadFileShared?: (blob: Blob, fileName: string) => Promise<void> };

export function mountDataAnalysis(): void {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const sel = (id: string) => $<HTMLSelectElement>(id);
  const session = new AnalysisSession();
  // 共通ルール §3・§4：古い場所の記録を新しい場所へ写してから使う
  upgradeOldAutosave(browserStorage());
  const autosave = new Autosave(getStorage());
  const params = readScenarioParams(location.search);
  /** 学習記録を読み込んだあと、開き直すまで自動保存を止める（読み込んだ記録を上書きしないように） */
  let autosavePaused = false;
  const quizBack = () => quizBackHtml(params.fromQuiz, 'data-analysis', session.scenario?.id);
  const ui = {
    tapped: null as { type: 'point' | 'outlier' | 'bin' | 'card'; i: number } | null,
    buildMsg: { text: '', ok: true },
    quizMsg: {} as Record<string, string>,
    sentence: '',
    waitingFile: null as string | null,
    binWidth: 0,
    binFor: '' as string,
    /** 図と問題で学ぶシナリオで、画面に出している手順（全問正解しても、生徒が「次へ」を押すまでは今の手順を出したまま） */
    viewStep: 0,
    /** 手順一覧から、終わった手順を見直している */
    reviewing: false,
    /** ②立体の円グラフの傾き（0：真上から、1：いちばん傾ける） */
    tilt: 1,
    /** ⑫t検定：いまのページで引いたくじの差（キーは「C組×F組」）。保存はしない */
    draws: {} as Record<string, number[]>,
    /** 絞り込む前のデータ（絞り込みを変えるときに使う） */
    full: null as Dataset | null,
    /** ⑭：「この結果をレポートに入れる」の結果の一言 */
    rsMsg: '',
  };
  const sampleList = Object.values(SAMPLES);
  const sampleByFile = (name: string | null) => sampleList.find((x) => x.fileName === name);

  // ---- シナリオの選択肢 ----
  sel('da-scenario').innerHTML =
    SCENARIO_LIST.map((s) => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('') +
    `<option value="${FREE.describe}">自由に分析する：1つの項目</option><option value="${FREE.correlation}">自由に分析する：2つの項目</option>`;
  $('da-samples').innerHTML = sampleList.map((x) => `<button class="da-btn da-btn-primary" type="button" data-sample="${esc(x.id)}">${esc(x.title)}を読み込む</button>`).join('');
  sel('da-qm').innerHTML = (Object.entries(QUARTILE_METHODS) as [QuartileMethod, string][]).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  const toast = (msg: string) => { $('da-toast').textContent = msg; };
  const setSentence = (v: string) => { ui.sentence = v; ($('da-sentence') as HTMLTextAreaElement).value = v; };

  // ---- データの読み込み ----
  function useDataset(ds: Dataset, isSample: boolean) {
    ui.full = ds;
    if (ui.waitingFile && ds.fileName === ui.waitingFile) {
      session.attachDataset(applyFilter(ds, session.rowFilter));   // 読込の続き：項目・予想・絞り込みは保存したときのまま
      ui.waitingFile = null;
    } else {
      session.setDataset(ds);
      // 同じ都道府県が年度ごとにあるデータ（SSDSE-B）は、まずいちばん新しい年度に絞り込む
      const fo = filterOptions(ds);
      if (fo?.years.length) session.setFilter({ col: fo.yearCol, value: fo.years[0] }, applyFilter(ds, { col: fo.yearCol, value: fo.years[0] }));
      setSentence('');
      ui.viewStep = 0;
      ui.reviewing = false;
    }
    ui.tapped = null;
    fillMenus(ds);
    renderFilter();
    $('da-data-note').textContent =
      `${ds.fileName}（${ds.encoding}）を読み込みました：${ds.rows.length}行・${ds.variables.length}個の数値の列` +
      (ds.dropped ? `。「全国」の${ds.dropped}行は分析から除きました。` : '。');
    const credit = $('da-credit'), smp = isSample ? sampleByFile(ds.fileName) : undefined;
    credit.hidden = !smp;
    if (smp) credit.innerHTML = smp.creditUrl
      ? `${esc(smp.credit)}（<a href="${esc(smp.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(smp.creditUrl)}</a>）。単位や項目の定義は、同じページの「SSDSEの解説」を参照してください。`
      : `${esc(smp.credit)}。`;
    render();
  }

  async function loadSample(smp: Sample) {
    try {
      const res = await fetch(smp.path);
      if (!res.ok) throw new Error(String(res.status));
      useDataset(readDataset(await res.arrayBuffer(), smp.fileName, { unitOf: smp.unitOf }), true);
    } catch {
      $('da-data-note').textContent = 'サンプルデータを読み込めませんでした。通信の状態を確かめて、もう一度押してください。';
    }
  }

  $('da-samples').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-sample]');
    const smp = b && SAMPLES[b.dataset.sample ?? ''];
    if (smp) loadSample(smp);
  });
  $<HTMLInputElement>('da-file').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      const smp = sampleByFile(f.name);
      useDataset(readDataset(await f.arrayBuffer(), f.name, smp ? { unitOf: smp.unitOf } : {}), !!smp);
    } catch (err) {
      $('da-data-note').textContent = `このファイルは読み込めませんでした（${err instanceof Error ? err.message : 'CSV形式か確かめてください'}）。`;
    }
  });

  /** 絞り込みのメニュー（同じ都道府県が年度ごとにあるデータのときだけ出す） */
  function renderFilter() {
    const fo = ui.full ? filterOptions(ui.full) : null;
    $('da-filter-wrap').hidden = !fo;
    if (!fo) return;
    const cur = session.rowFilter ? `${session.rowFilter.col === fo.yearCol ? 'y' : 'l'}:${session.rowFilter.value}` : '';
    sel('da-filter').innerHTML = `<option value="">絞り込まない（${ui.full!.rows.length}行）</option>` +
      `<optgroup label="年度を1つ選ぶ（${fo.labels.length}の${esc(fo.labelCol)}を比べる）">${fo.years.map((y) => `<option value="y:${esc(y)}">${esc(y)}年度だけ</option>`).join('')}</optgroup>` +
      `<optgroup label="${esc(fo.labelCol)}を1つ選ぶ（年ごとの移り変わりを見る）">${fo.labels.map((l) => `<option value="l:${esc(l)}">${esc(l)}だけ</option>`).join('')}</optgroup>`;
    sel('da-filter').value = cur;
    $('da-filter-note').textContent = !session.rowFilter
      ? `このデータは、同じ${fo.labelCol}が年度ごとに何行もあります。年度か${fo.labelCol}で絞り込んでから調べよう。`
      : session.rowFilter.col === fo.yearCol
        ? `${session.rowFilter.value}年度の${session.dataset?.rows.length ?? 0}の${fo.labelCol}を比べます。`
        : `${session.rowFilter.value}の${session.dataset?.rows.length ?? 0}年分です。2つの項目の関係で横軸を「年度」にすると、移り変わりが見られます。`;
  }
  $('da-filter').addEventListener('change', () => {
    const full = ui.full, fo = full && filterOptions(full);
    if (!full || !fo) return;
    const v = sel('da-filter').value;
    const f: RowFilter | null = !v ? null : v.startsWith('y:') ? { col: fo.yearCol, value: v.slice(2) } : { col: fo.labelCol, value: v.slice(2) };
    session.setFilter(f, applyFilter(full, f));
    session.recordFree();
    ui.tapped = null;
    renderFilter();
    render();
  });

  function fillMenus(ds: Dataset) {
    const groups = new Map<string, string[]>();
    for (const v of ds.variables) groups.set(v.group, [...(groups.get(v.group) ?? []), v.name]);
    const html = '<option value="">選んでください</option>' +
      [...groups].map(([g, names]) => `<optgroup label="${esc(g)}">${names.map((n) => `<option>${esc(n)}</option>`).join('')}</optgroup>`).join('');
    for (const id of ['da-x', 'da-y']) { sel(id).innerHTML = html; sel(id).disabled = false; }
    const gcols = groupColumns(ds);
    sel('da-g').innerHTML = '<option value="">なし</option>' + gcols.map((t) => `<option>${esc(t.name)}</option>`).join('');
    sel('da-g').disabled = !gcols.length;
  }

  const onAxis = () => {
    session.setAxes(sel('da-x').value || null, session.kind === 'correlation' ? sel('da-y').value || null : null);
    session.recordFree();
    ui.tapped = null;
    render();
  };
  $('da-x').addEventListener('change', onAxis);
  $('da-y').addEventListener('change', onAxis);
  $('da-g').addEventListener('change', () => {
    session.setGroup(sel('da-g').value || null);
    session.recordFree();
    ui.tapped = null;
    render();
  });
  $('da-qm').addEventListener('change', () => {
    session.setQuartileMethod(sel('da-qm').value as QuartileMethod);
    ui.tapped = null;
    render();
  });
  $('da-sort').addEventListener('click', () => {
    session.sortPoints();
    ui.buildMsg = { text: '小さい順に並びました。次は、ちょうど真ん中の人を探そう。', ok: true };
    render();
  });
  $('da-quiz').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-q]');
    if (b) {
      const q = b.dataset.q!, ok = session.answerQuiz(q, Number(b.dataset.c));
      const def = currentQuestions().find((x) => x.id === q);
      ui.quizMsg[q] = ok ? '正解！' : `ちがうよ。${def?.choiceHints?.[Number(b.dataset.c)] ?? def?.hint ?? ''}`;
      render();
      // ②グラフを選んだら、描かれたグラフが見えるようにする（スマホでは図が画面の上に隠れているため）
      const l = session.lessonDef, view = l?.parts[shownPart()]?.view;
      if (view?.type === 'pick' && view.q === q && $('da-fig').getBoundingClientRect().top < 60) {
        $('da-fig').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    // ⑫t検定：くじで分け直す（n 回）。0 はやり直し
    const sh = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-shuffle]');
    if (sh) {
      const view = session.lessonDef?.parts[shownPart()]?.view;
      if (!view || !session.dataset) return;
      const n = Number(sh.dataset.shuffle);
      if (view.type === 'shuffle') {
        const key = `${view.a}×${view.b}`;
        const a = groupValues(session.dataset, view.col, view.group, view.a), b = groupValues(session.dataset, view.col, view.group, view.b);
        ui.draws[key] = n ? [...(ui.draws[key] ?? []), ...shuffleDiffs(a, b, n)] : [];
      } else if (view.type === 'chishuffle') {
        // ⑬カイ二乗検定：列の答えをくじで配り直して、カイ二乗値を記録する
        const key = chiKey(view), { a, b } = pairTexts(session.dataset, view.row, view.col);
        ui.draws[key] = n ? [...(ui.draws[key] ?? []), ...shuffleChi(a, b, view.rows, view.cols, n)] : [];
      } else return;
      render();
      return;
    }
    if ((e.target as HTMLElement).closest('[data-advance]')) {
      // 図と問題で学ぶシナリオ：正解を確かめてから次の手順へ（見直し中なら、今の手順へもどる）
      ui.viewStep = session.currentStep();
      ui.reviewing = false;
      ui.quizMsg = {};
      render();
      const toWrite = session.currentStep() >= (session.lessonDef?.steps.length ?? 0) - 1;
      const target = toWrite ? $('da-write-box') : $('da-fig').hidden ? $('da-quiz-box') : $('da-fig');
      target.scrollIntoView({ behavior: 'smooth', block: target.id === 'da-fig' ? 'center' : 'start' });
    }
  });
  // 立体の円グラフの傾き（図だけ描き直す。スライダーを動かしている途中で作り直さない）
  $('da-quiz').addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.tilt === undefined) return;
    ui.tilt = Number(t.value) / 100;
    draw();
  });
  $('da-bin').addEventListener('change', () => {
    ui.binWidth = Number(sel('da-bin').value);
    session.changeBin(ui.binWidth);
    ui.tapped = null;
    render();
  });

  // ---- シナリオ・予想・答え合わせ・一文 ----
  $('da-scenario').addEventListener('change', async (e) => {
    const v = (e.target as HTMLSelectElement).value;
    // 共通ルール §2：URLには、いまのシナリオを書いておく（自由に分析するときは何もつけない）
    try { history.replaceState(null, '', withScenario(location.href, v === FREE.describe || v === FREE.correlation ? null : v)); } catch { /* 変えられなくても困らない */ }
    // この端末に途中までの記録があれば、続きから表示する
    const saved = autosave.load(v);
    if (saved) {
      try {
        await restore(saved.session, '前回の続きから表示しています（この端末に自動で保存されていました）。', session.dataset, saved.draft);
        return;
      } catch { /* 読めなければ、最初から始める */ }
    }
    if (v === FREE.describe) session.start('free', 'describe');
    else if (v === FREE.correlation) session.start('free', 'correlation');
    else session.start('scenario', v);
    setSentence('');
    ui.buildMsg = { text: '', ok: true };
    ui.quizMsg = {};
    ui.viewStep = 0;
    ui.reviewing = false;
    // 組み立てる流れで、すでに同じデータを読み込んでいれば項目を合わせる
    const sd = session.scenarioDef;
    if (sd?.kind === 'describe' && sd.build && session.dataset && SAMPLES[sd.sample]?.fileName === session.dataName) session.setAxes(sd.x);
    session.recordFree();
    ui.tapped = null;
    render();
  });
  $('da-predict').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-p]');
    if (!b || b.disabled) return;
    session.predict(b.dataset.p as Prediction);
    render();
  });
  $('da-reveal').addEventListener('click', () => { session.reveal(); render(); });
  $('da-sentence').addEventListener('input', (e) => { ui.sentence = (e.target as HTMLTextAreaElement).value; renderPanels(); autoSaveSoon(); });
  $('da-template').addEventListener('click', () => {
    const l = session.lessonDef;
    if (l) { setSentence(l.template); renderPanels(); return; }
    if (!session.x) return;
    // 一文の前半は「除く前」の比較。除いた後にどう変わったかは、生徒が空欄に書く
    const top = session.topGroups(true);
    if (top) setSentence(groupTemplate(top.mean, top.median, session.decision));
    else if (session.kind === 'describe') {
      const d = session.describe();
      if (d) setSentence(describeTemplate(session.x, d.box.mean, d.box.median, session.found));
    } else {
      const c = session.correlation();
      if (c && session.y) setSentence(sentenceTemplate(session.x, session.y, c.r));
    }
    renderPanels();
  });
  $('da-finish').addEventListener('click', () => { if (session.finish(ui.sentence)) render(); });
  $('da-done').addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id !== 'da-extra') return;
    const sd = session.scenarioDef;
    const ex = sd && sd.kind !== 'research' ? sd.extra : undefined;
    if (!ex || !('x' in ex)) return;
    sel('da-x').value = ex.x;
    if ('y' in ex) sel('da-y').value = ex.y;
    onAxis();
    if (session.scenarioDef?.kind === 'describe' && session.scenarioDef.group) { session.setGroup(null); render(); }
    $('da-fig').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('da-r').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-decide],[data-restore]');
    if (!b) return;
    if (b.dataset.decide) session.decide(b.dataset.decide as 'exclude' | 'keep');
    else if (b.dataset.restore) session.setExcluded(b.dataset.restore, false);
    render();
  });
  // 手順一覧：終わった手順と、いま取り組んでいる手順をタップすると、その表示へ移動する
  $('da-steps').addEventListener('click', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('[data-goto]');
    if (li) goToStep(Number(li.dataset.goto));
  });
  $('da-steps').addEventListener('keydown', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('[data-goto]');
    if (li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); goToStep(Number(li.dataset.goto)); }
  });
  function goToStep(k: number) {
    const s = session.scenarioDef;
    if (!s) return;
    // スマホでは、開いていた手順一覧を閉じる
    $('da-side').classList.remove('da-open');
    $('da-stepbar').setAttribute('aria-expanded', 'false');
    const l = session.lessonDef, real = session.currentStep(), last = s.steps.length - 1, done = !!session.scenario?.completed;
    let target: HTMLElement | null = null;
    if (k === 0) target = document.querySelector<HTMLElement>('.da-controls');
    else if (s.kind === 'research') {
      const where = ['', 'da-rs-top', 'da-rs-methods', 'da-fig', 'da-rs-finding', 'da-rs-hit', 'da-rs-name'];
      target = $(where[k] ?? 'da-rs-bottom');
    } else if (l) {
      const latest = done ? last : real;
      ui.reviewing = k < latest;
      ui.viewStep = k;
      ui.quizMsg = {};
      render();
      target = k >= last ? $('da-write-box') : $('da-fig').hidden ? $('da-quiz-box') : $('da-fig');
    } else {
      // 1画面で進むシナリオは、その手順で使う場所までスクロールする
      const where: Record<string, string[]> = {
        'box-basics': ['', 'da-fig', 'da-fig', 'da-fig', 'da-fig', 'da-quiz-box'],
        'describe-gyoza': ['', 'controls', 'da-fig', 'da-predict-box', 'da-fig', 'da-write-box'],
        'groups-test': ['', 'controls', 'da-predict-box', 'da-fig', 'da-r', 'da-write-box'],
        'corr-spending': ['', 'controls', 'da-fig', 'da-predict-box', 'da-write-box'],
      };
      const id = where[s.id]?.[k] ?? 'da-fig';
      target = id === 'controls' ? document.querySelector<HTMLElement>('.da-controls') : $(id);
    }
    if (!target || target.hidden || target.offsetParent === null) target = $('da-fig').hidden ? $('da-quiz-box') : $('da-fig');
    target.scrollIntoView({ behavior: 'smooth', block: target.id === 'da-fig' ? 'center' : 'start' });
  }
  $('da-stepbar').addEventListener('click', () => {
    const open = $('da-side').classList.toggle('da-open');
    $('da-stepbar').setAttribute('aria-expanded', String(open));
  });

  // ---- 保存・読込 ----
  $('da-save').addEventListener('click', async () => {
    const d = new Date(), pad = (n: number) => String(n).padStart(2, '0');
    const name = `データ分析_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.json`;
    const blob = new Blob([JSON.stringify(session.toJSON(), null, 2)], { type: 'application/json' });
    const dl = shared().downloadFileShared;
    if (dl) await dl(blob, name);
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    toast(`${name} を保存しました。`);
  });
  $('da-open').addEventListener('click', () => $<HTMLInputElement>('da-json').click());
  $<HTMLInputElement>('da-json').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      await restore(JSON.parse(await f.text()), `${f.name} を読み込みました。`, null, '');
    } catch (err) {
      toast(err instanceof Error ? err.message : '読み込めませんでした。');
    }
  });
  // このシナリオを最初からやり直す（この端末の自動保存も消す）
  $('da-reset').addEventListener('click', () => {
    const key = currentKey();
    if (!key || !confirm('このシナリオを最初からやり直しますか？\nこの端末に自動で保存されている進み具合は消えます（保存したJSONファイルは消えません）。')) return;
    autosave.remove(key);
    sel('da-scenario').value = key;
    sel('da-scenario').dispatchEvent(new Event('change'));
    toast('最初からやり直します。');
  });

  /**
   * 保存データ（JSONファイル、またはこの端末の自動保存）から続きを表示する。読めないときは例外を投げる。
   * keep：いま読み込んでいるデータ。保存したときと同じファイルなら、読み込み直さずにそのまま使う
   */
  async function restore(data: unknown, message: string, keep: Dataset | null, draft: string) {
    session.load(data);
    ui.tapped = null;
    ui.binFor = '';
    ui.viewStep = 0;
    ui.reviewing = false;
    setSentence(session.scenario?.sentence || draft);
    sel('da-scenario').value = currentKey();
    sel('da-qm').value = session.quartileMethod;
    ui.buildMsg = { text: '', ok: true };
    ui.quizMsg = {};
    for (const id of ['da-x', 'da-y']) { sel(id).innerHTML = '<option value="">―</option>'; sel(id).disabled = true; }
    $('da-credit').hidden = true;
    ui.waitingFile = session.dataName;
    toast(message);
    render();   // データを読み込み直す前に、まず進み具合を表示しておく
    if (keep && keep.fileName === session.dataName) { useDataset(keep, !!sampleByFile(keep.fileName)); return; }
    const smp = sampleByFile(session.dataName);
    if (smp) await loadSample(smp);
    else if (session.dataName) $('da-data-note').textContent = `続きをするには、保存したときと同じデータ（${session.dataName}）を「CSVを選ぶ」で読み込み直してください。`;
  }

  // ---- この端末への自動保存 ----
  /** 自動保存のキー（シナリオの id、自由モードはシナリオ一覧の値） */
  function currentKey(): string {
    return session.mode === 'free' ? FREE[session.kind] : session.scenario?.id ?? '';
  }
  function autoSave() {
    if (autosavePaused) return;
    // データを読み込む前は、残すほどの進み具合がない
    const key = currentKey();
    if (!key || !session.dataName) return;
    autosave.save(key, session.toJSON(), ui.sentence);
  }
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  /** 一文を打っている途中は、少し待ってからまとめて保存する */
  function autoSaveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(autoSave, 500);
  }
  window.addEventListener('pagehide', () => { clearTimeout(saveTimer); autoSave(); });

  // ---- 表示：シナリオパネル ----
  function renderSteps() {
    const s = session.scenarioDef, shown = shownStep(), real = session.currentStep();
    // 見直し中は本当の進み具合を出し、見ている手順に枠をつける。全問正解して「次へ」を待っているときは、今の手順のまま
    const cur = ui.reviewing ? real : shown;
    const viewing = ui.reviewing ? shown : -1;
    $('da-desc').textContent = s ? s.description
      : session.kind === 'describe' ? '好きな項目を1つ選んで、ヒストグラム・箱ひげ図・統計量を確かめられます。'
      : '好きな2つの項目を選んで、散布図と相関係数を確かめられます。';
    $('da-steps').innerHTML = s
      ? s.steps.map((p, i) => {
        const go = i <= real;   // 終わった手順と、いま取り組んでいる手順は、タップでそこへ移動できる
        const cls = [i < cur ? 'da-done' : i === cur ? 'da-now' : '', go ? 'da-go' : '', i === viewing ? 'da-viewing' : ''].filter(Boolean).join(' ');
        return `<li class="${cls}"${go ? ` data-goto="${i}" role="button" tabindex="0" title="この手順を表示する"` : ''}><span class="da-num">${i < cur ? '✓' : i + 1}</span><span>${esc(p.title)}${i === viewing ? '<small class="da-viewing-tag">表示中</small>' : ''}</span>${i === cur ? `<span class="da-hint">${esc(p.hint)}</span>` : ''}</li>`;
      }).join('')
      : '';
    const bar = $('da-stepbar');
    if (!s) bar.innerHTML = `<span class="da-num">∞</span><div><b>自由に分析する</b><span>${session.kind === 'describe' ? '1つの項目' : '2つの項目'}（タップでシナリオを選べます）</span></div>`;
    else if (viewing >= 0) bar.innerHTML = `<span class="da-num">${viewing + 1}</span><div><b>${esc(s.steps[viewing].title)}</b><span>見直し中（タップで手順一覧）</span></div>`;
    else if (cur >= s.steps.length) bar.innerHTML = '<span class="da-num">✓</span><div><b>シナリオ完了</b><span>他の項目も調べてみよう</span></div>';
    else bar.innerHTML = `<span class="da-num">${cur + 1}</span><div><b>${esc(s.steps[cur].title)}</b><span>${esc(s.steps[cur].hint)}</span></div>`;
  }

  // ---- ⑭自分で問いを立てて分析する ----
  const NAME_KEY = COMMON.studentName;
  const readName = () => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };
  ($('da-rs-name') as HTMLInputElement).value = readName();
  let itemsFor = '';
  $('da-rs-methods').innerHTML = (Object.entries(METHODS) as [ResearchMethod, typeof METHODS[ResearchMethod]][]).map(([id, m]) =>
    `<button type="button" class="da-btn" data-method="${id}" aria-pressed="false"><b>${esc(m.label)}</b><small>${esc(m.graph)}。${esc(m.when)}</small></button>`).join('');

  /** 文字数の表示（下限に届いていないときは色を変える） */
  function renderCounts() {
    document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
      const f = el.dataset.count as ResearchField, lim = LIMITS[f], n = session.research[f].trim().length;
      el.textContent = `${n} / ${lim.max}文字` + (lim.min && n < lim.min ? `（${lim.min}文字以上で書こう）` : '');
      el.classList.toggle('da-short', !!lim.min && n < lim.min);
    });
  }

  /** 完成・保存ボタンと、まだ書けていない欄 */
  function renderResearchButtons() {
    const done = !!session.scenario?.completed, ready = session.currentStep() === (session.researchDef?.steps.length ?? 0) - 1;
    $<HTMLButtonElement>('da-rs-complete').disabled = done || !ready;
    $<HTMLButtonElement>('da-rs-download').disabled = !done;
    const miss = missing(session.research);
    $('da-rs-missing').textContent = done ? '' : !session.researchDataLoaded ? 'まず、使うデータを読み込もう。'
      : miss.length ? `まだ書けていないもの：${miss.join('、')}` : '全部書けました。「✅ 完成」を押そう。';
    $('da-rs-done').innerHTML = done
      ? '<div class="da-card da-clear" style="margin-top:10px"><b>レポートの完成です。</b><p class="da-note" style="margin:4px 0 0">「🖼️ レポートを保存」でA4の画像を保存して、先生の指示どおりに提出しよう（ロイロノートなど）。完成したあとも書き直せます。書き直したら、もう一度保存しよう。</p></div>'
      : '';
  }

  function renderResearch() {
    const on = session.isResearch;
    $('da-rs-top').hidden = !on;
    $('da-rs-bottom').hidden = !on;
    if (!on) return;
    const r = session.research;
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-rs]').forEach((el) => {
      const f = el.dataset.rs as ResearchField;
      if (document.activeElement !== el && el.value !== r[f]) el.value = r[f];
    });
    renderCounts();
    $('da-rs-methods').querySelectorAll<HTMLButtonElement>('[data-method]').forEach((b) => {
      const sel0 = b.dataset.method === r.method;
      b.classList.toggle('da-on', sel0);
      b.setAttribute('aria-pressed', String(sel0));
    });
    $('da-rs-method-note').textContent = r.method
      ? `「${METHODS[r.method].label}」では、${METHODS[r.method].graph}で調べます。いちばん上の「データ」の下にあるメニューで、調べる項目を選ぼう。`
      : '';
    // 項目の一覧（データが変わったときだけ作り直す）
    const ds = ui.full ?? session.dataset, key = ds ? `${ds.fileName}` : '';
    if (key !== itemsFor) {
      itemsFor = key;
      $('da-rs-items').hidden = !ds;
      if (ds) {
        const groups = new Map<string, string[]>();
        for (const v of ds.variables) groups.set(v.group, [...(groups.get(v.group) ?? []), v.name + (v.unit ? `（${v.unit}）` : '')]);
        $('da-rs-itemlist').innerHTML = `<p class="da-note" style="margin-top:6px">${esc(ds.fileName)}には、${ds.variables.length}個の数値の項目があります。単位や定義がわからない項目は、統計センターの「SSDSEの解説」で確かめよう。</p><dl>` +
          [...groups].map(([g, names]) => `<dt>${esc(g)}</dt><dd>${names.map(esc).join('、')}</dd>`).join('') + '</dl>';
      }
    }
    // レポートに入れた結果
    const list = r.results;
    $<HTMLButtonElement>('da-rs-add').disabled = !session.ready || !r.method || list.length >= MAX_RESULTS;
    $('da-rs-add-msg').textContent = ui.rsMsg || (list.length >= MAX_RESULTS ? `レポートに入れられるのは${MAX_RESULTS}つまでです。入れ替えるときは、下の「外す」を押してから入れよう。` : '');
    $('da-rs-results').innerHTML = list.length
      ? list.map((x, i) => `<div class="da-rs-result"><b>${i + 1}. ${esc(resultTitle(x))}</b>` +
        `<img alt="${esc(resultTitle(x))}のグラフ" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(x.svg)}">` +
        `<span class="da-note">${esc(resultNumbers(x))}</span><span class="da-note">${esc(x.data)}</span>` +
        `<button type="button" class="da-btn" data-rs-remove="${i}">外す</button></div>`).join('')
      : '<p class="da-note">まだ入っていません。</p>';
    renderResearchButtons();
  }

  /** いま画面に出しているグラフを、レポート用に決まった大きさで描き直してSVGの文字列にする */
  function chartSvg(W: number, H: number): string {
    const ds = session.dataset!, tapped = ui.tapped;
    ui.tapped = null;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    if (session.kind === 'describe') drawDescribe(svg, W, H, ds);
    else drawScatter(svg, W, H, ds);
    ui.tapped = tapped;
    // 指で押すための透明な当たり判定と、吹き出しの文字は外す
    svg.querySelectorAll('[fill="transparent"], title').forEach((el) => el.remove());
    svg.setAttribute('xmlns', NS);
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(H));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const style = document.createElementNS(NS, 'style');
    style.textContent = 'text{fill:#5b6675;font-size:14px;font-family:"Hiragino Sans","Noto Sans JP","Yu Gothic",Meiryo,sans-serif;paint-order:stroke;stroke:#fff;stroke-width:4px}text.da-axis{fill:#1b2430;font-weight:700}';
    const bg = document.createElementNS(NS, 'rect');
    bg.setAttribute('width', String(W)); bg.setAttribute('height', String(H)); bg.setAttribute('fill', '#fff');
    svg.prepend(bg);
    svg.prepend(style);
    return new XMLSerializer().serializeToString(svg);
  }

  /** いまの分析を、レポートに入れる形にする */
  function currentResult(): ResearchResult | null {
    const ds = session.dataset;
    if (!ds || !session.ready) return null;
    const smp = sampleByFile(session.dataName);
    const base = { data: smp?.title ?? session.dataName ?? '', credit: smp?.credit ?? '', filter: filterLabel(session.rowFilter), w: 500, h: 360 };
    if (session.kind === 'correlation') {
      const c = session.correlation();
      if (!c) return null;
      const vx = findVariable(ds, session.x)!, vy = findVariable(ds, session.y)!;
      return { ...base, kind: 'correlation', svg: chartSvg(base.w, base.h), x: vx.name, y: vy.name, ux: vx.unit, uy: vy.unit, n: c.n, r: c.r, p: c.p };
    }
    const d = session.describe();
    if (!d) return null;
    const b = d.box, v = findVariable(ds, session.x)!;
    return { ...base, kind: 'describe', svg: chartSvg(base.w, base.h), x: v.name, unit: v.unit, group: null, n: b.n, mean: b.mean, median: b.median, sd: b.sd, min: b.min, max: b.max,
      outliers: session.outlierNames(), excluded: [...session.excluded] };
  }

  document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-rs]').forEach((el) => {
    el.addEventListener('input', () => {
      session.setResearch(el.dataset.rs as ResearchField, el.value);
      if (el.value !== session.research[el.dataset.rs as ResearchField]) el.value = session.research[el.dataset.rs as ResearchField];
      renderCounts();
      renderSteps();
      renderResearchButtons();
      autoSaveSoon();
    });
  });
  $('da-rs-methods').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-method]');
    if (!b) return;
    session.chooseMethod(b.dataset.method as ResearchMethod);
    ui.tapped = null;
    ui.rsMsg = '';
    render();
  });
  $('da-rs-add').addEventListener('click', () => {
    const res = currentResult();
    if (!res) return;
    const err = session.addResult(res);
    ui.rsMsg = err ?? `「${resultTitle(res)}」をレポートに入れました。`;
    render();
  });
  $('da-rs-results').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-rs-remove]');
    if (!b) return;
    session.removeResult(Number(b.dataset.rsRemove));
    ui.rsMsg = '';
    render();
  });
  $('da-rs-name').addEventListener('input', (e) => {
    try { localStorage.setItem(NAME_KEY, (e.target as HTMLInputElement).value); } catch { /* 保存できなくても、その場では使える */ }
  });
  $('da-rs-complete').addEventListener('click', () => {
    if (session.completeResearch()) { render(); $('da-rs-done').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  });
  const reportMeta = () => ({ theme: session.research.theme, name: ($('da-rs-name') as HTMLInputElement).value, date: new Date() });
  $('da-rs-preview').addEventListener('click', async () => {
    const cv = await drawReport(session.research, reportMeta());
    ($('da-rs-img') as HTMLImageElement).src = cv.toDataURL('image/png');
    $('da-rs-preview-box').hidden = false;
    $('da-rs-preview-box').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('da-rs-download').addEventListener('click', async () => {
    if (!session.scenario?.completed) return;
    const meta = reportMeta(), cv = await drawReport(session.research, meta);
    const d = meta.date, pad = (n: number) => String(n).padStart(2, '0');
    const safe = (t: string) => t.trim().replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 20);
    const name = `データ分析レポート_${safe(meta.theme) || 'テーマ'}_${safe(meta.name) || '名前'}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.png`;
    const w = window as unknown as { downloadCertificateImage?: (c: HTMLCanvasElement, n: string) => Promise<void> };
    if (w.downloadCertificateImage) await w.downloadCertificateImage(cv, name);
    else {
      const a = document.createElement('a');
      a.href = cv.toDataURL('image/png'); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
    }
    toast(`${name} を保存しました。`);
  });

  // ---- 表示：操作と結果 ----
  function renderPanels() {
    const kind = session.kind, free = session.freeLike, ready = session.ready, ds = session.dataset;
    // シナリオでは、そのシナリオで使うデータの読み込みボタンだけを出す（自由モードは全部、⑭は使ってよいデータだけ）
    const sd0 = session.scenarioDef;
    document.querySelectorAll<HTMLButtonElement>('[data-sample]').forEach((b) => {
      b.hidden = sd0?.kind === 'research' ? !sd0.samples.includes(b.dataset.sample ?? '') : session.mode !== 'free' && !!sd0 && b.dataset.sample !== sd0.sample;
    });
    renderResearch();
    if (session.isLesson) { renderLesson(); return; }
    // ⑭：調べ方を選ぶまでは、項目のメニューを出さない
    const waitMethod = session.isResearch && !session.research.method;
    $('da-x-wrap').hidden = waitMethod;
    $('da-x-label').textContent = kind === 'describe' ? '調べる項目' : '横軸';
    $('da-y-wrap').hidden = kind === 'describe' || waitMethod;
    $('da-g-wrap').hidden = kind !== 'describe' || session.isBuild || session.isResearch;
    $('da-fig').classList.toggle('da-fig-build', session.isBuild);
    if (ds) { sel('da-x').value = session.x ?? ''; sel('da-y').value = session.y ?? ''; sel('da-g').value = session.group ?? ''; }
    const gs = session.groups();
    const build = session.isBuild;
    $('da-result').hidden = build;
    $('da-build-row').hidden = !build || !ready;
    if (build) {
      $('da-freq-box').hidden = true;
      $('da-stat-box').hidden = true;
      $('da-write-box').hidden = true;
      $<HTMLButtonElement>('da-sort').disabled = session.built.sorted;
      const msg = $('da-build-msg');
      msg.textContent = ui.buildMsg.text || (session.built.sorted ? '' : 'まず、点数を小さい順に並べよう。');
      msg.className = 'da-build-msg' + (ui.buildMsg.text ? (ui.buildMsg.ok ? ' da-ok' : ' da-ng') : '');
      renderQuiz();
      renderHistory();
      return;
    }
    $('da-quiz-box').hidden = true;

    // 予想
    $('da-predict-box').hidden = free;
    $('da-predict-title').textContent = gs ? `いちばん高い${session.group}は？` : kind === 'describe' ? '平均値と中央値、どちらが大きい？' : 'どんな関係がありそう？';
    $('da-predict-note').textContent = gs ? `${session.group}ごとの箱ひげ図を見て、予想を選んでください。`
      : kind === 'describe' ? 'ヒストグラムの形を見て、予想を選んでください。' : '散布図の点の並び方を見て、予想を選んでください。';
    $('da-reveal').textContent = kind === 'describe' ? '平均値と中央値を確かめる' : '相関係数を確かめる';
    const s = session.scenarioDef;
    const waitBin = s?.kind === 'describe' && !s.group && !session.scenario?.completed && session.onScenarioTarget && !session.binChanged;
    const canPredict = ready && !waitBin;
    const choices = gs ? gs.map((g) => ({ id: g.name, label: g.name, icon: '' })) : PREDICTIONS[kind];
    $('da-predict').classList.toggle('da-predict-many', !!gs && gs.length > 3);
    $('da-predict').innerHTML = choices.map((p) =>
      `<button type="button" class="da-btn${session.prediction === p.id ? ' da-on' : ''}" data-p="${p.id}" aria-pressed="${session.prediction === p.id}" ${canPredict ? '' : 'disabled'}>${p.icon ? `<svg viewBox="0 0 44 30" aria-hidden="true">${p.icon}</svg>` : ''}${p.label}</button>`).join('');
    $<HTMLButtonElement>('da-reveal').disabled = !(ready && session.prediction) || session.revealed;

    const show = ready && (free || session.revealed);
    const correct = session.predictionCorrect();
    const cmp = free || correct === null ? '' : correct ? '<p class="da-note">予想どおりでした。</p>' : '<p class="da-note">予想と違いました。グラフをもう一度見てみよう。</p>';
    $('da-result-title').textContent = gs ? `${session.group}ごとの代表値と散布度` : kind === 'describe' ? '代表値と散布度' : '相関係数';
    // グループ別は表の列が多いので、予想と結果を縦に並べて横幅いっぱいに使う
    document.querySelector('.da-result')?.classList.toggle('da-result-wide', !!gs);
    $('da-stat-box').hidden = true;
    $('da-freq-box').hidden = kind !== 'describe' || !ready || !!gs;

    if (gs) renderGroupResult(gs, show);
    else if (kind === 'describe') renderDescribeResult(show, cmp);
    else if (show && ds) {
      const c = session.correlation();
      if (c) {
        const vx = findVariable(ds, session.x)!, vy = findVariable(ds, session.y)!;
        const { xs, ys } = pairColumns(ds, vx, vy);
        const dx = describeStats(xs), dy = describeStats(ys);
        $('da-r').innerHTML = `<div class="da-big">r = ${c.r.toFixed(2)}<small>${stars(c.p)}</small></div><p class="da-verdict">${judgeCorrelation(c.r)}</p>${cmp}` +
          `<div class="da-scroll" style="margin-top:8px"><table class="da-table"><tr><th>データ数</th><th>t値</th><th>p値</th></tr><tr><td>${c.n}</td><td>${c.t.toFixed(2)}</td><td>${formatP(c.p)}</td></tr></table></div>` +
          '<p class="da-note" style="margin-top:6px">*p&lt;0.05, **p&lt;0.01, ***p&lt;0.001</p>';
        $('da-stat').innerHTML = '<tr><th></th><th>データ数</th><th>平均</th><th>標準偏差</th></tr>' +
          ([[vx, dx], [vy, dy]] as const).map(([v, d]) => `<tr><td>${esc(v.name)}</td><td>${d.n}</td><td>${num(+d.mean.toFixed(2))}</td><td>${num(+d.sd.toFixed(2))}</td></tr>`).join('');
        $('da-stat-box').hidden = false;
      }
    } else {
      $('da-r').innerHTML = `<p class="da-note">${free ? '横軸と縦軸に別々の項目を選んでください。' : '予想を選ぶと、ここで確かめられます。'}</p>`;
    }

    // 一文
    const cur = session.currentStep(), done = !!session.scenario?.completed, lastStep = (s?.steps.length ?? 0) - 1;
    $('da-write-box').hidden = free || cur < lastStep;
    ($('da-sentence') as HTMLTextAreaElement).placeholder = gs ? '例：平均値では〇組、中央値では△組がいちばん高かった。外れ値の生徒は…'
      : kind === 'describe' ? '例：〇〇の支出は、平均値が中央値より△△。□□市は外れ値で…' : '例：〇〇の支出が多い市ほど、△△の支出も多い傾向がある。';
    ($('da-sentence') as HTMLTextAreaElement).readOnly = done;
    $<HTMLButtonElement>('da-template').disabled = done || !session.revealed;
    $<HTMLButtonElement>('da-finish').disabled = done || !canFinishSentence(ui.sentence) || cur !== lastStep;
    const ex = s && s.kind !== 'lesson' && s.kind !== 'research' ? s.extra : undefined;
    const exLabel = ex ? ('y' in ex ? `${ex.x} × ${ex.y}` : ex.x) : '';
    $('da-done').innerHTML = done && ex
      ? `<div class="da-card da-clear"><b>シナリオ完了です。</b><p class="da-note" style="margin:4px 0 8px">${esc(ex.text)}</p><button class="da-btn" type="button" id="da-extra">${esc(exLabel)} を表示</button>${nextHint(undefined, quizBack())}</div>`
      : (ui.sentence.includes(BLANK) ? '<p class="da-note" style="margin-top:8px">（　　）の中を埋めてから「書けた」を押そう。</p>' : '');

    renderHistory();
  }

  function renderDescribeResult(show: boolean, cmp: string) {
    const d = session.describe(), ds = session.dataset;
    if (!d || !ds) { $('da-r').innerHTML = '<p class="da-note">調べる品目を選んでください。</p>'; return; }
    const v = findVariable(ds, session.x)!, u = v.unit, b = d.box;
    const bins = histogram(d.values, currentBinWidth(d.values));
    const modal = modalBins(bins).map((m) => `${num(m.from)}${esc(u)}以上${num(m.to)}${esc(u)}未満`).join('、');
    $('da-freq').innerHTML = `<tr><th>階級（${esc(u || '値')}）</th><th>度数</th><th>相対度数</th></tr>` +
      bins.map((x) => `<tr><td>${num(x.from)} 以上 ${num(x.to)} 未満</td><td>${x.count}</td><td>${(x.count / b.n).toFixed(2)}</td></tr>`).join('') +
      `<tr><td>計</td><td>${b.n}</td><td>1.00</td></tr>`;
    if (!show) { $('da-r').innerHTML = '<p class="da-note">予想を選ぶと、ここで確かめられます。</p>'; return; }
    const names = session.outlierNames();
    const foundHtml = names.length
      ? `<p class="da-note" style="margin-top:8px">外れ値：${names.map((n) => session.found.includes(n) ? `<b>${esc(n)}</b> ✓` : '？').join('／')}` +
        (names.length > session.found.filter((n) => names.includes(n)).length ? '（箱ひげ図の点をタップして見つけよう）' : '') + '</p>'
      : '<p class="da-note" style="margin-top:8px">外れ値はありません。</p>';
    const row = (k: string, val: string) => `<tr><td>${k}</td><td>${val}</td></tr>`;
    const f = (x: number) => `${num(+x.toFixed(2))}${esc(u)}`;
    // 大きく見せる数字は、桁の多い値（金額など）は整数に丸める（表には小数第2位まで出す）
    const big = (x: number) => `${num(Math.abs(x) >= 100 ? Math.round(x) : +x.toFixed(2))}<small>${esc(u)}</small>`;
    $('da-r').innerHTML =
      `<div class="da-pair"><div><span class="da-note">平均値</span><div class="da-mid">${big(b.mean)}</div></div><div><span class="da-note">中央値</span><div class="da-mid">${big(b.median)}</div></div></div>` +
      `<p class="da-verdict">${CENTER_TEXT[compareMeanMedian(b)]}</p>${cmp}${foundHtml}${session.freeLike ? decisionHtml() : ''}` +
      '<div class="da-scroll" style="margin-top:8px"><table class="da-table da-kv">' +
      row('データ数', String(b.n)) + row('標準偏差', f(b.sd)) + row('最小値', f(b.min)) + row('第1四分位数', f(b.q1)) +
      row('第3四分位数', f(b.q3)) + row('最大値', f(b.max)) + row('四分位範囲', f(b.iqr)) + row('最も度数が多い階級', modal) +
      `</table></div><p class="da-note" style="margin-top:6px">標準偏差はSTDEV.P、四分位数は${session.quartileMethod === 'exc' ? 'QUARTILE.EXC（排他的）' : 'QUARTILE.INC（包括的）'}と同じ求め方です。最頻値のかわりに、度数が最も多い階級を示しています。</p>`;
  }

  /** 読み取り問題（箱ひげ図が完成したら出す） */
  function renderQuiz() {
    const s = session.scenarioDef, qs = s?.kind === 'describe' ? s.build?.questions ?? [] : [];
    const box = $('da-quiz-box');
    box.hidden = !session.allBuilt;
    if (box.hidden) return;
    const done = !!session.scenario?.completed, ex = s?.kind === 'describe' ? s.extra : undefined;
    $('da-quiz-title').textContent = '箱ひげ図を読み取ろう';
    $('da-quiz').innerHTML = questionsHtml(qs) +
      (done && ex ? `<div class="da-card da-clear"><b>シナリオ完了です。</b><p class="da-note" style="margin:4px 0 8px">${esc(ex.text)}</p>` +
        nextHint(ex.next ? SCENARIO_LIST.find((x) => x.id === ex.next)?.title : undefined, quizBack()) + '</div>' : '');
  }

  /** 選択式の問題（正解するまで答え直せる） */
  function questionsHtml(qs: QuizQuestion[]): string {
    return qs.map((q, qi) => {
      const a = session.quiz[q.id];
      // 選択肢が短いときは横に並べる（スマホで縦に長くならないように）
      const compact = q.choices.every((c) => c.length <= 8);
      return `<div class="da-q"><p><b>問${qi + 1}</b> ${esc(q.text)}</p><div class="da-row${compact ? ' da-row-compact' : ''}">` +
        q.choices.map((c, ci) => {
          const cls = a?.correct && ci === q.answer ? ' da-correct' : a && !a.correct && a.choice === ci ? ' da-wrong' : '';
          return `<button type="button" class="da-btn${cls}" data-q="${esc(q.id)}" data-c="${ci}" ${a?.correct ? 'disabled' : ''}>${esc(c)}</button>`;
        }).join('') +
        `</div>${ui.quizMsg[q.id] ? `<p class="da-note" style="margin-top:6px">${esc(ui.quizMsg[q.id])}</p>` : ''}</div>`;
    }).join('');
  }

  /** ⑫t検定・⑬カイ二乗検定：くじの記録のキーと、問題を出すまでに引く回数（くじの図の手順だけ） */
  function shuffleOf(p: LessonPart): { key: string; min: number } | null {
    if (p.view.type === 'shuffle') return { key: `${p.view.a}×${p.view.b}`, min: p.view.min };
    if (p.view.type === 'chishuffle') return { key: chiKey(p.view), min: p.view.min };
    return null;
  }
  /** くじを引くボタン（くじの図の手順だけ） */
  function shuffleHtml(p: LessonPart): string {
    const sh = shuffleOf(p);
    if (!sh) return '';
    const n = ui.draws[sh.key]?.length ?? 0;
    return `<div class="da-row" style="margin-bottom:8px"><button class="da-btn da-btn-primary" type="button" data-shuffle="1">くじを1回引く</button>` +
      `<button class="da-btn da-btn-primary" type="button" data-shuffle="100">100回引く</button>` +
      `<button class="da-btn" type="button" data-shuffle="0" ${n ? '' : 'disabled'}>やり直す</button></div>` +
      (shuffleWaiting(p) ? `<p class="da-note">いま${n}回。合わせて${sh.min}回以上引くと、問題が出ます。</p>` : '');
  }
  /** くじの回数が足りず、まだ問題を出さない（もう答えた問題がある＝続きから開いたときは出す） */
  function shuffleWaiting(p: LessonPart): boolean {
    const sh = shuffleOf(p);
    if (!sh) return false;
    if (p.questions.some((q) => session.quiz[q.id])) return false;
    return (ui.draws[sh.key]?.length ?? 0) < sh.min;
  }

  /** いま画面に出している問題 */
  function currentQuestions(): QuizQuestion[] {
    const s = session.scenarioDef;
    if (s?.kind === 'describe') return s.build?.questions ?? [];
    if (s?.kind === 'lesson') return s.parts[shownPart()]?.questions ?? [];
    return [];
  }

  /**
   * 画面に出す手順。図と問題で学ぶシナリオでは、問題に全問正解しても、正解（緑）を確かめて
   * 「次へ」を押すまでは今の手順を出したままにする。それ以外は進み具合のとおり
   */
  function shownStep(): number {
    const cur = session.currentStep(), l = session.lessonDef;
    if (!l) return cur;
    // 完了した後も、手順一覧から前の手順を見直せる
    if (session.scenario?.completed) return ui.reviewing && ui.viewStep >= 1 && ui.viewStep < l.steps.length ? ui.viewStep : cur;
    // シナリオを選び直した・データを読み込み直した・保存ファイルを開いたときは、進み具合に合わせる
    if (ui.viewStep < 1 || ui.viewStep > cur) ui.viewStep = cur;
    return ui.viewStep;
  }

  /** 画面に出している部分（0始まり。データを読み込む前は -1） */
  function shownPart(): number {
    const l = session.lessonDef, step = shownStep();
    return l && step >= 1 ? Math.min(step - 1, l.parts.length - 1) : -1;
  }

  /** 図と問題で学ぶシナリオ：説明・（表）・問題と、最後の一文 */
  function renderLesson() {
    const l = session.lessonDef!, step = shownStep(), part = shownPart(), cur = session.currentStep(), last = l.steps.length - 1;
    const done = !!session.scenario?.completed;
    const holding = !done && step < cur && !ui.reviewing;   // 全問正解して、「次へ」を待っている
    const back = ui.reviewing && step < (done ? last : cur) ? (done ? last : cur) : -1;   // 見直し中：もどり先の手順
    for (const id of ['da-x-wrap', 'da-y-wrap', 'da-g-wrap', 'da-result', 'da-build-row', 'da-freq-box', 'da-stat-box']) $(id).hidden = true;
    const box = $('da-quiz-box');
    box.hidden = part < 0;
    if (part >= 0) {
      const p = l.parts[part];
      $('da-quiz-title').textContent = l.steps[part + 1].title;
      $('da-quiz').innerHTML =
        (p.note ? `<p class="da-lesson-note">${esc(p.note).replace(/\n/g, '<br>')}</p>` : '') +
        // 立体の円グラフ：正解したら、傾きを変えるスライダーを出す
        (p.view.type === 'pie3d' && session.quiz[p.view.answer]?.correct
          ? `<label class="da-tilt">傾き <span>真上から</span><input type="range" min="0" max="100" value="${Math.round(ui.tilt * 100)}" data-tilt aria-label="立体の円グラフの傾き"><span>ななめ</span></label>` : '') +
        (p.view.type === 'table' && session.dataset ? `<div class="da-scroll" style="margin-bottom:12px">${lessonTable(session.dataset)}</div>` : '') +
        // ⑪尺度：できる計算の表（問題に正解するごとに列が埋まる）
        (p.view.type === 'scales' ? `<div class="da-scroll">${scalesTable(p.view, (id) => !!session.quiz[id]?.correct)}</div>` : '') +
        // ⑬カイ二乗検定：クロス集計表
        chiTableHtml(p.view, session.dataset, (id) => !!session.quiz[id]?.correct) +
        shuffleHtml(p) +
        (shuffleWaiting(p) ? '' : questionsHtml(p.questions)) +
        (holding ? `<div class="da-card da-clear"><b>全問正解です！</b><p class="da-note" style="margin:4px 0 8px">正解の選択肢を確かめたら、次の手順に進もう。</p>` +
          `<button class="da-btn da-btn-primary" type="button" data-advance>次へ：${esc(l.steps[cur].title)}</button></div>` : '') +
        (back >= 0 ? `<div class="da-card da-clear"><b>終わった手順を見直しています。</b><p class="da-note" style="margin:4px 0 8px">左（スマホでは上）の手順一覧から、ほかの手順も表示できます。</p>` +
          `<button class="da-btn da-btn-primary" type="button" data-advance>${done ? '完了した画面にもどる' : `今の手順にもどる：${esc(l.steps[back].title)}`}</button></div>` : '');
    }
    $('da-write-box').hidden = step < last && !(done && !ui.reviewing);
    const ta = $('da-sentence') as HTMLTextAreaElement;
    ta.placeholder = l.placeholder;
    ta.readOnly = done;
    $<HTMLButtonElement>('da-template').disabled = done || step !== last;
    $<HTMLButtonElement>('da-finish').disabled = done || !canFinishSentence(ui.sentence) || step !== last;
    const next = l.extra.next ? SCENARIO_LIST.find((x) => x.id === l.extra.next) : undefined;
    $('da-done').innerHTML = done
      ? `<div class="da-card da-clear"><b>シナリオ完了です。</b><p class="da-note" style="margin:4px 0 8px">${esc(l.extra.text)}</p>` +
        nextHint(next?.title, quizBack()) + '</div>'
      : (ui.sentence.includes(BLANK) ? '<p class="da-note" style="margin-top:8px">（　　）の中を埋めてから「書けた」を押そう。</p>' : '');
    renderHistory();
  }

  /** 外れ値を除くかどうかのボタンと、いま除いている行 */
  function decisionHtml(): string {
    const names = session.outlierNames(), found = session.found.filter((n) => names.includes(n));
    let h = '';
    if (found.length) h += `<div class="da-decide"><p class="da-note">見つけた外れ値（${esc(found.join('、'))}）を、計算に入れますか？</p><div class="da-row">` +
      `<button type="button" class="da-btn${session.decision === 'exclude' ? ' da-on' : ''}" data-decide="exclude">除いて計算する</button>` +
      `<button type="button" class="da-btn${session.decision === 'keep' ? ' da-on' : ''}" data-decide="keep">入れたまま計算する</button></div></div>`;
    if (session.excluded.length) h += `<p class="da-note" style="margin-top:6px">計算から除いている行：${session.excluded.map((n) => `<b>${esc(n)}</b> <button type="button" class="da-link" data-restore="${esc(n)}">戻す</button>`).join('、')}</p>`;
    return h;
  }

  function renderGroupResult(gs: GroupStat[], show: boolean) {
    if (!show) { $('da-r').innerHTML = '<p class="da-note">予想を選ぶと、ここで確かめられます。</p>'; return; }
    const ds = session.dataset!, u = findVariable(ds, session.x)!.unit, top = session.topGroups()!;
    const f = (x: number) => num(+x.toFixed(2));
    const star = (g: GroupStat, k: 'mean' | 'median') => (top[k] === g.name ? ' <span class="da-star" title="いちばん高い">★</span>' : '');
    const names = session.outlierNames();
    const foundHtml = names.length
      ? `<p class="da-note" style="margin-top:8px">外れ値：${names.map((n) => session.found.includes(n) ? `<b>${esc(n)}</b> ✓` : '？').join('／')}` +
        (names.length > session.found.filter((n) => names.includes(n)).length ? '（箱ひげ図の点をタップして、備考を確かめよう）' : '') + '</p>'
      : '<p class="da-note" style="margin-top:8px">外れ値はありません。</p>';
    const pred = session.prediction && !session.freeLike ? `<p class="da-note">あなたの予想：${esc(session.prediction)}</p>` : '';
    $('da-r').innerHTML =
      `<p class="da-verdict">平均値では${esc(top.mean)}、中央値では${esc(top.median)}がいちばん高い</p>${pred}` +
      `<div class="da-scroll" style="margin-top:8px"><table class="da-table"><tr><th>${esc(session.group)}</th><th>人数</th><th>平均値</th><th>中央値</th><th>標準偏差</th><th>最小値</th><th>最大値</th></tr>` +
      gs.map((g) => `<tr><td>${esc(g.name)}</td><td>${g.box.n}</td><td>${f(g.box.mean)}${star(g, 'mean')}</td><td>${f(g.box.median)}${star(g, 'median')}</td><td>${f(g.box.sd)}</td><td>${f(g.box.min)}</td><td>${f(g.box.max)}</td></tr>`).join('') +
      `</table></div><p class="da-note" style="margin-top:6px">単位：${esc(u || 'なし')}。★はいちばん高い値。</p>${foundHtml}${decisionHtml()}`;
  }

  function renderHistory() {
    const desc = session.explored.flatMap((e) => (e.kind === 'describe' ? [e] : []));
    const corr = session.explored.flatMap((e) => (e.kind === 'describe' ? [] : [e]));
    $('da-hist-box').hidden = !session.explored.length;
    let h = '';
    if (desc.length) h += '<table class="da-table" style="margin-bottom:10px"><tr><th>品目</th><th>平均値</th><th>中央値</th><th>標準偏差</th><th>外れ値</th></tr>' +
      desc.map((e) => `<tr><td>${esc(e.x)}${e.group ? `（${esc(e.group)}別）` : ''}${e.excluded ? `<br><small>${e.excluded}件除外</small>` : ''}</td><td>${num(+e.mean.toFixed(2))}</td><td>${num(+e.median.toFixed(2))}</td><td>${num(+e.sd.toFixed(2))}</td><td style="text-align:left">${esc(e.outliers.join('、') || 'なし')}</td></tr>`).join('') + '</table>';
    if (corr.length) h += '<table class="da-table da-left-2"><tr><th>横軸</th><th>縦軸</th><th>相関係数</th><th>判定</th></tr>' +
      corr.map((e) => `<tr><td>${esc(e.x)}</td><td>${esc(e.y)}</td><td>${e.r.toFixed(2)}</td><td>${judgeCorrelation(e.r)}</td></tr>`).join('') + '</table>';
    $('da-hist').innerHTML = h;
  }

  /** 階級の幅：品目が変わったら「ふつう」に戻す */
  function currentBinWidth(values: number[]): number {
    const opts = binWidthOptions(values), key = `${session.dataName}|${session.x}`;
    if (ui.binFor !== key || !opts.includes(ui.binWidth)) { ui.binWidth = opts[Math.min(1, opts.length - 1)]; ui.binFor = key; }
    const names = ['細かい', 'ふつう', 'あらい'];
    sel('da-bin').innerHTML = opts.map((w, i) => `<option value="${w}"${w === ui.binWidth ? ' selected' : ''}>${num(w)}（${names[i] ?? ''}）</option>`).join('');
    return ui.binWidth;
  }

  // ---- 表示：グラフ ----
  function draw() {
    const svg = $('da-plot') as unknown as SVGSVGElement, fig = $('da-fig'), empty = $('da-empty'), tip = $('da-tip');
    tip.hidden = true;
    const ds = session.dataset, kind = session.kind;
    const l = session.lessonDef;
    if (l) {
      $('da-opts').hidden = true;
      const part = shownPart(), view = part >= 0 ? l.parts[part].view : null;
      fig.hidden = view?.type === 'table' || view?.type === 'scales' || view?.type === 'xsmall';
      fig.classList.toggle('da-fig-build', view?.type === 'bar' || view?.type === 'hist');
      if (!ds || !view) { svg.innerHTML = ''; empty.hidden = false; empty.textContent = 'データを読み込むと、ここに図が表示されます。'; return; }
      empty.hidden = true;
      const answered = l.parts[part].questions.every((q) => session.quiz[q.id]?.correct);
      const pick = { pick: (id: string) => session.quiz[id]?.choice, correct: (id: string) => !!session.quiz[id]?.correct, tilt: ui.tilt, draws: (k: string) => ui.draws[k] ?? [] };
      if (!fig.hidden) svg.innerHTML = drawLesson(view, ds, fig.clientWidth, fig.clientHeight, answered, pick);
      return;
    }
    fig.hidden = false;
    $('da-opts').hidden = kind !== 'describe' || !session.ready;
    $('da-bin-row').hidden = session.grouped || session.isBuild;
    sel('da-qm').value = session.quartileMethod;
    if (!ds || !session.ready) {
      svg.innerHTML = '';
      empty.hidden = false;
      empty.textContent = !ds ? 'データを読み込むと、ここにグラフが表示されます。'
        : session.isResearch && !session.research.method ? '上の「調べ方」を選ぶと、項目を選んでグラフを表示できます。'
        : kind === 'describe' ? '調べる品目を選ぶと、ヒストグラムと箱ひげ図が表示されます。'
        : session.x && session.x === session.y ? '横軸と縦軸には、別々の項目を選んでください。'
        : '横軸と縦軸の項目を選ぶと、散布図が表示されます。';
      return;
    }
    empty.hidden = true;
    const gs = session.groups(true);
    if (session.isBuild) drawBuild(svg, fig.clientWidth, fig.clientHeight, ds);
    else if (gs) drawGroups(svg, fig.clientWidth, fig.clientHeight, ds, gs);
    else if (kind === 'describe') drawDescribe(svg, fig.clientWidth, fig.clientHeight, ds);
    else drawScatter(svg, fig.clientWidth, fig.clientHeight, ds);
  }

  function showTip(html: string, cx: number, cy: number, W: number) {
    const tip = $('da-tip');
    tip.innerHTML = html;
    tip.hidden = false;
    tip.style.left = Math.min(Math.max(cx, tip.offsetWidth / 2 + 6), W - tip.offsetWidth / 2 - 6) + 'px';
    tip.style.top = Math.max(cy, tip.offsetHeight + 18) + 'px';
  }
  const unitText = (v: Variable) => (v.unit ? `（${esc(v.unit)}）` : '');

  function drawScatter(svg: SVGSVGElement, W: number, H: number, ds: Dataset) {
    const vx = findVariable(ds, session.x)!, vy = findVariable(ds, session.y)!;
    const { xs, ys, labels } = pairColumns(ds, vx, vy);
    const L = W < 520 ? 52 : 64, R = 18, T = 40, B = 52;
    const tx = niceTicks(Math.min(...xs), Math.max(...xs), W < 520 ? 4 : 6), ty = niceTicks(Math.min(...ys), Math.max(...ys), 5);
    const x0 = tx[0], x1 = tx[tx.length - 1], y0 = ty[0], y1 = ty[ty.length - 1];
    const px = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
    const py = (v: number) => H - B - ((v - y0) / (y1 - y0)) * (H - T - B);
    let s = '';
    ty.forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="#dde2e8"/><text x="${L - 8}" y="${py(v) + 4}" text-anchor="end">${num(v)}</text>`; });
    // 年度は「2,012」のように区切らない
    const xnum = vx.name === '年度' ? (v: number) => String(v) : num;
    tx.forEach((v, i) => {
      s += `<line x1="${px(v)}" x2="${px(v)}" y1="${T}" y2="${H - B}" stroke="#dde2e8" stroke-dasharray="2 4"/>`;
      // いちばん右の目盛りは、はみ出さないように右寄せにする
      if (W >= 520 || i % 2 === 0) s += `<text x="${px(v)}" y="${H - B + 20}" text-anchor="${i === tx.length - 1 ? 'end' : 'middle'}">${xnum(v)}</text>`;
    });
    s += `<text class="da-axis" x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle">${esc(vx.name)}${unitText(vx)} →</text>`;
    s += `<text class="da-axis" x="8" y="20">↑ ${esc(vy.name)}${unitText(vy)}</text>`;
    const on = (i: number) => ui.tapped?.type === 'point' && ui.tapped.i === i;
    // 横軸が年度のとき（1つの都道府県の移り変わり）は、年の順に線でつなぐ
    if (vx.name === '年度') {
      const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
      s += `<polyline points="${order.map((i) => `${px(xs[i])},${py(ys[i])}`).join(' ')}" fill="none" stroke="#2b7de9" stroke-opacity=".5" stroke-width="2"/>`;
    }
    xs.forEach((_, i) => { s += `<circle cx="${px(xs[i])}" cy="${py(ys[i])}" r="${on(i) ? 7 : 5.5}" fill="${on(i) ? '#ef7d1a' : '#2b7de9'}" fill-opacity="${on(i) ? 1 : 0.75}" stroke="#fff" stroke-width="1.5"/>`; });
    // 指で押しやすいように、見た目より大きい当たり判定を重ねる
    xs.forEach((_, i) => { s += `<circle data-t="point" data-i="${i}" cx="${px(xs[i])}" cy="${py(ys[i])}" r="15" fill="transparent" style="cursor:pointer"><title>${esc(labels[i])}</title></circle>`; });
    svg.innerHTML = s;
    if (ui.tapped?.type === 'point' && ui.tapped.i < xs.length) {
      const i = ui.tapped.i;
      showTip(`<b>${esc(labels[i])}</b><br>${esc(vx.name)} ${xnum(xs[i])}${esc(vx.unit)}／${esc(vy.name)} ${num(ys[i])}${esc(vy.unit)}`, px(xs[i]), py(ys[i]), W);
    }
  }

  function drawDescribe(svg: SVGSVGElement, W: number, H: number, ds: Dataset) {
    const d = session.describe()!, v = findVariable(ds, session.x)!, b = d.box;
    const bins: Bin[] = histogram(d.values, currentBinWidth(d.values));
    const showCenters = session.freeLike || session.revealed;
    const L = W < 520 ? 40 : 52, R = 18, T = 40, B = 46, BOX = 74;
    const histBottom = H - B - BOX;
    const x0 = bins[0].from, x1 = bins[bins.length - 1].to;
    const px = (val: number) => L + ((val - x0) / (x1 - x0)) * (W - L - R);
    const maxC = Math.max(...bins.map((x) => x.count));
    const ty = niceTicks(0, maxC, 4).filter((t) => Number.isInteger(t));
    const yTop = ty[ty.length - 1] || 1;
    const py = (c: number) => histBottom - (c / yTop) * (histBottom - T);
    let s = '';
    ty.forEach((t) => { s += `<line x1="${L}" x2="${W - R}" y1="${py(t)}" y2="${py(t)}" stroke="#dde2e8"/><text x="${L - 8}" y="${py(t) + 4}" text-anchor="end">${t}</text>`; });
    bins.forEach((bin, i) => {
      const on = ui.tapped?.type === 'bin' && ui.tapped.i === i;
      const x = px(bin.from), w = px(bin.to) - x;
      if (bin.count) s += `<rect x="${x + 0.5}" y="${py(bin.count)}" width="${Math.max(0, w - 1)}" height="${histBottom - py(bin.count)}" fill="${on ? '#ef7d1a' : '#2b7de9'}" fill-opacity="${on ? 1 : 0.8}"/>`;
      if (bin.count && w >= 18) s += `<text x="${x + w / 2}" y="${py(bin.count) - 5}" text-anchor="middle">${bin.count}</text>`;
      s += `<rect data-t="bin" data-i="${i}" x="${x}" y="${T}" width="${w}" height="${histBottom - T}" fill="transparent" style="cursor:pointer"/>`;
    });
    s += `<line x1="${L}" x2="${W - R}" y1="${histBottom}" y2="${histBottom}" stroke="#94a3b8"/>`;
    // 平均値・中央値の線（確かめた後だけ）
    if (showCenters) {
      const cm = compareMeanMedian(b), up = cm === 'mean';
      s += `<line x1="${px(b.median)}" x2="${px(b.median)}" y1="${T}" y2="${histBottom}" stroke="#1b2430" stroke-width="2"/>`;
      s += `<line x1="${px(b.mean)}" x2="${px(b.mean)}" y1="${T}" y2="${histBottom}" stroke="#ef7d1a" stroke-width="2" stroke-dasharray="5 4"/>`;
      s += `<text x="${px(b.median) + (up ? -6 : 6)}" y="${T + 12}" text-anchor="${up ? 'end' : 'start'}" style="fill:#1b2430;font-weight:700">中央値</text>`;
      s += `<text x="${px(b.mean) + (up ? 6 : -6)}" y="${T + 28}" text-anchor="${up ? 'start' : 'end'}" style="fill:#c2410c;font-weight:700">平均値</text>`;
    }
    // 箱ひげ図（ヒストグラムと同じ横軸）
    const by = histBottom + BOX / 2 + 4, bh = 26;
    s += `<line x1="${px(b.whiskerLow)}" x2="${px(b.q1)}" y1="${by}" y2="${by}" stroke="#1b2430" stroke-width="1.5"/>`;
    s += `<line x1="${px(b.q3)}" x2="${px(b.whiskerHigh)}" y1="${by}" y2="${by}" stroke="#1b2430" stroke-width="1.5"/>`;
    for (const wv of [b.whiskerLow, b.whiskerHigh]) s += `<line x1="${px(wv)}" x2="${px(wv)}" y1="${by - 9}" y2="${by + 9}" stroke="#1b2430" stroke-width="1.5"/>`;
    s += `<rect x="${px(b.q1)}" y="${by - bh / 2}" width="${Math.max(1, px(b.q3) - px(b.q1))}" height="${bh}" fill="#e7f0fd" stroke="#1b2430" stroke-width="1.5"/>`;
    s += `<line x1="${px(b.median)}" x2="${px(b.median)}" y1="${by - bh / 2}" y2="${by + bh / 2}" stroke="#1b2430" stroke-width="2.5"/>`;
    if (showCenters) { const mx = px(b.mean); s += `<path d="M${mx - 5} ${by - 5} L${mx + 5} ${by + 5} M${mx + 5} ${by - 5} L${mx - 5} ${by + 5}" stroke="#c2410c" stroke-width="2"/>`; }
    s += outlierMarks(d.box.outliers.map((i) => ({ row: d.rows[i], value: d.values[i] })), px, by);
    // 横軸
    const tx = niceTicks(x0, x1, W < 520 ? 4 : 6).filter((t) => t >= x0 && t <= x1);
    tx.forEach((t) => { s += `<line x1="${px(t)}" x2="${px(t)}" y1="${H - B}" y2="${H - B + 5}" stroke="#94a3b8"/><text x="${px(t)}" y="${H - B + 20}" text-anchor="middle">${num(t)}</text>`; });
    s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#94a3b8"/>`;
    s += `<text class="da-axis" x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${esc(v.name)}${unitText(v)} →</text>`;
    const lab = ds.rows[0]?.label ?? '';
    s += `<text class="da-axis" x="8" y="20">↑ 度数（${lab.endsWith('市') ? '市の数' : /[都道府県]$/.test(lab) ? '都道府県の数' : '件数'}）</text>`;
    svg.innerHTML = s;

    const t = ui.tapped;
    if (t?.type === 'bin' && bins[t.i]) {
      const bin = bins[t.i];
      showTip(`<b>${num(bin.from)}${esc(v.unit)}以上 ${num(bin.to)}${esc(v.unit)}未満</b><br>度数 ${bin.count}`, px((bin.from + bin.to) / 2), py(bin.count), W);
    } else if (t?.type === 'outlier') {
      const value = cellValue(t.i);
      showTip(rowTip(t.i, value), px(value), by, W);
    }
    $('da-bin-note').textContent = `${bins.length}階級`;
  }

  /** データの row 行目の、調べている項目の値 */
  const cellValue = (row: number) => {
    const ds = session.dataset!, v = findVariable(ds, session.x)!;
    return Number(String(ds.rows[row].cells[v.index]).replace(/,/g, ''));
  };

  /** 外れ値の点（見つけたものは塗る。除いたものは点線）と、指で押しやすい当たり判定 */
  function outlierMarks(pts: { row: number; value: number }[], px: (v: number) => number, y: number): string {
    let s = '';
    for (const { row, value } of pts) {
      const key = session.keyOf(row), got = session.found.includes(key), out = session.excluded.includes(key);
      const on = ui.tapped?.type === 'outlier' && ui.tapped.i === row;
      s += out
        ? `<circle cx="${px(value)}" cy="${y}" r="6" fill="#fff" stroke="#94a3b8" stroke-width="2" stroke-dasharray="3 2"/>`
        : `<circle cx="${px(value)}" cy="${y}" r="${on ? 7 : 6}" fill="${got || on ? '#ef7d1a' : '#fff'}" stroke="${got || on ? '#ef7d1a' : '#1b2430'}" stroke-width="2"/>`;
    }
    for (const { row, value } of pts) s += `<circle data-t="outlier" data-i="${row}" cx="${px(value)}" cy="${y}" r="16" fill="transparent" style="cursor:pointer"><title>${esc(session.dataset!.rows[row].label)}</title></circle>`;
    return s;
  }

  /** 点をタップしたときの吹き出し：名前・値と、ほかの文字の列（クラス・備考など） */
  function rowTip(row: number, value: number): string {
    const ds = session.dataset!, v = findVariable(ds, session.x)!, r = ds.rows[row];
    const extra = ds.texts.filter((t) => t.index !== ds.labelIndex && (r.cells[t.index] ?? '').trim())
      .map((t) => `${esc(t.name)}：${esc(r.cells[t.index].trim())}`).join('<br>');
    const out = session.excluded.includes(session.keyOf(row)) ? '（計算から除いています）' : '（外れ値）';
    return `<b>${esc(r.label || `${row + 1}行目`)}</b>${out}<br>${num(value)}${esc(v.unit)}${extra ? `<br>${extra}` : ''}`;
  }

  const SHORT: Record<BuildPart, string> = { median: '中央値', q1: 'Q1', q3: 'Q3', min: '最小値', max: '最大値' };
  /** 箱ひげ図を組み立てる画面：上に点数のカード（並べ替えると順位つき）、下に数直線と組み上がっていく箱ひげ図 */
  function drawBuild(svg: SVGSVGElement, W: number, H: number, ds: Dataset) {
    const d = session.describe(true)!, v = findVariable(ds, session.x)!, b = d.box, built = session.built;
    const order = built.sorted ? session.sortedRows() : d.rows;
    const n = order.length, pad = 10;
    const gap = W < 520 ? 3 : 6, cw = Math.min(64, (W - pad * 2 - gap * (n - 1)) / n), ch = Math.min(64, cw * 1.25);
    const left = (W - (cw * n + gap * (n - 1))) / 2, cardTop = 36;
    const val = (r: number) => Number(String(ds.rows[r].cells[v.index]).replace(/,/g, ''));
    // 見つけた値と、そのカード
    const marks = new Map<number, BuildPart[]>();
    (Object.keys(BUILD_LABEL) as BuildPart[]).forEach((p) => {
      if (!built[p]) return;
      const r = session.builtAt[p] ?? session.expectedRanks(p)[0];
      marks.set(r, [...(marks.get(r) ?? []), p]);
    });
    let s = `<text class="da-axis" x="8" y="20">${built.sorted ? '小さい順に並べた点数（カードをタップ）' : '11人の点数（まだばらばら）'}</text>`;
    order.forEach((row, k) => {
      const x = left + k * (cw + gap), rank = k + 1, found = built.sorted ? marks.get(rank) : undefined;
      const fill = found ? '#fff7ed' : '#ffffff', stroke = found ? '#ef7d1a' : '#94a3b8';
      s += `<rect x="${x}" y="${cardTop}" width="${cw}" height="${ch}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${found ? 2.5 : 1.2}"/>`;
      s += `<text x="${x + cw / 2}" y="${cardTop + ch / 2 + 7}" text-anchor="middle" style="fill:#1b2430;font-size:${Math.max(14, Math.min(22, cw * 0.45))}px;font-weight:700;stroke-width:0">${num(val(row))}</text>`;
      if (built.sorted) s += `<text x="${x + cw / 2}" y="${cardTop - 6}" text-anchor="middle" style="font-size:11px">${rank}</text>`;
      if (found) s += `<text x="${x + cw / 2}" y="${cardTop + ch + 16}" text-anchor="middle" style="fill:#c2410c;font-size:11px;font-weight:700">${found.map((p) => SHORT[p]).join('/')}</text>`;
      if (built.sorted) s += `<rect data-t="card" data-i="${rank}" x="${x}" y="${cardTop}" width="${cw}" height="${ch}" fill="transparent" style="cursor:pointer"><title>${rank}番目（${esc(ds.rows[row].label)}）</title></rect>`;
    });
    // 数直線と、点数ごとの点（同じ点数は積み上げる）
    const axisY = H - 46, x0 = Math.min(0, b.min), x1 = Math.max(10, b.max);
    const px = (val0: number) => 24 + ((val0 - x0) / (x1 - x0)) * (W - 48);
    const ticks = niceTicks(x0, x1, W < 520 ? 5 : 10);
    s += `<line x1="24" x2="${W - 24}" y1="${axisY}" y2="${axisY}" stroke="#94a3b8"/>`;
    ticks.forEach((t) => { s += `<line x1="${px(t)}" x2="${px(t)}" y1="${axisY}" y2="${axisY + 5}" stroke="#94a3b8"/><text x="${px(t)}" y="${axisY + 20}" text-anchor="middle">${num(t)}</text>`; });
    s += `<text class="da-axis" x="${W / 2}" y="${H - 6}" text-anchor="middle">${esc(v.name)}${unitText(v)} →</text>`;
    const stack = new Map<number, number>();
    for (const row of d.rows) {
      const vv = val(row), k = stack.get(vv) ?? 0;
      stack.set(vv, k + 1);
      s += `<circle cx="${px(vv)}" cy="${axisY - 8 - k * 12}" r="5" fill="#2b7de9" fill-opacity=".8"/>`;
    }
    // 組み上がっていく箱ひげ図
    const by = Math.max(cardTop + ch + 40, axisY - 70), bh = 26, ink = '#1b2430';
    const vline = (x: number, h: number, w = 2) => `<line x1="${x}" x2="${x}" y1="${by - h / 2}" y2="${by + h / 2}" stroke="${ink}" stroke-width="${w}"/>`;
    const label = (x: number, t: string, below = false) => `<text x="${x}" y="${below ? by + bh / 2 + 15 : by - bh / 2 - 6}" text-anchor="middle" style="font-size:11px;fill:#c2410c;font-weight:700">${t}</text>`;
    if (built.q1 && built.q3) s += `<rect x="${px(b.q1)}" y="${by - bh / 2}" width="${px(b.q3) - px(b.q1)}" height="${bh}" fill="#e7f0fd" stroke="${ink}" stroke-width="1.5"/>`;
    else { if (built.q1) s += vline(px(b.q1), bh, 1.5); if (built.q3) s += vline(px(b.q3), bh, 1.5); }
    if (built.min) s += `<line x1="${px(b.min)}" x2="${px(b.q1)}" y1="${by}" y2="${by}" stroke="${ink}" stroke-width="1.5"/>` + vline(px(b.min), 16, 1.5);
    if (built.max) s += `<line x1="${px(b.q3)}" x2="${px(b.max)}" y1="${by}" y2="${by}" stroke="${ink}" stroke-width="1.5"/>` + vline(px(b.max), 16, 1.5);
    if (built.median) s += vline(px(b.median), bh, 2.5);
    if (built.median) s += label(px(b.median), `中央値 ${num(b.median)}`);
    if (built.q1) s += label(px(b.q1), `Q1 ${num(b.q1)}`, true);
    if (built.q3) s += label(px(b.q3), `Q3 ${num(b.q3)}`, true);
    if (built.min) s += label(px(b.min), `最小 ${num(b.min)}`);
    if (built.max) s += label(px(b.max), `最大 ${num(b.max)}`);
    svg.innerHTML = s;
  }

  /** グループごとの箱ひげ図（同じ横軸に縦に並べる） */
  function drawGroups(svg: SVGSVGElement, W: number, H: number, ds: Dataset, all: GroupStat[]) {
    const v = findVariable(ds, session.x)!, now = session.groups() ?? [];
    const showMean = session.freeLike || session.revealed;
    const L = 64, R = 18, T = 40, B = 46;
    const lo = Math.min(...all.map((g) => g.box.min)), hi = Math.max(...all.map((g) => g.box.max));
    const tx = niceTicks(lo, hi, W < 520 ? 4 : 5);
    const x0 = tx[0], x1 = tx[tx.length - 1];
    const px = (val: number) => L + ((val - x0) / (x1 - x0)) * (W - L - R);
    const rh = Math.min(64, (H - T - B) / all.length), bh = Math.min(26, rh * 0.5);
    let s = '';
    tx.forEach((t) => { s += `<line x1="${px(t)}" x2="${px(t)}" y1="${T}" y2="${H - B}" stroke="#dde2e8" stroke-dasharray="2 4"/><text x="${px(t)}" y="${H - B + 20}" text-anchor="middle">${num(t)}</text>`; });
    all.forEach((full, gi) => {
      const g = now.find((x) => x.name === full.name) ?? full, b = g.box, cy = T + rh * gi + rh / 2;
      s += `<text x="${L - 10}" y="${cy + 5}" text-anchor="end" class="da-axis">${esc(g.name)}</text>`;
      s += `<line x1="${px(b.whiskerLow)}" x2="${px(b.q1)}" y1="${cy}" y2="${cy}" stroke="#1b2430" stroke-width="1.5"/><line x1="${px(b.q3)}" x2="${px(b.whiskerHigh)}" y1="${cy}" y2="${cy}" stroke="#1b2430" stroke-width="1.5"/>`;
      for (const wv of [b.whiskerLow, b.whiskerHigh]) s += `<line x1="${px(wv)}" x2="${px(wv)}" y1="${cy - bh / 3}" y2="${cy + bh / 3}" stroke="#1b2430" stroke-width="1.5"/>`;
      s += `<rect x="${px(b.q1)}" y="${cy - bh / 2}" width="${Math.max(1, px(b.q3) - px(b.q1))}" height="${bh}" fill="#e7f0fd" stroke="#1b2430" stroke-width="1.5"/>`;
      s += `<line x1="${px(b.median)}" x2="${px(b.median)}" y1="${cy - bh / 2}" y2="${cy + bh / 2}" stroke="#1b2430" stroke-width="2.5"/>`;
      if (showMean) { const mx = px(b.mean); s += `<path d="M${mx - 5} ${cy - 5} L${mx + 5} ${cy + 5} M${mx + 5} ${cy - 5} L${mx - 5} ${cy + 5}" stroke="#c2410c" stroke-width="2"/>`; }
      // 外れ値は、除いた行も含めた判定で描く（除いた点は点線）
      s += outlierMarks(full.box.outliers.map((i) => ({ row: full.rows[i], value: full.values[i] })), px, cy);
    });
    s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#94a3b8"/>`;
    s += `<text class="da-axis" x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${esc(v.name)}${unitText(v)} →</text>`;
    s += `<text class="da-axis" x="8" y="20">${esc(session.group)}ごとの箱ひげ図${showMean ? '（×は平均値）' : ''}</text>`;
    svg.innerHTML = s;
    const t = ui.tapped;
    if (t?.type === 'outlier') {
      const gi = all.findIndex((g) => g.rows.includes(t.i));
      if (gi >= 0) showTip(rowTip(t.i, cellValue(t.i)), px(cellValue(t.i)), T + rh * gi + rh / 2, W);
    }
  }

  $('da-plot').addEventListener('click', (e) => {
    const c = (e.target as Element).closest('[data-i]');
    const type = c?.getAttribute('data-t') as 'point' | 'outlier' | 'bin' | 'card' | null, i = Number(c?.getAttribute('data-i'));
    if (!c || !type) { ui.tapped = null; draw(); return; }
    if (type === 'card') {
      const res = session.tapRank(i);
      if (res.message) ui.buildMsg = { text: res.message + (res.ok && session.allBuilt ? '箱ひげ図の完成です！下の問題に答えよう。' : ''), ok: res.ok };
      render();
      return;
    }
    ui.tapped = ui.tapped?.type === type && ui.tapped.i === i ? null : { type, i };
    if (type === 'outlier' && session.markOutlier(session.keyOf(i))) { render(); return; }
    draw();
  });

  function render() { renderSteps(); renderPanels(); draw(); autoSave(); }
  const ro = new ResizeObserver(() => draw());
  ro.observe($('da-fig'));
  render();
  // 学習記録の書き出し・読み込み（共通ルール §5）。読み込んだら、自動保存を止めて開き直す
  const kirokuBtn = document.getElementById('da-kiroku');
  if (kirokuBtn) mountKirokuMenu(kirokuBtn, { onImported: () => { autosavePaused = true; clearTimeout(saveTimer); location.reload(); } });

  // 共通ルール §2：?scenario= があればそのシナリオ、なければ自由に分析する（前に使ったほう）で始める。
  // どちらも、この端末に途中の記録があれば続きから表示する（シナリオの選択と同じ流れ）
  const first = params.scenario && SCENARIO_LIST.some((x) => x.id === params.scenario) ? params.scenario : autosave.lastFreeKey() ?? FREE.describe;
  sel('da-scenario').value = first;
  sel('da-scenario').dispatchEvent(new Event('change'));
  if (!autosave.available) toast('このブラウザでは自動保存が使えません。こまめに「💾 保存」でJSONファイルを保存してください。');
}
