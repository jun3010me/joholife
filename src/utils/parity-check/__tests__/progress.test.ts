import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, type Bit, type Mode, type Noise } from '../parity.ts';
import type { Problem12 } from '../log.ts';
import { PARITY_SCENARIOS, PARITY_TOOL, syncParityProgress } from '../progress.ts';
import { readProgress } from '../../joholife-storage/progress.ts';
import type { StorageLike } from '../../joholife-storage/keys.ts';
import { SCENARIO_OF } from '../../../components/quiz/unit-map.ts';
import { countOnes, applyFlips, judge } from '../parity.ts';

class MemStore implements StorageLike {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const DATA: Bit[] = [1, 0, 1, 1, 0, 1, 0];
const FLIPS: Record<Noise, number[]> = { none: [], one: [2], two: [1, 5], zero: [] };
function make12(mode: Mode, noise: Noise): Problem12 {
  const sent = encode(DATA, mode);
  const flipped = noise === 'zero' ? sent.flatMap((b, i) => (b ? [i] : [])) : FLIPS[noise];
  const received = applyFlips(sent, flipped).received;
  return {
    stage: mode === 'even' ? 1 : 2, mode, noise, sent, flipped, hintUsed: false, answerShown: false, cleared: true,
    steps: [{ step: 'count', value: countOnes(received), ok: true }, { step: 'judge', pick: judge(received, mode), ok: true }],
  };
}
const all6 = () => (['even', 'odd'] as Mode[]).flatMap((m) => (['one', 'two', 'zero'] as Noise[]).map((n) => make12(m, n)));

test('パリティ：取り組み始めたら doing、課題の条件を満たしたら done（ステージ3は手つかず）', () => {
  const st = new MemStore();
  assert.equal(syncParityProgress(st, []), 0);
  assert.deepEqual(readProgress(st, PARITY_TOOL), {});
  syncParityProgress(st, [make12('even', 'one')]);
  assert.equal(readProgress(st, PARITY_TOOL)['even-odd'].status, 'doing');
  syncParityProgress(st, all6(), new Date('2026-12-08T00:00:00Z'));
  const p = readProgress(st, PARITY_TOOL);
  assert.equal(p['even-odd'].status, 'done');
  assert.equal(p['even-odd'].finishedAt, '2026-12-08T00:00:00.000Z');
  assert.equal(p['two-dim'], undefined);
  // 2回目は書き直さない。記録を消しても done のまま
  assert.equal(syncParityProgress(st, all6()), 0);
  syncParityProgress(st, []);
  assert.equal(readProgress(st, PARITY_TOOL)['even-odd'].status, 'done');
});

test('単元の地図：パリティの問題演習は、同じ課題につながっている', () => {
  for (const s of PARITY_SCENARIOS) assert.deepEqual(SCENARIO_OF[s.quizId], { tool: PARITY_TOOL, scenario: s.id });
});
