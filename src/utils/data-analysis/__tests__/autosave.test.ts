import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Autosave, type StorageLike } from '../autosave.ts';
import { AnalysisSession } from '../session.ts';

const memory = (): StorageLike & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};

test('シナリオごとにしまい、最後に取り組んだシナリオを覚える', () => {
  const a = new Autosave(memory());
  const w = new AnalysisSession(undefined, 'data-types');
  assert.equal(a.save('data-types', w.toJSON(), 'かきかけ'), true);
  const w2 = new AnalysisSession(undefined, 'box-basics');
  a.save('box-basics', w2.toJSON(), '');
  assert.equal(a.lastKey(), 'box-basics');
  const e = a.load('data-types')!;
  assert.equal(e.draft, 'かきかけ');
  // しまった中身は、保存JSONとして読み込める
  const r = new AnalysisSession();
  r.load(e.session);
  assert.equal(r.scenario?.id, 'data-types');
});

test('消すと読めなくなる・壊れたデータは null', () => {
  const st = memory(), a = new Autosave(st);
  a.save('x', new AnalysisSession().toJSON(), '');
  a.remove('x');
  assert.equal(a.load('x'), null);
  st.setItem('joholife:data-analysis:v1:state:y', '{こわれた');
  assert.equal(a.load('y'), null);
});

test('ストレージが使えないときは何もしない', () => {
  const a = new Autosave(null);
  assert.equal(a.available, false);
  assert.equal(a.save('x', {}, ''), false);
  assert.equal(a.load('x'), null);
  assert.equal(a.lastKey(), null);
  const full = new Autosave({ getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} });
  assert.equal(full.save('x', {}, ''), false);
});
