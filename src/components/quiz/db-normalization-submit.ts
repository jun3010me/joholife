// 問題演習「データベース正規化課題①〜③」の提出ページ。
// ファイルはテーブルの形で、この端末の記録はシナリオを最後まで終えたかで判定する。
import { mountFileQuiz, type FileQuizResult } from './file-quiz.ts';
import { dbNormalizationTaskById } from './db-normalization-tasks.ts';
import { readDbRecord } from '../../utils/database-simulator/progress.ts';
import { judgeNormalization } from '../../utils/database-simulator/normalization-judge.ts';

/** この端末の記録（シミュレータが自動で残す進み具合）で判定する */
function judgeLocalRecord(scenario: string): FileQuizResult {
  const rec = readDbRecord(scenario);
  if (!rec) return { valid: false, message: 'この端末（このブラウザ）には、このシナリオの記録がありません。シミュレータでシナリオを進めてください。' };
  if (rec.status === 'done') return { valid: true, message: 'シミュレータのシナリオを最後まで終えています。正規化が完了しました！' };
  const state = rec.state as { scenario?: { steps?: unknown } } | undefined;
  const steps = Array.isArray(state?.scenario?.steps) ? (state.scenario.steps as ({ text: string; done?: boolean } | null)[]) : [];
  const i = steps.findIndex((s) => !s?.done);
  const done = steps.filter((s) => s?.done).length;
  return { valid: false, message: i >= 0
    ? `手順${i + 1}「${steps[i]?.text ?? ''}」がまだクリアできていません（${done}/${steps.length}手順クリア）。シミュレータでシナリオを最後まで進めてください。`
    : 'シナリオがまだ完了になっていません。シミュレータでシナリオを最後まで進めてください。' };
}

export function mountDbNormalizationSubmit(): void {
  const root = document.getElementById('file-quiz-app');
  const task = dbNormalizationTaskById(root?.dataset.task ?? '');
  if (!root || !task) return;
  mountFileQuiz(root, task, {
    simulatorName: 'データベース正規化シミュレータ',
    judgeFile: (data) => judgeNormalization(task.scenario, data),
    judgeErrorMessage: 'データベース正規化の判定中にエラーが発生しました。JSONファイルの形式を確認してください。',
    local: {
      status: () => readDbRecord(task.scenario)?.status ?? 'none',
      judge: () => judgeLocalRecord(task.scenario),
    },
  });
}
