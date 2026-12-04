// データ分析②「伝えたいことに合うグラフはどれ？」の図。
// 選んだグラフの種類で、そのままデータを描く（合わないグラフを選んでも描いて、「これで伝わる？」と考えさせる）。
// SVGの中身（文字列）を返す。
import type { Dataset } from '../../utils/data-analysis/csv.ts';
import { graphData, type GraphData } from '../../utils/data-analysis/graph-data.ts';
import { binWidthOptions, histogram, niceTicks } from '../../utils/data-analysis/stats.ts';
import type { GraphKind, LessonView } from '../../utils/data-analysis/scenarios.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const num = (v: number, d = 1) => (Number.isInteger(v) ? v.toLocaleString('ja-JP') : v.toLocaleString('ja-JP', { maximumFractionDigits: d }));
const INK = '#1b2430', SUB = '#5b6675', BLUE = '#2b7de9', ORANGE = '#ef7d1a', ORANGE_INK = '#c2410c', LINE = '#dde2e8', AXIS = '#94a3b8';
/** 分類の色（隣どうしが見分けやすい順） */
const PALETTE = ['#2b7de9', '#ef7d1a', '#1f9e74', '#8b5cf6', '#e0457b', '#0ea5b7', '#c9a227', '#8d6e63', '#a3a3a3'];
const text = (x: number, y: number, s: string, opt: { anchor?: 'start' | 'middle' | 'end'; color?: string; bold?: boolean; size?: number; rotate?: number } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${opt.anchor ?? 'middle'}"${opt.rotate ? ` transform="rotate(${opt.rotate} ${x} ${y})"` : ''} style="${opt.color ? `fill:${opt.color};` : ''}${opt.bold ? 'font-weight:700;' : ''}${opt.size ? `font-size:${opt.size}px;` : ''}">${s}</text>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" fill="${fill}"${extra}/>`;

export interface PickState {
  /** 問題で選んだ選択肢（まだ選んでいなければ undefined） */
  pick: (id: string) => number | undefined;
  correct: (id: string) => boolean;
  /** 立体の円グラフの傾き（0：真上から＝ふつうの円グラフ、1：いちばん傾ける） */
  tilt: number;
  /** ⑫t検定：いまのページで引いたくじの差（キーは「C組×F組」の形） */
  draws?: (key: string) => number[];
}

export function drawGraphLesson(view: LessonView, ds: Dataset, W: number, H: number, st: PickState): string {
  switch (view.type) {
    case 'pick': {
      const d = graphData(ds, view.data), c = st.pick(view.q);
      if (!d) return '';
      if (c === undefined) return text(W / 2, H / 2, 'グラフを選ぶと、ここに描かれます', { color: SUB, size: 15 });
      const kind = view.kinds[c], ok = st.correct(view.q);
      return drawKind(kind, d, 0, 0, W, H) + credit(d, ds, W, H) +
        (ok ? '' : text(8, H - 6, '🤔 これで伝わる？', { anchor: 'start', color: ORANGE_INK, bold: true, size: 13 }));
    }
    case 'finish': {
      const d = graphData(ds, view.data);
      if (!d || d.kind !== 'cat') return '';
      const has = (id: string) => st.correct(id);
      return drawFinish(d, view.adds, W, H, { title: has('fin-title'), axis: has('fin-axis'), unit: has('fin-unit'), source: has('fin-source') });
    }
    case 'pie3d':
      return drawPie3d(view.labels, view.values, view.front, W, H, st.tilt, st.correct(view.answer));
    case 'tricks':
      return drawTricks(view, W, H, st);
    default:
      return '';
  }
}

/** 出典（グラフの右下） */
function credit(d: GraphData, ds: Dataset, W: number, H: number): string {
  const c = d.kind === 'cat' && d.credit ? d.credit : `出典：${ds.fileName.replace(/\.csv$/i, '')}`;
  return text(W - 8, H - 6, esc(c), { anchor: 'end', size: 10 });
}

// ---- 選んだ種類で描く ----

interface Series { labels: string[]; unit: string; series: { name: string; values: number[] }[]; ordered: boolean }
function toSeries(d: GraphData): Series {
  if (d.kind === 'cat') return { labels: d.labels, unit: d.unit, series: [{ name: d.name, values: d.values }], ordered: d.ordered };
  if (d.kind === 'share') return { labels: d.cats, unit: '%', series: d.rows.map((r) => ({ name: r.name, values: r.pct })), ordered: false };
  return { labels: d.labels, unit: d.unit, series: [{ name: d.x, values: d.xs }, { name: d.y, values: d.ys }], ordered: false };
}

function drawKind(kind: GraphKind, d: GraphData, x: number, y: number, W: number, H: number): string {
  const s = toSeries(d);
  switch (kind) {
    case 'bar': return drawBars(s, x, y, W, H);
    case 'line': return drawLines(s, W, H);
    case 'pie': return drawPies(s, W, H);
    case 'band': return drawBands(s, W, H);
    case 'hist': return drawHistogram(s, W, H);
    case 'scatter': return d.kind === 'pair' ? drawScatter(d, W, H) : '';
  }
}

/** 凡例（系列が2つ以上のとき） */
function legend(names: string[], x: number, y: number, W: number, colors = PALETTE): string {
  let s = '', cx = x, cy = y;
  names.forEach((n, i) => {
    const w = 22 + n.length * 12;
    if (cx + w > W - 8 && cx > x) { cx = x; cy += 18; }
    s += rect(cx, cy - 10, 12, 12, colors[i % colors.length], ' rx="2"') + text(cx + 16, cy, esc(n), { anchor: 'start', size: 12, color: INK });
    cx += w + 8;
  });
  return s;
}
const legendHeight = (names: string[], W: number) => {
  let rows = 1, cx = 0;
  for (const n of names) { const w = 30 + n.length * 12; if (cx + w > W - 24 && cx > 0) { rows++; cx = 0; } cx += w; }
  return rows * 18;
};

/** 横棒グラフ（項目名が長くてもスマホで読めるように横向き）。系列が2つ以上なら並べる */
function drawBars(s: Series, x0: number, y0: number, W: number, H: number, opt: { unitText?: boolean } = {}): string {
  const multi = s.series.length > 1;
  const T = y0 + 16 + (multi ? legendHeight(s.series.map((x) => x.name), W) : 0), B = 34;
  const n = s.labels.length, rowH = (H - T - B) / n;
  const showLabel = rowH >= 11;
  const L = showLabel ? Math.min(W * 0.32, 16 + Math.max(...s.labels.map((l) => l.length)) * 12) : 16, R = 46;
  const all = s.series.flatMap((x) => x.values);
  const ticks = niceTicks(0, Math.max(...all), W < 520 ? 3 : 5), top = ticks[ticks.length - 1];
  const px = (v: number) => x0 + L + (v / top) * (W - L - R);
  let out = multi ? legend(s.series.map((x) => x.name), x0 + 8, y0 + 14, W) : '';
  ticks.forEach((t) => { out += `<line x1="${px(t)}" x2="${px(t)}" y1="${T}" y2="${H - B}" stroke="${LINE}"/>` + text(px(t), H - B + 16, num(t), { size: 11 }); });
  const bh = Math.max(1, (rowH * 0.72) / s.series.length);
  s.labels.forEach((lab, i) => {
    const cy = T + rowH * i + rowH * 0.14;
    if (showLabel) out += text(x0 + L - 6, T + rowH * (i + 0.5) + 4, esc(lab), { anchor: 'end', size: Math.min(12, rowH - 1), color: INK });
    s.series.forEach((se, k) => {
      const v = se.values[i];
      out += rect(px(0), cy + bh * k, px(v) - px(0), bh - (multi ? 1 : 0), PALETTE[multi ? k : 0], ' fill-opacity=".85"');
      if (!multi && rowH >= 16) out += text(px(v) + 4, cy + bh / 2 + 4, num(v) + (opt.unitText === false ? '' : esc(s.unit === '%' ? '%' : '')), { anchor: 'start', size: 11, color: INK });
    });
  });
  if (!showLabel) out += text(x0 + 10, T + (H - T - B) / 2, `（${n}件）`, { anchor: 'start', size: 11, rotate: -90 });
  out += `<line x1="${px(0)}" x2="${px(0)}" y1="${T}" y2="${H - B}" stroke="${AXIS}"/>`;
  if (s.unit) out += text(W - 8, T - 4, `（${esc(s.unit)}）`, { anchor: 'end', size: 11 });
  return out;
}

/** 横軸の項目名。間が狭いときは斜めにする */
function xLabels(labels: string[], px: (i: number) => number, y: number, slot: number): string {
  const longest = Math.max(...labels.map((l) => l.length)) * 11;
  const step = slot < 9 ? Math.ceil(9 / slot) * 4 : 1;   // 47件などは間引く
  const tilt = longest > slot - 2;
  return labels.map((l, i) => (i % step ? '' : text(px(i), y + (tilt ? 4 : 0), esc(l), { anchor: tilt ? 'end' : 'middle', size: 11, rotate: tilt ? -45 : 0 }))).join('');
}

function drawLines(s: Series, W: number, H: number): string {
  const multi = s.series.length > 1;
  const longest = Math.max(...s.labels.map((l) => l.length)) * 11;
  const L = 52, R = 16, T = 20 + (multi ? legendHeight(s.series.map((x) => x.name), W) : 0);
  const slot = (W - L - R) / s.labels.length, B = 24 + (longest > slot - 2 ? Math.min(70, longest * 0.72) : 0);
  const all = s.series.flatMap((x) => x.values);
  const ticks = niceTicks(0, Math.max(...all), 4), top = ticks[ticks.length - 1];
  const px = (i: number) => L + slot * (i + 0.5), py = (v: number) => H - B - (v / top) * (H - T - B);
  let out = multi ? legend(s.series.map((x) => x.name), 8, 18, W) : '';
  ticks.forEach((t) => { out += `<line x1="${L}" x2="${W - R}" y1="${py(t)}" y2="${py(t)}" stroke="${LINE}"/>` + text(L - 6, py(t) + 4, num(t), { anchor: 'end', size: 11 }); });
  if (s.unit) out += text(L - 6, T - 8, `（${esc(s.unit)}）`, { anchor: 'end', size: 11 });
  s.series.forEach((se, k) => {
    const c = PALETTE[k];
    out += `<polyline points="${se.values.map((v, i) => `${px(i)},${py(v)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>`;
    if (slot >= 8) out += se.values.map((v, i) => `<circle cx="${px(i)}" cy="${py(v)}" r="3.5" fill="${c}"/>`).join('');
  });
  out += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${AXIS}"/>`;
  out += xLabels(s.labels, px, H - B + 16, slot);
  return out;
}

