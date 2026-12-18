// 情報の仕分けシミュレータ：シナリオの記録（共通ルール §4）と、保存JSON・提出の判定（UI非依存）
// 保存名：joholife:info-sort:v1:progress
// state は「💾 保存」で出すJSONと同じ形（SortSaveData）。手順のクリアと、まちがえた回数だけを残す。
import type { StorageLike } from '../joholife-storage/keys.ts';
import { finishScenario, readProgress, touchScenario, type ScenarioRecord } from '../joholife-storage/progress.ts';
import { scenarioById } from './scenarios.ts';

export const SORT_TOOL_ID = 'info-sort';

export interface SortSaveData {
  app: 'joholife';
  simulator: 'info-sort';
  savedAt: string;
  scenario: {
    id: string;
    steps: { done: boolean }[];
    completed: boolean;
    /** 問題・答え合わせでまちがえた回数 */
    misses: number;
  };
}

export function buildSaveData(scenarioId: string, done: boolean[], misses: number, now = new Date()): SortSaveData {
  return {
    app: 'joholife',
    simulator: 'info-sort',
    savedAt: now.toISOString(),
    scenario: { id: scenarioId, steps: done.map((d) => ({ done: d })), completed: done.length > 0 && done.every(Boolean), misses },
  };
}

/** 保存JSON（または記録の state）から、手順のクリアを読む。形がおかしければ null */
export function readSaveData(data: unknown, scenarioId: string): { done: boolean[]; misses: number } | null {
  const sc = scenarioById(scenarioId);
  const d = data as Partial<SortSaveData> | null;
  if (!sc || !d || typeof d !== 'object' || d.simulator !== 'info-sort' || !d.scenario || d.scenario.id !== scenarioId) return null;
  const steps = Array.isArray(d.scenario.steps) ? d.scenario.steps : [];
  if (steps.length !== sc.steps.length) return null;
  const done = steps.map((s) => !!s && s.done === true);
  // 手順は上から順番に進むので、とちゅうに抜けがある形は受け取らない
  const first = done.indexOf(false);
  if (first >= 0 && done.slice(first).some(Boolean)) return null;
  return { done, misses: typeof d.scenario.misses === 'number' ? d.scenario.misses : 0 };
}

/** 端末に記録する。全部クリアしていれば「終わった」 */
export function recordProgress(store: StorageLike | null, scenarioId: string, done: boolean[], misses: number, now = new Date()): void {
  const state = buildSaveData(scenarioId, done, misses, now);
  if (state.scenario.completed) finishScenario(store, SORT_TOOL_ID, scenarioId, state, now);
  else touchScenario(store, SORT_TOOL_ID, scenarioId, state, now);
}

export function readSortRecord(store: StorageLike | null, scenarioId: string): ScenarioRecord | null {
  return readProgress(store, SORT_TOOL_ID)[scenarioId] ?? null;
}

export interface SortSubmission {
  valid: boolean;
  message: string;
  misses?: number;
}

const bad = (message: string): SortSubmission => ({ valid: false, message });

/** 保存JSONで判定する（シナリオが同じ・全手順クリア・完了の印） */
export function validateSortSave(scenarioId: string, data: unknown): SortSubmission {
  const sc = scenarioById(scenarioId);
  if (!sc) return bad('判定の準備ができませんでした。ページを読み込み直してください。');
  const d = data as Partial<SortSaveData> | null;
  if (!d || typeof d !== 'object' || d.simulator !== 'info-sort') {
    return bad('情報の仕分けシミュレータの「💾 保存」で出したJSONファイルではないようです。');
  }
  if (!d.scenario || d.scenario.id !== scenarioId) {
    return bad(`このファイルは、シナリオ「${sc.title}」を保存したものではありません。シミュレータでそのシナリオを選んでから保存してください。`);
  }
  const r = readSaveData(d, scenarioId);
  if (!r) return bad('シナリオの記録が読めませんでした。シミュレータで保存し直してください。');
  const cleared = r.done.filter(Boolean).length;
  const i = r.done.findIndex((x) => !x);
  if (i >= 0) return bad(`手順${i + 1}「${sc.steps[i].text}」がまだクリアできていません（${cleared}/${sc.steps.length}手順クリア）。シミュレータでシナリオを最後まで進めてください。`);
  if (d.scenario.completed !== true) return bad('シナリオが完了になっていません。最後の手順まで進めてください。');
  return { valid: true, message: `シナリオ「${sc.title}」の${sc.steps.length}手順をすべてクリアしました。`, misses: r.misses };
}

/** この端末の記録で判定する */
export function validateSortLocal(store: StorageLike | null, scenarioId: string): SortSubmission {
  const rec = readSortRecord(store, scenarioId);
  if (!rec) return bad('この端末（このブラウザ）には、このシナリオの記録がありません。シミュレータでシナリオを進めてください。');
  return validateSortSave(scenarioId, rec.state);
}
