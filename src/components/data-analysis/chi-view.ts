// データ分析⑬「その関係、偶然じゃない？」（カイ二乗検定）の図と表。
// drawChiLesson は SVG の中身（文字列）、chiTableHtml は図の下（問題の上）に出す表の HTML を返す。
import type { Dataset } from '../../utils/data-analysis/csv.ts';
import { formatP, niceTicks } from '../../utils/data-analysis/stats.ts';
import { atLeast, chiTest, colTotals, crossTab, expected, grandTotal, rowTotals, type CrossTab } from '../../utils/data-analysis/chi-data.ts';
import type { LessonView, XPair } from '../../utils/data-analysis/scenarios.ts';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const INK = '#1b2430', SUB = '#5b6675', BLUE = '#2b7de9', ORANGE = '#ef7d1a', ORANGE_INK = '#c2410c', LINE = '#dde2e8', AXIS = '#94a3b8', GREEN = '#1f9e74';
/** 帯グラフの色（列の並び順）。2色のときは「する」をオレンジに */
const BAND = ['#ef7d1a', '#2b7de9', '#1f9e74', '#9b59d0', '#e5b22b', '#8a94a3'];
const BAND2 = ['#ef7d1a', '#b9c4d2'];
const text = (x: number, y: number, s: string, o: { anchor?: 'start' | 'middle' | 'end'; color?: string; bold?: boolean; size?: number } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${o.anchor ?? 'middle'}" style="${o.color ? `fill:${o.color};` : ''}${o.bold ? 'font-weight:700;' : ''}${o.size ? `font-size:${o.size}px;` : ''}">${s}</text>`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const f1 = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const f2 = (v: number) => v.toFixed(2);

export const pairTab = (ds: Dataset, p: XPair): CrossTab => crossTab(ds, p.row, p.col, p.rows, p.cols);
/** くじの記録のキー（⑫の「C組×F組」と重ならない） */
export const chiKey = (p: XPair) => `${p.row}×${p.col}`;

/** 図（SVGの中身）。draws：いまのページで引いたくじのカイ二乗値（くじの図だけで使う） */
export function drawChiLesson(view: LessonView, ds: Dataset, W: number, H: number, draws: number[]): string {
  if (W < 200 || H < 200) return '';   // 図がまだ表示されていない（幅0）ときは描かない
  if (view.type === 'xtab') return drawBands(pairTab(ds, view), view.row, view.show === 'expected', W, H);
  if (view.type === 'chishuffle') return drawShuffle(pairTab(ds, view), view, W, H, draws);
  if (view.type === 'chipvalues') return drawPvalues(ds, view.pairs, W, H);
  return '';
}

/** 行ごとの割合の帯グラフ（いちばん下に「全体」）。line：全体の割合の位置に点線を引く（関係がないとしたら） */
function drawBands(t: CrossTab, rowName: string, line: boolean, W: number, H: number): string {
  const small = W < 520;
  const R = rowTotals(t), C = colTotals(t), N = grandTotal(t);
  const names = [...t.rows, '全体'], counts = [...t.counts, C], totals = [...R, N];
  const L = small ? 64 : 84, Rm = 14, T = 52, B = 30;
  const rowH = (H - T - B) / names.length, h = Math.min(30, rowH * 0.62);
  const px = (v: number) => L + v * (W - L - Rm);
  const colors = t.cols.length === 2 ? BAND2 : BAND;
  let s = text(8, 18, `${esc(rowName)}ごとの割合（帯グラフ）`, { anchor: 'start', color: INK, bold: true, size: small ? 12 : 13 });
  // 凡例
  let lx = 8;
  t.cols.forEach((c, j) => {
    s += `<rect x="${lx}" y="28" width="12" height="12" rx="2" fill="${colors[j % colors.length]}"/>` + text(lx + 16, 39, esc(c), { anchor: 'start', size: 11 });
    lx += 16 + esc(c).length * 12 + 14;
  });
  for (const v of [0, 0.25, 0.5, 0.75, 1]) s += `<line x1="${px(v)}" x2="${px(v)}" y1="${T - 4}" y2="${H - B}" stroke="${LINE}"/>` + text(px(v), H - B + 16, pct(v), { size: 11 });
  names.forEach((name, i) => {
    const cy = T + rowH * i + rowH / 2, all = i === names.length - 1;
    let acc = 0, labels = '';   // 字は帯をぜんぶ描いたあとに重ねる（次の帯に隠れないように）
    counts[i].forEach((n, j) => {
      const share = totals[i] ? n / totals[i] : 0;
      const x0 = px(acc), x1 = px(acc + share);
      if (share > 0) s += `<rect x="${x0}" y="${cy - h / 2}" width="${Math.max(0, x1 - x0 - 1)}" height="${h}" fill="${colors[j % colors.length]}" fill-opacity="${all ? 1 : 0.85}"/>`;
      // 2色のときは「する」の割合だけ、帯の中に書く。多色のときは 12% 以上のところだけ
      const show = t.cols.length === 2 ? j === 0 : share >= 0.12;
      // 2色のときは帯の左端に寄せて書く（真ん中だと「関係がないとしたら」の点線と重なりやすい）
      if (show && x1 - x0 > 30) labels += t.cols.length === 2
        ? text(x0 + 5, cy + 4, pct(share), { anchor: 'start', color: '#fff', bold: true, size: 11 })
        : text((x0 + x1) / 2, cy + 4, pct(share), { color: '#fff', bold: true, size: 11 });
      else if (show && t.cols.length === 2) labels += text(x1 + 4, cy + 4, pct(share), { anchor: 'start', color: INK, bold: true, size: 11 });
      acc += share;
    });
    s += labels;
    s += text(L - 8, cy - 1, esc(name), { anchor: 'end', color: INK, bold: true, size: small ? 12 : 13 }) + text(L - 8, cy + 13, `${totals[i]}人`, { anchor: 'end', size: 10 });
    if (all) s += `<line x1="${L}" x2="${W - Rm}" y1="${cy - rowH / 2}" y2="${cy - rowH / 2}" stroke="${AXIS}"/>`;
  });
  if (line) {
    // 全体の区切りの位置（関係がないなら、どの行の帯もここで区切られるはず）
    let acc = 0;
    C.slice(0, -1).forEach((c) => {
      acc += c / N;
      s += `<line x1="${px(acc)}" x2="${px(acc)}" y1="${T - 6}" y2="${H - B}" stroke="${INK}" stroke-width="2" stroke-dasharray="5 4"/>`;
    });
    s += text(W - Rm, T - 8, '点線：関係がないとしたら', { anchor: 'end', color: INK, bold: true, size: 11 });
  }
  return s;
}

/** くじで配り直したときのカイ二乗値のヒストグラム。実際の値以上はオレンジ */
function drawShuffle(t: CrossTab, view: Extract<LessonView, { type: 'chishuffle' }>, W: number, H: number, draws: number[]): string {
  const small = W < 520;
  const actual = chiTest(t).x2, df = (t.rows.length - 1) * (t.cols.length - 1);
  // 横軸の右端：実際の値と、くじでよく出る範囲（自由度の3倍）のどちらも入るように、10 の倍数で
  const lim = Math.ceil(Math.max(actual * 1.12, df * 3) / 10) * 10, bins = 25, bw = lim / bins;
  const L = 36, R = 14, T = 76, B = 36;
  const px = (v: number) => L + (v / lim) * (W - L - R);
  const counts = new Map<number, { in: number; out: number }>();
  for (const d of draws) {
    const k = Math.min(bins - 1, Math.floor(d / bw)), c = counts.get(k) ?? { in: 0, out: 0 };
    if (d >= actual - 1e-9) c.out++; else c.in++;
    counts.set(k, c);
  }
  const top = Math.max(5, ...[...counts.values()].map((c) => c.in + c.out));
  const ty = niceTicks(0, top, 4).filter((v) => Number.isInteger(v));
  const ymax = ty[ty.length - 1];
  const py = (c: number) => H - B - (c / ymax) * (H - T - B);
  const head = small ? `「${esc(view.col)}」を配り直したときのカイ二乗値` : `「${esc(view.col)}」をくじで配り直したときの、${esc(view.row)}とのカイ二乗値`;
  let s = text(8, 18, head, { anchor: 'start', color: INK, bold: true, size: small ? 11 : 13 });
  s += text(8, 38, `くじの回数：${draws.length}回`, { anchor: 'start', color: SUB, size: small ? 11 : 12 });
  const hit = atLeast(draws, actual);
  s += text(8, 54, small ? `実際（${f2(actual)}）以上になった回数：${hit}回` : `実際のカイ二乗値（${f2(actual)}）と同じか、それ以上になった回数：${hit}回`, { anchor: 'start', color: ORANGE_INK, bold: true, size: small ? 11 : 12 });
  ty.forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="${LINE}"/>` + text(L - 6, py(v) + 4, String(v), { anchor: 'end', size: 11 }); });
  for (const [k, c] of counts) {
    const left = px(k * bw), w = Math.max(1, px((k + 1) * bw) - left - 1);
    if (c.in) s += `<rect x="${left}" y="${py(c.in)}" width="${w}" height="${H - B - py(c.in)}" fill="${BLUE}" fill-opacity=".8"/>`;
    if (c.out) s += `<rect x="${left}" y="${py(c.in + c.out)}" width="${w}" height="${py(c.in) - py(c.in + c.out)}" fill="${ORANGE}" fill-opacity=".9"/>`;
  }
  for (let v = 0; v <= lim; v += 10) s += `<line x1="${px(v)}" x2="${px(v)}" y1="${H - B}" y2="${H - B + 4}" stroke="${AXIS}"/>` + text(px(v), H - B + 17, String(v), { size: 11, bold: v === 0 });
  s += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${AXIS}"/>`;
  s += text(W - R, H - 3, 'カイ二乗値（ずれの大きさ）', { anchor: 'end', size: 11 });
  s += `<line x1="${px(actual)}" x2="${px(actual)}" y1="${T - 4}" y2="${H - B}" stroke="${ORANGE_INK}" stroke-width="2" stroke-dasharray="6 4"/>`;
  const right = px(actual) < (L + W - R) * 0.7;
  s += text(px(actual) + (right ? 4 : -4), T + 8, `実際 ${f2(actual)}`, { anchor: right ? 'start' : 'end', color: ORANGE_INK, bold: true, size: 11 });
  if (!draws.length) s += text((L + W - R) / 2, (T + H - B) / 2, '下のボタンで、くじを引いてみよう', { color: SUB, bold: true });
  return s;
}

/** 組み合わせごとの p 値（横棒）と、5% の目安の線 */
function drawPvalues(ds: Dataset, pairs: XPair[], W: number, H: number): string {
  const small = W < 520;
  const L = small ? 96 : 130, R = 18, T = 40, B = 40, max = 0.4;
  const px = (p: number) => L + (Math.min(p, max) / max) * (W - L - R);
  const rowH = (H - T - B) / pairs.length;
  let s = text(8, 18, 'p値（たまたまでこれ以上のずれが出る確率）', { anchor: 'start', color: INK, bold: true, size: small ? 12 : 13 });
  for (const t of [0, 0.05, 0.1, 0.2, 0.3, 0.4]) {
    s += `<line x1="${px(t)}" x2="${px(t)}" y1="${T}" y2="${H - B}" stroke="${LINE}"/>` + text(px(t), H - B + 16, `${Math.round(t * 100)}%`, { size: 11 });
  }
  s += `<line x1="${px(0.05)}" x2="${px(0.05)}" y1="${T - 10}" y2="${H - B}" stroke="${GREEN}" stroke-width="2" stroke-dasharray="6 4"/>` + text(px(0.05) + 4, T - 2, '5%（目安）', { anchor: 'start', color: GREEN, bold: true, size: 11 });
  pairs.forEach((p, i) => {
    const r = chiTest(pairTab(ds, p));
    const cy = T + rowH * i + rowH / 2, h = Math.min(30, rowH * 0.5);
    s += `<rect x="${L}" y="${cy - h / 2}" width="${Math.max(2, px(r.p) - L)}" height="${h}" rx="3" fill="${r.p < 0.05 ? ORANGE : BLUE}" fill-opacity=".8"/>`;
    s += text(L - 8, cy - 2, `${esc(p.row)}×`, { anchor: 'end', color: INK, bold: true, size: small ? 11 : 13 }) + text(L - 8, cy + 14, esc(p.col), { anchor: 'end', color: INK, bold: true, size: small ? 11 : 13 });
    // 棒の右に入りきらないときは、棒の中に白い字で書く
    const inside = px(r.p) + 110 > W && px(r.p) - L > 120;
    const lx = inside ? px(r.p) - 6 : px(r.p) + 6, anchor = inside ? 'end' : 'start';
    s += text(lx, cy - 2, `p = ${esc(formatP(r.p))}`, { anchor, color: inside ? '#fff' : INK, bold: true, size: 12 }) + text(lx, cy + 14, `カイ二乗値 ${f2(r.x2)}`, { anchor, color: inside ? '#fff' : undefined, size: 11 });
  });
  return s;
}

/** クロス集計表（HTML）。mode：count 人数／percent 行ごとの割合／expected 実際（関係がないとしたら） */
function tableHtml(t: CrossTab, mode: 'count' | 'percent' | 'expected', rowName: string): string {
  const R = rowTotals(t), C = colTotals(t), N = grandTotal(t), E = expected(t);
  const cell = (i: number, j: number) => {
    const n = t.counts[i][j];
    if (mode === 'percent') return pct(R[i] ? n / R[i] : 0);
    if (mode === 'expected') return `${n}<br><small class="da-chi-exp">（${f1(E[i][j])}）</small>`;
    return String(n);
  };
  const tail = (i: number) => (mode === 'percent' ? '100%' : String(R[i]));
  return `<table class="da-table da-chi-table"><tr><th>${esc(rowName)}</th>${t.cols.map((c) => `<th>${esc(c)}</th>`).join('')}<th>合計</th></tr>` +
    t.rows.map((r, i) => `<tr><td><b>${esc(r)}</b></td>${t.cols.map((_, j) => `<td>${cell(i, j)}</td>`).join('')}<td>${tail(i)}</td></tr>`).join('') +
    `<tr class="da-chi-total"><td><b>全体</b></td>${C.map((c) => `<td>${mode === 'percent' ? pct(N ? c / N : 0) : c}</td>`).join('')}<td>${mode === 'percent' ? '100%' : N}</td></tr></table>`;
}

/** 問題の上に出す表。correct(id)：その問題に正解したか */
export function chiTableHtml(view: LessonView, ds: Dataset | null, correct: (id: string) => boolean): string {
  const wrap = (h: string, note = '') => `<div class="da-scroll" style="margin-bottom:12px">${h}${note ? `<p class="da-note" style="margin:4px 0 0">${note}</p>` : ''}</div>`;
  if (view.type === 'xsmall') {
    const t: CrossTab = { rows: view.rows, cols: view.cols, counts: view.counts };
    return wrap(`<p class="da-note" style="margin:0 0 4px"><b>${esc(view.title)}</b></p>` + tableHtml(t, 'count', '通学手段'));
  }
  if (!ds) return '';
  if (view.type === 'xtab') {
    const t = pairTab(ds, view);
    if (view.show === 'expected' && view.answer && correct(view.answer)) {
      return wrap(tableHtml(t, 'expected', view.row), `上が実際の人数、（　）が関係がないとしたらの人数。ずれを全部のマスで合わせると（（実際−関係がないとしたら）² ÷ 関係がないとしたら の合計）、<b>カイ二乗値 ${f2(chiTest(t).x2)}</b>。`);
    }
    return wrap(tableHtml(t, 'count', view.row), view.show === 'expected' ? '人数（人）。問題に正解すると、関係がないとしたらの人数が表に出ます。' : '人数（人）');
  }
  if (view.type === 'chishuffle' && view.table) return wrap(tableHtml(pairTab(ds, view), 'percent', view.row), '割合（それぞれの通学手段の中で）');
  return '';
}
