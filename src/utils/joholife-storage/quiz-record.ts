// 語句スライドの確認問題（words-〜-check）に合格した記録（UI非依存）
//
// 共通ルール §4 の形で、joholife:quiz:v1:progress に「問題演習のID → 記録」で残す。
// 問題演習の一覧の ✅ と、修了証の再発行に使う。学習記録の書き出し・読み込みにも自動で入る。
import type { StorageLike } from './keys.ts';
import { finishScenario, readProgress } from './progress.ts';

export const QUIZ_TOOL = 'quiz';

/** 合格を記録する問題演習か（今は語句スライドの確認問題だけ） */
export const isRecordedQuiz = (quizId: string): boolean => /^words-[a-z0-9-]+-check$/.test(quizId);

export interface QuizPass {
  /** 合格したときの名前。再発行でも変えられない（ほかの人の名前で出せないように） */
  userName: string;
  /** 合格した日時（ISO） */
  passedAt: string;
  /** 合格した回の所要時間（秒） */
  spentSec: number;
  /** 何回目の挑戦で合格したか・この端末での合計時間 */
  attempts: number;
  totalMs: number;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function isQuizPass(v: unknown): v is QuizPass {
  const p = v as QuizPass | null;
  return typeof p === 'object' && p !== null && typeof p.userName === 'string' && p.userName.trim() !== ''
    && typeof p.passedAt === 'string' && !Number.isNaN(Date.parse(p.passedAt))
    && isNum(p.spentSec) && isNum(p.attempts) && isNum(p.totalMs);
}

/** 合格の記録。なければ（または壊れていれば）null */
export function readQuizPass(store: StorageLike | null, quizId: string): QuizPass | null {
  const r = readProgress(store, QUIZ_TOOL)[quizId];
  return r?.status === 'done' && isQuizPass(r.state) ? r.state : null;
}

/** 全問正解したときに呼ぶ。もう一度合格したら、新しいほうに書きかえる */
export function saveQuizPass(store: StorageLike | null, quizId: string, pass: QuizPass): boolean {
  if (!isRecordedQuiz(quizId) || !isQuizPass(pass)) return false;
  return finishScenario(store, QUIZ_TOOL, quizId, pass, new Date(pass.passedAt));
}
