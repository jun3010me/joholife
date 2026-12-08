import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Shop, pressBoth, runUntilSettled, type ShopConfig } from '../shop.ts';
import { Bank, DEFAULT_BANK } from '../bank.ts';
import { TX_SCENARIOS, scenarioById, judgeDo, answerQuiz, currentStep, sameOrderCart, type TxScenario, type ShopSetup } from '../scenarios.ts';
import { buildSaveData, recordProgress, readTxRecord, validateTxLocal, validateTxSave } from '../record.ts';
import type { StorageLike } from '../../joholife-storage/keys.ts';

const ONE: ShopConfig = { lock: false, stock: { 品: 1 }, carts: { A: ['品'], B: ['品'] } };

test('ロックなし：同時に押すと2人とも買えて、在庫が −1 になる', () => {
  const s = new Shop(ONE);
  pressBoth(s);
  runUntilSettled(s);
  const r = s.summary();
  assert.equal(r.boughtCount, 2);
  assert.equal(r.stock['品'], -1);
  assert.equal(r.negative, true);
  assert.equal(r.interleaved, true);
});

test('ロックなし：後の人が、先の人の支払いのあとに押せば売り切れになる', () => {
  const s = new Shop(ONE);
  s.press('A');
  runUntilSettled(s);
  s.press('B');
  runUntilSettled(s);
  const r = s.summary();
  assert.deepEqual(r.results, { A: 'bought', B: 'soldout' });
  assert.equal(r.stock['品'], 0);
});

test('ロックなし：支払い処理中に押すと割りこめる（同じこまでなくても）', () => {
  const s = new Shop(ONE);
  s.press('A');
  s.tick(); s.tick(); // A：在庫を確かめた → 支払い処理中
  s.press('B');
  runUntilSettled(s);
  assert.equal(s.summary().boughtCount, 2);
});

test('ロックあり：同時に押すと後の人は待ち、売り切れになる', () => {
  const s = new Shop({ ...ONE, lock: true });
  pressBoth(s);
  s.tick();
  assert.equal(s.clients.B.status, 'waiting');
  runUntilSettled(s);
  const r = s.summary();
  assert.deepEqual(r.results, { A: 'bought', B: 'soldout' });
  assert.equal(r.waited, true);
  assert.equal(r.stock['品'], 0);
  assert.equal(r.negative, false);
});

const SET: ShopConfig = { lock: true, stock: { K: 1, S: 1 }, carts: { A: ['K', 'S'], B: ['S', 'K'] } };

test('デッドロック：逆の順番でロックすると止まり、片方を取り消すと解消する', () => {
  const s = new Shop(SET);
  pressBoth(s);
  runUntilSettled(s);
  assert.equal(s.deadlock, true);
  assert.equal(s.isBusy(), true);
  assert.equal(s.cancel('B'), true);
  runUntilSettled(s);
  const r = s.summary();
  assert.deepEqual(r.results, { A: 'bought', B: 'cancelled' });
  assert.deepEqual(r.stock, { K: 0, S: 0 });
  assert.equal(r.deadlock, true);
  assert.equal(r.ended, true);
});

test('デッドロック：順番をそろえるとデッドロックにならない', () => {
  const s = new Shop({ ...SET, carts: { A: ['K', 'S'], B: ['K', 'S'] } });
  pressBoth(s);
  runUntilSettled(s);
  const r = s.summary();
  assert.equal(r.deadlock, false);
  assert.equal(r.sameOrder, true);
  assert.deepEqual(r.results, { A: 'bought', B: 'soldout' });
});

test('障害回復：COMMIT前のシステム障害はロールバックで振込前に戻る', () => {
  const b = new Bank(DEFAULT_BANK);
  b.step(); b.step(); // T1 開始・Aさん -3000
  assert.deepEqual(b.db, { A: 7000, B: 5000, C: 3000 });
  b.fail('system');
  assert.equal(b.rollforward().ok, true); // まちがった方法：T1 は COMMIT していないので、何も変わらない
  assert.equal(b.summary().consistent, false);
  const r = b.rollback();
  assert.equal(r.ok, true);
  assert.deepEqual(b.db, { A: 10000, B: 5000, C: 3000 });
  assert.equal(b.summary().consistent, true);
});

