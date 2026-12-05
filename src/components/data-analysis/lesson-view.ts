// データ分析：図と問題で学ぶシナリオ（量的・質的データ、標準偏差、偏差値）の図。
// 計算はすべてデータから行う（図に書く数値と、問題の答えがずれないように）。
// answered が false のあいだは、問題の答えになる数値（偏差の合計・分散・標準偏差・偏差値）は図に出さない。
import { findText, findVariable, isNumeric, toNumber, type Dataset } from '../../utils/data-analysis/csv.ts';
import { binWidthOptions, histogram, mean, niceTicks, sdP } from '../../utils/data-analysis/stats.ts';
import type { LessonView } from '../../utils/data-analysis/scenarios.ts';
import { drawGraphLesson, type PickState } from './graph-view.ts';
import { drawThirdLesson } from './third-view.ts';
import { drawRegLesson } from './reg-view.ts';
import { drawScaleLesson } from './scale-view.ts';
import { drawTtestLesson } from './ttest-view.ts';
import { chiKey, drawChiLesson } from './chi-view.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const num = (v: number, d = 2) => (Number.isInteger(v) ? v.toLocaleString('ja-JP') : v.toLocaleString('ja-JP', { maximumFractionDigits: d }));
const signed = (v: number) => (v > 0 ? `+${num(v)}` : v < 0 ? `−${num(-v)}` : '0');
const INK = '#1b2430', SUB = '#5b6675', BLUE = '#2b7de9', ORANGE = '#ef7d1a', ORANGE_INK = '#c2410c', LINE = '#dde2e8', AXIS = '#94a3b8';
const text = (x: number, y: number, s: string, opt: { anchor?: 'start' | 'middle' | 'end'; color?: string; bold?: boolean; size?: number } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${opt.anchor ?? 'middle'}" style="${opt.color ? `fill:${opt.color};` : ''}${opt.bold ? 'font-weight:700;' : ''}${opt.size ? `font-size:${opt.size}px;` : ''}">${s}</text>`;

/** 列の名前（数値の列も文字の列も） */
function columnNames(ds: Dataset): string[] {
  const names: string[] = [];
  for (const v of ds.variables) names[v.index] = v.name;
  for (const t of ds.texts) names[t.index] = t.name;
  return [...names].map((n, i) => n ?? `列${i + 1}`);
}

/** 数値の列の値（空欄は除く） */
function numbers(ds: Dataset, col: string): number[] {
  const v = findVariable(ds, col);
  return v ? ds.rows.filter((r) => isNumeric(r.cells[v.index])).map((r) => toNumber(r.cells[v.index])) : [];
}

/** データの表（先頭の数行）。HTMLで返す */
export function lessonTable(ds: Dataset, rows = 8): string {
  const names = columnNames(ds);
  const unit = (n: string) => findVariable(ds, n)?.unit;
  return '<table class="da-table da-lesson-table"><tr>' + names.map((n) => `<th>${esc(n)}${unit(n) ? `<br><small>（${esc(unit(n))}）</small>` : ''}</th>`).join('') + '</tr>' +
    ds.rows.slice(0, rows).map((r) => '<tr>' + names.map((_, i) => `<td>${esc(r.cells[i] ?? '')}</td>`).join('') + '</tr>').join('') +
    `<tr><td colspan="${names.length}" class="da-lesson-more">…（全部で${ds.rows.length}人）</td></tr></table>`;
}

/** 図（SVGの中身）。表のときは空文字 */
export function drawLesson(view: LessonView, ds: Dataset, W: number, H: number, answered: boolean, pick?: PickState): string {
  switch (view.type) {
    case 'table': return '';
    case 'bar': return drawBar(ds, view.col, W, H);
    case 'hist': return drawHist(ds, view.col, W, H);
    case 'spread': return drawSpread(ds, view.col, view.group, view.show, W, H, answered);
    case 'zscore': return drawZ(ds, view.cols, view.target, view.show, W, H, answered);
    // ②グラフの選び方（選んだ選択肢や傾きで描き方が変わる）
    case 'pick': case 'finish': case 'pie3d': case 'tricks':
      return pick ? drawGraphLesson(view, ds, W, H, pick) : '';
    // ⑨第3の変数（正解したかで描き方が変わる）
    case 'tv': case 'tv-z': case 'tv-cmp': case 'tv-rank':
      return drawThirdLesson(view, ds, W, H, (id) => !!pick?.correct(id));
    // ⑩回帰（選んだ線や正解で描き方が変わる）
    case 'rg-guess': case 'rg-lines': case 'rg-line':
      return pick ? drawRegLesson(view, ds, W, H, pick) : '';
    // ⑪尺度（表は lab-ui が HTML で出す）
    case 'ordinal': case 'ruler':
      return drawScaleLesson(view, ds, W, H, (id) => !!pick?.correct(id));
    case 'scales': return '';
    // ⑫t検定
    case 'tgroups': case 'pvalues':
      return drawTtestLesson(view, ds, W, H, []);
    case 'shuffle':
      return drawTtestLesson(view, ds, W, H, pick?.draws?.(`${view.a}×${view.b}`) ?? []);
    // ⑬カイ二乗検定（xsmall は表だけ）
    case 'xsmall': return '';
    case 'xtab': case 'chipvalues':
      return drawChiLesson(view, ds, W, H, []);
    case 'chishuffle':
      return drawChiLesson(view, ds, W, H, pick?.draws?.(chiKey(view)) ?? []);
  }
}

function drawBar(ds: Dataset, col: string, W: number, H: number): string {
  const t = findText(ds, col);
  if (!t) return '';
  const counts = new Map<string, number>();
  for (const r of ds.rows) {
    const v = (r.cells[t.index] ?? '').trim();
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const bars = [...counts].sort((a, b) => b[1] - a[1]);
  const L = 40, R = 16, T = 40, B = 46;
  const ty = niceTicks(0, Math.max(...bars.map((b) => b[1])), 4).filter((v) => Number.isInteger(v));
  const top = ty[ty.length - 1] || 1;
  const py = (c: number) => H - B - (c / top) * (H - T - B);
  const slot = (W - L - R) / bars.length, bw = Math.min(64, slot * 0.6);
  let s = text(8, 20, `↑ 人数（${esc(col)}ごと）`, { anchor: 'start', color: INK, bold: true });
  ty.forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(L - 8, py(v) + 4, String(v), { anchor: 'end' }); });
  bars.forEach(([name, c], i) => {
    const cx = L + slot * i + slot / 2;
    s += `<rect x="${cx - bw / 2}" y="${py(c)}" width="${bw}" height="${H - B - py(c)}" fill="${BLUE}" fill-opacity=".85" rx="3"/>`;
    s += text(cx, py(c) - 6, `${c}人`, { color: INK, bold: true });
    s += text(cx, H - B + 20, esc(name), { color: INK });
  });
  s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${AXIS}"/>`;
  return s;
}

