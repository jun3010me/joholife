// データ分析：画面の操作。計算・判定・保存の決まりはすべて utils/data-analysis 側にある。
// 調べ方は2種類：1つの項目（ヒストグラム・箱ひげ図）と、2つの項目（散布図・相関係数）。
import { findVariable, pairColumns, readDataset, type Dataset, type Variable } from '../../utils/data-analysis/csv.ts';
import {
  binWidthOptions, compareMeanMedian, describe as describeStats, formatP, histogram, judgeCorrelation, modalBins, niceTicks, stars,
  type Bin, type CenterComparison,
} from '../../utils/data-analysis/stats.ts';
import { BLANK, SAMPLES, SCENARIO_LIST, canFinishSentence, describeTemplate, sentenceTemplate, type Kind } from '../../utils/data-analysis/scenarios.ts';
import { AnalysisSession, type Prediction } from '../../utils/data-analysis/session.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
/** 数値の表示（整数は3桁区切り、小数は2桁まで） */
const num = (v: number) => (Number.isInteger(v) ? v.toLocaleString('ja-JP') : v.toLocaleString('ja-JP', { maximumFractionDigits: 2 }));
const FREE: Record<Kind, string> = { describe: '__free_describe__', correlation: '__free_correlation__' };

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

/** 共通のダウンロード処理（public/scripts/certificate-download.js をページで読み込む） */
const shared = () => window as unknown as { downloadFileShared?: (blob: Blob, fileName: string) => Promise<void> };

