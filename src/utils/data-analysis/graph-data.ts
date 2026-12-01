// データ分析②「伝えたいことに合うグラフはどれ？」で描くデータを、読み込んだデータから作る（UI非依存）。
import { findVariable, isNumeric, pairColumns, toNumber, type Dataset } from './csv.ts';
import type { GraphSource } from './scenarios.ts';

/** 項目（市・月）ごとの1つの量 */
export interface CatData { kind: 'cat'; name: string; unit: string; labels: string[]; values: number[]; ordered: boolean; credit?: string }
/** 行（市）ごとの、分類の割合（％）。cats の順に並ぶ */
export interface ShareData { kind: 'share'; cats: string[]; rows: { name: string; pct: number[]; total: number }[] }
/** 2つの量 */
export interface PairData { kind: 'pair'; x: string; y: string; unit: string; labels: string[]; xs: number[]; ys: number[] }
export type GraphData = CatData | ShareData | PairData;

/** 分類の合計の列（「穀類（合計）」など）。食料の合計そのものは除く */
export const shareColumns = (ds: Dataset, total: string) =>
  ds.variables.filter((v) => v.name.endsWith('（合計）') && v.name !== total);

export function graphData(ds: Dataset, s: GraphSource): GraphData | null {
  switch (s.src) {
    case 'series':
      return { kind: 'cat', name: s.name, unit: s.unit, labels: s.labels, values: s.values, ordered: true, credit: s.credit };
    case 'top':
    case 'all': {
      const v = findVariable(ds, s.col);
      if (!v) return null;
      let rows = ds.rows.filter((r) => isNumeric(r.cells[v.index]));
      if (s.src === 'top') rows = [...rows].sort((a, b) => toNumber(b.cells[v.index]) - toNumber(a.cells[v.index])).slice(0, s.n);
      return { kind: 'cat', name: v.name, unit: v.unit, labels: rows.map((r) => r.label), values: rows.map((r) => toNumber(r.cells[v.index])), ordered: false };
    }
    case 'share': {
      const cols = shareColumns(ds, s.total), tv = findVariable(ds, s.total);
      const rows = s.rows.map((name) => ds.rows.find((r) => r.label === name)).filter((r) => !!r);
      if (!tv || !cols.length || !rows.length) return null;
      const amount = rows.map((r) => cols.map((c) => toNumber(r.cells[c.index])));
      // 最初の行で多い順に keep 個、残りは「その他」
      const order = cols.map((_, i) => i).sort((a, b) => amount[0][b] - amount[0][a]);
      const head = order.slice(0, s.keep), rest = order.slice(s.keep);
      const cats = [...head.map((i) => cols[i].name.replace('（合計）', '')), ...(rest.length ? ['その他'] : [])];
      return {
        kind: 'share', cats,
        rows: rows.map((r, k) => {
          const total = amount[k].reduce((a, b) => a + b, 0);
          const parts = [...head.map((i) => amount[k][i]), ...(rest.length ? [rest.reduce((a, i) => a + amount[k][i], 0)] : [])];
          return { name: r.label, total, pct: parts.map((x) => (x / total) * 100) };
        }),
      };
    }
    case 'pair': {
      const vx = findVariable(ds, s.x), vy = findVariable(ds, s.y);
      if (!vx || !vy) return null;
      const { xs, ys, labels } = pairColumns(ds, vx, vy);
      return { kind: 'pair', x: vx.name, y: vy.name, unit: vx.unit, labels, xs, ys };
    }
  }
}