/** 扇形（start から end まで。角度は12時の位置から時計回り、ラジアン） */
function sector(cx: number, cy: number, r: number, a0: number, a1: number, fill: string): string {
  if (a1 - a0 >= Math.PI * 2 - 1e-6) return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="#fff"/>`;
  const p = (a: number) => `${cx + r * Math.sin(a)} ${cy - r * Math.cos(a)}`;
  return `<path d="M${cx} ${cy} L${p(a0)} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)} Z" fill="${fill}" stroke="#fff" stroke-width="1"/>`;
}

/** 円グラフ（系列ごとに1つ。2つまで横に並べる） */
function drawPies(s: Series, W: number, H: number): string {
  const series = s.series.slice(0, 2), n = series.length;
  const many = s.labels.length > 12;
  const legendH = many ? 0 : legendHeight(s.labels, W);
  const T = 16 + legendH + (n > 1 ? 18 : 0), B = 22;
  const r = Math.max(30, Math.min((W / n) / 2 - 14, (H - T - B) / 2));
  let out = many ? text(8, 18, `（${s.labels.length}個に分かれています）`, { anchor: 'start', size: 12, color: SUB }) : legend(s.labels, 8, 16, W);
  series.forEach((se, k) => {
    const cx = (W / n) * (k + 0.5), cy = T + (H - T - B) / 2;
    const total = se.values.reduce((a, b) => a + b, 0);
    let a = 0;
    if (n > 1) out += text(cx, T - 4, esc(se.name), { bold: true, color: INK, size: 13 });
    se.values.forEach((v, i) => {
      const da = (v / total) * Math.PI * 2;
      out += sector(cx, cy, r, a, a + da, PALETTE[i % PALETTE.length]);
      const pct = (v / total) * 100, mid = a + da / 2;
      if (pct >= 7 && !many) out += text(cx + r * 0.62 * Math.sin(mid), cy - r * 0.62 * Math.cos(mid) + 4, `${Math.round(pct)}%`, { size: 11, color: INK, bold: true });
      a += da;
    });
  });
  return out;
}

/** 帯グラフ（系列ごとに1本の帯。端をそろえて、区切りの位置で比べる） */
function drawBands(s: Series, W: number, H: number): string {
  const n = s.series.length;
  const T = 16 + legendHeight(s.labels, W) + 8, B = 30;
  const L = Math.min(W * 0.26, 14 + Math.max(...s.series.map((x) => x.name.length)) * 13), R = 14;
  const bandH = Math.min(70, ((H - T - B) / n) * 0.6), gap = ((H - T - B) - bandH * n) / (n + 1);
  const px = (p: number) => L + (p / 100) * (W - L - R);
  let out = legend(s.labels, 8, 16, W);
  [0, 25, 50, 75, 100].forEach((t) => { out += `<line x1="${px(t)}" x2="${px(t)}" y1="${T}" y2="${H - B}" stroke="${LINE}"/>` + text(px(t), H - B + 16, `${t}%`, { size: 11 }); });
  s.series.forEach((se, k) => {
    const y = T + gap * (k + 1) + bandH * k, total = se.values.reduce((a, b) => a + b, 0);
    let acc = 0;
    out += text(L - 6, y + bandH / 2 + 4, esc(se.name), { anchor: 'end', bold: true, color: INK, size: 12 });
    se.values.forEach((v, i) => {
      const p = (v / total) * 100;
      out += rect(px(acc), y, px(acc + p) - px(acc), bandH, PALETTE[i % PALETTE.length], ' stroke="#fff" stroke-width="1"');
      if (px(acc + p) - px(acc) >= 28) out += text((px(acc) + px(acc + p)) / 2, y + bandH / 2 + 4, `${Math.round(p)}%`, { size: 11, color: INK, bold: true });
      acc += p;
    });
  });
  return out;
}

/** ヒストグラム（最初の系列の値で） */
function drawHistogram(s: Series, W: number, H: number): string {
  const xs = s.series[0].values;
  const opts = binWidthOptions(xs), bins = histogram(xs, opts[Math.min(1, opts.length - 1)]);
  const L = 40, R = 18, T = 30, B = 58;
  const x0 = bins[0].from, x1 = bins[bins.length - 1].to;
  const px = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const ty = niceTicks(0, Math.max(...bins.map((b) => b.count)), 4).filter((v) => Number.isInteger(v));
  const top = ty[ty.length - 1] || 1;
  const py = (c: number) => H - B - (c / top) * (H - T - B);
  let out = text(8, 18, '↑ 度数（件数）', { anchor: 'start', color: INK, bold: true, size: 12 });
  ty.forEach((v) => { out += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(L - 8, py(v) + 4, String(v), { anchor: 'end', size: 11 }); });
  for (const b of bins) if (b.count) out += rect(px(b.from) + 0.5, py(b.count), px(b.to) - px(b.from) - 1, H - B - py(b.count), BLUE, ' fill-opacity=".8"');
  niceTicks(x0, x1, W < 520 ? 4 : 6).filter((t) => t >= x0 && t <= x1).forEach((t) => { out += text(px(t), H - B + 16, num(t), { size: 11 }); });
  out += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${AXIS}"/>`;
  out += text((L + W - R) / 2, H - 20, `${esc(s.series[0].name)}${s.unit ? `（${esc(s.unit)}）` : ''} →`, { color: INK, bold: true, size: 12 });
  return out;
}

