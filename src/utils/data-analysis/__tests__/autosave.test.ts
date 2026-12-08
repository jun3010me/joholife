import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Autosave, DA_FREE_KEY, DA_PROGRESS_KEY, FREE_KEYS, upgradeOldAutosave, type StorageLike } from '../autosave.ts';
import { AnalysisSession } from '../session.ts';
import { SCENARIO_LIST } from '../scenarios.ts';
import { validateSubmission } from '../submission.ts';
import { readProgress } from '../../joholife-storage/progress.ts';
import { SCENARIO_OF } from '../../../components/quiz/unit-map.ts';

const memory = (init: Record<string, string> = {}): StorageLike & { m: Map<string, string>; length: number; key(i: number): string | null } => {
  const m = new Map<string, string>(Object.entries(init));
  return {
    m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); },
    get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null,
  };
};
const T1 = new Date('2026-12-01T10:00:00Z');
const T2 = new Date('2026-12-02T10:00:00Z');

test('シナリオごとに §4 の記録（…:progress）にしまう', () => {
  const st = memory(), a = new Autosave(st);
  const w = new AnalysisSession(undefined, 'data-types');
  assert.equal(a.save('data-types', w.toJSON(), 'かきかけ', T1), true);
  const w2 = new AnalysisSession(undefined, 'box-basics');
  a.save('box-basics', w2.toJSON(), '', T2);
  const p = readProgress(st as never, 'data-analysis');
  assert.equal(p['data-types'].status, 'doing');
  assert.equal(p['data-types'].updatedAt, T1.toISOString());
  assert.ok(p['box-basics']);
  const e = new Autosave(st).load('data-types')!;
  assert.equal(e.draft, 'かきかけ');
  // しまった中身は、保存JSONとして読み込める
  const r = new AnalysisSession();
  r.load(e.session);
  assert.equal(r.scenario?.id, 'data-types');
  // 古い場所には書かない
  assert.equal([...st.m.keys()].some((k) => k.includes(':state:')), false);
});

test('中身が変わっていなければ、しまい直さない（開いただけで新しい記録にならない）', () => {
  const st = memory(), a = new Autosave(st);
  const w = new AnalysisSession(undefined, 'data-types');
  a.save('data-types', w.toJSON(), '', T1);
  a.save('data-types', w.toJSON(), '', T2);
  assert.equal(readProgress(st as never, 'data-analysis')['data-types'].updatedAt, T1.toISOString());
  // 読み込んだばかりのものも、しまい直さない
  const b = new Autosave(st);
  const e = b.load('data-types')!;
  b.save('data-types', e.session, e.draft, T2);
  assert.equal(readProgress(st as never, 'data-analysis')['data-types'].updatedAt, T1.toISOString());
  b.save('data-types', e.session, 'かえた', T2);
  assert.equal(readProgress(st as never, 'data-analysis')['data-types'].updatedAt, T2.toISOString());
});

test('完了したシナリオは done になり、そのまま提出の判定に回せる形', () => {
  const st = memory(), a = new Autosave(st);
  const w = new AnalysisSession(undefined, 'data-types');
  const json = w.toJSON() as { scenario: Record<string, unknown> };
  json.scenario.completed = true;
  a.save('data-types', json, '', T1);
  const p = readProgress(st as never, 'data-analysis');
  assert.equal(p['data-types'].status, 'done');
  assert.equal(p['data-types'].finishedAt, T1.toISOString());
  // 判定は、ふつうの保存ファイルと同じに働く（この保存は操作ログがないので不合格）
  assert.equal(validateSubmission(a.load('data-types')!.session, 'data-types').valid, false);
});

test('自由に分析するときは …:free にしまい、最後に使ったほうを覚える', () => {
  const st = memory(), a = new Autosave(st);
  assert.equal(a.lastFreeKey(), null);
  const w = new AnalysisSession();
  w.start('free', 'correlation');
  a.save(FREE_KEYS.correlation, w.toJSON(), '', T1);
  assert.equal(a.lastFreeKey(), FREE_KEYS.correlation);
  assert.ok(JSON.parse(st.m.get(DA_FREE_KEY)!).correlation);
  assert.equal(st.m.has(DA_PROGRESS_KEY), false);
  assert.ok(a.load(FREE_KEYS.correlation));
  assert.equal(a.load(FREE_KEYS.describe), null);
});

