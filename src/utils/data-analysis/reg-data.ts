// データ分析⑩「カップ麺から炭酸飲料を予測できる？」（回帰）で使う計算（UI非依存）。
export interface Line { slope: number; intercept: number }

/** 最小二乗法の回帰直線 y = slope × x + intercept */
export function fit(xs: number[], ys: number[]): Line {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx };
}

/** 平均の点（x の平均, y の平均）を通る、傾き slope の線。slope が null なら回帰直線 */
export function lineThroughMean(xs: number[], ys: number[], slope: number | null): Line {
  if (slope === null) return fit(xs, ys);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  return { slope, intercept: my - slope * mx };
}

export const predict = (l: Line, x: number) => l.slope * x + l.intercept;

/** ずれ（残差）の2乗の合計 */
export const sse = (l: Line, xs: number[], ys: number[]) => xs.reduce((a, x, i) => a + (ys[i] - predict(l, x)) ** 2, 0);
