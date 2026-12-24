// 問題演習「情報の仕分け①〜⑦」の提出ページ。この端末の記録か、保存したJSONファイルで判定する。
import { mountFileQuiz } from './file-quiz.ts';
import { infoSortTaskById } from './info-sort-tasks.ts';
import { readSortRecord, validateSortLocal, validateSortSave } from '../../utils/info-sort/record.ts';

const store = (): Storage | null => {
  try { return window.localStorage; } catch { return null; }
};

export function mountInfoSortSubmit(): void {
  const root = document.getElementById('file-quiz-app');
  const task = infoSortTaskById(root?.dataset.task ?? '');
  if (!root || !task) return;
  mountFileQuiz(root, task, {
    simulatorName: '情報の仕分けシミュレータ',
    judgeFile: (data) => validateSortSave(task.scenario, data),
    judgeErrorMessage: '判定中にエラーが発生しました。JSONファイルの形式を確認してください。',
    explainAfterPass: true,
    local: {
      status: () => readSortRecord(store(), task.scenario)?.status ?? 'none',
      judge: () => validateSortLocal(store(), task.scenario),
    },
  });
}
