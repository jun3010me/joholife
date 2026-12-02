// データ分析⑩「カップ麺から炭酸飲料を予測できる？」（回帰）の図。SVGの中身（文字列）を返す。
import type { Dataset } from '../../utils/data-analysis/csv.ts';
import type { LessonView } from '../../utils/data-analysis/scenarios.ts';
import { niceTicks } from '../../utils/data-analysis/stats.ts';
import { fit, lineThroughMean, predict, sse, type Line } from '../../utils/data-analysis/reg-data.ts';
import { triple } from '../../utils/data-analysis/third-data.ts';
import type { PickState } from './graph-view.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const num = (v: number) => Math.round(v).toLocaleString('ja-JP');
const INK = '#1b2430', SUB = '#5b6675', BLUE = '#2b7de9', ORANGE = '#ef7d1a', ORANGE_INK = '#c2410c', LINE = '#dde2e8', GREEN = '#1f9e74';
const LINE_COLORS = ['#8b5cf6', '#0ea5b7', ORANGE];
const text = (x: number, y: number, s: string, o: { anchor?: 'start' | 'middle' | 'end'; color?: string; bold?: boolean; size?: number } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${o.anchor ?? 'middle'}" style="${o.color ? `fill:${o.color};` : ''}${o.bold ? 'font-weight:700;' : ''}${o.size ? `font-size:${o.size}px;` : ''}">${s}</text>`;

interface Frame { out: string; px: (v: number) => number; py: (v: number) => number; L: number; R: number; T: number; B: number; x0: number; x1: number; y0: number; y1: number }

/** 散布図の枠と点。xr・yr を渡すと、その範囲まで軸を広げる */
function frame(xs: number[], ys: number[], xName: string, yName: string, W: number, H: number, xr?: [number, number], yr?: [number, number]): Frame {
  const small = W < 520;
  const L = small ? 50 : 60, R = 14, T = 30, B = 46;
  const tx = niceTicks(xr?.[0] ?? Math.min(...xs), xr?.[1] ?? Math.max(...xs), small ? 4 : 6);
  const ty = niceTicks(yr?.[0] ?? Math.min(...ys), yr?.[1] ?? Math.max(...ys), 5);
  const x0 = tx[0], x1 = tx[tx.length - 1], y0 = ty[0], y1 = ty[ty.length - 1];
  const px = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const py = (v: number) => H - B - ((v - y0) / (y1 - y0)) * (H - T - B);
  let out = text(8, 18, `↑ ${esc(yName)}`, { anchor: 'start', bold: true, color: INK, size: 12 });
  ty.forEach((v) => { out += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(L - 5, py(v) + 4, num(v), { anchor: 'end', size: 11 }); });
  tx.forEach((v) => { out += `<line x1="${px(v)}" x2="${px(v)}" y1="${T}" y2="${H - B}" stroke="${LINE}"/>` + text(px(v), H - B + 15, num(v), { size: 11 }); });
  out += text((L + W - R) / 2, H - 10, `${esc(xName)} →`, { bold: true, color: INK, size: 12 });
  return { out, px, py, L, R, T, B, x0, x1, y0, y1 };
}
const dots = (f: Frame, xs: number[], ys: number[], color = BLUE) =>
  xs.map((x, i) => `<circle cx="${f.px(x)}" cy="${f.py(ys[i])}" r="4.5" fill="${color}" fill-opacity=".75" stroke="#fff"/>`).join('');
/** 線を枠の左右いっぱいに描く（枠からはみ出す部分は切る） */
function drawLine(f: Frame, l: Line, color: string, W: number, H: number, width = 2.5, dash = ''): string {
  const xa = f.x0, xb = f.x1;
  return `<line x1="${f.px(xa)}" y1="${f.py(predict(l, xa))}" x2="${f.px(xb)}" y2="${f.py(predict(l, xb))}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''} clip-path="url(#rg-clip)"/>` +
    `<defs><clipPath id="rg-clip"><rect x="${f.L}" y="${f.T}" width="${W - f.L - f.R}" height="${H - f.T - f.B}"/></clipPath></defs>`;
}
const signed = (v: number) => `${v >= 0 ? '＋' : '−'}${num(Math.abs(v))}`;
const equation = (l: Line, x: string, y: string) => `${y} ＝ ${l.slope.toFixed(2)} × ${x} ${signed(l.intercept)}`;

export function drawRegLesson(view: LessonView, ds: Dataset, W: number, H: number, st: PickState): string {
  if (view.type !== 'rg-guess' && view.type !== 'rg-lines' && view.type !== 'rg-line') return '';
  const t = triple(ds, view.x, view.y, view.y);
  if (!t) return '';
  const xName = `${t.x}（${t.unit}）`, yName = `${t.y}（${t.unit}）`;
  switch (view.type) {
    case 'rg-guess': {
      const f = frame(t.xs, t.ys, xName, yName, W, H);
      return f.out + dots(f, t.xs, t.ys) +
        `<line x1="${f.px(view.at)}" x2="${f.px(view.at)}" y1="${f.T}" y2="${H - f.B}" stroke="${ORANGE}" stroke-width="2" stroke-dasharray="6 4"/>` +
        text(f.px(view.at) + 4, f.T + 12, `${num(view.at)}円`, { anchor: 'start', bold: true, color: ORANGE_INK, size: 12 });
    }
    case 'rg-lines': {
      const f = frame(t.xs, t.ys, xName, yName, W, H);
      const lines = view.slopes.map((s) => lineThroughMean(t.xs, t.ys, s));
      const c = st.pick(view.q);
      let out = f.out;
      // 選んだ線のずれの2乗（正方形）。縦のずれの長さを1辺にして、点の左右の空いている側へ描く
      if (c !== undefined) {
        const l = lines[c], mid = (f.L + W - f.R) / 2;
        t.xs.forEach((x, i) => {
          const yp = f.py(t.ys[i]), yl = f.py(predict(l, x)), side = Math.abs(yp - yl), cx = f.px(x);
          const left = cx > mid ? cx - side : cx;
          out += `<rect x="${left}" y="${Math.min(yp, yl)}" width="${side}" height="${side}" fill="${LINE_COLORS[c]}" fill-opacity=".12" stroke="${LINE_COLORS[c]}" stroke-opacity=".5" clip-path="url(#rg-clip)"/>`;
        });
      }
      out += dots(f, t.xs, t.ys);
      lines.forEach((l, k) => {
        out += drawLine(f, l, LINE_COLORS[k], W, H, c === k ? 3.5 : 2, c === undefined || c === k ? '' : '5 4');
        // 線の名前（右端）
        const xr = f.x1, yr = Math.min(Math.max(f.py(predict(l, xr)), f.T + 10), H - f.B - 4);
        out += text(W - f.R - 4, yr - 6, 'ABC'[k], { anchor: 'end', bold: true, color: LINE_COLORS[k], size: 15 });
      });
      if (c !== undefined) {
        const total = sse(lines[c], t.xs, t.ys) / 10000;
        out += `<rect x="${f.L + 6}" y="${f.T + 4}" width="${W < 520 ? 200 : 250}" height="26" rx="6" fill="#fff" stroke="${LINE_COLORS[c]}"/>` +
          text(f.L + 14, f.T + 22, `${'ABC'[c]}：ずれの2乗の合計 ${num(total)}万`, { anchor: 'start', bold: true, color: INK, size: 13 });
      } else out += text(f.L + 8, f.T + 18, '線を選ぶと、ずれの正方形が描かれます', { anchor: 'start', size: 12, color: SUB });
      return out;
    }
    case 'rg-line': {
      const l = fit(t.xs, t.ys);
      const wide = view.show === 'range';
      const f = wide ? frame(t.xs, t.ys, xName, yName, W, H, [0, Math.max(...t.xs)], [0, Math.max(...t.ys)]) : frame(t.xs, t.ys, xName, yName, W, H);
      let out = f.out;
      if (wide) {
        const a = Math.min(...t.xs), b = Math.max(...t.xs);
        out += `<rect x="${f.px(a)}" y="${f.T}" width="${f.px(b) - f.px(a)}" height="${H - f.T - f.B}" fill="${GREEN}" fill-opacity=".1"/>` +
          text((f.px(a) + f.px(b)) / 2, H - f.B - 8, 'データのある範囲', { color: GREEN, bold: true, size: 12 });
        // 範囲の外は点線
        const inL: Line = l;
        out += `<line x1="${f.px(0)}" y1="${f.py(predict(inL, 0))}" x2="${f.px(a)}" y2="${f.py(predict(inL, a))}" stroke="${ORANGE}" stroke-width="2.5" stroke-dasharray="6 5"/>`;
        out += `<line x1="${f.px(a)}" y1="${f.py(predict(inL, a))}" x2="${f.px(b)}" y2="${f.py(predict(inL, b))}" stroke="${ORANGE}" stroke-width="3"/>`;
        out += `<circle cx="${f.px(0)}" cy="${f.py(l.intercept)}" r="6" fill="#fff" stroke="${ORANGE}" stroke-width="2.5"/>` +
          text(f.px(0) + 10, f.py(l.intercept) - 10, `カップ麺0円 → ${num(l.intercept)}円？`, { anchor: 'start', bold: true, color: ORANGE_INK, size: 12 });
        out += dots(f, t.xs, t.ys);
      } else {
        out += dots(f, t.xs, t.ys) + drawLine(f, l, ORANGE, W, H, 3);
      }
      if (view.show === 'slope') {
        // 傾きの三角形：平均のあたりから、横に1,000、縦に傾き×1,000
        const xa = 5000, xb = 6000, ya = predict(l, xa), yb = predict(l, xb);
        out += `<polyline points="${f.px(xa)},${f.py(ya)} ${f.px(xb)},${f.py(ya)} ${f.px(xb)},${f.py(yb)}" fill="none" stroke="${GREEN}" stroke-width="2.5"/>` +
          text((f.px(xa) + f.px(xb)) / 2, f.py(ya) + 16, '＋1,000円', { bold: true, color: GREEN, size: 12 }) +
          text(f.px(xb) + 5, (f.py(ya) + f.py(yb)) / 2 + 4, `＋${num(l.slope * 1000)}円`, { anchor: 'start', bold: true, color: GREEN, size: 12 });
      }
      if (view.show === 'predict' && view.at !== undefined) {
        const yp = predict(l, view.at);
        out += `<line x1="${f.px(view.at)}" x2="${f.px(view.at)}" y1="${H - f.B}" y2="${f.py(yp)}" stroke="${GREEN}" stroke-width="2" stroke-dasharray="5 4"/>` +
          `<line x1="${f.L}" x2="${f.px(view.at)}" y1="${f.py(yp)}" y2="${f.py(yp)}" stroke="${GREEN}" stroke-width="2" stroke-dasharray="5 4"/>` +
          `<circle cx="${f.px(view.at)}" cy="${f.py(yp)}" r="6" fill="${GREEN}"/>`;
        if (st.correct('rg-pred')) out += text(f.L + 6, f.py(yp) - 6, `予測 約${num(yp)}円`, { anchor: 'start', bold: true, color: GREEN, size: 12 });
        // 名前を出す市と、予測とのずれ
        for (const name of view.labels ?? []) {
          const i = t.labels.indexOf(name);
          if (i < 0) continue;
          const x = t.xs[i], y = t.ys[i], yl = predict(l, x);
          out += `<line x1="${f.px(x)}" x2="${f.px(x)}" y1="${f.py(y)}" y2="${f.py(yl)}" stroke="${INK}" stroke-width="1.5"/>` +
            `<circle cx="${f.px(x)}" cy="${f.py(y)}" r="6" fill="none" stroke="${INK}" stroke-width="2"/>` +
            text(f.px(x) + 9, f.py(y) + 4, esc(name) + (st.correct('rg-out') ? `（${signed(y - yl)}円）` : ''), { anchor: 'start', bold: true, color: INK, size: 12 });
        }
      }
      out += text(W - f.R - 4, f.T - 10, esc(equation(l, t.x, t.y)), { anchor: 'end', bold: true, color: ORANGE_INK, size: W < 520 ? 11 : 13 });
      return out;
    }
  }
}
