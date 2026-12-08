// パリティチェック：課題の達成を、共通ルール §4 の記録（joholife:parity-check:v1:progress）にも残す（UI非依存）。
// パリティにはシナリオがないので、課題（ステージのまとまり）を「シナリオ」として扱う。
//   even-odd … 課題① 偶数・奇数パリティ（ステージ1・2）
//   two-dim  … 課題② 2次元パリティ（ステージ3）
// 操作の記録そのもの（問題の一覧）は、今までどおり joholife:parity-check:v1 にある（log.ts）。
// ここには「終わったか」だけを書く（state は持たない。続きは操作の記録から再開できるため）。
import type { StorageLike } from '../joholife-storage/keys.ts';
import { finishScenario, readProgress, touchScenario } from '../joholife-storage/progress.ts';
import type { Problem } from './log.ts';
import { progressOf } from './submission.ts';

export const PARITY_TOOL = 'parity-check';

export interface ParityScenario {
  id: string;
  /** 取り組むステージ（?scenario= で開いたとき、最初のステージまでスクロールする） */
  stages: number[];
  /** 提出する問題演習 */
  quizId: string;
}
export const PARITY_SCENARIOS: ParityScenario[] = [
  { id: 'even-odd', stages: [1, 2], quizId: 'parity-1' },
  { id: 'two-dim', stages: [3], quizId: 'parity-2' },
];
export const paritySceneById = (id: string | null | undefined): ParityScenario | undefined => PARITY_SCENARIOS.find((s) => s.id === id);

type Store = Pick<StorageLike, 'getItem' | 'setItem'> | null;

/**
 * 操作の記録から、課題の「終わった・取り組み中」を §4 の記録に書く。書き直した数を返す。
 * 終わった課題は、記録を消しても done のまま（共通ルール：どちらかで終わっていれば終わった）。
 */
export function syncParityProgress(store: Store, problems: readonly Problem[], now = new Date()): number {
  if (!store) return 0;
  const pr = progressOf(problems);
  const done: Record<string, boolean> = { 'even-odd': pr.task1Done, 'two-dim': pr.task2Done };
  const rec = readProgress(store as StorageLike, PARITY_TOOL);
  let n = 0;
  for (const s of PARITY_SCENARIOS) {
    const old = rec[s.id];
    if (done[s.id]) {
      if (old?.status !== 'done' && finishScenario(store as StorageLike, PARITY_TOOL, s.id, undefined, now)) n++;
    } else if (!old && problems.some((p) => s.stages.includes(p.stage))) {
      if (touchScenario(store as StorageLike, PARITY_TOOL, s.id, undefined, now)) n++;
    }
  }
  return n;
}