function drawHist(ds: Dataset, col: string, W: number, H: number): string {
  const xs = numbers(ds, col), unit = findVariable(ds, col)?.unit ?? '';
  if (!xs.length) return '';
  const opts = binWidthOptions(xs), bins = histogram(xs, opts[Math.min(1, opts.length - 1)]);
  const L = 40, R = 18, T = 40, B = 46;
  const x0 = bins[0].from, x1 = bins[bins.length - 1].to;
  const px = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const ty = niceTicks(0, Math.max(...bins.map((b) => b.count)), 4).filter((v) => Number.isInteger(v));
  const top = ty[ty.length - 1] || 1;
  const py = (c: number) => H - B - (c / top) * (H - T - B);
  let s = text(8, 20, '↑ 人数', { anchor: 'start', color: INK, bold: true });
  ty.forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(L - 8, py(v) + 4, String(v), { anchor: 'end' }); });
  for (const b of bins) if (b.count) s += `<rect x="${px(b.from) + 0.5}" y="${py(b.count)}" width="${Math.max(0, px(b.to) - px(b.from) - 1)}" height="${H - B - py(b.count)}" fill="${BLUE}" fill-opacity=".8"/>`;
  niceTicks(x0, x1, W < 520 ? 4 : 6).filter((t) => t >= x0 && t <= x1).forEach((t) => { s += text(px(t), H - B + 20, num(t)); });
  s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${AXIS}"/>`;
  s += text((L + W - R) / 2, H - 6, `${esc(col)}${unit ? `（${esc(unit)}）` : ''} →`, { color: INK, bold: true });
  const m = mean(xs), mx = px(m), right = mx < (L + W - R) / 2;
  s += `<line x1="${mx}" x2="${mx}" y1="${T - 6}" y2="${H - B}" stroke="${ORANGE}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
  s += text(mx + (right ? 6 : -6), T + 6, `平均値 ${num(m)}${esc(unit)}`, { anchor: right ? 'start' : 'end', color: ORANGE_INK, bold: true });
  return s;
}

/** グループごとの点・平均値・偏差・偏差の2乗（正方形）・標準偏差 */
function drawSpread(ds: Dataset, col: string, group: string, show: 'mean' | 'dev' | 'square' | 'sd', W: number, H: number, answered: boolean): string {
  const v = findVariable(ds, col), g = findText(ds, group);
  if (!v || !g) return '';
  const unit = v.unit;
  const by = new Map<string, number[]>();
  for (const r of ds.rows) if (isNumeric(r.cells[v.index])) {
    const k = (r.cells[g.index] ?? '').trim();
    by.set(k, [...(by.get(k) ?? []), toNumber(r.cells[v.index])]);
  }
  const groups = [...by].sort((a, b) => a[0].localeCompare(b[0], 'ja'));
  const all = groups.flatMap((x) => x[1]);
  const tx = niceTicks(Math.min(0, ...all), Math.max(...all), 10);
  const x0 = tx[0], x1 = tx[tx.length - 1];
  const L = 16, R = 30, T = 8, B = 24;
  const unitPx = (W - L - R) / (x1 - x0), px = (val: number) => L + (val - x0) * unitPx;
  const rowH = (H - T - B) / groups.length;
  const step = show === 'mean' ? 0 : show === 'dev' ? 1 : show === 'square' ? 2 : 3;
  let s = '';
  groups.forEach(([name, xs], gi) => {
    // 1つの組：上に図（正方形・矢印）、数直線、その下に組の名前と値
    const m = mean(xs), sd = sdP(xs), base = T + rowH * (gi + 1) - 40;
    const varr = xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length;
    // 見出し（組の名前と、わかっている値）
    let head = `<tspan style="fill:${INK};font-weight:700">${esc(name)}</tspan>　平均値 ${num(m)}${esc(unit)}`;
    if (step >= 3 || (step === 2 && answered)) head += `　分散 ${num(varr)}`;
    if (step === 3 && answered) head += `　標準偏差 ${num(sd)}${esc(unit)}`;
    s += `<text x="${L}" y="${base + 34}" text-anchor="start">${head}</text>`;
    // 標準偏差の帯（平均値±標準偏差）
    if (step === 3) s += `<rect x="${px(m - sd)}" y="${base - 30}" width="${px(m + sd) - px(m - sd)}" height="40" fill="${ORANGE}" fill-opacity=".14"/>` +
      text(px(m), base - 34, answered ? `平均値±標準偏差（${num(sd)}${esc(unit)}）` : '平均値±標準偏差', { color: ORANGE_INK, size: 11, bold: true });
    // 数直線
    s += `<line x1="${L}" x2="${W - R}" y1="${base}" y2="${base}" stroke="${AXIS}"/>`;
    tx.forEach((t) => { s += `<line x1="${px(t)}" x2="${px(t)}" y1="${base}" y2="${base + 4}" stroke="${AXIS}"/>` + text(px(t), base + 16, num(t), { size: 11 }); });
    const sorted = [...xs].sort((a, b) => a - b);
    // 偏差の2乗（正方形）：平均値の線から点まで、1辺が偏差の大きさ
    if (step === 2) sorted.forEach((x) => {
      const d = x - m, side = Math.abs(d) * unitPx;
      if (!d) return;
      s += `<rect x="${Math.min(px(x), px(m))}" y="${base - side}" width="${side}" height="${side}" fill="${BLUE}" fill-opacity=".08" stroke="${BLUE}" stroke-width="1.2"/>`;
      s += text(px(x) + (d > 0 ? -4 : 4), base - side + 13, num(d * d), { anchor: d > 0 ? 'end' : 'start', color: BLUE, bold: true, size: 11 });
    });
    // 偏差：平均値から点までの矢印（重ならないように高さをずらす）
    if (step === 1) sorted.forEach((x, k) => {
      const d = x - m, y = base - 16 - k * 16;
      if (!d) { s += text(px(x) + 8, y + 4, '0', { anchor: 'start', color: ORANGE_INK, bold: true, size: 11 }); return; }
      const dir = d > 0 ? 1 : -1;
      s += `<line x1="${px(m)}" x2="${px(x) - dir * 3}" y1="${y}" y2="${y}" stroke="${ORANGE_INK}" stroke-width="1.8"/>` +
        `<path d="M${px(x)} ${y} l${-dir * 7} -4 v8 z" fill="${ORANGE_INK}"/>` +
        `<line x1="${px(x)}" x2="${px(x)}" y1="${y}" y2="${base}" stroke="${ORANGE_INK}" stroke-dasharray="2 3"/>` +
        text(px(x) + dir * 6, y + 4, `${signed(d)}`, { anchor: d > 0 ? 'start' : 'end', color: ORANGE_INK, bold: true, size: 11 });
    });
    if (step === 1 && answered) s += text(W - R, base - 16 - sorted.length * 16 + 4, `偏差の合計 ${num(sorted.reduce((a, x) => a + (x - m), 0))}${esc(unit)}`, { anchor: 'end', color: ORANGE_INK, bold: true, size: 11 });
    // 平均値の線
    s += `<line x1="${px(m)}" x2="${px(m)}" y1="${base - (step === 2 ? Math.min(rowH - 48, (x1 - x0) * unitPx / 2) : step === 1 ? 16 + sorted.length * 16 : 56)}" y2="${base + 4}" stroke="${ORANGE}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
    // 点
    for (const x of xs) s += `<circle cx="${px(x)}" cy="${base}" r="6" fill="${BLUE}" stroke="#fff" stroke-width="1.5"/>`;
  });
  s += text((L + W - R) / 2, H - 6, `${esc(col)}${unit ? `（${esc(unit)}）` : ''} →`, { color: INK, bold: true });
  return s;
}