function drawScatter(d: Extract<GraphData, { kind: 'pair' }>, W: number, H: number): string {
  const L = 56, R = 16, T = 30, B = 58;
  const tx = niceTicks(Math.min(...d.xs), Math.max(...d.xs), W < 520 ? 4 : 6), ty = niceTicks(Math.min(...d.ys), Math.max(...d.ys), 5);
  const px = (v: number) => L + ((v - tx[0]) / (tx[tx.length - 1] - tx[0])) * (W - L - R);
  const py = (v: number) => H - B - ((v - ty[0]) / (ty[ty.length - 1] - ty[0])) * (H - T - B);
  let out = text(8, 18, `↑ ${esc(d.y)}（${esc(d.unit)}）`, { anchor: 'start', color: INK, bold: true, size: 12 });
  ty.forEach((v) => { out += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(L - 6, py(v) + 4, num(v), { anchor: 'end', size: 11 }); });
  tx.forEach((v) => { out += `<line x1="${px(v)}" x2="${px(v)}" y1="${T}" y2="${H - B}" stroke="${LINE}"/>` + text(px(v), H - B + 16, num(v), { size: 11 }); });
  d.xs.forEach((x, i) => { out += `<circle cx="${px(x)}" cy="${py(d.ys[i])}" r="5" fill="${BLUE}" fill-opacity=".75" stroke="#fff"/>`; });
  out += text((L + W - R) / 2, H - 20, `${esc(d.x)}（${esc(d.unit)}） →`, { color: INK, bold: true, size: 12 });
  return out;
}

