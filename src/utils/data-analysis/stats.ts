// データ分析：統計量の計算（UI非依存）。
// 標準偏差は母集団の標準偏差（ExcelのSTDEV.P）にそろえる。参考教材の手順がSTDEV.Pを使っているため。

export const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;

/** 母集団の標準偏差（ExcelのSTDEV.P） */
export function sdP(a: number[]): number {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length);
}

export interface Describe { n: number; mean: number; sd: number; min: number; max: number }
export const describe = (a: number[]): Describe => ({ n: a.length, mean: mean(a), sd: sdP(a), min: Math.min(...a), max: Math.max(...a) });

export interface Correlation {
  n: number;
  /** ピアソンの積率相関係数 */
  r: number;
  /** 無相関検定の t 値（自由度 n-2） */
  t: number;
  /** 両側の p 値 */
  p: number;
}

export function pearson(xs: number[], ys: number[]): Correlation {
  const n = xs.length;
  if (n !== ys.length) throw new Error('2つの列のデータ数が違います。');
  if (n < 3) throw new Error('相関係数を求めるには、データが3件以上必要です。');
  const mx = mean(xs), my = mean(ys);
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx, b = ys[i] - my;
    sxx += a * a; syy += b * b; sxy += a * b;
  }
  if (sxx === 0 || syy === 0) throw new Error('値がすべて同じ列があるため、相関係数を求められません。');
  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  const df = n - 2;
  if (Math.abs(r) === 1) return { n, r, t: r * Infinity, p: 0 };
  const t = r * Math.sqrt(df / (1 - r * r));
  return { n, r, t, p: tTwoSided(t, df) };
}

/** t分布の両側確率 P(|T| >= |t|) */
export const tTwoSided = (t: number, df: number): number => incompleteBeta(df / (df + t * t), df / 2, 0.5);

function logGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const k of c) ser += k / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betaContinuedFraction(x: number, a: number, b: number): number {
  const TINY = 1e-30;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-14) break;
  }
  return h;
}

/** 正則化不完全ベータ関数 I_x(a, b) */
export function incompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betaContinuedFraction(x, a, b)) / a : 1 - (bt * betaContinuedFraction(1 - x, b, a)) / b;
}

/** 相関の強さの目安（7段階） */
export function judgeCorrelation(r: number): string {
  if (r >= 0.7) return '強い正の相関あり';
  if (r >= 0.4) return '正の相関あり';
  if (r >= 0.2) return 'やや正の相関あり';
  if (r > -0.2) return 'ほぼ相関なし';
  if (r > -0.4) return 'やや負の相関あり';
  if (r > -0.7) return '負の相関あり';
  return '強い負の相関あり';
}

export type Direction = 'pos' | 'neg' | 'none';
/** 予想と比べるための向き（|r| < 0.2 は「関係なさそう」） */
export const directionOf = (r: number): Direction => (r >= 0.2 ? 'pos' : r <= -0.2 ? 'neg' : 'none');

/** 有意確率のアスタリスク表記（*p<0.05, **p<0.01, ***p<0.001） */
export const stars = (p: number): string => (p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : '');

export const formatP = (p: number): string => (p < 0.0001 ? '< 0.0001' : p.toFixed(4));

/** 目盛り（1・2・5の倍数のきりのよい値） */
export function niceTicks(min: number, max: number, count: number): number[] {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / count, mag = 10 ** Math.floor(Math.log10(raw)), e = raw / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= Math.ceil(max / step) * step + step / 2; v += step) out.push(+v.toFixed(10));
  return out;
}
