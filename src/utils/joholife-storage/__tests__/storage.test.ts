import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMMON, joholifeKey, listJoholifeKeys, parseKey, type StorageLike } from '../keys.ts';
import { LEGACY_KEYS, mirrorLegacyKeys } from '../legacy.ts';
import { finishScenario, mergeProgress, progressKey, readProgress, touchScenario, type ProgressRecord } from '../progress.ts';
import { applyImport, buildExport, exportFileName, parseKirokuFile, planImport } from '../transfer.ts';

/** localStorage の代わり */
class MemStore implements StorageLike {
  m = new Map<string, string>();
  constructor(init: Record<string, string> = {}) { for (const [k, v] of Object.entries(init)) this.m.set(k, v); }
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

const T1 = new Date('2026-12-01T10:00:00Z');
const T2 = new Date('2026-12-02T10:00:00Z');
const T3 = new Date('2026-12-03T10:00:00Z');

/** 端末Aで書き出したファイルを、端末Bで読み込む */
function carry(from: MemStore, to: MemStore) {
  const parsed = parseKirokuFile(JSON.stringify(buildExport(from, T3)));
  assert.ok(parsed.ok);
  const plan = planImport(to, parsed.file);
  assert.deepEqual(applyImport(to, plan), []);
  return plan;
}

test('保存名の形', () => {
  assert.equal(joholifeKey('key-exchange', 1, 'progress'), 'joholife:key-exchange:v1:progress');
  assert.equal(joholifeKey('parity-check', 1), 'joholife:parity-check:v1');
  assert.deepEqual(parseKey('joholife:data-analysis:v1:state:correlation'), { toolId: 'data-analysis', version: 1, part: 'state:correlation' });
  assert.equal(parseKey('quizStudentName'), null);
  assert.throws(() => joholifeKey('KeyExchange', 1));
  assert.throws(() => joholifeKey('key-exchange', 0));
});

test('古い名前は新しい名前へ写し、古い名前も残す', () => {
  const s = new MemStore({ quizStudentName: '山田', 'pythonScenarioProgress:v1': '{"print":{"done":["p1"],"typed":{}}}', other: 'x' });
  assert.equal(mirrorLegacyKeys(s), 2);
  assert.equal(s.getItem(COMMON.studentName), '山田');
  assert.equal(s.getItem('quizStudentName'), '山田');
  assert.equal(s.getItem('joholife:python-scenario:v1:units'), '{"print":{"done":["p1"],"typed":{}}}');
  assert.equal(mirrorLegacyKeys(s), 0, '2回目は何もしない');
  // 古い名前で書きかえられたら（まだ古い名前で書くページがある）、次に開いたときに写しなおす
  s.setItem('quizStudentName', '山田太郎');
  mirrorLegacyKeys(s);
  assert.equal(s.getItem(COMMON.studentName), '山田太郎');
});

test('新しい名前は重ならない', () => {
  assert.equal(new Set(LEGACY_KEYS.map((l) => l.key)).size, LEGACY_KEYS.length);
  for (const l of LEGACY_KEYS) assert.ok(parseKey(l.key), l.key);
});

test('シナリオの記録：始めて、終える', () => {
  const s = new MemStore();
  touchScenario(s, 'key-exchange', 'dh', { step: 2 }, T1);
  assert.deepEqual(readProgress(s, 'key-exchange').dh, { status: 'doing', startedAt: T1.toISOString(), updatedAt: T1.toISOString(), state: { step: 2 } });
  finishScenario(s, 'key-exchange', 'dh', undefined, T2);
  touchScenario(s, 'key-exchange', 'dh', { step: 0 }, T3); // 終わったあとにもう一度開いても、終わった印は消えない
  const r = readProgress(s, 'key-exchange').dh;
  assert.equal(r.status, 'done');
  assert.equal(r.finishedAt, T2.toISOString());
  assert.equal(r.startedAt, T1.toISOString());
  assert.deepEqual(r.state, { step: 0 });
});

test('壊れたシナリオの記録は空として読む', () => {
  const s = new MemStore({ [progressKey('x')]: '{こわれた' });
  assert.deepEqual(readProgress(s, 'x'), {});
  s.setItem(progressKey('x'), JSON.stringify({ a: { status: 'done' }, b: { status: 'へん' } }));
  assert.deepEqual(Object.keys(readProgress(s, 'x')), ['a']);
});

test('記録を合わせる：終わった印はどちらか、途中の状態は新しいほう、順番は関係ない', () => {
  const a: ProgressRecord = {
    dh: { status: 'done', startedAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T01:00:00Z', finishedAt: '2026-12-01T01:00:00Z', state: 'A' },
    sig: { status: 'doing', startedAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-05T00:00:00Z', state: 'A-new' },
  };
  const b: ProgressRecord = {
    dh: { status: 'doing', startedAt: '2026-11-30T00:00:00Z', updatedAt: '2026-12-04T00:00:00Z', state: 'B' },
    sig: { status: 'doing', startedAt: '2026-12-02T00:00:00Z', updatedAt: '2026-12-03T00:00:00Z', state: 'B-old' },
    cert: { status: 'done', finishedAt: '2026-12-02T00:00:00Z', future: 1 }, // 後ろのシナリオだけ、知らない項目つき
  };
  const ab = mergeProgress(a, b);
  assert.deepEqual(ab, mergeProgress(b, a), 'どちらから合わせても同じ');
  assert.equal(ab.dh.status, 'done');
  assert.equal(ab.dh.state, 'B');
  assert.equal(ab.dh.startedAt, '2026-11-30T00:00:00Z');
  assert.equal(ab.dh.finishedAt, '2026-12-01T01:00:00Z');
  assert.equal(ab.sig.state, 'A-new');
  assert.equal(ab.sig.finishedAt, undefined);
  assert.equal(ab.cert.future, 1, '知らない項目も持ち運ぶ');
});

test('書き出し：joholife: の記録だけ、端末識別コードは入れない', () => {
  const s = new MemStore({
    quizStudentName: '山田',
    joholife_device_id: 'dev-123',
    'joholife:parity-check:v1': '{"simulator":"parity-check","version":1,"savedAt":"2026-12-01T00:00:00Z","problems":[]}',
    'joholife:linux-terminal:v1:ch1': '{"version":1}',
    'joholife:data-analysis:v1:last': 'correlation',
    quizOpenCategories: '["database"]',
  });
  const f = buildExport(s, T3);
  assert.equal(f.app, 'joholife');
  assert.equal(f.format, 1);
  assert.deepEqual(Object.keys(f.items).sort(), [
    COMMON.studentName, 'joholife:data-analysis:v1:last', 'joholife:linux-terminal:v1:ch1', 'joholife:parity-check:v1',
  ]);
  assert.equal(f.items[COMMON.studentName], '山田');
  assert.deepEqual(f.items['joholife:linux-terminal:v1:ch1'], { version: 1 }, 'JSONはほどいて読みやすく');
  assert.equal(f.items['joholife:data-analysis:v1:last'], 'correlation');
  assert.match(exportFileName(new Date(2026, 0, 5)), /^joholife-kiroku-20260105\.json$/);
});

test('読み込み：おかしいファイルは、まるごと断る', () => {
  const bad = (text: string) => { const r = parseKirokuFile(text); assert.equal(r.ok, false); return r.ok ? '' : r.reason; };
  bad('{こわれた');
  bad('[]');
  bad(JSON.stringify({ simulator: 'parity-check', problems: [] }));
  assert.match(bad(JSON.stringify({ app: 'joholife', format: 2, items: {} })), /新しい形/);
  bad(JSON.stringify({ app: 'joholife', format: 1, items: { quizStudentName: 'x' } }));
  bad(JSON.stringify({ app: 'joholife', format: 1, items: { 'joholife:a:v1:x': 3 } }));
  bad(JSON.stringify({ app: 'joholife', format: 1, items: { 'joholife:a:v1:progress': { dh: { status: 'へん' } } } }));
  const ok = parseKirokuFile(JSON.stringify({ app: 'joholife', format: 1, items: { [COMMON.deviceId]: 'dev', 'joholife:a:v1:x': 'y' } }));
  assert.ok(ok.ok);
  assert.deepEqual(Object.keys(ok.file.items), ['joholife:a:v1:x'], '端末識別コードは持ち込まない');
});

test('ほかの端末へ引き継ぐ：上書きではなく合わせる', () => {
  const a = new MemStore({
    quizStudentName: '山田（A）',
    'pythonScenarioProgress:v1': JSON.stringify({ print: { done: ['p1', 'p2'], typed: { p1: 'a', p2: 'b' }, at: '2026-12-01T00:00:00Z' } }),
    [progressKey('key-exchange')]: JSON.stringify({ dh: { status: 'done', updatedAt: '2026-12-01T00:00:00Z', finishedAt: '2026-12-01T00:00:00Z' } }),
    'joholife:data-analysis:v1:state:correlation': JSON.stringify({ session: { a: 'A' }, draft: '', savedAt: '2026-12-05T00:00:00Z' }),
    'joholife:data-analysis:v1:state:data-types': JSON.stringify({ session: { a: 'A-old' }, draft: '', savedAt: '2026-12-01T00:00:00Z' }),
    'joholife:linux-terminal:v1:ch1': '{"version":1,"from":"A"}',
    'joholife:new-tool:v3:whatever': 'A',
  });
  const b = new MemStore({
    quizStudentName: '山田（B）',
    'pythonScenarioProgress:v1': JSON.stringify({ print: { done: ['p3'], typed: { p1: 'x', p3: 'c' }, at: '2026-12-02T00:00:00Z' } }),
    [progressKey('key-exchange')]: JSON.stringify({ dh: { status: 'doing', updatedAt: '2026-12-03T00:00:00Z' }, sig: { status: 'doing' } }),
    'joholife:data-analysis:v1:state:data-types': JSON.stringify({ session: { a: 'B-new' }, draft: 'x', savedAt: '2026-12-04T00:00:00Z' }),
    'joholife:linux-terminal:v1:ch1': '{"version":1,"from":"B"}',
  });
  const plan = carry(a, b);
  assert.equal(plan.summary.newlyDone, 1);

  // 名前は今の端末（B）を優先。古い名前も書きかえない
  assert.equal(b.getItem(COMMON.studentName), '山田（B）');
  assert.equal(b.getItem('quizStudentName'), '山田（B）');
  // シナリオの記録：A で終わった dh は終わった。B だけの sig も残る
  const p = readProgress(b, 'key-exchange');
  assert.equal(p.dh.status, 'done');
  assert.ok(p.sig);
  // Pythonシナリオ：終わった手順は合わせる。古い名前にも書くので、今のレッスン画面がそのまま読める
  const units = JSON.parse(b.getItem('pythonScenarioProgress:v1')!);
  assert.deepEqual(units.print.done.sort(), ['p1', 'p2', 'p3']);
  assert.deepEqual(units.print.typed, { p1: 'x', p2: 'b', p3: 'c' }, '打った行は新しいほう（B）を優先');
  assert.equal(b.getItem('joholife:python-scenario:v1:units'), b.getItem('pythonScenarioProgress:v1'));
  // 自動保存：保存日時が新しいほう
  assert.equal(JSON.parse(b.getItem('joholife:data-analysis:v1:state:correlation')!).session.a, 'A');
  assert.equal(JSON.parse(b.getItem('joholife:data-analysis:v1:state:data-types')!).session.a, 'B-new');
  // 日時がなくて比べられないものは今の端末
  assert.equal(b.getItem('joholife:linux-terminal:v1:ch1'), '{"version":1,"from":"B"}');
  // サイトが知らない記録も捨てずに取り込む
  assert.equal(b.getItem('joholife:new-tool:v3:whatever'), 'A');

  // 同じファイルをもう一度読み込んでも、何も変わらない
  const again = carry(a, b);
  assert.equal(again.writes.length, 0);
  assert.equal(again.summary.newlyDone, 0);
});

test('控え（バックアップ）から戻す：消えた端末にそのまま戻る', () => {
  const a = new MemStore({
    quizStudentName: '山田',
    'joholife:parity-check:v1': JSON.stringify({ simulator: 'parity-check', version: 1, savedAt: '2026-12-01T00:00:00Z', problems: [{ id: 'p1', cleared: true }] }),
  });
  const empty = new MemStore();
  const plan = carry(a, empty);
  assert.equal(plan.summary.added, 2);
  assert.equal(empty.getItem('quizStudentName'), '山田', '古い名前にも戻す');
  assert.deepEqual(listJoholifeKeys(empty).sort(), [COMMON.studentName, 'joholife:parity-check:v1']);
});

test('パリティ：問題を合わせ、同じ問題なら正解できたほう', () => {
  const save = (problems: unknown[], savedAt: string) => JSON.stringify({ simulator: 'parity-check', version: 1, savedAt, problems });
  const a = new MemStore({ 'joholife:parity-check:v1': save([{ id: 'p1', cleared: true }, { id: 'p2', cleared: false }], '2026-12-01T00:00:00Z') });
  const b = new MemStore({ 'joholife:parity-check:v1': save([{ id: 'p2', cleared: true }, { id: 'p3', cleared: false }], '2026-12-02T00:00:00Z') });
  carry(a, b);
  const got = JSON.parse(b.getItem('joholife:parity-check:v1')!);
  assert.deepEqual(got.problems.map((p: { id: string; cleared: boolean }) => `${p.id}:${p.cleared}`), ['p2:true', 'p3:false', 'p1:true']);
});
