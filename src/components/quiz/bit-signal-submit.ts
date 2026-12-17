// 問題演習「豆電球の合図①〜④」の提出ページ。この端末の記録か、保存したJSONファイルで判定する。
import { mountFileQuiz } from './file-quiz.ts';
import { bitSignalTaskById } from './bit-signal-tasks.ts';
import { readBitRecord, validateBitLocal, validateBitSave } from '../../utils/bit-signal/record.ts';

const store = (): Storage | null => {
  try { return window.localStorage; } catch { return null; }
};

export function mountBitSignalSubmit(): void {
  const root = document.getElementById('file-quiz-app');
  const task = bitSignalTaskById(root?.dataset.task ?? '');
  if (!root || !task) return;
  mountFileQuiz(root, task, {
    simulatorName: '豆電球の合図シミュレータ',
    judgeFile: (data) => validateBitSave(task.scenario, data),
    judgeErrorMessage: '判定中にエラーが発生しました。JSONファイルの形式を確認してください。',
    explainAfterPass: true,
    local: {
      status: () => readBitRecord(store(), task.scenario)?.status ?? 'none',
      judge: () => validateBitLocal(store(), task.scenario),
    },
  });
}