// ---- グラフの仕上げ ----

function drawFinish(d: Extract<GraphData, { kind: 'cat' }>, adds: { title: string; axis: string; unit: string; source: string }, W: number, H: number, has: Record<'title' | 'axis' | 'unit' | 'source', boolean>): string {
  const T = has.title ? 34 : 0, B = (has.axis ? 20 : 0) + (has.source ? 16 : 0);
  const s: Series = { labels: d.labels, unit: has.unit ? adds.unit : '', series: [{ name: d.name, values: d.values }], ordered: false };
  let out = drawBars(s, 0, T, W, H - B);
  if (has.title) out += text(W / 2, 24, esc(adds.title), { bold: true, color: INK, size: 15 });
  if (has.axis) out += text(W / 2, H - B + 14, `${esc(adds.axis)}${has.unit ? `（${esc(adds.unit)}）` : ''} →`, { bold: true, color: INK, size: 12 });
  if (has.source) out += text(W - 8, H - 4, esc(adds.source), { anchor: 'end', size: 11, color: SUB });
  const left = (['title', 'axis', 'unit', 'source'] as const).filter((k) => !has[k]).length;
  if (left) out += text(W - 8, has.title ? T + 12 : 16, `足りないもの：あと${left}つ`, { anchor: 'end', size: 12, color: ORANGE_INK, bold: true });
  return out;
}