/** 2つの列のヒストグラムと、ある人の位置。標準偏差の目盛り・偏差値を重ねる */
function drawZ(ds: Dataset, cols: string[], target: string, show: 'raw' | 'sd' | 'score', W: number, H: number, answered: boolean): string {
  const row = ds.rows.find((r) => r.label === target);
  const series = cols.map((c) => ({ c, v: findVariable(ds, c), xs: numbers(ds, c) })).filter((x) => x.v && x.xs.length);
  if (!row || !series.length) return '';
  const all = series.flatMap((x) => x.xs);
  const width = 5;
  const lo = Math.floor(Math.min(...all) / 10) * 10, hi = Math.ceil((Math.max(...all) + 1) / 10) * 10;
  const L = 16, R = 16, T = 20, B = 36;
  const px = (v: number) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  const rowH = (H - T - B) / series.length;
  let s = '';
  series.forEach(({ c, v, xs }, gi) => {
    const unit = v!.unit, m = mean(xs), sd = sdP(xs), me = toNumber(row.cells[v!.index]);
    const z = (me - m) / sd, base = T + rowH * (gi + 1) - 30, top = T + rowH * gi + 30;
    const bins = histogram(xs, width).filter((b) => b.count);
    const maxC = Math.max(...bins.map((b) => b.count));
    const py = (n: number) => base - (n / maxC) * (base - top);
    let head = `<tspan style="fill:${INK};font-weight:700">${esc(c)}</tspan>　平均値 ${num(m)}${esc(unit)}`;
    if (show !== 'raw') head += `　標準偏差 ${num(sd)}${esc(unit)}`;
    if (show !== 'raw' && px(m + sd) - px(m) < 46) head += show === 'score' && answered ? '　<tspan style="fill:#c2410c">（下の数字は偏差値）</tspan>' : '　<tspan style="fill:#c2410c">（下の数字は標準偏差の個数）</tspan>';
    s += `<text x="${L}" y="${T + rowH * gi + 12}" text-anchor="start">${head}</text>`;
    // 平均値±標準偏差の帯
    if (show !== 'raw') s += `<rect x="${px(m - sd)}" y="${top - 6}" width="${px(m + sd) - px(m - sd)}" height="${base - top + 6}" fill="${ORANGE}" fill-opacity=".1"/>`;
    for (const b of bins) s += `<rect x="${px(b.from) + 0.5}" y="${py(b.count)}" width="${Math.max(0, px(b.to) - px(b.from) - 1)}" height="${base - py(b.count)}" fill="${BLUE}" fill-opacity=".55"/>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${base}" y2="${base}" stroke="${AXIS}"/>`;
    // 目盛り：点数。標準偏差の段階からは、平均値±標準偏差の位置にも印
    for (let t = lo; t <= hi; t += 10) s += `<line x1="${px(t)}" x2="${px(t)}" y1="${base}" y2="${base + 4}" stroke="${AXIS}"/>` + text(px(t), base + 15, num(t), { size: 11 });
    // 目盛りの間が狭いときは短く書く（「+1」「60」）
    const narrow = px(m + sd) - px(m) < 46;
    if (show !== 'raw') for (let k = -2; k <= 2; k++) {
      const x = m + k * sd;
      if (x < lo || x > hi) continue;
      const label = show === 'score' && answered ? (narrow ? `${50 + 10 * k}` : `偏差値${50 + 10 * k}`)
        : k === 0 ? '平均' : `${k > 0 ? '+' : '−'}${Math.abs(k)}${narrow ? '' : '個分'}`;
      s += `<line x1="${px(x)}" x2="${px(x)}" y1="${top - 6}" y2="${base}" stroke="${ORANGE}" stroke-dasharray="${k ? '2 3' : '0'}" stroke-width="${k ? 1.2 : 2}"/>` +
        text(px(x), base + 27, label, { color: ORANGE_INK, size: 10, bold: true });
    }
    // 平均値の線（生の点数の段階）
    if (show === 'raw') s += `<line x1="${px(m)}" x2="${px(m)}" y1="${top - 6}" y2="${base}" stroke="${INK}" stroke-width="2"/>` + text(px(m), base + 27, `平均 ${num(m)}`, { color: INK, size: 10, bold: true });
    // その人の位置
    const tx = px(me), right = tx < W - (show === 'score' && answered ? 170 : 110);
    s += `<line x1="${tx}" x2="${tx}" y1="${top - 10}" y2="${base}" stroke="${ORANGE_INK}" stroke-width="3"/>` +
      `<circle cx="${tx}" cy="${top - 10}" r="5" fill="${ORANGE_INK}"/>`;
    const tag = `${esc(target)} ${num(me)}${esc(unit)}` + (show === 'score' && answered ? `（偏差値${num(50 + 10 * z)}）` : '');
    s += text(tx + (right ? 8 : -8), top - 6, tag, { anchor: right ? 'start' : 'end', color: ORANGE_INK, bold: true, size: 12 });
  });
  s += text((L + W - R) / 2, H - 4, '点数（点） →', { color: INK, bold: true });
  return s;
}