test('障害回復：ディスク故障はバックアップ＋ロールフォワードでCOMMIT済みだけ戻る', () => {
  const b = new Bank(DEFAULT_BANK);
  for (let i = 0; i < 6; i++) b.step(); // T1 COMMIT、T2 開始・Bさん -2000
  b.fail('disk');
  assert.equal(b.db, null);
  assert.equal(b.rollforward().ok, false); // 読めない
  b.restore();
  assert.deepEqual(b.db, { A: 10000, B: 5000, C: 3000 });
  assert.equal(b.summary().consistent, false);
  b.rollforward();
  assert.deepEqual(b.db, { A: 7000, B: 8000, C: 3000 });
  assert.equal(b.summary().consistent, true);
});

// ---------- シナリオを通しで ----------
function shopFor(setup: ShopSetup, sameOrder = false): Shop {
  return new Shop({ lock: setup.lock, stock: setup.stock, carts: { A: setup.carts.A, B: sameOrder ? sameOrderCart(setup) : setup.carts.B } });
}
function answerAll(sc: TxScenario, done: boolean[]) {
  let i = currentStep(done);
  while (i >= 0 && sc.steps[i].kind === 'quiz') {
    const step = sc.steps[i];
    if (step.kind !== 'quiz') break;
    // まちがいの選択肢は不正解になり、助言が出る
    const wrong = step.choices.findIndex((c) => !c.correct);
    const w = answerQuiz(sc, done, i, wrong);
    assert.equal(w.correct, false);
    assert.ok(w.message.length > 0);
    const ok = answerQuiz(sc, done, i, step.choices.findIndex((c) => c.correct));
    assert.equal(ok.correct, true);
    i = currentStep(done);
  }
}

test('シナリオ：選ぶ問題は正解がちょうど1つ', () => {
  for (const sc of TX_SCENARIOS) {
    for (const step of sc.steps) if (step.kind === 'quiz') assert.equal(step.choices.filter((c) => c.correct).length, 1, `${sc.id}: ${step.text}`);
  }
});

test('シナリオ①：Aさんだけ → 同時に押す → 問題 でクリア', () => {
  const sc = scenarioById('no-lock')!;
  const done = sc.steps.map(() => false);
  let s = shopFor(sc.shop!);
  s.press('A'); runUntilSettled(s);
  assert.equal(judgeDo(sc, done, { shop: s.summary() }).cleared, 0);
  // 遅れて押すと助言
  s = shopFor(sc.shop!);
  s.press('A'); runUntilSettled(s); s.press('B'); runUntilSettled(s);
  const late = judgeDo(sc, done, { shop: s.summary() });
  assert.equal(late.cleared, null);
  assert.match(late.advice ?? '', /支払い処理中/);
  s = shopFor(sc.shop!);
  pressBoth(s); runUntilSettled(s);
  assert.equal(judgeDo(sc, done, { shop: s.summary() }).cleared, 1);
  answerAll(sc, done);
  assert.ok(done.every(Boolean));
});

test('シナリオ②：ロックありで同時に押す → 問題2つ でクリア', () => {
  const sc = scenarioById('lock')!;
  const done = sc.steps.map(() => false);
  const s = shopFor(sc.shop!);
  pressBoth(s); runUntilSettled(s);
  assert.equal(judgeDo(sc, done, { shop: s.summary() }).cleared, 0);
  answerAll(sc, done);
  assert.ok(done.every(Boolean));
});