// ---- 立体の円グラフ ----

/**
 * 立体の円グラフ。tilt が大きいほど、上の面を平たくし、厚み（側面）を描き、手前を大きく（遠近感）する。
 * 側面と遠近感の分だけ、手前の項目が実際より大きく見える。tilt = 0 でふつうの円グラフになる
 */
function drawPie3d(labels: string[], values: number[], front: number, W: number, H: number, tilt: number, answered: boolean): string {
  const total = values.reduce((a, b) => a + b, 0);
  const cx = W / 2, rx = Math.min(W / 2 - 20, (H - 60) / (2 * (1 - 0.55 * tilt) + 0.4 * tilt)) * 0.95;
  const ry = rx * (1 - 0.55 * tilt), depth = rx * 0.32 * tilt, cy = 30 + (H - 30 - depth) / 2;
  // 角度は右（3時）から時計回り。sin > 0 が手前（下）
  const persp = (a: number) => 1 + 0.2 * tilt * Math.sin(a);
  const pt = (a: number, dy = 0) => `${(cx + rx * persp(a) * Math.cos(a)).toFixed(1)},${(cy + dy + ry * persp(a) * Math.sin(a)).toFixed(1)}`;
  // 手前の項目の真ん中が、ちょうど手前（90°）にくるように回す
  const before = values.slice(0, front).reduce((a, b) => a + b, 0);
  let a = Math.PI / 2 - ((before + values[front] / 2) / total) * Math.PI * 2;
  const slices = values.map((v, i) => { const a0 = a; a += (v / total) * Math.PI * 2; return { i, a0, a1: a }; });
  const arc = (a0: number, a1: number, dy = 0) => {
    const n = Math.max(2, Math.ceil(((a1 - a0) / Math.PI) * 90)), pts: string[] = [];
    for (let k = 0; k <= n; k++) pts.push(pt(a0 + ((a1 - a0) * k) / n, dy));
    return pts;
  };
  const shade = (hex: string) => `color-mix(in srgb, ${hex} 70%, #000)`;
  let out = '';
  // 側面（手前の半分だけ見える）：奥から順に
  if (depth > 0.5) {
    const walls: string[] = [];
    for (const s of slices) {
      // 手前（sin > 0）の範囲だけ。角度を 0〜2π の周期で、手前の区間 [0, π] と重なる部分を求める
      for (const off of [-2 * Math.PI, 0, 2 * Math.PI]) {
        const b0 = Math.max(s.a0 + off, 0), b1 = Math.min(s.a1 + off, Math.PI);
        if (b1 - b0 > 1e-4) {
          const top = arc(b0, b1), bottom = arc(b0, b1, depth).reverse();
          walls.push(`<polygon points="${[...top, ...bottom].join(' ')}" fill="${shade(PALETTE[s.i % PALETTE.length])}" stroke="#fff" stroke-width=".8"/>`);
        }
      }
    }
    out += walls.join('');
  }
  // 上の面
  for (const s of slices) out += `<polygon points="${cx},${cy} ${arc(s.a0, s.a1).join(' ')}" fill="${PALETTE[s.i % PALETTE.length]}" stroke="#fff" stroke-width="1.2"/>`;
  // 項目名（正解したら割合も）
  for (const s of slices) {
    const m = (s.a0 + s.a1) / 2, k = 0.62 * persp(m);
    const x = cx + rx * k * Math.cos(m), y = cy + ry * k * Math.sin(m);
    out += text(x, y + 4, esc(labels[s.i]), { bold: true, color: INK, size: 12 });
    if (answered) out += text(x, y + 19, `${num((values[s.i] / total) * 100)}%`, { color: INK, size: 12, bold: true });
  }
  out += text(8, 18, answered ? (tilt > 0.02 ? '下のスライダーで、傾きを変えてみよう' : '真上から見ると、ふつうの円グラフ') : '文化祭でやりたい出し物（架空のアンケート）', { anchor: 'start', size: 12, color: SUB, bold: true });
  return out;
}