test('最初からやり直すと中身は消えるが、終わった印は残る。壊れたデータは null', () => {
  const st = memory(), a = new Autosave(st);
  const json = new AnalysisSession(undefined, 'data-types').toJSON() as { scenario: Record<string, unknown> };
  json.scenario.completed = true;
  a.save('data-types', json, '', T1);
  a.remove('data-types');
  assert.equal(a.load('data-types'), null);
  assert.equal(readProgress(st as never, 'data-analysis')['data-types'].status, 'done');
  a.save(FREE_KEYS.describe, new AnalysisSession().toJSON(), '', T1);
  a.remove(FREE_KEYS.describe);
  assert.equal(a.load(FREE_KEYS.describe), null);
  st.setItem(DA_FREE_KEY, '{こわれた');
  assert.equal(a.load(FREE_KEYS.describe), null);
});

test('ストレージが使えないときは何もしない', () => {
  const a = new Autosave(null);
  assert.equal(a.available, false);
  assert.equal(a.save('x', {}, ''), false);
  assert.equal(a.load('x'), null);
  assert.equal(a.lastFreeKey(), null);
  const full = new Autosave({ getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} });
  assert.equal(full.save('x', { scenario: null }, ''), false);
});

test('古い場所（…:state:〜）の記録は、新しい場所へ写す（古い場所は残す。新しい記録があれば触らない）', () => {
  const done = new AnalysisSession(undefined, 'box-basics').toJSON() as { scenario: Record<string, unknown> };
  done.scenario.completed = true;
  done.scenario.finishedAt = '2026-11-30T00:00:00.000Z';
  const doing = new AnalysisSession(undefined, 'data-types').toJSON();
  const free = new AnalysisSession(); free.start('free', 'describe');
  const st = memory({
    'joholife:data-analysis:v1:state:box-basics': JSON.stringify({ session: done, draft: '', savedAt: '2026-11-30T01:00:00.000Z' }),
    'joholife:data-analysis:v1:state:data-types': JSON.stringify({ session: doing, draft: 'メモ', savedAt: '2026-11-29T01:00:00.000Z' }),
    'joholife:data-analysis:v1:state:__free_describe__': JSON.stringify({ session: free.toJSON(), draft: '', savedAt: '2026-11-28T01:00:00.000Z' }),
    'joholife:data-analysis:v1:last': '__free_describe__',
  });
  // 古い場所からでも読める
  assert.equal(new Autosave(st).load('data-types')?.draft, 'メモ');
  assert.equal(upgradeOldAutosave(st), 3);
  const p = readProgress(st as never, 'data-analysis');
  assert.equal(p['box-basics'].status, 'done');
  assert.equal(p['box-basics'].finishedAt, '2026-11-30T00:00:00.000Z');
  assert.equal(p['data-types'].status, 'doing');
  assert.equal((p['data-types'].state as { draft: string }).draft, 'メモ');
  assert.equal(new Autosave(st).lastFreeKey(), FREE_KEYS.describe);
  assert.ok(st.m.has('joholife:data-analysis:v1:state:box-basics'), '古い場所は消さない');
  // 2回目は何もしない
  assert.equal(upgradeOldAutosave(st), 0);
  // 新しい記録があるシナリオは上書きしない
  new Autosave(st).remove('data-types');
  assert.equal(upgradeOldAutosave(st), 0);
  assert.equal(new Autosave(st).load('data-types'), null);
});

test('単元の地図：データ分析の問題演習につないだシナリオは、どれもある', () => {
  for (const [quizId, s] of Object.entries(SCENARIO_OF)) {
    if (s.tool === 'data-analysis') assert.ok(SCENARIO_LIST.some((x) => x.id === s.scenario), `${quizId} → ${s.scenario}`);
  }
});