export function mountDataAnalysis(): void {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const sel = (id: string) => $<HTMLSelectElement>(id);
  const session = new AnalysisSession();
  const ui = {
    tapped: null as { type: 'point' | 'outlier' | 'bin'; i: number } | null,
    sentence: '',
    waitingFile: null as string | null,
    binWidth: 0,
    binFor: '' as string,
  };
  const sample = SAMPLES[SCENARIO_LIST[0].sample];

  // ---- シナリオの選択肢 ----
  sel('da-scenario').innerHTML =
    SCENARIO_LIST.map((s) => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('') +
    `<option value="${FREE.describe}">自由に分析する：1つの項目</option><option value="${FREE.correlation}">自由に分析する：2つの項目</option>`;
  $('da-load-sample').textContent = `${sample.title}を読み込む`;
  const toast = (msg: string) => { $('da-toast').textContent = msg; };
  const setSentence = (v: string) => { ui.sentence = v; ($('da-sentence') as HTMLTextAreaElement).value = v; };

  // ---- データの読み込み ----
  function useDataset(ds: Dataset, isSample: boolean) {
    if (ui.waitingFile && ds.fileName === ui.waitingFile) {
      session.attachDataset(ds);   // 読込の続き：項目・予想は保存したときのまま
      ui.waitingFile = null;
    } else {
      session.setDataset(ds);
      setSentence('');
    }
    ui.tapped = null;
    fillMenus(ds);
    $('da-data-note').textContent =
      `${ds.fileName}（${ds.encoding}）を読み込みました：${ds.rows.length}行・${ds.variables.length}個の数値の列` +
      (ds.dropped ? `。「全国」の${ds.dropped}行は分析から除きました。` : '。');
    const credit = $('da-credit');
    credit.hidden = !isSample;
    if (isSample) credit.innerHTML = `${esc(sample.credit)}（<a href="${esc(sample.creditUrl)}" target="_blank" rel="noopener noreferrer">${esc(sample.creditUrl)}</a>）。単位や項目の定義は、同じページの「SSDSEの解説」を参照してください。`;
    render();
  }

  async function loadSample() {
    try {
      const res = await fetch(sample.path);
      if (!res.ok) throw new Error(String(res.status));
      useDataset(readDataset(await res.arrayBuffer(), sample.fileName, { unitOf: sample.unitOf }), true);
    } catch {
      $('da-data-note').textContent = 'サンプルデータを読み込めませんでした。通信の状態を確かめて、もう一度押してください。';
    }
  }

  $('da-load-sample').addEventListener('click', loadSample);
  $<HTMLInputElement>('da-file').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      const isSample = f.name === sample.fileName;
      useDataset(readDataset(await f.arrayBuffer(), f.name, isSample ? { unitOf: sample.unitOf } : {}), isSample);
    } catch (err) {
      $('da-data-note').textContent = `このファイルは読み込めませんでした（${err instanceof Error ? err.message : 'CSV形式か確かめてください'}）。`;
    }
  });

  function fillMenus(ds: Dataset) {
    const groups = new Map<string, string[]>();
    for (const v of ds.variables) groups.set(v.group, [...(groups.get(v.group) ?? []), v.name]);
    const html = '<option value="">選んでください</option>' +
      [...groups].map(([g, names]) => `<optgroup label="${esc(g)}">${names.map((n) => `<option>${esc(n)}</option>`).join('')}</optgroup>`).join('');
    for (const id of ['da-x', 'da-y']) { sel(id).innerHTML = html; sel(id).disabled = false; }
  }

  const onAxis = () => {
    session.setAxes(sel('da-x').value || null, session.kind === 'correlation' ? sel('da-y').value || null : null);
    session.recordFree();
    ui.tapped = null;
    render();
  };
  $('da-x').addEventListener('change', onAxis);
  $('da-y').addEventListener('change', onAxis);
  $('da-bin').addEventListener('change', () => {
    ui.binWidth = Number(sel('da-bin').value);
    session.changeBin(ui.binWidth);
    ui.tapped = null;
    render();
  });

  // ---- シナリオ・予想・答え合わせ・一文 ----
  $('da-scenario').addEventListener('change', (e) => {
    const v = (e.target as HTMLSelectElement).value;
    if (v === FREE.describe) session.start('free', 'describe');
    else if (v === FREE.correlation) session.start('free', 'correlation');
    else session.start('scenario', v);
    setSentence('');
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
  $('da-sentence').addEventListener('input', (e) => { ui.sentence = (e.target as HTMLTextAreaElement).value; renderPanels(); });
  $('da-template').addEventListener('click', () => {
    if (!session.x) return;
    if (session.kind === 'describe') {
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
    const ex = session.scenarioDef?.extra;
    if (!ex) return;
    sel('da-x').value = ex.x;
    if ('y' in ex) sel('da-y').value = ex.y;
    onAxis();
    $('da-fig').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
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
      session.load(JSON.parse(await f.text()));
    } catch (err) {
      toast(err instanceof Error ? err.message : '読み込めませんでした。');
      return;
    }
    ui.tapped = null;
    ui.binFor = '';
    setSentence(session.scenario?.sentence ?? '');
    sel('da-scenario').value = session.mode === 'free' ? FREE[session.kind] : session.scenario?.id ?? '';
    for (const id of ['da-x', 'da-y']) { sel(id).innerHTML = '<option value="">―</option>'; sel(id).disabled = true; }
    $('da-credit').hidden = true;
    ui.waitingFile = session.dataName;
    toast(`${f.name} を読み込みました。`);
    if (session.dataName === sample.fileName) await loadSample();
    else {
      if (session.dataName) $('da-data-note').textContent = `続きをするには、保存したときと同じデータ（${session.dataName}）を「CSVを選ぶ」で読み込み直してください。`;
      render();
    }
  });

  // ---- 表示：シナリオパネル ----
  function renderSteps() {
    const s = session.scenarioDef, cur = session.currentStep();
    $('da-desc').textContent = s ? s.description
      : session.kind === 'describe' ? '好きな項目を1つ選んで、ヒストグラム・箱ひげ図・統計量を確かめられます。'
      : '好きな2つの項目を選んで、散布図と相関係数を確かめられます。';
    $('da-steps').innerHTML = s
      ? s.steps.map((p, i) => `<li class="${i < cur ? 'da-done' : i === cur ? 'da-now' : ''}"><span class="da-num">${i < cur ? '✓' : i + 1}</span><span>${esc(p.title)}</span>${i === cur ? `<span class="da-hint">${esc(p.hint)}</span>` : ''}</li>`).join('')
      : '';
    const bar = $('da-stepbar');
    if (!s) bar.innerHTML = `<span class="da-num">∞</span><div><b>自由に分析する</b><span>${session.kind === 'describe' ? '1つの項目' : '2つの項目'}（タップでシナリオを選べます）</span></div>`;
    else if (cur >= s.steps.length) bar.innerHTML = '<span class="da-num">✓</span><div><b>シナリオ完了</b><span>他の項目も調べてみよう</span></div>';
    else bar.innerHTML = `<span class="da-num">${cur + 1}</span><div><b>${esc(s.steps[cur].title)}</b><span>${esc(s.steps[cur].hint)}</span></div>`;
  }

  // ---- 表示：操作と結果 ----
  function renderPanels() {
    const kind = session.kind, free = session.mode === 'free', ready = session.ready, ds = session.dataset;
    $('da-x-label').textContent = kind === 'describe' ? '調べる品目' : '横軸';
    $('da-y-wrap').hidden = kind === 'describe';
    $('da-x-wrap').classList.toggle('da-wide', kind === 'describe');
    if (ds) { sel('da-x').value = session.x ?? ''; sel('da-y').value = session.y ?? ''; }

    // 予想
    $('da-predict-box').hidden = free;
    $('da-predict-title').textContent = kind === 'describe' ? '平均値と中央値、どちらが大きい？' : 'どんな関係がありそう？';
    $('da-predict-note').textContent = kind === 'describe' ? 'ヒストグラムの形を見て、予想を選んでください。' : '散布図の点の並び方を見て、予想を選んでください。';
    $('da-reveal').textContent = kind === 'describe' ? '平均値と中央値を確かめる' : '相関係数を確かめる';
    const s = session.scenarioDef, waitBin = kind === 'describe' && s && !session.scenario?.completed && session.onScenarioTarget && !session.binChanged;
    const canPredict = ready && !waitBin;
    $('da-predict').innerHTML = PREDICTIONS[kind].map((p) =>
      `<button type="button" class="da-btn${session.prediction === p.id ? ' da-on' : ''}" data-p="${p.id}" aria-pressed="${session.prediction === p.id}" ${canPredict ? '' : 'disabled'}>${p.icon ? `<svg viewBox="0 0 44 30" aria-hidden="true">${p.icon}</svg>` : ''}${p.label}</button>`).join('');
    $<HTMLButtonElement>('da-reveal').disabled = !(ready && session.prediction) || session.revealed;

    const show = ready && (free || session.revealed);
    const correct = session.predictionCorrect();
    const cmp = free || correct === null ? '' : correct ? '<p class="da-note">予想どおりでした。</p>' : '<p class="da-note">予想と違いました。グラフをもう一度見てみよう。</p>';
    $('da-result-title').textContent = kind === 'describe' ? '代表値と散布度' : '相関係数';
    $('da-stat-box').hidden = true;
    $('da-freq-box').hidden = kind !== 'describe' || !ready;

    if (kind === 'describe') renderDescribeResult(show, cmp);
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
    ($('da-sentence') as HTMLTextAreaElement).placeholder = kind === 'describe'
      ? '例：〇〇の支出は、平均値が中央値より△△。□□市は外れ値で…' : '例：〇〇の支出が多い市ほど、△△の支出も多い傾向がある。';
    ($('da-sentence') as HTMLTextAreaElement).readOnly = done;
    $<HTMLButtonElement>('da-template').disabled = done || !session.revealed;
    $<HTMLButtonElement>('da-finish').disabled = done || !canFinishSentence(ui.sentence) || cur !== lastStep;
    const ex = s?.extra;
    const exLabel = ex ? ('y' in ex ? `${ex.x} × ${ex.y}` : ex.x) : '';
    $('da-done').innerHTML = done && ex
      ? `<div class="da-card da-clear"><b>シナリオ完了です。</b><p class="da-note" style="margin:4px 0 8px">${esc(ex.text)}</p><button class="da-btn" type="button" id="da-extra">${esc(exLabel)} を表示</button></div>`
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
    const names = session.outlierNames(d);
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
      `<p class="da-verdict">${CENTER_TEXT[compareMeanMedian(b)]}</p>${cmp}${foundHtml}` +
      '<div class="da-scroll" style="margin-top:8px"><table class="da-table da-kv">' +
      row('データ数', String(b.n)) + row('標準偏差', f(b.sd)) + row('最小値', f(b.min)) + row('第1四分位数', f(b.q1)) +
      row('第3四分位数', f(b.q3)) + row('最大値', f(b.max)) + row('四分位範囲', f(b.iqr)) + row('最も度数が多い階級', modal) +
      '</table></div><p class="da-note" style="margin-top:6px">標準偏差はSTDEV.P、四分位数はQUARTILE.INCと同じ求め方です。金額はほとんど同じ値にならないので、最頻値のかわりに度数が最も多い階級を示しています。</p>';
  }

  function renderHistory() {
    const desc = session.explored.flatMap((e) => (e.kind === 'describe' ? [e] : []));
    const corr = session.explored.flatMap((e) => (e.kind === 'describe' ? [] : [e]));
    $('da-hist-box').hidden = !session.explored.length;
    let h = '';
    if (desc.length) h += '<table class="da-table" style="margin-bottom:10px"><tr><th>品目</th><th>平均値</th><th>中央値</th><th>標準偏差</th><th>外れ値</th></tr>' +
      desc.map((e) => `<tr><td>${esc(e.x)}</td><td>${num(+e.mean.toFixed(2))}</td><td>${num(+e.median.toFixed(2))}</td><td>${num(+e.sd.toFixed(2))}</td><td style="text-align:left">${esc(e.outliers.join('、') || 'なし')}</td></tr>`).join('') + '</table>';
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
    $('da-bin-row').hidden = kind !== 'describe' || !session.ready;
    if (!ds || !session.ready) {
      svg.innerHTML = '';
      empty.hidden = false;
      empty.textContent = !ds ? 'データを読み込むと、ここにグラフが表示されます。'
        : kind === 'describe' ? '調べる品目を選ぶと、ヒストグラムと箱ひげ図が表示されます。'
        : session.x && session.x === session.y ? '横軸と縦軸には、別々の項目を選んでください。'
        : '横軸と縦軸の項目を選ぶと、散布図が表示されます。';
      return;
    }
    empty.hidden = true;
    if (kind === 'describe') drawDescribe(svg, fig.clientWidth, fig.clientHeight, ds);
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
    tx.forEach((v, i) => {
      s += `<line x1="${px(v)}" x2="${px(v)}" y1="${T}" y2="${H - B}" stroke="#dde2e8" stroke-dasharray="2 4"/>`;
      if (W >= 520 || i % 2 === 0) s += `<text x="${px(v)}" y="${H - B + 20}" text-anchor="middle">${num(v)}</text>`;
    });
    s += `<text class="da-axis" x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle">${esc(vx.name)}${unitText(vx)} →</text>`;
    s += `<text class="da-axis" x="8" y="20">↑ ${esc(vy.name)}${unitText(vy)}</text>`;
    const on = (i: number) => ui.tapped?.type === 'point' && ui.tapped.i === i;
    xs.forEach((_, i) => { s += `<circle cx="${px(xs[i])}" cy="${py(ys[i])}" r="${on(i) ? 7 : 5.5}" fill="${on(i) ? '#ef7d1a' : '#2b7de9'}" fill-opacity="${on(i) ? 1 : 0.75}" stroke="#fff" stroke-width="1.5"/>`; });
    // 指で押しやすいように、見た目より大きい当たり判定を重ねる
    xs.forEach((_, i) => { s += `<circle data-t="point" data-i="${i}" cx="${px(xs[i])}" cy="${py(ys[i])}" r="15" fill="transparent" style="cursor:pointer"><title>${esc(labels[i])}</title></circle>`; });
    svg.innerHTML = s;
    if (ui.tapped?.type === 'point' && ui.tapped.i < xs.length) {
      const i = ui.tapped.i;
      showTip(`<b>${esc(labels[i])}</b><br>${esc(vx.name)} ${num(xs[i])}${esc(vx.unit)}／${esc(vy.name)} ${num(ys[i])}${esc(vy.unit)}`, px(xs[i]), py(ys[i]), W);
    }
  }

  function drawDescribe(svg: SVGSVGElement, W: number, H: number, ds: Dataset) {
    const d = session.describe()!, v = findVariable(ds, session.x)!, b = d.box;
    const bins: Bin[] = histogram(d.values, currentBinWidth(d.values));
    const showCenters = session.mode === 'free' || session.revealed;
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
    b.outliers.forEach((i) => {
      const key = session.keyOf(i, d), got = session.found.includes(key), on = ui.tapped?.type === 'outlier' && ui.tapped.i === i;
      s += `<circle cx="${px(d.values[i])}" cy="${by}" r="${on ? 7 : 6}" fill="${got || on ? '#ef7d1a' : '#fff'}" stroke="${got || on ? '#ef7d1a' : '#1b2430'}" stroke-width="2"/>`;
    });
    b.outliers.forEach((i) => { s += `<circle data-t="outlier" data-i="${i}" cx="${px(d.values[i])}" cy="${by}" r="16" fill="transparent" style="cursor:pointer"><title>${esc(d.labels[i])}</title></circle>`; });
    // 横軸
    const tx = niceTicks(x0, x1, W < 520 ? 4 : 6).filter((t) => t >= x0 && t <= x1);
    tx.forEach((t) => { s += `<line x1="${px(t)}" x2="${px(t)}" y1="${H - B}" y2="${H - B + 5}" stroke="#94a3b8"/><text x="${px(t)}" y="${H - B + 20}" text-anchor="middle">${num(t)}</text>`; });
    s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#94a3b8"/>`;
    s += `<text class="da-axis" x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${esc(v.name)}${unitText(v)} →</text>`;
    s += `<text class="da-axis" x="8" y="20">↑ 度数（${ds.rows[0]?.label?.endsWith('市') ? '市の数' : '件数'}）</text>`;
    svg.innerHTML = s;

    const t = ui.tapped;
    if (t?.type === 'bin' && bins[t.i]) {
      const bin = bins[t.i];
      showTip(`<b>${num(bin.from)}${esc(v.unit)}以上 ${num(bin.to)}${esc(v.unit)}未満</b><br>度数 ${bin.count}`, px((bin.from + bin.to) / 2), py(bin.count), W);
    } else if (t?.type === 'outlier') {
      showTip(`<b>${esc(d.labels[t.i] || `${t.i + 1}行目`)}</b>（外れ値）<br>${num(d.values[t.i])}${esc(v.unit)}`, px(d.values[t.i]), by, W);
    }
    $('da-bin-note').textContent = `${bins.length}階級`;
  }

  $('da-plot').addEventListener('click', (e) => {
    const c = (e.target as Element).closest('[data-i]');
    const type = c?.getAttribute('data-t') as 'point' | 'outlier' | 'bin' | null, i = Number(c?.getAttribute('data-i'));
    if (!c || !type) { ui.tapped = null; draw(); return; }
    ui.tapped = ui.tapped?.type === type && ui.tapped.i === i ? null : { type, i };
    if (type === 'outlier' && session.markOutlier(session.keyOf(i))) { render(); return; }
    draw();
  });

  function render() { renderSteps(); renderPanels(); draw(); }
  const ro = new ResizeObserver(() => draw());
  ro.observe($('da-fig'));
  render();
}
