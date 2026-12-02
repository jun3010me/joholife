// データ分析⑨「その相関、本当に関係ある？」（第3の変数）の図。SVGの中身（文字列）を返す。
import type { Dataset } from '../../utils/data-analysis/csv.ts';
import type { LessonView } from '../../utils/data-analysis/scenarios.ts';
import { niceTicks } from '../../utils/data-analysis/stats.ts';
import { corr, perTenThousand, terciles, triple } from '../../utils/data-analysis/third-data.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const num = (v: number) => v.toLocaleString('ja-JP', { maximumFractionDigits: 1 });
const INK = '#1b2430', SUB = '#5b6675', BLUE = '#2b7de9', ORANGE = '#ef7d1a', GRAY = '#a3a3a3', ORANGE_INK = '#c2410c', LINE = '#dde2e8';
/** 食費の少ない・中くらい・多い市の色 */
const GROUP = [BLUE, GRAY, ORANGE];
const text = (x: number, y: number, s: string, o: { anchor?: 'start' | 'middle' | 'end'; color?: string; bold?: boolean; size?: number; rotate?: number } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${o.anchor ?? 'middle'}"${o.rotate ? ` transform="rotate(${o.rotate} ${x} ${y})"` : ''} style="${o.color ? `fill:${o.color};` : ''}${o.bold ? 'font-weight:700;' : ''}${o.size ? `font-size:${o.size}px;` : ''}">${s}</text>`;

interface Panel { xs: number[]; ys: number[]; xName: string; yName: string; colors?: string[]; title?: string }

/** 散布図1枚（枠 x0,y0,w,h の中に）。右上に r を出す */
function scatter(p: Panel, x0: number, y0: number, w: number, h: number): string {
  const small = w < 260 || h < 220;
  const L = small ? 44 : 56, R = 12, T = (p.title ? 20 : 0) + 24, B = small ? 40 : 46;
  const tx = niceTicks(Math.min(...p.xs), Math.max(...p.xs), small ? 3 : 5), ty = niceTicks(Math.min(...p.ys), Math.max(...p.ys), small ? 3 : 5);
  const px = (v: number) => x0 + L + ((v - tx[0]) / (tx[tx.length - 1] - tx[0])) * (w - L - R);
  const py = (v: number) => y0 + h - B - ((v - ty[0]) / (ty[ty.length - 1] - ty[0])) * (h - T - B);
  const fs = small ? 10 : 11;
  let out = p.title ? text(x0 + 8, y0 + 15, esc(p.title), { anchor: 'start', bold: true, color: INK, size: 12 }) : '';
  out += text(x0 + 8, y0 + T - 8, `↑ ${esc(p.yName)}`, { anchor: 'start', bold: true, color: INK, size: fs + 1 });
  ty.forEach((v) => { out += `<line x1="${x0 + L}" x2="${x0 + w - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(x0 + L - 5, py(v) + 4, num(v), { anchor: 'end', size: fs }); });
  tx.forEach((v) => { out += `<line x1="${px(v)}" x2="${px(v)}" y1="${y0 + T}" y2="${y0 + h - B}" stroke="${LINE}"/>` + text(px(v), y0 + h - B + 14, num(v), { size: fs }); });
  // 色分けのときは、オレンジ（多い）を上に描く
  const order = p.xs.map((_, i) => i);
  if (p.colors) order.sort((a, b) => GROUP.indexOf(p.colors![a]) - GROUP.indexOf(p.colors![b]));
  for (const i of order) out += `<circle cx="${px(p.xs[i])}" cy="${py(p.ys[i])}" r="${small ? 4 : 5}" fill="${p.colors?.[i] ?? BLUE}" fill-opacity=".8" stroke="#fff"/>`;
  out += text((x0 + L + x0 + w - R) / 2, y0 + h - 8, `${esc(p.xName)} →`, { bold: true, color: INK, size: fs + 1 });
  const r = corr(p.xs, p.ys);
  out += `<rect x="${x0 + w - R - (small ? 68 : 84)}" y="${y0 + T + 2}" width="${small ? 66 : 82}" height="${small ? 20 : 24}" rx="6" fill="#fff" stroke="${LINE}"/>` +
    text(x0 + w - R - (small ? 35 : 43), y0 + T + (small ? 16 : 19), `r = ${r.toFixed(2)}`, { bold: true, color: ORANGE_INK, size: small ? 12 : 14 });
  return out;
}

export function drawThirdLesson(view: LessonView, ds: Dataset, W: number, H: number, correct: (id: string) => boolean): string {
  switch (view.type) {
    case 'tv': {
      const t = triple(ds, view.x, view.y, view.z);
      if (!t) return '';
      if (view.mode === 'per') {
        return scatter({ xs: perTenThousand(t.xs, t.zs), ys: perTenThousand(t.ys, t.zs), xName: `${t.x}（食費1万円あたり・円）`, yName: `${t.y}（食費1万円あたり・円）` }, 0, 0, W, H);
      }
      const colors = view.mode === 'color' ? terciles(t.zs).map((g) => GROUP[g]) : undefined;
      let out = scatter({ xs: t.xs, ys: t.ys, xName: `${t.x}（${t.unit}）`, yName: `${t.y}（${t.unit}）`, colors, title: colors ? ' ' : undefined }, 0, 0, W, H);
      if (colors) {
        // 凡例（いちばん上）
        let x = 8;
        [['食費が多い市', ORANGE], ['中くらい', GRAY], ['少ない市', BLUE]].forEach(([n, c]) => {
          out += `<circle cx="${x + 5}" cy="11" r="5" fill="${c}"/>` + text(x + 14, 15, n, { anchor: 'start', size: 12, color: INK, bold: c === ORANGE });
          x += 22 + n.length * 12;
        });
      }
      return out;
    }
    case 'tv-z': {
      const narrow = W < 520, n = view.cols.length;
      return view.cols.map((c, k) => {
        const t = triple(ds, view.z, c, view.z);
        if (!t) return '';
        // 食費は桁が大きく目盛りが重なるので、万円で表す
        const p: Panel = { xs: t.xs.map((v) => v / 10000), ys: t.ys, xName: '食費（万円）', yName: `${t.y}（${t.unit}）` };
        return narrow ? scatter(p, 0, (H / n) * k, W, H / n) : scatter(p, (W / n) * k, 0, W / n, H);
      }).join('') + (narrow ? `<line x1="8" x2="${W - 8}" y1="${H / 2}" y2="${H / 2}" stroke="${LINE}" stroke-dasharray="4 4"/>` : '');
    }
    case 'tv-cmp': {
      const t = triple(ds, view.x, view.y, view.z);
      if (!t) return '';
      const narrow = W < 520, ok = correct(view.answer);
      const a: Panel = { xs: t.xs, ys: t.ys, xName: `${t.x}（${t.unit}）`, yName: `${t.y}（${t.unit}）`, title: 'そのまま' };
      const b: Panel = { xs: perTenThousand(t.xs, t.zs), ys: perTenThousand(t.ys, t.zs), xName: `${t.x}（食費1万円あたり）`, yName: `${t.y}（食費1万円あたり）`, title: '食費1万円あたり' };
      const [bx, by, bw, bh] = narrow ? [0, H / 2, W, H / 2] : [W / 2, 0, W / 2, H];
      let out = narrow ? scatter(a, 0, 0, W, H / 2) : scatter(a, 0, 0, W / 2, H);
      out += ok ? scatter(b, bx, by, bw, bh)
        : text(bx + bw / 2, by + bh / 2, '（正解すると、ここに', { size: 12, color: SUB }) + text(bx + bw / 2, by + bh / 2 + 18, '食費1万円あたりの散布図が出ます）', { size: 12, color: SUB });
      if (narrow) out += `<line x1="8" x2="${W - 8}" y1="${H / 2}" y2="${H / 2}" stroke="${LINE}" stroke-dasharray="4 4"/>`;
      return out;
    }
    case 'tv-rank': {
      const t = triple(ds, view.col, view.col, view.z);
      if (!t) return '';
      const ok = correct(view.answer), per = perTenThousand(t.xs, t.zs);
      let out = ranking('そのままの金額', t.labels, t.xs, '円', view.n, view.mark, 0, 0, W, H / 2, ok);
      out += `<line x1="8" x2="${W - 8}" y1="${H / 2}" y2="${H / 2}" stroke="${LINE}" stroke-dasharray="4 4"/>`;
      out += ok ? ranking('食費1万円あたり', t.labels, per, '円', view.n, view.mark, 0, H / 2, W, H / 2, true)
        : text(W / 2, H * 0.75, '（正解すると、ここに', { size: 12, color: SUB }) + text(W / 2, H * 0.75 + 18, '食費1万円あたりのランキングが出ます）', { size: 12, color: SUB });
      return out;
    }
    default:
      return '';
  }
}

/** 多い順の横棒（上位 n 件）。mark の市は、showMark のときオレンジにする */
function ranking(title: string, labels: string[], vs: number[], unit: string, n: number, mark: string, x0: number, y0: number, w: number, h: number, showMark: boolean): string {
  const order = vs.map((_, i) => i).sort((a, b) => vs[b] - vs[a]).slice(0, n);
  const T = 22, B = 6, L = 92, R = 70, rowH = (h - T - B) / n, top = vs[order[0]];
  let out = text(x0 + 8, y0 + 15, esc(title), { anchor: 'start', bold: true, color: INK, size: 12 });
  order.forEach((i, k) => {
    const y = y0 + T + rowH * k, bw = ((w - L - R) * vs[i]) / top, c = showMark && labels[i] === mark ? ORANGE : BLUE;
    out += text(x0 + 10, y + rowH / 2 + 4, `${k + 1}`, { anchor: 'start', size: 11, color: SUB, bold: true });
    out += text(x0 + L - 6, y + rowH / 2 + 4, esc(labels[i]), { anchor: 'end', size: 12, color: INK, bold: c === ORANGE });
    out += `<rect x="${x0 + L}" y="${y + rowH * 0.18}" width="${bw}" height="${rowH * 0.64}" fill="${c}" fill-opacity=".85" rx="2"/>`;
    out += text(x0 + L + bw + 4, y + rowH / 2 + 4, `${num(Math.round(vs[i] * 10) / 10)}${unit}`, { anchor: 'start', size: 11, color: INK });
  });
  return out;
}
