// トランザクションシミュレーター：シナリオの記録（共通ルール §4）と、保存JSON・提出の判定（UI非依存）
// 保存名：joholife:transaction-simulator:v1:progress
// state は「💾 保存」で出すJSONと同じ形（TxSaveData）。手順のクリアだけを残す（シミュレーションの途中の状態は残さない）。
import type { StorageLike } from '../joholife-storage/keys.ts';
import { finishScenario, readProgress, touchScenario, type ScenarioRecord } from '../joholife-storage/progress.ts';
import { scenarioById } from './scenarios.ts';

export const TX_TOOL_ID = 'transaction-simulator';

export interface TxSaveData {
  app: 'joholife';
  simulator: 'transaction-simulator';
  savedAt: string;
  scenario: {
    id: string;
    steps: { done: boolean }[];
    completed: boolean;
    /** 選ぶ問題でまちがえた回数 */
    misses: number;
  };
}

export function buildSaveData(scenarioId: string, done: boolean[], misses: number, now = new Date()): TxSaveData {
  return {
    app: 'joholife',
    simulator: 'transaction-simulator',
    savedAt: now.toISOString(),
    scenario: { id: scenarioId, steps: done.map((d) => ({ done: d })), completed: done.length > 0 && done.every(Boolean), misses },
  };
}

/** 保存JSON（または記録の state）から、手順のクリアを読む。形がおかしければ null */
export function readSaveData(data: unknown, scenarioId: string): { done: boolean[]; misses: number } | null {
  const sc = scenarioById(scenarioId);
  const d = data as Partial<TxSaveData> | null;
  if (!sc || !d || typeof d !== 'object' || d.simulator !== 'transaction-simulator' || !d.scenario || d.scenario.id !== scenarioId) return null;
  const steps = Array.isArray(d.scenario.steps) ? d.scenario.steps : [];
  if (steps.length !== sc.steps.length) return null;
  return { done: steps.map((s) => !!s && s.done === true), misses: typeof d.scenario.misses === 'number' ? d.scenario.misses : 0 };
}

/** 端末に記録する。全部クリアしていれば「終わった」 */
export function recordProgress(store: StorageLike | null, scenarioId: string, done: boolean[], misses: number, now = new Date()): void {
  const state = buildSaveData(scenarioId, done, misses, now);
  if (state.scenario.completed) finishScenario(store, TX_TOOL_ID, scenarioId, state, now);
  else touchScenario(store, TX_TOOL_ID, scenarioId, state, now);
}

export function readTxRecord(store: StorageLike | null, scenarioId: string): ScenarioRecord | null {
  return readProgress(store, TX_TOOL_ID)[scenarioId] ?? null;
}

export interface TxSubmission {
  valid: boolean;
  message: string;
  cleared?: number;
  total?: number;
  misses?: number;
}

const bad = (message: string): TxSubmission => ({ valid: false, message });

/** 保存JSONで判定する（シナリオが同じ・全手順クリア・完了の印） */
export function validateTxSave(scenarioId: string, data: unknown): TxSubmission {
  const sc = scenarioById(scenarioId);
  if (!sc) return bad('判定の準備ができませんでした。ページを読み込み直してください。');
  const d = data as Partial<TxSaveData> | null;
  if (!d || typeof d !== 'object' || d.simulator !== 'transaction-simulator') {
    return bad('トランザクションシミュレーターの「💾 保存」で出したJSONファイルではないようです。');
  }
  if (!d.scenario || d.scenario.id !== scenarioId) {
    return bad(`このファイルは、シナリオ「${sc.title}」を保存したものではありません。シミュレーターでそのシナリオを選んでから保存してください。`);
  }
  const r = readSaveData(d, scenarioId);
  if (!r) return bad('シナリオの記録が読めませんでした。シミュレーターで保存し直してください。');
  const cleared = r.done.filter(Boolean).length;
  const i = r.done.findIndex((x) => !x);
  if (i >= 0) return bad(`手順${i + 1}「${sc.steps[i].text}」がまだクリアできていません（${cleared}/${sc.steps.length}手順クリア）。シミュレーターでシナリオを最後まで進めてください。`);
  if (d.scenario.completed !== true) return bad('シナリオが完了になっていません。最後の手順まで進めてください。');
  return { valid: true, message: `シナリオの${sc.steps.length}手順をすべてクリアしました。`, cleared, total: sc.steps.length, misses: r.misses };
}

/** この端末の記録で判定する */
export function validateTxLocal(store: StorageLike | null, scenarioId: string): TxSubmission {
  const rec = readTxRecord(store, scenarioId);
  if (!rec) return bad('この端末（このブラウザ）には、このシナリオの記録がありません。シミュレーターでシナリオを進めてください。');
  const r = validateTxSave(scenarioId, rec.state);
  if (r.valid) return r;
  if (rec.status === 'done') {
    // 完了の印はあるのに state が読めないとき（古い記録など）
    const sc = scenarioById(scenarioId)!;
    return { valid: true, message: `シナリオの${sc.steps.length}手順をすべてクリアしました。`, cleared: sc.steps.length, total: sc.steps.length };
  }
  return r;
}