test('シナリオ③：デッドロック → 問題 → 取り消し → 順番をそろえる でクリア', () => {
  const sc = scenarioById('deadlock')!;
  const done = sc.steps.map(() => false);
  let s = shopFor(sc.shop!);
  pressBoth(s); runUntilSettled(s);
  assert.equal(judgeDo(sc, done, { shop: s.summary() }).cleared, 0);
  answerAll(sc, done);
  s.cancel('A'); runUntilSettled(s);
  assert.equal(judgeDo(sc, done, { shop: s.summary() }).cleared, 2);
  // 順番をそろえないと助言
  s = shopFor(sc.shop!);
  s.press('A'); runUntilSettled(s); s.press('B'); runUntilSettled(s);
  assert.match(judgeDo(sc, done, { shop: s.summary() }).advice ?? '', /そろえる/);
  s = shopFor(sc.shop!, true);
  pressBoth(s); runUntilSettled(s);
  assert.equal(judgeDo(sc, done, { shop: s.summary() }).cleared, 3);
  assert.ok(done.every(Boolean));
});

test('シナリオ④：COMMIT前にシステム障害 → 問題 → ロールバック → 問題 でクリア', () => {
  const sc = scenarioById('rollback')!;
  const done = sc.steps.map(() => false);
  // T1 の COMMIT のあとで止めると助言
  let b = new Bank(sc.bank!);
  for (let i = 0; i < 4; i++) b.step();
  b.fail('system');
  assert.match(judgeDo(sc, done, { bank: b.summary() }).advice ?? '', /COMMIT/);
  b = new Bank(sc.bank!);
  b.step(); b.step();
  b.fail('system');
  assert.equal(judgeDo(sc, done, { bank: b.summary() }).cleared, 0);
  answerAll(sc, done);
  b.rollforward();
  const ng = judgeDo(sc, done, { bank: b.summary(), action: 'rollforward' });
  assert.equal(ng.cleared, null);
  assert.match(ng.advice ?? '', /取り消し/);
  b.rollback();
  assert.equal(judgeDo(sc, done, { bank: b.summary(), action: 'rollback' }).cleared, 2);
  answerAll(sc, done);
  assert.ok(done.every(Boolean));
});

test('シナリオ⑤：T2のとちゅうでディスク故障 → 戻す → 問題 → ロールフォワード → 問題 でクリア', () => {
  const sc = scenarioById('rollforward')!;
  const done = sc.steps.map(() => false);
  const b = new Bank(sc.bank!);
  for (let i = 0; i < 6; i++) b.step();
  b.fail('disk');
  assert.equal(judgeDo(sc, done, { bank: b.summary() }).cleared, 0);
  b.restore();
  assert.equal(judgeDo(sc, done, { bank: b.summary(), action: 'restore' }).cleared, 1);
  answerAll(sc, done);
  b.rollforward();
  assert.equal(judgeDo(sc, done, { bank: b.summary(), action: 'rollforward' }).cleared, 3);
  answerAll(sc, done);
  assert.ok(done.every(Boolean));
  assert.equal(b.db!.B, 8000);
});

// ---------- 記録と提出 ----------
class MemStore implements StorageLike {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

test('記録と提出：全部クリアで合格、とちゅうは止まっている手順を伝える', () => {
  const st = new MemStore();
  assert.equal(validateTxLocal(st, 'lock').valid, false);
  recordProgress(st, 'lock', [true, false, false], 0);
  assert.equal(readTxRecord(st, 'lock')?.status, 'doing');
  const mid = validateTxLocal(st, 'lock');
  assert.equal(mid.valid, false);
  assert.match(mid.message, /手順2/);
  recordProgress(st, 'lock', [true, true, true], 2);
  assert.equal(readTxRecord(st, 'lock')?.status, 'done');
  const ok = validateTxLocal(st, 'lock');
  assert.equal(ok.valid, true);
  assert.equal(ok.misses, 2);
  // ファイル：別のシナリオ・別のツールは不合格
  assert.equal(validateTxSave('lock', buildSaveData('no-lock', [true, true, true], 0)).valid, false);
  assert.equal(validateTxSave('lock', { simulator: 'database-simulator' }).valid, false);
  assert.equal(validateTxSave('lock', buildSaveData('lock', [true, true, true], 0)).valid, true);
});
