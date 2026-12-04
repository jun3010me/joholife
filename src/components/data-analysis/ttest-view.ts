// データ分析⑫「その差、偶然じゃない？」（t検定）の図。SVG の中身（文字列）を返す。
import type { Dataset } from '../../utils/data-analysis/csv.ts';
import { formatP, mean, niceTicks } from '../../utils/data-analysis/stats.ts';
import { asExtreme, groupValues, welch } from '../../utils/data-analysis/ttest-data.ts';
import type { LessonView } from '../../utils/data-analysis/scenarios.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const INK = '#1b2430', SUB = '#5b6675', BLUE = '#2b7de9', ORANGE = '#ef7d1a', ORANGE_INK = '#c2410c', LINE = '#dde2e8', AXIS = '#94a3b8', GREEN = '#1f9e74';
const text = (x: number, y: number, s: string, o: { anchor?: 'start' | 'middle' | 'end'; color?: string; bold?: boolean; size?: number } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${o.anchor ?? 'middle'}" style="${o.color ? `fill:${o.color};` : ''}${o.bold ? 'font-weight:700;' : ''}${o.size ? `font-size:${o.size}px;` : ''}">${s}</text>`;
const f2 = (v: number) => v.toFixed(2);

/** 図（SVGの中身）。draws：いまのページで引いたくじの差（⑫の「くじ」の図だけで使う） */
export function drawTtestLesson(view: LessonView, ds: Dataset, W: number, H: number, draws: number[]): string {
  if (W < 200 || H < 200) return '';   // 図がまだ表示されていない（幅0）ときは描かない
  if (view.type === 'tgroups') return drawGroups(ds, view.col, view.group, view.groups, W, H);
  if (view.type === 'shuffle') return drawShuffle(ds, view, W, H, draws);
  if (view.type === 'pvalues') return drawPvalues(ds, view.col, view.group, view.pairs, W, H);
  return '';
}

/** クラスごとの点数（1人1点）と平均値 */
function drawGroups(ds: Dataset, col: string, group: string, groups: string[], W: number, H: number): string {
  const small = W < 520;
  const L = small ? 46 : 60, R = 16, T = 30, B = 34;
  const px = (v: number) => L + (v / 100) * (W - L - R);
  const rowH = (H - T - B) / groups.length;
  let s = text(8, 18, `↓ ${esc(group)}ごとの${esc(col)}（1人1点、オレンジの線が平均値）`, { anchor: 'start', color: INK, bold: true, size: small ? 11 : 13 });
  for (let t = 0; t <= 100; t += 10) {
    s += `<line x1="${px(t)}" x2="${px(t)}" y1="${T}" y2="${H - B}" stroke="${LINE}"/>` + text(px(t), H - B + 16, String(t), { size: 11 });
  }
  s += text(W - R, H - 4, `${esc(col)}（点）`, { anchor: 'end', size: 11 });
  groups.forEach((g, gi) => {
    const xs = groupValues(ds, col, group, g), cy = T + rowH * gi + rowH / 2;
    const r = small ? 3.2 : 4;
    // 同じ点数が重なるときは、縦にずらす
    const seen = new Map<number, number>();
    for (const x of xs) {
      const k = seen.get(x) ?? 0; seen.set(x, k + 1);
      const dy = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * r * 2;
      s += `<circle cx="${px(x)}" cy="${cy + dy}" r="${r}" fill="${BLUE}" fill-opacity=".55"/>`;
    }
    const m = mean(xs);
    s += `<line x1="${px(m)}" x2="${px(m)}" y1="${cy - rowH * 0.38}" y2="${cy + rowH * 0.38}" stroke="${ORANGE}" stroke-width="3"/>`;
    s += text(L - 8, cy + 5, esc(g), { anchor: 'end', color: INK, bold: true });
    s += text(px(m) + 5, cy - rowH * 0.38 + 10, `平均 ${f2(m)}`, { anchor: 'start', color: ORANGE_INK, bold: true, size: 11 });
  });
  return s;
}

/** くじで分け直した差のヒストグラム。実際の差（±）より外側はオレンジ */
function drawShuffle(ds: Dataset, view: Extract<LessonView, { type: 'shuffle' }>, W: number, H: number, draws: number[]): string {
  const small = W < 520;
  const a = groupValues(ds, view.col, view.group, view.a), b = groupValues(ds, view.col, view.group, view.b);
  const actual = mean(a) - mean(b), lim = 16;
  const L = 36, R = 14, T = 76, B = 36;
  const px = (v: number) => L + ((v + lim) / (2 * lim)) * (W - L - R);
  // 1点ごとの階級
  // 階級ごとに、実際の差より内側（青）と外側（オレンジ）の回数を分けて数える
  const counts = new Map<number, { in: number; out: number }>();
  for (const d of draws) {
    const k = Math.max(-lim, Math.min(lim - 1, Math.floor(d))), c = counts.get(k) ?? { in: 0, out: 0 };
    if (Math.abs(d) >= Math.abs(actual) - 1e-9) c.out++; else c.in++;
    counts.set(k, c);
  }
  const top = Math.max(5, ...[...counts.values()].map((c) => c.in + c.out));
  const ty = niceTicks(0, top, 4).filter((v) => Number.isInteger(v));
  const ymax = ty[ty.length - 1];
  const py = (c: number) => H - B - (c / ymax) * (H - T - B);
  let s = text(8, 18, `${esc(view.a)}と${esc(view.b)}の${a.length + b.length}人を、くじで2組に分け直したときの平均値の差`, { anchor: 'start', color: INK, bold: true, size: small ? 11 : 13 });
  const k = asExtreme(draws, actual);
  s += text(8, 38, `くじの回数：${draws.length}回`, { anchor: 'start', color: SUB, size: small ? 11 : 12 });
  s += text(8, 54, `実際の差（${f2(Math.abs(actual))}点）と同じか、それより大きく離れた差：${k}回`, { anchor: 'start', color: ORANGE_INK, bold: true, size: small ? 11 : 12 });
  ty.forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(L - 6, py(v) + 4, String(v), { anchor: 'end', size: 11 }); });
  for (const [x, c] of counts) {
    const left = px(x), w = Math.max(1, px(x + 1) - px(x) - 1);
    if (c.in) s += `<rect x="${left}" y="${py(c.in)}" width="${w}" height="${H - B - py(c.in)}" fill="${BLUE}" fill-opacity=".8"/>`;
    if (c.out) s += `<rect x="${left}" y="${py(c.in + c.out)}" width="${w}" height="${py(c.in) - py(c.in + c.out)}" fill="${ORANGE}" fill-opacity=".9"/>`;
  }
  for (let t = -15; t <= 15; t += 5) s += `<line x1="${px(t)}" x2="${px(t)}" y1="${H - B}" y2="${H - B + 4}" stroke="${AXIS}"/>` + text(px(t), H - B + 17, String(t), { size: 11, bold: t === 0 });
  s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${AXIS}"/>`;
  s += text(W - R, H - 3, '平均値の差（点）', { anchor: 'end', size: 11 });
  // 実際の差（＋側と−側）
  for (const v of [Math.abs(actual), -Math.abs(actual)]) {
    s += `<line x1="${px(v)}" x2="${px(v)}" y1="${T - 4}" y2="${H - B}" stroke="${ORANGE_INK}" stroke-width="2" stroke-dasharray="6 4"/>`;
  }
  s += text(px(Math.abs(actual)) + 4, T + 8, `実際の差 ${f2(Math.abs(actual))}`, { anchor: 'start', color: ORANGE_INK, bold: true, size: 11 });
  if (!draws.length) s += text((L + W - R) / 2, (T + H - B) / 2, '下のボタンで、くじを引いてみよう', { color: SUB, bold: true });
  return s;
}

