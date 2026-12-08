import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve } from './playthroughs.ts';
import { newLab } from './helpers.ts';
import { validateSubmission } from '../submission.ts';
import { validateFreeSubmission } from '../submission-free.ts';
import { buildThreePersonTemplate } from '../templates.ts';
import { KeyLab } from '../engine/world.ts';
import { KX_FREE_KEY, KX_TOOL, readLocalFree, readLocalScenario } from '../local-record.ts';
import { finishScenario, readProgress, touchScenario } from '../../joholife-storage/progress.ts';
import type { StorageLike } from '../../joholife-storage/keys.ts';
import { SCENARIO_OF } from '../../../components/quiz/unit-map.ts';
import { SCENARIOS } from '../scenarios/index.ts';

class MemStore implements StorageLike {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

test('端末の記録：終えたシナリオを §4 の形でしまい、そのまま提出の判定に通る', () => {
  const st = new MemStore();
  const w = solve('dh');
  finishScenario(st, KX_TOOL, 'dh', w.toJSON());
  assert.equal(readProgress(st, KX_TOOL).dh.status, 'done');
  const rec = readLocalScenario(st, 'dh');
  assert.ok(rec);
  assert.equal(rec.completed, true);
  const r = validateSubmission(JSON.parse(JSON.stringify(rec.data)), 'dh');
  assert.equal(r.valid, true, r.message);
});

test('端末の記録：途中の状態から続きを読み込める（ほかのシナリオの記録とは混ざらない）', () => {
  const st = new MemStore();
  const w = newLab();
  w.startScenario('passkey');
  w.runMachine('phone-001', 'keygen', []);
  touchScenario(st, KX_TOOL, 'passkey', w.toJSON());
  assert.equal(readLocalScenario(st, 'dh'), null);
  const rec = readLocalScenario(st, 'passkey');
  assert.ok(rec);
  assert.equal(rec.completed, false);
  const again = newLab();
  again.load(rec.data);
  assert.equal(again.scenario?.id, 'passkey');
  assert.deepEqual(again.scenario?.steps.map((s) => s.done), w.scenario?.steps.map((s) => s.done));
});

test('端末の記録：自由モードの状態は …:free にしまい、自由モードの課題の判定にも使える', () => {
  const st = new MemStore();
  assert.equal(readLocalFree(st), null);
  const w = new KeyLab();
  w.load(buildThreePersonTemplate());
  st.setItem(KX_FREE_KEY, JSON.stringify({ savedAt: '2026-12-08T00:00:00.000Z', state: w.toJSON() }));
  const f = readLocalFree(st);
  assert.ok(f);
  assert.equal(f.savedAt, '2026-12-08T00:00:00.000Z');
  // テンプレートを開いただけなので、まだ不合格（判定には回せる）
  assert.equal(validateFreeSubmission(f.data, 'key-exchange-three').valid, false);
  st.setItem(KX_FREE_KEY, '{こわれた');
  assert.equal(readLocalFree(st), null);
});

test('単元の地図：鍵交換の問題演習につないだシナリオは、どれもシミュレータにある', () => {
  for (const [quizId, s] of Object.entries(SCENARIO_OF)) {
    if (s.tool === KX_TOOL) assert.ok(SCENARIOS[s.scenario], `${quizId} → ${s.scenario}`);
  }
});
