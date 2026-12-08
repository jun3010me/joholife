// DB正規化シミュレータのシナリオの記録（共通ルール §4）
// 保存名：joholife:database-simulator:v1:progress
// state は、シミュレータの「💾 保存」で出すJSONと同じ形（tables・relations・scenario など）。
// 書くのはシミュレータ（public/database-simulator/scripts/scenario/scenario-mode.js が window.JoholifeProgress を使う）、
// 読むのは問題演習の提出ページ（「この端末の記録で判定」）。
import { finishScenario, readProgress, touchScenario, type ScenarioRecord } from '../joholife-storage/progress.ts';

export const DB_TOOL_ID = 'database-simulator';

const store = (): Storage | null => {
  try { return window.localStorage; } catch { return null; }
};

/** シナリオ1つぶんの記録（なければ null） */
export function readDbRecord(scenarioId: string): ScenarioRecord | null {
  return readProgress(store(), DB_TOOL_ID)[scenarioId] ?? null;
}

/** シミュレータ（素のJS）から使えるようにする */
export function exposeDbProgress(): void {
  (window as unknown as { JoholifeProgress: unknown }).JoholifeProgress = {
    read: () => readProgress(store(), DB_TOOL_ID),
    touch: (id: string, state: unknown) => touchScenario(store(), DB_TOOL_ID, id, state),
    finish: (id: string, state: unknown) => finishScenario(store(), DB_TOOL_ID, id, state),
  };
}
