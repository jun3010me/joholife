// データ分析：画面の操作。計算・判定・保存の決まりはすべて utils/data-analysis 側にある。
import { findVariable, pairColumns, readDataset, type Dataset } from '../../utils/data-analysis/csv.ts';
import { describe, directionOf, formatP, judgeCorrelation, niceTicks, stars, type Direction } from '../../utils/data-analysis/stats.ts';
import { BLANK, SAMPLES, SCENARIO_LIST, canFinishSentence, sentenceTemplate } from '../../utils/data-analysis/scenarios.ts';
import { AnalysisSession } from '../../utils/data-analysis/session.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const yen = (v: number) => Math.round(v).toLocaleString('ja-JP');
const FREE = '__free__';

const PREDICTIONS: { id: Direction; label: string; icon: string }[] = [
  { id: 'pos', label: '正の相関がありそう', icon: '<path d="M4 26 L40 4" stroke="currentColor" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" fill="none"/>' },
  { id: 'neg', label: '負の相関がありそう', icon: '<path d="M4 4 L40 26" stroke="currentColor" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" fill="none"/>' },
  { id: 'none', label: '関係なさそう', icon: '<g fill="currentColor">' + [[6, 8], [30, 6], [18, 22], [38, 20], [12, 16], [26, 14]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.8"/>`).join('') + '</g>' },
];

/** 共通のダウンロード処理（public/scripts/certificate-download.js をページで読み込む） */
const shared = () => window as unknown as { downloadFileShared?: (blob: Blob, fileName: string) => Promise<void> };

export function mountDataAnalysis(): void {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const session = new AnalysisSession();
  const ui = { tapped: null as number | null, sentence: '', waitingFile: null as string | null };
  const sample = SAMPLES[SCENARIO_LIST[0].sample];

  // ---- シナリオの選択肢 ----
  $<HTMLSelectElement>('da-scenario').innerHTML =
    SCENARIO_LIST.map((s) => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('') +
    `<option value="${FREE}">自由に分析する（シナリオなし）</option>`;
  $('da-load-sample').textContent = `${sample.title}を読み込む`;

  const toast = (msg: string) => { $('da-toast').textContent = msg; };

  // ---- データの読み込み ----
  function useDataset(ds: Dataset, isSample: boolean) {
    if (ui.waitingFile && ds.fileName === ui.waitingFile) {
      session.attachDataset(ds);   // 読込の続き：軸・予想は保存したときのまま
      ui.waitingFile = null;
    } else {
      session.setDataset(ds);
      ui.sentence = '';
      ($('da-sentence') as HTMLTextAreaElement).value = '';
    }
    ui.tapped = null;
    fillAxisMenus(ds);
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

  function fillAxisMenus(ds: Dataset) {
    const groups = new Map<string, string[]>();
    for (const v of ds.variables) groups.set(v.group, [...(groups.get(v.group) ?? []), v.name]);
    const html = '<option value="">選んでください</option>' +
      [...groups].map(([g, names]) => `<optgroup label="${esc(g)}">${names.map((n) => `<option>${esc(n)}</option>`).join('')}</optgroup>`).join('');
    for (const id of ['da-x', 'da-y']) { const s = $<HTMLSelectElement>(id); s.innerHTML = html; s.disabled = false; }
  }

  const onAxis = () => {
    session.setAxes($<HTMLSelectElement>('da-x').value || null, $<HTMLSelectElement>('da-y').value || null);
    session.recordFree();
    ui.tapped = null;
    render();
  };
  $('da-x').addEventListener('change', onAxis);
  $('da-y').addEventListener('change', onAxis);

  // ---- シナリオ・予想・答え合わせ・一文 ----
  $('da-scenario').addEventListener('change', (e) => {
    const v = (e.target as HTMLSelectElement).value;
    if (v === FREE) session.start('free'); else session.start('scenario', v);
    ui.sentence = ''; ($('da-sentence') as HTMLTextAreaElement).value = '';
    session.recordFree();
    render();
  });
  $('da-predict').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-p]');
    if (!b || b.disabled) return;
    session.predict(b.dataset.p as Direction);
    render();
  });
  $('da-reveal').addEventListener('click', () => { session.reveal(); render(); });
  $('da-sentence').addEventListener('input', (e) => { ui.sentence = (e.target as HTMLTextAreaElement).value; renderPanels(); });
  $('da-template').addEventListener('click', () => {
    const c = session.correlation();
    if (!c || !session.x || !session.y) return;
    ui.sentence = sentenceTemplate(session.x, session.y, c.r);
    ($('da-sentence') as HTMLTextAreaElement).value = ui.sentence;
    renderPanels();
  });
  $('da-finish').addEventListener('click', () => { if (session.finish(ui.sentence)) render(); });
  $('da-done').addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id !== 'da-extra') return;
    const ex = session.scenarioDef?.extra;
    if (!ex) return;
    $<HTMLSelectElement>('da-x').value = ex.x; $<HTMLSelectElement>('da-y').value = ex.y;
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
    ui.sentence = session.scenario?.sentence ?? '';
    ($('da-sentence') as HTMLTextAreaElement).value = ui.sentence;
    $<HTMLSelectElement>('da-scenario').value = session.mode === 'free' ? FREE : session.scenario?.id ?? '';
    for (const id of ['da-x', 'da-y']) { const s = $<HTMLSelectElement>(id); s.innerHTML = '<option value="">―</option>'; s.disabled = true; }
    $('da-credit').hidden = true;
    ui.waitingFile = session.dataName;
    toast(`${f.name} を読み込みました。`);
    if (session.dataName === sample.fileName) await loadSample();
    else {
      if (session.dataName) $('da-data-note').textContent = `続きをするには、保存したときと同じデータ（${session.dataName}）を「CSVを選ぶ」で読み込み直してください。`;
      render();
    }
  });

  // ---- 表示 ----
  function renderSteps() {
    const s = session.scenarioDef, cur = session.currentStep();
    $('da-desc').textContent = s ? s.description : '好きな2つの変数を選んで、散布図と相関係数を確かめられます。';
    $('da-steps').innerHTML = s
      ? s.steps.map((p, i) => `<li class="${i < cur ? 'da-done' : i === cur ? 'da-now' : ''}"><span class="da-num">${i < cur ? '✓' : i + 1}</span><span>${esc(p.title)}</span>${i === cur ? `<span class="da-hint">${esc(p.hint)}</span>` : ''}</li>`).join('')
      : '';
    const bar = $('da-stepbar');
    if (!s) bar.innerHTML = '<span class="da-num">∞</span><div><b>自由に分析する</b><span>好きな2つの変数を選べます（タップで手順を表示）</span></div>';
    else if (cur >= s.steps.length) bar.innerHTML = '<span class="da-num">✓</span><div><b>シナリオ完了</b><span>他の組み合わせも調べてみよう</span></div>';
    else bar.innerHTML = `<span class="da-num">${cur + 1}</span><div><b>${esc(s.steps[cur].title)}</b><span>${esc(s.steps[cur].hint)}</span></div>`;
  }

  function renderPanels() {
    const free = session.mode === 'free', ready = session.ready;
    const show = ready && (free || session.revealed);
    const ds = session.dataset;
    $('da-predict-box').hidden = free;
    $('da-predict').innerHTML = PREDICTIONS.map((p) =>
      `<button type="button" class="da-btn${session.prediction === p.id ? ' da-on' : ''}" data-p="${p.id}" aria-pressed="${session.prediction === p.id}" ${ready ? '' : 'disabled'}><svg viewBox="0 0 44 30" aria-hidden="true">${p.icon}</svg>${p.label}</button>`).join('');
    $<HTMLButtonElement>('da-reveal').disabled = !(ready && session.prediction) || session.revealed;

    const c = show ? session.correlation() : null;
    if (c && ds) {
      const vx = findVariable(ds, session.x)!, vy = findVariable(ds, session.y)!;
      const { xs, ys } = pairColumns(ds, vx, vy);
      const dx = describe(xs), dy = describe(ys);
      const cmp = free || !session.prediction ? ''
        : session.prediction === directionOf(c.r) ? '<p class="da-note">予想どおりでした。</p>' : '<p class="da-note">予想と違いました。散布図をもう一度見てみよう。</p>';
      $('da-r').innerHTML = `<div class="da-big">r = ${c.r.toFixed(2)}<small>${stars(c.p)}</small></div><p class="da-verdict">${judgeCorrelation(c.r)}</p>${cmp}` +
        `<div class="da-scroll" style="margin-top:8px"><table class="da-table"><tr><th>データ数</th><th>t値</th><th>p値</th></tr><tr><td>${c.n}</td><td>${c.t.toFixed(2)}</td><td>${formatP(c.p)}</td></tr></table></div>` +
        '<p class="da-note" style="margin-top:6px">*p&lt;0.05, **p&lt;0.01, ***p&lt;0.001</p>';
      const fmt = (v: number) => (Math.abs(v) >= 100 ? yen(v) : v.toFixed(2));
      $('da-stat').innerHTML = '<tr><th></th><th>データ数</th><th>平均</th><th>標準偏差</th></tr>' +
        [[vx, dx], [vy, dy]].map(([v, d]) => `<tr><td>${esc((v as typeof vx).name)}</td><td>${(d as typeof dx).n}</td><td>${fmt((d as typeof dx).mean)}</td><td>${fmt((d as typeof dx).sd)}</td></tr>`).join('');
      $('da-stat-box').hidden = false;
    } else {
      $('da-r').innerHTML = `<p class="da-note">${free ? '横軸と縦軸に別々の変数を選んでください。' : '予想を選ぶと、ここで確かめられます。'}</p>`;
      $('da-stat-box').hidden = true;
    }

    const cur = session.currentStep(), done = !!session.scenario?.completed;
    $('da-write-box').hidden = free || cur < 4;
    ($('da-sentence') as HTMLTextAreaElement).readOnly = done;
    $<HTMLButtonElement>('da-template').disabled = done || !session.revealed;
    $<HTMLButtonElement>('da-finish').disabled = done || !canFinishSentence(ui.sentence) || cur !== 4;
    const ex = session.scenarioDef?.extra;
    $('da-done').innerHTML = done && ex
      ? `<div class="da-card da-clear"><b>シナリオ完了です。</b><p class="da-note" style="margin:4px 0 8px">${esc(ex.text)}</p><button class="da-btn" type="button" id="da-extra">${esc(ex.x)} × ${esc(ex.y)} を表示</button></div>`
      : (ui.sentence.includes(BLANK) ? '<p class="da-note" style="margin-top:8px">（　　）の中を埋めてから「書けた」を押そう。</p>' : '');

    $('da-hist-box').hidden = !session.explored.length;
    $('da-hist').innerHTML = '<tr><th>横軸</th><th>縦軸</th><th>相関係数</th><th>判定</th></tr>' +
      session.explored.map((h) => `<tr><td>${esc(h.x)}</td><td>${esc(h.y)}</td><td>${h.r.toFixed(2)}</td><td>${judgeCorrelation(h.r)}</td></tr>`).join('');

    if (ds) { $<HTMLSelectElement>('da-x').value = session.x ?? ''; $<HTMLSelectElement>('da-y').value = session.y ?? ''; }
  }

  function draw() {
    const svg = $('da-plot') as unknown as SVGSVGElement, fig = $('da-fig'), empty = $('da-empty'), tip = $('da-tip');
    const W = fig.clientWidth, H = fig.clientHeight;
    tip.hidden = true;
    const ds = session.dataset;
    if (!ds || !session.ready) {
      svg.innerHTML = '';
      empty.hidden = false;
      empty.textContent = !ds ? 'データを読み込むと、ここに散布図が表示されます。'
        : session.x && session.x === session.y ? '横軸と縦軸には、別々の項目を選んでください。'
        : '横軸と縦軸の項目を選ぶと、散布図が表示されます。';
      return;
    }
    empty.hidden = true;
    const vx = findVariable(ds, session.x)!, vy = findVariable(ds, session.y)!;
    const { xs, ys, labels } = pairColumns(ds, vx, vy);
    const L = W < 520 ? 52 : 64, R = 18, T = 40, B = 52;
    const tx = niceTicks(Math.min(...xs), Math.max(...xs), W < 520 ? 4 : 6), ty = niceTicks(Math.min(...ys), Math.max(...ys), 5);
    const x0 = tx[0], x1 = tx[tx.length - 1], y0 = ty[0], y1 = ty[ty.length - 1];
    const px = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
    const py = (v: number) => H - B - ((v - y0) / (y1 - y0)) * (H - T - B);
    const tick = (v: number) => (Number.isInteger(v) ? yen(v) : String(+v.toPrecision(4)));
    let s = '';
    ty.forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="#dde2e8"/><text x="${L - 8}" y="${py(v) + 4}" text-anchor="end">${tick(v)}</text>`; });
    tx.forEach((v, i) => {
      s += `<line x1="${px(v)}" x2="${px(v)}" y1="${T}" y2="${H - B}" stroke="#dde2e8" stroke-dasharray="2 4"/>`;
      if (W >= 520 || i % 2 === 0) s += `<text x="${px(v)}" y="${H - B + 20}" text-anchor="middle">${tick(v)}</text>`;
    });
    const unit = (v: typeof vx) => (v.unit ? `（${esc(v.unit)}）` : '');
    s += `<text class="da-axis" x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle">${esc(vx.name)}${unit(vx)} →</text>`;
    s += `<text class="da-axis" x="8" y="20">↑ ${esc(vy.name)}${unit(vy)}</text>`;
    xs.forEach((_, i) => {
      const on = ui.tapped === i;
      s += `<circle cx="${px(xs[i])}" cy="${py(ys[i])}" r="${on ? 7 : 5.5}" fill="${on ? '#ef7d1a' : '#2b7de9'}" fill-opacity="${on ? 1 : 0.75}" stroke="#fff" stroke-width="1.5"/>`;
    });
    // 指で押しやすいように、見た目より大きい当たり判定を重ねる
    xs.forEach((_, i) => { s += `<circle data-i="${i}" cx="${px(xs[i])}" cy="${py(ys[i])}" r="15" fill="transparent" style="cursor:pointer"><title>${esc(labels[i])}</title></circle>`; });
    svg.innerHTML = s;
    if (ui.tapped != null && ui.tapped < xs.length) {
      const i = ui.tapped;
      tip.innerHTML = `<b>${esc(labels[i])}</b><br>${esc(vx.name)} ${tick(xs[i])}${esc(vx.unit)}／${esc(vy.name)} ${tick(ys[i])}${esc(vy.unit)}`;
      tip.hidden = false;
      const cx = px(xs[i]), cy = py(ys[i]);
      tip.style.left = Math.min(Math.max(cx, tip.offsetWidth / 2 + 6), W - tip.offsetWidth / 2 - 6) + 'px';
      tip.style.top = Math.max(cy, tip.offsetHeight + 18) + 'px';
    }
  }
  $('da-plot').addEventListener('click', (e) => {
    const c = (e.target as Element).closest('[data-i]');
    const i = c ? Number(c.getAttribute('data-i')) : null;
    ui.tapped = i != null && ui.tapped !== i ? i : null;
    draw();
  });

  function render() { renderSteps(); renderPanels(); draw(); }
  const ro = new ResizeObserver(() => draw());
  ro.observe($('da-fig'));
  render();
}
