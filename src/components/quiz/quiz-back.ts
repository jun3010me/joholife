// 共通ルール §2「?scenario=シナリオID&from=quiz で開いたら、シナリオが終わったときに『問題演習にもどる』ボタンを出す」
// 見た目は src/styles/kiroku-transfer.css の .kk-back
import { quizIdOf } from './unit-map.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** 問題演習（提出ページ）へのリンク。つながっている問題演習がなければ一覧へ */
export const quizBackHref = (tool: string, scenario: string): string => {
  const id = quizIdOf(tool, scenario);
  return id ? `/quiz/${id}` : '/quiz';
};

/** 「問題演習にもどる」ボタンのHTML。問題演習から開いていなければ空文字 */
export function quizBackHtml(fromQuiz: boolean, tool: string, scenario: string | null | undefined, label = '📝 問題演習にもどって提出する'): string {
  if (!fromQuiz || !scenario) return '';
  return `<a class="kk-back" href="${esc(quizBackHref(tool, scenario))}">${esc(label)}</a>`;
}
