// 共通ルール §4「シナリオの記録の形（全ツール共通）」（UI非依存）
//
// 保存名：joholife:ツールID:v1:progress
// 中身：シナリオIDを見出しにした「名簿」。取り組んだ順番は関係ない。
//   {
//     "dh": { "status": "done", "startedAt": "…", "updatedAt": "…", "finishedAt": "…", "state": {…} }
//   }
// 並び・どの単元に入るか・表示名は記録に書かない（単元の地図 unit-map.ts に書く）。
import { joholifeKey, type StorageLike } from './keys.ts';

export type ScenarioStatus = 'done' | 'doing';

export interface ScenarioRecord {
  status: ScenarioStatus;
  startedAt?: string;
  updatedAt?: string;
  /** status が done のとき */
  finishedAt?: string;
  /** 途中の状態（続きから始めるため）。中身はツールごとに決める */
  state?: unknown;
  /** 知らない項目も捨てずに持ち運ぶ */
  [extra: string]: unknown;
}

export type ProgressRecord = Record<string, ScenarioRecord>;

export const progressKey = (toolId: string): string => joholifeKey(toolId, 1, 'progress');

/** シナリオIDに使える文字（英小文字・数字・ハイフン） */
export const SCENARIO_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 1件が §4 の形になっているか */
export function isScenarioRecord(v: unknown): v is ScenarioRecord {
  return isObject(v) && (v.status === 'done' || v.status === 'doing');
}

/** 記録全体が §4 の形になっているか（空の名簿も正しい） */
export function isProgressRecord(v: unknown): v is ProgressRecord {
  return isObject(v) && Object.values(v).every(isScenarioRecord);
}

/** 文字列から読む。壊れていれば空の名簿 */
export function parseProgress(raw: string | null): ProgressRecord {
  if (!raw) return {};
  try {
    const j = JSON.parse(raw);
    if (!isObject(j)) return {};
    // 形のおかしい1件だけを捨てる（ほかの記録は残す）
    return Object.fromEntries(Object.entries(j).filter(([, r]) => isScenarioRecord(r))) as ProgressRecord;
  } catch {
    return {};
  }
}

export function readProgress(store: StorageLike | null, toolId: string): ProgressRecord {
  try {
    return parseProgress(store?.getItem(progressKey(toolId)) ?? null);
  } catch {
    return {};
  }
}

function writeProgress(store: StorageLike | null, toolId: string, p: ProgressRecord): boolean {
  if (!store) return false;
  try {
    store.setItem(progressKey(toolId), JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

/** シナリオを始めた・続けた。途中の状態があれば一緒にしまう。終わったシナリオは done のまま */
export function touchScenario(store: StorageLike | null, toolId: string, scenarioId: string, state?: unknown, now = new Date()): boolean {
  const p = readProgress(store, toolId);
  const t = now.toISOString();
  const old = p[scenarioId];
  p[scenarioId] = {
    ...old,
    status: old?.status === 'done' ? 'done' : 'doing',
    startedAt: old?.startedAt ?? t,
    updatedAt: t,
    ...(state === undefined ? {} : { state }),
  };
  return writeProgress(store, toolId, p);
}

/** シナリオの最後の手順まで終えた */
export function finishScenario(store: StorageLike | null, toolId: string, scenarioId: string, state?: unknown, now = new Date()): boolean {
  const p = readProgress(store, toolId);
  const t = now.toISOString();
  const old = p[scenarioId];
  p[scenarioId] = {
    ...old,
    status: 'done',
    startedAt: old?.startedAt ?? t,
    updatedAt: t,
    finishedAt: old?.status === 'done' && old.finishedAt ? old.finishedAt : t,
    ...(state === undefined ? {} : { state }),
  };
  return writeProgress(store, toolId, p);
}

export const isDone = (p: ProgressRecord, scenarioId: string): boolean => p[scenarioId]?.status === 'done';

// ---- 合わせる（読み込み） ----

const time = (s: unknown): number => {
  const n = typeof s === 'string' ? Date.parse(s) : NaN;
  return Number.isNaN(n) ? -Infinity : n;
};
const earlier = (a?: string, b?: string): string | undefined => (a === undefined ? b : b === undefined ? a : time(b) < time(a) ? b : a);

/**
 * 1件を合わせる。
 * - 終わった印：どちらかで終わっていれば終わった
 * - 途中の状態など：updatedAt が新しいほう（同じなら今の端末）
 * - 始めた日時・終わった日時：早いほう
 */
export function mergeScenario(mine: ScenarioRecord, theirs: ScenarioRecord): ScenarioRecord {
  const newer = time(theirs.updatedAt) > time(mine.updatedAt) ? theirs : mine;
  const done = mine.status === 'done' || theirs.status === 'done';
  const out: ScenarioRecord = { ...(newer === mine ? theirs : mine), ...newer, status: done ? 'done' : 'doing' };
  const started = earlier(mine.startedAt, theirs.startedAt);
  if (started !== undefined) out.startedAt = started;
  if (done) {
    const finished = earlier(mine.status === 'done' ? mine.finishedAt : undefined, theirs.status === 'done' ? theirs.finishedAt : undefined);
    if (finished !== undefined) out.finishedAt = finished;
  } else {
    delete out.finishedAt;
  }
  return out;
}

/** 名簿を合わせる。どちらか一方にしかないシナリオ（サイトが知らないものも）はそのまま残す */
export function mergeProgress(mine: ProgressRecord, theirs: ProgressRecord): ProgressRecord {
  const out: ProgressRecord = { ...mine };
  for (const [id, r] of Object.entries(theirs)) out[id] = out[id] ? mergeScenario(out[id], r) : r;
  return out;
}

/** 読み込むと新しく「終わった」になるシナリオの数 */
export function countNewlyDone(mine: ProgressRecord, theirs: ProgressRecord): number {
  return Object.entries(theirs).filter(([id, r]) => r.status === 'done' && mine[id]?.status !== 'done').length;
}
