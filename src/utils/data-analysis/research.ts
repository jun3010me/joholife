// データ分析⑭「自分で問いを立てて分析しよう」：書いたこと・レポートに入れた結果・手順の進み方（UI非依存）。
// 正解のないシナリオなので、手順は「決めた・書いた・入れた」で進む。中身の評価は先生がルーブリックで行う。
// 成果物は修了証ではなく、ここで集めた内容を1枚にまとめたA4のレポート（画面側の report-image.ts で描く）。
import type { RowFilter } from './csv.ts';
import { formatP, judgeCorrelation } from './stats.ts';

export type ResearchMethod = 'describe' | 'correlation';

export const METHODS: Record<ResearchMethod, { label: string; graph: string; when: string }> = {
  describe: { label: '1つの項目の特徴を調べる', graph: 'ヒストグラム・箱ひげ図と代表値', when: '散らばり方・かたより・外れ値（とびぬけた都道府県や市）を見たいとき' },
  correlation: { label: '2つの項目の関係を調べる', graph: '散布図と相関係数', when: '「〜ほど、〜だろう」のように、一方が多いともう一方も多い（少ない）かを見たいとき' },
};

/** 文字数の上限（A4の1枚に収めるため）と、書いたことにする下限 */
export const LIMITS = {
  theme: { min: 4, max: 40, label: 'テーマ' },
  hypothesis: { min: 10, max: 100, label: '仮説' },
  reason: { min: 8, max: 100, label: 'この調べ方を選んだ理由' },
  finding: { min: 15, max: 160, label: 'わかったこと' },
  hit: { min: 15, max: 160, label: '仮説は当たった？' },
  other: { min: 15, max: 160, label: 'ほかに考えられる理由' },
  next: { min: 0, max: 100, label: '次に調べたいこと' },
} as const;
export type ResearchField = keyof typeof LIMITS;

/** レポートに入れられる結果の数 */
export const MAX_RESULTS = 2;

interface ResultBase {
  /** データの名前（読み込みボタンの名前） */
  data: string;
  /** 出典（統計センターの利用ルールにより必須） */
  credit: string;
  /** 絞り込み（例：2023年度だけ） */
  filter: string;
  /** そのときのグラフ（SVG。文字の色などは埋め込み済み）と、描いた大きさ */
  svg: string;
  w: number;
  h: number;
}
export interface DescribeResult extends ResultBase {
  kind: 'describe';
  x: string; unit: string; group: string | null;
  n: number; mean: number; median: number; sd: number; min: number; max: number;
  outliers: string[];
  /** 計算から除いた行 */
  excluded: string[];
}
export interface CorrelationResult extends ResultBase {
  kind: 'correlation';
  x: string; y: string; ux: string; uy: string;
  n: number; r: number; p: number;
}
export type ResearchResult = DescribeResult | CorrelationResult;

export interface ResearchState {
  theme: string;
  hypothesis: string;
  method: ResearchMethod | null;
  reason: string;
  results: ResearchResult[];
  finding: string;
  hit: string;
  other: string;
  next: string;
}

export const emptyResearch = (): ResearchState => ({
  theme: '', hypothesis: '', method: null, reason: '', results: [], finding: '', hit: '', other: '', next: '',
});

/** 上限を超えた分を切り、前後の空白を落とさずにしまう（打っている途中なので） */
export const clip = (field: ResearchField, v: string): string => String(v ?? '').slice(0, LIMITS[field].max);

/** その欄を書いたことにしてよいか */
export const filled = (r: ResearchState, field: ResearchField): boolean => r[field].trim().length >= LIMITS[field].min;

/**
 * 今の手順（0始まり）。dataLoaded：⑭で使えるデータを読み込んだか。
 * 前の手順を書き直して短くしたら、その手順にもどる（あとの手順で書いたことは消さない）
 */
export function researchStep(r: ResearchState, dataLoaded: boolean, completed: boolean, total: number): number {
  if (completed) return total;
  if (!dataLoaded) return 0;
  if (!filled(r, 'theme') || !filled(r, 'hypothesis')) return 1;
  if (!r.method || !filled(r, 'reason')) return 2;
  if (!r.results.length) return 3;
  if (!filled(r, 'finding')) return 4;
  if (!filled(r, 'hit') || !filled(r, 'other')) return 5;
  return 6;
}

/** まだ書けていない欄（「完成」を押せない理由として出す） */
export function missing(r: ResearchState): string[] {
  const out: string[] = [];
  for (const f of ['theme', 'hypothesis', 'reason', 'finding', 'hit', 'other'] as ResearchField[]) {
    if (!filled(r, f)) out.push(`${LIMITS[f].label}（${LIMITS[f].min}文字以上）`);
  }
  if (!r.method) out.splice(2, 0, '調べ方');
  if (!r.results.length) out.push('レポートに入れる分析の結果');
  return out;
}

