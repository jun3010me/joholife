// データ分析⑫「その差、偶然じゃない？」（t検定）で使う計算（UI非依存）。
import { findText, findVariable, isNumeric, toNumber, type Dataset } from './csv.ts';
import { mean, tTwoSided } from './stats.ts';

/** グループの列が group の行の、数値の列 col の値 */
export function groupValues(ds: Dataset, col: string, groupCol: string, group: string): number[] {
  const v = findVariable(ds, col), g = findText(ds, groupCol);
  if (!v || !g) return [];
  return ds.rows.filter((r) => r.cells[g.index] === group && isNumeric(r.cells[v.index])).map((r) => toNumber(r.cells[v.index]));
}

/** 不偏分散（Excel の VAR.S） */
const varS = (a: number[]) => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1); };

export interface TTest {
  /** 平均値の差（a − b） */
  diff: number;
  t: number;
  df: number;
  /** 両側の p 値 */
  p: number;
}

/** 2つのグループの平均値の差の検定（ウェルチの t 検定。Excel の T.TEST(…, 2, 3) と同じ） */
export function welch(a: number[], b: number[]): TTest {
  const va = varS(a) / a.length, vb = varS(b) / b.length;
  const diff = mean(a) - mean(b), t = diff / Math.sqrt(va + vb);
  const df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1));
  return { diff, t, df, p: tTwoSided(t, df) };
}

/**
 * くじで組分けし直す：2つのグループの全員をまぜて、同じ人数ずつにくじで分け直し、平均値の差を times 回分返す。
 * rnd は 0以上1未満の乱数（テストでは決まった並びを渡す）
 */
export function shuffleDiffs(a: number[], b: number[], times: number, rnd: () => number = Math.random): number[] {
  const all = [...a, ...b], n = a.length, out: number[] = [];
  for (let k = 0; k < times; k++) {
    // フィッシャー–イェーツのシャッフル
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    let sa = 0, sb = 0;
    for (let i = 0; i < all.length; i++) (i < n ? (sa += all[i]) : (sb += all[i]));
    out.push(sa / n - sb / (all.length - n));
  }
  return out;
}

/** くじの差のうち、実際の差と同じかそれより大きく離れた（両側）回数。小数の誤差を見込む */
export const asExtreme = (draws: number[], actual: number) => draws.filter((d) => Math.abs(d) >= Math.abs(actual) - 1e-9).length;
