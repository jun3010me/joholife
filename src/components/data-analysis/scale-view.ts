// データ分析⑪「その計算、意味ある？（4つの尺度）」の図。
// drawScaleLesson は SVG の中身（文字列）、scalesTable は表の HTML を返す。
import { findVariable, isNumeric, toNumber, type Dataset } from '../../utils/data-analysis/csv.ts';
import { mean, median, niceTicks } from '../../utils/data-analysis/stats.ts';
import type { LessonView } from '../../utils/data-analysis/scenarios.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const num = (v: number) => v.toLocaleString('ja-JP', { maximumFractionDigits: 2 });
const INK = '#1b2430', SUB = '#5b6675', BLUE = '#2b7de9', ORANGE = '#ef7d1a', ORANGE_INK = '#c2410c', LINE = '#dde2e8', AXIS = '#94a3b8', GREEN = '#1f9e74';
const text = (x: number, y: number, s: string, o: { anchor?: 'start' | 'middle' | 'end'; color?: string; bold?: boolean; size?: number } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${o.anchor ?? 'middle'}" style="${o.color ? `fill:${o.color};` : ''}${o.bold ? 'font-weight:700;' : ''}${o.size ? `font-size:${o.size}px;` : ''}">${s}</text>`;

/** 数値の列の値（空欄は除く） */
function numbers(ds: Dataset, col: string): number[] {
  const v = findVariable(ds, col);
  return v ? ds.rows.filter((r) => isNumeric(r.cells[v.index])).map((r) => toNumber(r.cells[v.index])) : [];
}

/** 図（SVGの中身）。correct(id)：その問題に正解したか */
export function drawScaleLesson(view: LessonView, ds: Dataset, W: number, H: number, correct: (id: string) => boolean): string {
  if (W < 200 || H < 200) return '';   // 図がまだ表示されていない（幅0）ときは描かない
  if (view.type === 'ordinal') return drawOrdinal(ds, view.col, view.labels, W, H);
  if (view.type === 'ruler') return drawRuler(W, H, correct(view.answer));
  return '';
}

/** 段階で答える列の人数（1〜labels.length）。中央値（▼）と平均値（点線）の位置 */
function drawOrdinal(ds: Dataset, col: string, labels: string[], W: number, H: number): string {
  const xs = numbers(ds, col);
  if (!xs.length) return '';
  const small = W < 520;
  const counts = labels.map((_, i) => xs.filter((x) => x === i + 1).length);
  const L = 36, R = 14, T = 58, B = small ? 62 : 50;
  const ty = niceTicks(0, Math.max(...counts), 4).filter((v) => Number.isInteger(v));
  const top = ty[ty.length - 1] || 1;
  const py = (c: number) => H - B - (c / top) * (H - T - B);
  const slot = (W - L - R) / labels.length, bw = Math.min(64, slot * 0.62);
  // 段階 v（1〜）の位置。平均値のような小数の位置も、となりの段階の間で決める
  const px = (v: number) => L + slot * (v - 1) + slot / 2;
  let s = text(8, 18, `↑ 人数（${esc(col)}ごと）`, { anchor: 'start', color: INK, bold: true });
  ty.forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(L - 8, py(v) + 4, String(v), { anchor: 'end' }); });
  counts.forEach((c, i) => {
    const cx = px(i + 1);
    if (c) s += `<rect x="${cx - bw / 2}" y="${py(c)}" width="${bw}" height="${H - B - py(c)}" fill="${BLUE}" fill-opacity=".85" rx="3"/>`;
    s += text(cx, py(c) - 6, `${c}人`, { color: INK, bold: true });
    s += text(cx, H - B + 18, String(i + 1), { color: INK, bold: true });
    // スマホ幅では、ラベルを2行に分ける（「とても」＋「満足」）
    const name = labels[i];
    if (small && name.startsWith('とても')) s += text(cx, H - B + 34, 'とても', { size: 11 }) + text(cx, H - B + 48, name.slice(3), { size: 11 });
    else s += text(cx, H - B + 34, esc(name), { size: small ? 11 : 12 });
  });
  s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${AXIS}"/>`;
  // 中央値（▼）と平均値（点線）。どちらも図の上に書く
  const md = median(xs), m = mean(xs);
  s += `<path d="M${px(md)} ${T - 8} l-7 -10 h14 z" fill="${GREEN}"/>` + text(px(md), T - 22, `中央値 ${num(md)}`, { color: GREEN, bold: true, size: 12 });
  s += `<line x1="${px(m)}" x2="${px(m)}" y1="${T - 4}" y2="${H - B}" stroke="${ORANGE}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
  const right = px(m) < (L + W - R) / 2;
  s += text(px(m) + (right ? 6 : -6), T + 10, `平均値 ${num(m)}`, { anchor: right ? 'start' : 'end', color: ORANGE_INK, bold: true, size: 12 });
  return s;
}

/**
 * 偏差値の目盛り（A＝30・B＝60）と、通学時間の目盛り（20分・40分）。
 * 通学時間は0分から棒をのばす（長さが2倍＝2倍かかる）。偏差値は、0が目盛りのずっと外にある。
 * shown（偏差値の尺度に正解）になったら、偏差値0の位置を書き足す
 */
function drawRuler(W: number, H: number, shown: boolean): string {
  const small = W < 520;
  const L = small ? 22 : 30, R = small ? 16 : 24;
  // 上下2つの目盛りの高さ（合わせて約300px）を、図の中で上下中央にそろえる
  const off = Math.max(0, (H - 300) / 2);
  const base1 = off + 96, top2 = base1 + 96, base2 = top2 + 68;
  let s = '';
  // ---- 上：偏差値 ----
  {
    const lo = shown ? 0 : 20, hi = 80;
    const px = (v: number) => L + ((v - lo) / (hi - lo)) * (W - L - R);
    s += text(8, off + 18, '偏差値の目盛り', { anchor: 'start', color: INK, bold: true });
    s += `<line x1="${L}" x2="${W - R}" y1="${base1}" y2="${base1}" stroke="${AXIS}" stroke-width="1.5"/>`;
    for (let t = lo; t <= hi; t += 10) {
      s += `<line x1="${px(t)}" x2="${px(t)}" y1="${base1 - 4}" y2="${base1 + 4}" stroke="${AXIS}"/>` + text(px(t), base1 + 18, String(t), { size: 11, bold: t === 50 });
    }
    s += text(px(50), base1 + 32, '平均値', { size: 11, color: SUB });
    // となりの目盛りの間は、どこでも標準偏差1個分
    if (!small || !shown) s += text((px(40) + px(50)) / 2, base1 - 8, 'SD 1個分', { size: 10, color: SUB }) + text((px(50) + px(60)) / 2, base1 - 8, 'SD 1個分', { size: 10, color: SUB });
    // A（30）と B（60）
    for (const [name, v, color] of [['A', 30, BLUE], ['B', 60, ORANGE]] as const) {
      s += `<line x1="${px(v)}" x2="${px(v)}" y1="${base1 - 40}" y2="${base1}" stroke="${color}" stroke-width="2"/>` +
        `<circle cx="${px(v)}" cy="${base1 - 44}" r="11" fill="${color}"/>` + text(px(v), base1 - 40, name, { color: '#fff', bold: true, size: 12 });
      s += text(px(v) + 15, base1 - 40, `偏差値${v}`, { anchor: 'start', color: INK, bold: true, size: 12 });
    }
    const size = small ? 11 : 12;
    if (shown) {
      s += `<rect x="${px(0)}" y="${base1 - 2}" width="${px(20) - px(0)}" height="4" fill="${ORANGE}" fill-opacity=".25"/>`;
      s += text(px(0), base1 - 14, '偏差値0', { anchor: 'start', color: ORANGE_INK, bold: true, size: 11 });
      if (small) {
        s += text(L, base1 + 50, '偏差値0は「平均値より標準偏差5個分低い」位置。', { anchor: 'start', color: ORANGE_INK, bold: true, size });
        s += text(L, base1 + 66, '「何もできない」という意味ではない。', { anchor: 'start', color: ORANGE_INK, bold: true, size });
      } else {
        s += text(L, base1 + 54, '偏差値0は「平均値より標準偏差5個分低い」位置。「何もできない」という意味ではない。', { anchor: 'start', color: ORANGE_INK, bold: true, size });
      }
    } else {
      s += text(L, base1 + 54, '← 偏差値0は、どこにある？', { anchor: 'start', color: SUB, size });
    }
  }
  // ---- 下：通学時間（0分から） ----
  {
    const lo = 0, hi = 60;
    const px = (v: number) => L + ((v - lo) / (hi - lo)) * (W - L - R);
    s += `<line x1="8" x2="${W - 8}" y1="${top2 - 14}" y2="${top2 - 14}" stroke="${LINE}"/>`;
    s += text(8, top2 + 4, '通学時間の目盛り（分）', { anchor: 'start', color: INK, bold: true });
    s += `<line x1="${L}" x2="${W - R}" y1="${base2}" y2="${base2}" stroke="${AXIS}" stroke-width="1.5"/>`;
    niceTicks(lo, hi, 6).forEach((t) => { s += `<line x1="${px(t)}" x2="${px(t)}" y1="${base2 - 4}" y2="${base2 + 4}" stroke="${AXIS}"/>` + text(px(t), base2 + 18, String(t), { size: 11, bold: t === 0 }); });
    s += text(px(0), base2 + 32, '0分＝何もない', { size: 11, color: SUB, anchor: 'start' });
    // 0分からの棒（20分と40分）。長さがちょうど2倍
    const bars: [string, number, string, number][] = [['C', 20, BLUE, base2 - 36], ['D', 40, ORANGE, base2 - 16]];
    for (const [name, v, color, y] of bars) {
      s += `<rect x="${px(0)}" y="${y - 7}" width="${px(v) - px(0)}" height="14" rx="3" fill="${color}" fill-opacity=".75"/>`;
      s += text(px(v) + 6, y + 4, `${name} ${v}分`, { anchor: 'start', color: INK, bold: true, size: 12 });
    }
  }
  return s;
}

const SCALE_ROWS = [
  { name: '名義尺度', ex: '出席番号・通学手段・好きな教科・電話番号', cells: [true, false, false, false] },
  { name: '順序尺度', ex: '満足度・マラソン大会の順位', cells: [true, true, false, false] },
  { name: '間隔尺度', ex: '気温・偏差値', cells: [true, true, true, false] },
  { name: '比例尺度', ex: '通学時間・支出金額・身長', cells: [true, true, true, true] },
];
const SCALE_COLS = ['区別', '順番', '差', '何倍'];

/** 4つの尺度でできる計算の表（HTML）。「同じか・違うか」はいつも出し、ほかの列は reveal の問題に正解したら出す */
export function scalesTable(view: Extract<LessonView, { type: 'scales' }>, correct: (id: string) => boolean): string {
  const open = [true, correct(view.reveal.order), correct(view.reveal.diff), correct(view.reveal.ratio)];
  const mark = (ok: boolean, shown: boolean) =>
    !shown ? '<td class="da-scale-q">？</td>' : ok ? '<td class="da-scale-ok">✓</td>' : '<td class="da-scale-ng">×</td>';
  return '<table class="da-table da-scale-table"><tr><th>尺度</th>' + SCALE_COLS.map((c) => `<th>${c}</th>`).join('') + '</tr>' +
    SCALE_ROWS.map((r, i) => `<tr><td><b>${r.name}</b><br><small>${esc(r.ex)}</small></td>` +
      r.cells.map((ok, j) => mark(ok, open[j])).join('') + `</tr>${i === 1 ? '<tr class="da-scale-sep"><td colspan="5"></td></tr>' : ''}`).join('') +
    '</table><p class="da-note" style="margin:4px 0 12px">区別：同じか・違うか。上の2つが質的データ、下の2つが量的データです。</p>';
}