// ---- 立体の棒グラフと、縦軸が0から始まらない棒グラフ ----

function drawTricks(view: Extract<LessonView, { type: 'tricks' }>, W: number, H: number, st: PickState): string {
  const half = H / 2, pw = W / 2;
  let out = `<line x1="8" x2="${W - 8}" y1="${half}" y2="${half}" stroke="${LINE}" stroke-dasharray="4 4"/>`;
  // 上：立体の棒グラフ（左）と、ふつうの棒グラフ（右、正解後）
  const b = view.bar3d, ok3 = st.correct(b.q);
  out += text(8, 16, '上：立体の棒グラフ', { anchor: 'start', size: 12, bold: true, color: INK });
  out += perspectiveBars(b.labels, b.values, 0, 22, pw, half - 22);
  out += ok3 ? columns(b.labels, b.values, 0, 60, 10, pw, 22, pw, half - 22, true) + text(pw + pw / 2, 16, 'ふつうの棒グラフ', { size: 12, bold: true, color: ORANGE_INK })
    : text(pw + pw / 2, half / 2 + 8, '（正解すると、ここに', { size: 11, color: SUB }) + text(pw + pw / 2, half / 2 + 24, 'ふつうの棒グラフが出ます）', { size: 11, color: SUB });
  // 下：縦軸が途中から（左）と、0から（右、正解後）
  const c = view.cut, okc = st.correct(c.q), hi = Math.max(...c.values);
  out += text(8, half + 16, `下：1日の来店者数（${esc(c.unit)}）`, { anchor: 'start', size: 12, bold: true, color: INK });
  const cutTop = Math.ceil((hi + 1) / 2) * 2;
  out += columns(c.labels, c.values, c.from, cutTop, 2, 0, half + 22, pw, half - 22);
  out += okc ? columns(c.labels, c.values, 0, 120, 20, pw, half + 22, pw, half - 22, true) + text(pw + pw / 2, half + 16, '縦軸を0から', { size: 12, bold: true, color: ORANGE_INK })
    : text(pw + pw / 2, half + half / 2 + 8, '（正解すると、ここに', { size: 11, color: SUB }) + text(pw + pw / 2, half + half / 2 + 24, '0から描いたグラフが出ます）', { size: 11, color: SUB });
  return out;
}