/** 数値の表示（整数は3桁区切り、小数は2桁まで） */
const num = (v: number) => (Number.isInteger(v) ? v.toLocaleString('ja-JP') : v.toLocaleString('ja-JP', { maximumFractionDigits: 2 }));
const withUnit = (v: number, u: string) => `${num(Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(2))}${u}`;

/** 結果の見出し（何を調べたか） */
export function resultTitle(x: ResearchResult): string {
  const by = x.filter ? `（${x.filter}）` : '';
  if (x.kind === 'correlation') return `${x.x} と ${x.y} の関係${by}`;
  return `${x.x}${x.group ? `（${x.group}別）` : ''}の特徴${by}`;
}

/** 結果の数値を1〜2行で（レポートと画面の両方で使う） */
export function resultNumbers(x: ResearchResult): string {
  if (x.kind === 'correlation') {
    return `データ数 ${x.n}、相関係数 r = ${x.r.toFixed(2)}（${judgeCorrelation(x.r)}）、p値 ${formatP(x.p)}`;
  }
  const u = x.unit;
  return `データ数 ${x.n}、平均値 ${withUnit(x.mean, u)}、中央値 ${withUnit(x.median, u)}、標準偏差 ${withUnit(x.sd, u)}、` +
    `最小値 ${withUnit(x.min, u)}、最大値 ${withUnit(x.max, u)}。外れ値：${x.outliers.length ? x.outliers.join('、') : 'なし'}` +
    (x.excluded.length ? `（${x.excluded.join('、')}は計算から除いた）` : '');
}

/** 同じ分析がもう入っているか（同じデータ・絞り込み・項目） */
export function sameResult(a: ResearchResult, b: ResearchResult): boolean {
  if (a.kind !== b.kind || a.data !== b.data || a.filter !== b.filter || a.x !== b.x) return false;
  return a.kind === 'correlation' ? a.y === (b as CorrelationResult).y : a.group === (b as DescribeResult).group && a.excluded.join() === (b as DescribeResult).excluded.join();
}

/** 絞り込みの名前（レポート・画面に出す） */
export const filterLabel = (f: RowFilter | null): string => (!f ? '' : f.col === '年度' ? `${f.value}年度だけ` : `${f.value}だけ`);

/** 保存データから読み直すとき、形が正しいものだけ残す */
export function loadResearch(v: unknown): ResearchState {
  const r = emptyResearch();
  if (!v || typeof v !== 'object') return r;
  const o = v as Record<string, unknown>;
  for (const f of Object.keys(LIMITS) as ResearchField[]) r[f] = clip(f, typeof o[f] === 'string' ? (o[f] as string) : '');
  r.method = o.method === 'describe' || o.method === 'correlation' ? o.method : null;
  r.results = Array.isArray(o.results)
    ? (o.results as ResearchResult[]).filter((x) => x && (x.kind === 'describe' || x.kind === 'correlation') && typeof x.x === 'string').slice(0, MAX_RESULTS).map((x) => ({ ...x }))
    : [];
  return r;
}

/** 使った調べ方（レポートに入れた結果から。まだ無ければ選んだもの） */
export function methodsUsed(r: ResearchState): ResearchMethod[] {
  const used = (['describe', 'correlation'] as ResearchMethod[]).filter((m) => r.results.some((x) => x.kind === m));
  return used.length ? used : r.method ? [r.method] : [];
}

/** レポートの中身（見出しと本文）。画像にする側は、これを上から順に描く */
export interface ReportBlock { heading: string; body: string; results?: ResearchResult[] }
export function reportBlocks(r: ResearchState): ReportBlock[] {
  const data = [...new Set(r.results.map((x) => x.data + (x.filter ? `（${x.filter}）` : '')))].join('、');
  const items = r.results.map((x) => (x.kind === 'correlation' ? `${x.x}、${x.y}` : x.x + (x.group ? `（${x.group}別）` : ''))).join('／');
  const blocks: ReportBlock[] = [
    { heading: '1 仮説', body: r.hypothesis.trim() },
    { heading: '2 使ったデータ', body: `${data || '―'}　調べた項目：${items || '―'}` },
    { heading: '3 調べ方とその理由', body: `${methodsUsed(r).map((m) => `${METHODS[m].label}（${METHODS[m].graph}）`).join('・')}${methodsUsed(r).length ? '。' : ''}${r.reason.trim()}` },
    { heading: '4 結果', body: '', results: r.results },
    { heading: '5 わかったこと', body: r.finding.trim() },
    { heading: '6 考察', body: `【仮説は当たった？】${r.hit.trim()}\n【ほかに考えられる理由】${r.other.trim()}` + (r.next.trim() ? `\n【次に調べたいこと】${r.next.trim()}` : '') },
  ];
  return blocks;
}

/** 出典の一覧（重ならないように） */
export const credits = (r: ResearchState): string[] => [...new Set(r.results.map((x) => x.credit).filter(Boolean))];