/** 2つのクラスの組み合わせごとの p 値（横棒）と、5% の目安の線 */
function drawPvalues(ds: Dataset, col: string, group: string, pairs: [string, string][], W: number, H: number): string {
  const small = W < 520;
  const L = small ? 86 : 110, R = 18, T = 40, B = 40, max = 0.2;
  const px = (p: number) => L + (Math.min(p, max) / max) * (W - L - R);
  const rowH = (H - T - B) / pairs.length;
  let s = text(8, 18, `p値（たまたまでこれ以上の差が出る確率）`, { anchor: 'start', color: INK, bold: true, size: small ? 12 : 13 });
  for (const t of [0, 0.05, 0.1, 0.15, 0.2]) {
    s += `<line x1="${px(t)}" x2="${px(t)}" y1="${T}" y2="${H - B}" stroke="${LINE}"/>` + text(px(t), H - B + 16, `${Math.round(t * 100)}%`, { size: 11 });
  }
  s += `<line x1="${px(0.05)}" x2="${px(0.05)}" y1="${T - 10}" y2="${H - B}" stroke="${GREEN}" stroke-width="2" stroke-dasharray="6 4"/>` + text(px(0.05) + 4, T - 2, '5%（目安）', { anchor: 'start', color: GREEN, bold: true, size: 11 });
  pairs.forEach(([a, b], i) => {
    const r = welch(groupValues(ds, col, group, a), groupValues(ds, col, group, b));
    const cy = T + rowH * i + rowH / 2, h = Math.min(30, rowH * 0.5);
    s += `<rect x="${L}" y="${cy - h / 2}" width="${Math.max(2, px(r.p) - L)}" height="${h}" rx="3" fill="${r.p < 0.05 ? ORANGE : BLUE}" fill-opacity=".8"/>`;
    s += text(L - 8, cy - 2, `${esc(a)}×${esc(b)}`, { anchor: 'end', color: INK, bold: true, size: small ? 11 : 13 }) + text(L - 8, cy + 13, `差 ${f2(Math.abs(r.diff))}点`, { anchor: 'end', size: 11 });
    s += text(px(r.p) + 6, cy + 5, `p = ${formatP(r.p)}`, { anchor: 'start', color: INK, bold: true, size: 12 });
  });
  return s;
}
