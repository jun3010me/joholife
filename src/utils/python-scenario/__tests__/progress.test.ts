import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEGACY_PY_KEY, LEGACY_PY_UNITS_KEY, PY_PROGRESS_KEY, PY_TOOL, readUnitStates, upgradeOldPython, writeUnitState } from '../progress.ts';
import { UNIT_BY_ID } from '../scenarios.ts';
import { readProgress } from '../../joholife-storage/progress.ts';
import type { StorageLike } from '../../joholife-storage/keys.ts';
import { SCENARIO_OF } from '../../../components/quiz/unit-map.ts';
import { PYTHON_LESSON_TASKS } from '../tasks.ts';

class MemStore implements StorageLike {
  m = new Map<string, string>();
  constructor(init: Record<string, string> = {}) { for (const [k, v] of Object.entries(init)) this.m.set(k, v); }
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const ALL_PRINT = UNIT_BY_ID.print.steps.map((s) => s.id);

test('単元ごとに §4 の記録にしまい、全手順クリアで done', () => {
  const st = new MemStore();
  writeUnitState(st, 'print', { done: [ALL_PRINT[0]], typed: { [ALL_PRINT[0]]: 'print(1)' }, at: ALL_PRINT[1] }, new Date('2026-12-01T00:00:00Z'));
  let p = readProgress(st, PY_TOOL);
  assert.equal(p.print.status, 'doing');
  assert.deepEqual(readUnitStates(st).print.done, [ALL_PRINT[0]]);
  writeUnitState(st, 'print', { done: ALL_PRINT, typed: {} }, new Date('2026-12-02T00:00:00Z'));
  p = readProgress(st, PY_TOOL);
  assert.equal(p.print.status, 'done');
  assert.equal(p.print.finishedAt, '2026-12-02T00:00:00.000Z');
  assert.equal(writeUnitState(st, 'no-such-unit', { done: [], typed: {} }), false);
});

test('古い場所（pythonScenarioProgress:v1・…:units）の記録を写す。新しい記録がある単元は触らない', () => {
  const st = new MemStore({
    [LEGACY_PY_KEY]: JSON.stringify({ print: { done: ALL_PRINT, typed: { [ALL_PRINT[0]]: 'old' }, at: ALL_PRINT[0] }, variables: { done: [], typed: { x: ' ' } } }),
    [LEGACY_PY_UNITS_KEY]: JSON.stringify({ input: { done: ['zzz'], typed: {} } }),
  });
  assert.equal(upgradeOldPython(st), 2, 'print と input（variables は何もしていない）');
  const p = readProgress(st, PY_TOOL);
  assert.equal(p.print.status, 'done');
  assert.equal(p.input.status, 'doing');
  assert.equal(p.variables, undefined);
  assert.ok(st.m.has(LEGACY_PY_KEY), '古い場所は消さない');
  assert.equal(upgradeOldPython(st), 0);
  // 新しい記録で進めた単元は、古い記録で戻らない
  writeUnitState(st, 'input', { done: [], typed: { a: 'b' } });
  assert.equal(upgradeOldPython(st), 0);
  assert.deepEqual(readUnitStates(st).input.done, []);
});

test('壊れた記録・使えないストレージ', () => {
  assert.equal(upgradeOldPython(null), 0);
  const st = new MemStore({ [LEGACY_PY_KEY]: '{こわれた', [PY_PROGRESS_KEY]: '{"print":{"status":"doing","state":"へん"}}' });
  assert.equal(upgradeOldPython(st), 0);
  assert.deepEqual(readUnitStates(st).print, { done: [], typed: {} });
});

test('単元の地図：Pythonレッスンの問題演習は、同じ番号の単元につながっている', () => {
  for (const t of PYTHON_LESSON_TASKS) assert.deepEqual(SCENARIO_OF[t.id], { tool: PY_TOOL, scenario: t.unit.id });
});