/**
 * 遠近感のある立体の棒グラフ。棒を手前から奥へ斜めに並べ、奥ほど小さく描く。
 * 目盛りはつけない（立体にすると、正しく読める目盛りを置けない）ので、見た目の高さだけで比べることになる
 */
function perspectiveBars(labels: string[], values: number[], x0: number, y0: number, w: number, h: number): string {
  const top = y0 + 6, base = y0 + h - 24, vx = x0 + w * 0.6;
  const s = (z: number) => 1 / (1 + 0.35 * z);
  const k = (base - top) * 0.82 / Math.max(...values);
  const n = values.length, zMax = n - 1 + 0.8;
  // 奥へ行くほど、床の位置を少し上げる
  const yAt = (z: number) => base - (1 - s(z)) * (base - top) * 0.55;
  const fx = (X: number, z: number) => vx + X * w * 0.46 * s(z);
  // 床（手前は枠いっぱい、奥ほど細い台形）
  let out = `<polygon points="${x0 + 4},${yAt(-0.4)} ${x0 + w - 4},${yAt(-0.4)} ${fx(1.5, zMax)},${yAt(zMax)} ${fx(-1.3, zMax)},${yAt(zMax)}" fill="#eef2f7"/>`;
  // 奥から順に描く
  for (let i = n - 1; i >= 0; i--) {
    const X = n === 1 ? 0 : -1 + (2 * i) / (n - 1), sc = s(i);
    const cx = fx(X, i), by = yAt(i), bw = w * 0.17 * sc, bh = values[i] * k * sc, dx = bw * 0.38, dy = bw * 0.3;
    const x = cx - bw / 2, y = by - bh;
    out += `<polygon points="${x + bw},${y} ${x + bw + dx},${y - dy} ${x + bw + dx},${by - dy} ${x + bw},${by}" fill="color-mix(in srgb, ${BLUE} 65%, #000)"/>`;
    out += `<polygon points="${x},${y} ${x + dx},${y - dy} ${x + bw + dx},${y - dy} ${x + bw},${y}" fill="color-mix(in srgb, ${BLUE} 60%, #fff)"/>`;
    out += rect(x, y, bw, bh, BLUE);
    out += text(cx, by + 4 + 12 * sc, esc(labels[i]), { size: Math.max(9, Math.round(12 * sc)), color: INK, bold: true });
  }
  return out;
}

/** 縦の棒グラフ（小さな枠の中に） */
function columns(labels: string[], values: number[], from: number, to: number, step: number, x0: number, y0: number, w: number, h: number, valueLabels = false): string {
  const L = 34, R = 12, T = 10, B = 22;
  const py = (v: number) => y0 + h - B - ((v - from) / (to - from)) * (h - T - B);
  const slot = (w - L - R) / labels.length, bw = slot * 0.55;
  let out = '';
  for (let t = from; t <= to + 1e-9; t += step) {
    out += `<line x1="${x0 + L}" x2="${x0 + w - R}" y1="${py(t)}" y2="${py(t)}" stroke="${LINE}"/>`;
    out += text(x0 + L - 4, py(t) + 4, num(t), { anchor: 'end', size: 10 });
  }
  values.forEach((v, i) => {
    const x = x0 + L + slot * i + (slot - bw) / 2, y = py(Math.min(Math.max(v, from), to)), base = py(from);
    out += rect(x, y, bw, base - y, ORANGE, ' fill-opacity=".85"');
    if (valueLabels) out += text(x + bw / 2, y - 4, num(v), { size: 11, bold: true, color: INK });
    out += text(x + bw / 2, y0 + h - B + 15, esc(labels[i]), { size: 11, color: INK });
  });
  out += `<line x1="${x0 + L}" x2="${x0 + w - R}" y1="${py(from)}" y2="${py(from)}" stroke="${AXIS}"/>`;
  return out;
}
