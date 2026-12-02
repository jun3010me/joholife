// データ分析⑨「その相関、本当に関係ある？」（第3の変数）で使う計算（UI非依存）。
import { findVariable, isNumeric, toNumber, type Dataset } from './csv.ts';
import { pearson } from './stats.ts';

export interface Triple { labels: string[]; xs: number[]; ys: number[]; zs: number[]; x: string; y: string; z: string; unit: string }

/** x・y・z の3つとも数値の行だけを取り出す */
export function triple(ds: Dataset, x: string, y: string, z: string): Triple | null {
  const vx = findVariable(ds, x), vy = findVariable(ds, y), vz = findVariable(ds, z);
  if (!vx || !vy || !vz) return null;
  const t: Triple = { labels: [], xs: [], ys: [], zs: [], x: vx.name, y: vy.name, z: vz.name, unit: vx.unit };
  for (const r of ds.rows) {
    if (![vx, vy, vz].every((v) => isNumeric(r.cells[v.index]))) continue;
    t.labels.push(r.label); t.xs.push(toNumber(r.cells[vx.index])); t.ys.push(toNumber(r.cells[vy.index])); t.zs.push(toNumber(r.cells[vz.index]));
  }
  return t;
}

/** z（食費）1万円あたりの値に直す */
export const perTenThousand = (vs: number[], zs: number[]) => vs.map((v, i) => (v / zs[i]) * 10000);

/** z の少ない順に3つに分ける（0：少ない、1：中くらい、2：多い）。少ない・多いを同じ数にし、端数は中くらいで調整（47市なら16・15・16） */
export function terciles(zs: number[]): number[] {
  const order = zs.map((_, i) => i).sort((a, b) => zs[a] - zs[b]), g = new Array<number>(zs.length);
  const end = Math.round(zs.length / 3);
  order.forEach((i, k) => { g[i] = k < end ? 0 : k < zs.length - end ? 1 : 2; });
  return g;
}

export const corr = (a: number[], b: number[]) => pearson(a, b).r;
