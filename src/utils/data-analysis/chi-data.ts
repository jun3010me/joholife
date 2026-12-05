// データ分析⑬「その関係、偶然じゃない？」（カイ二乗検定）で使う計算（UI非依存）。
import { findText, type Dataset } from './csv.ts';

/** クロス集計表。counts[i][j] は「行 rows[i]・列 cols[j]」の人数 */
export interface CrossTab {
  rows: string[];
  cols: string[];
  counts: number[][];
}

/** 2つの文字の列の値（どちらかが空欄の行は除く） */
export function pairTexts(ds: Dataset, rowCol: string, colCol: string): { a: string[]; b: string[] } {
  const r = findText(ds, rowCol), c = findText(ds, colCol), a: string[] = [], b: string[] = [];
  if (!r || !c) return { a, b };
  for (const row of ds.rows) {
    const x = (row.cells[r.index] ?? '').trim(), y = (row.cells[c.index] ?? '').trim();
    if (x && y) { a.push(x); b.push(y); }
  }
  return { a, b };
}

/** 値の組からクロス集計表を作る。rows・cols は表の並び（ここに無い値は数えない） */
export function tabulate(a: string[], b: string[], rows: string[], cols: string[]): CrossTab {
  const counts = rows.map(() => cols.map(() => 0));
  for (let k = 0; k < a.length; k++) {
    const i = rows.indexOf(a[k]), j = cols.indexOf(b[k]);
    if (i >= 0 && j >= 0) counts[i][j]++;
  }
  return { rows, cols, counts };
}

export const crossTab = (ds: Dataset, rowCol: string, colCol: string, rows: string[], cols: string[]): CrossTab => {
  const { a, b } = pairTexts(ds, rowCol, colCol);
  return tabulate(a, b, rows, cols);
};

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
export const rowTotals = (t: CrossTab) => t.counts.map(sum);
export const colTotals = (t: CrossTab) => t.cols.map((_, j) => sum(t.counts.map((r) => r[j])));
export const grandTotal = (t: CrossTab) => sum(rowTotals(t));

/** 関係がないとしたら（どの行でも、列の割合が全体と同じなら）何人になるはずか＝期待度数 */
export function expected(t: CrossTab): number[][] {
  const R = rowTotals(t), C = colTotals(t), N = grandTotal(t);
  return R.map((r) => C.map((c) => (N ? (r * c) / N : 0)));
}

/** カイ二乗値：（実際の人数 − 関係がないとしたらの人数）² ÷ 関係がないとしたらの人数 を、全部のマスで足したもの */
export function chiSquareValue(t: CrossTab): number {
  const E = expected(t);
  let x = 0;
  t.counts.forEach((r, i) => r.forEach((o, j) => { if (E[i][j] > 0) x += (o - E[i][j]) ** 2 / E[i][j]; }));
  return x;
}

function logGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const k of c) ser += k / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** 正則化上側不完全ガンマ関数 Q(a, x) */
export function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  const lead = Math.exp(-x + a * Math.log(x) - logGamma(a));
  if (x < a + 1) {
    // 級数で P を求めて 1 − P
    let ap = a, del = 1 / a, s = del;
    for (let n = 0; n < 500; n++) { ap++; del *= x / ap; s += del; if (Math.abs(del) < Math.abs(s) * 1e-15) break; }
    return Math.max(0, 1 - s * lead);
  }
  // 連分数
  const TINY = 1e-300;
  let b = x + 1 - a, c = 1 / TINY, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return lead * h;
}

/** カイ二乗分布の上側確率 P(X² ≥ x)（Excel の CHISQ.DIST.RT と同じ） */
export const chiSquareP = (x: number, df: number): number => gammaQ(df / 2, x / 2);

export interface ChiTest {
  x2: number;
  /** 自由度（行の数−1）×（列の数−1） */
  df: number;
  /** p 値（Excel の CHISQ.TEST と同じ） */
  p: number;
  /** 期待度数（関係がないとしたらの人数）のいちばん小さいもの。5未満だと検定の目安を満たさない */
  minExpected: number;
}

/** カイ二乗検定（独立性の検定） */
export function chiTest(t: CrossTab): ChiTest {
  const x2 = chiSquareValue(t), df = (t.rows.length - 1) * (t.cols.length - 1);
  return { x2, df, p: chiSquareP(x2, df), minExpected: Math.min(...expected(t).flat()) };
}

/**
 * くじで配り直す：列の答え（b）をまぜて配り直し、クロス集計し直したときのカイ二乗値を times 回分返す。
 * 行（a）の人数・列（b）の人数は変わらない。rnd は 0以上1未満の乱数（テストでは決まった並びを渡す）
 */
export function shuffleChi(a: string[], b: string[], rows: string[], cols: string[], times: number, rnd: () => number = Math.random): number[] {
  const bb = [...b], out: number[] = [];
  for (let k = 0; k < times; k++) {
    // フィッシャー–イェーツのシャッフル
    for (let i = bb.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [bb[i], bb[j]] = [bb[j], bb[i]];
    }
    out.push(chiSquareValue(tabulate(a, bb, rows, cols)));
  }
  return out;
}

/** くじのカイ二乗値のうち、実際の値と同じかそれより大きいものの回数。小数の誤差を見込む */
export const atLeast = (draws: number[], actual: number) => draws.filter((d) => d >= actual - 1e-9).length;
