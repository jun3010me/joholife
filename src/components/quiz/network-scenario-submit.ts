// 問題演習「ネットワークシナリオ課題①〜⑦」の提出ページ。この端末の記録か、保存したJSONファイルで判定する。
import { mountFileQuiz } from './file-quiz.ts';
import { networkScenarioTaskById } from './network-scenario-tasks.ts';
import { readNetRecord } from '../../utils/network-simulator/progress.ts';
import { judgeNetFile, judgeNetRecord } from '../../utils/network-simulator/submission.ts';

export function mountNetworkScenarioSubmit(): void {
  const root = document.getElementById('file-quiz-app');
  const task = networkScenarioTaskById(root?.dataset.task ?? '');
  if (!root || !task) return;
  mountFileQuiz(root, task, {
    simulatorName: 'ネットワーク構築シミュレータ',
    judgeFile: (data) => judgeNetFile(task, data),
    judgeErrorMessage: '判定中にエラーが発生しました。JSONファイルの形式を確認してください。',
    explainAfterPass: true,
    local: {
      status: () => readNetRecord(task.scenario)?.status ?? 'none',
      judge: () => judgeNetRecord(task, readNetRecord(task.scenario)),
    },
  });
}
