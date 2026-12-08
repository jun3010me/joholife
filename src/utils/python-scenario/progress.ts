// Pythonシナリオレッスン：この端末に残す記録（共通ルール §3・§4、UI非依存）
//
//   joholife:python-scenario:v1:progress … 単元（= シナリオ）ごとの記録（§4）
//     { "print": { status, startedAt, updatedAt, finishedAt, state: { done: [手順ID], typed: { 手順ID: 打った行 }, at: 開いていた手順ID } } }
//     status は、単元の手順を全部クリアしたら done
//
// それまでの場所（pythonScenarioProgress:v1、学習記録の書き出しで入る joholife:python-scenario:v1:units）は、
// 新しい記録にない単元だけ写す（古い場所は消さずに残す）。
import { joholifeKey, type StorageLike } from '../joholife-storage/keys.ts';
import { finishScenario, progressKey, readProgress, touchScenario, type ProgressRecord } from '../joholife-storage/progress.ts';
import { UNIT_BY_ID, type Unit } from './scenarios.ts';

export const PY_TOOL = 'python-scenario';
export const PY_PROGRESS_KEY = progressKey(PY_TOOL);
/** それまでの場所 */
export const LEGACY_PY_KEY = 'pythonScenarioProgress:v1';
export const LEGACY_PY_UNITS_KEY = joholifeKey(PY_TOOL, 1, 'units');

export interface UnitState {
  /** クリアした手順のID */
  done: string[];
  /** 手順ごとに打った行 */
  typed: Record<string, string>;
  /** 開いていた手順のID */
  at?: string;
}

type Store = Pick<StorageLike, 'getItem' | 'setItem'> | null;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 中身を正しい形にそろえる（形がおかしければ空の状態） */
export function toUnitState(v: unknown): UnitState {
  if (!isObject(v)) return { done: [], typed: {} };
  const done = Array.isArray(v.done) ? [...new Set(v.done.filter((x): x is string => typeof x === 'string'))] : [];
  const typed: Record<string, string> = {};
  if (isObject(v.typed)) for (const [k, t] of Object.entries(v.typed)) if (typeof t === 'string') typed[k] = t;
  return { done, typed, ...(typeof v.at === 'string' ? { at: v.at } : {}) };
}

/** 単元の手順を全部クリアしたか */
export const unitFinished = (unit: Unit, st: UnitState): boolean => unit.steps.every((s) => st.done.includes(s.id));

/** 何か取り組んだ跡があるか（何もしていない単元は記録しない） */
const touched = (st: UnitState) => st.done.length > 0 || Object.values(st.typed).some((t) => t.trim());

/** 単元ごとの状態を読む（§4 の記録から） */
export function readUnitStates(store: Store): Record<string, UnitState> {
  const p = readProgress(store as StorageLike | null, PY_TOOL);
  return Object.fromEntries(Object.entries(p).map(([id, r]) => [id, toUnitState(r.state)]));
}

/** 単元の状態をしまう。全部クリアしていれば done にする */
export function writeUnitState(store: Store, unitId: string, st: UnitState, now = new Date()): boolean {
  const unit = UNIT_BY_ID[unitId];
  if (!unit) return false;
  const state = toUnitState(st);
  return unitFinished(unit, state)
    ? finishScenario(store as StorageLike | null, PY_TOOL, unitId, state, now)
    : touchScenario(store as StorageLike | null, PY_TOOL, unitId, state, now);
}

/** それまでの場所の中身（単元ID → 状態）。2か所あれば合わせる（クリアした手順は足し、打った行は新しい名前のほうを優先） */
function readOld(store: Store): Record<string, UnitState> {
  const out: Record<string, UnitState> = {};
  for (const key of [LEGACY_PY_UNITS_KEY, LEGACY_PY_KEY]) {
    let j: unknown;
    try { j = JSON.parse(store?.getItem(key) ?? 'null'); } catch { j = null; }
    if (!isObject(j)) continue;
    for (const [id, v] of Object.entries(j)) {
      const st = toUnitState(v);
      const o = out[id];
      out[id] = o ? { done: [...new Set([...o.done, ...st.done])], typed: { ...st.typed, ...o.typed }, ...(o.at ?? st.at ? { at: o.at ?? st.at } : {}) } : st;
    }
  }
  return out;
}

/**
 * それまでの場所にしかない単元を、§4 の記録へ写す。写した数を返す。
 * レッスン・提出ページ・問題演習の一覧を開いたときに呼ぶ（一覧の ✅ が、レッスンを開き直さなくても出るように）。
 */
export function upgradeOldPython(store: Store): number {
  if (!store) return 0;
  const old = readOld(store);
  const ids = Object.keys(old).filter((id) => UNIT_BY_ID[id] && touched(old[id]));
  if (!ids.length) return 0;
  const p: ProgressRecord = readProgress(store as StorageLike, PY_TOOL);
  let n = 0;
  for (const id of ids) {
    if (p[id]) continue;
    p[id] = { status: unitFinished(UNIT_BY_ID[id], old[id]) ? 'done' : 'doing', state: old[id] };
    n++;
  }
  if (n) {
    try { store.setItem(PY_PROGRESS_KEY, JSON.stringify(p)); } catch { return 0; }
  }
  return n;
}
