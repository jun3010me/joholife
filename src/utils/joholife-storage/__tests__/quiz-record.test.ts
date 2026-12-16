import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StorageLike } from '../keys.ts';
import { isRecordedQuiz, readQuizPass, saveQuizPass, type QuizPass } from '../quiz-record.ts';
import { SCENARIO_OF, UNIT_MAP, orderOf } from '../../../components/quiz/unit-map.ts';
import { WORD_DECKS } from '../../../components/quiz/word-slides-data.ts';

function memory(): StorageLike {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}
const pass: QuizPass = { userName: '山田 太郎', passedAt: '2026-12-16T08:00:00.000Z', spentSec: 90, attempts: 2, totalMs: 200000 };

test('確認問題の合格：記録して読み出せる。もう一度合格したら新しいほうになる', () => {
  const s = memory();
  assert.equal(readQuizPass(s, 'words-nw-1-check'), null);
  assert.ok(saveQuizPass(s, 'words-nw-1-check', pass));
  assert.deepEqual(readQuizPass(s, 'words-nw-1-check'), pass);
  const again = { ...pass, passedAt: '2026-12-17T08:00:00.000Z', spentSec: 60, attempts: 3 };
  saveQuizPass(s, 'words-nw-1-check', again);
  assert.deepEqual(readQuizPass(s, 'words-nw-1-check'), again);
  assert.equal(readQuizPass(s, 'words-nw-2-check'), null);
});

test('確認問題の合格：対象外の問題演習・名前のない記録・壊れた記録は使わない', () => {
  const s = memory();
  assert.equal(isRecordedQuiz('copyright'), false);
  assert.equal(isRecordedQuiz('words-nw-1'), false);
  assert.equal(saveQuizPass(s, 'copyright', pass), false);
  assert.equal(saveQuizPass(s, 'words-nw-1-check', { ...pass, userName: ' ' }), false);
  s.setItem('joholife:quiz:v1:progress', '{"words-nw-1-check":{"status":"done","state":{"userName":"a"}}}');
  assert.equal(readQuizPass(s, 'words-nw-1-check'), null);
  assert.equal(readQuizPass(null, 'words-nw-1-check'), null);
});

test('語句スライド：一覧にあるものは、どれも確認問題の合格とつながっている', () => {
  const listed = new Set(UNIT_MAP.flatMap(orderOf));
  for (const d of WORD_DECKS) {
    assert.ok(listed.has(d.id), d.id);
    assert.ok(isRecordedQuiz(d.checkId), d.checkId);
    assert.deepEqual(SCENARIO_OF[d.id], { tool: 'quiz', scenario: d.checkId });
  }
});
