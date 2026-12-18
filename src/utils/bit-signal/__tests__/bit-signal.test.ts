import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Board, allPatterns, minBulbs, patternCount, MAX_BULBS, valueOf, sumText, keyFromValue, weightOf } from '../board.ts';
import {
  BIT_SCENARIOS, scenarioById, judgeDo, answerQuiz, answerNum, answerBulbs, answerMake, currentStep, parseAnswer, meter, placeRows,
  type BitScenario, type BitEvent, type StepContext,
} from '../scenarios.ts';
import { buildSaveData, recordProgress, readBitRecord, readSaveData, validateBitLocal, validateBitSave } from '../record.ts';
import type { StorageLike } from '../../joholife-storage/keys.ts';

class MemStore implements StorageLike {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

const ctxOf = (b: Board, event: BitEvent, showBits = false): StepContext => ({
  event, count: b.count, key: b.key, found: b.found.length, foundAll: b.foundAll, missing: b.missing(), revealed: [...b.revealed], showBits,
  value: b.value, singles: [...b.singles],
});

/** 電球を key の光り方にする */
function setKey(b: Board, key: string) {
  [...key].forEach((c, i) => { if (b.bulbs[i] !== (c === '1')) b.toggle(i); });
}

/** いまの電球の数の光り方を全部、合図にする */
function registerAll(b: Board) {
  for (const k of allPatterns(b.count)) {
    setKey(b, k);
    b.register();
  }
}

test('電球が1個増えるたびに、合図の数は2倍になる', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 8].map(patternCount), [2, 4, 8, 16, 32, 256]);
  for (let n = 1; n < MAX_BULBS; n++) assert.equal(patternCount(n + 1), patternCount(n) * 2);
});

test('必要な電球の数：8→3、16→4、17→5（4個では1つ足りない）', () => {
  assert.equal(minBulbs(2), 1);
  assert.equal(minBulbs(4), 2);
  assert.equal(minBulbs(8), 3);
  assert.equal(minBulbs(16), 4);
  assert.equal(minBulbs(17), 5);
  assert.deepEqual(meter(17, 4), { send: 16, enough: false, short: 1, tooMany: false });
  assert.equal(meter(17, 6).tooMany, true);
});

test('全部の光り方は重ならず、左の電球で半分ずつに分かれる', () => {
  const p = allPatterns(3);
  assert.equal(new Set(p).size, 8);
  assert.deepEqual(p.slice(0, 4).map((k) => k[0]), ['0', '0', '0', '0']);
  assert.deepEqual(p.slice(4).map((k) => k[0]), ['1', '1', '1', '1']);
  assert.deepEqual(p.slice(4).map((k) => k.slice(1)), p.slice(0, 4).map((k) => k.slice(1)));
});

test('同じ光り方は2回合図にできない。全部見つけると表に出せる', () => {
  const b = new Board(2);
  assert.equal(b.register(), 'new');
  assert.equal(b.register(), 'dup');
  registerAll(b);
  assert.equal(b.foundAll, true);
  assert.deepEqual(b.known(), [2]);
  assert.deepEqual(b.missing(), []);
});

test('電球を増やすと左に足され、右の光り方は残り、合図は数え直し', () => {
  const b = new Board(2);
  setKey(b, '01');
  b.register();
  assert.equal(b.setCount(3), true);
  assert.equal(b.key, '001');
  assert.equal(b.found.length, 0);
  assert.equal(b.setCount(3), false);
  b.setCount(1);
  assert.equal(b.key, '1');
  b.setCount(99);
  assert.equal(b.count, MAX_BULBS);
});

test('数の答えは全角や「通り」「個」がついていても読める', () => {
  assert.equal(parseAnswer('１６'), 16);
  assert.equal(parseAnswer('16通り'), 16);
  assert.equal(parseAnswer(' 5 個 '), 5);
  assert.equal(parseAnswer('5ビット'), 5);
  assert.equal(parseAnswer('たくさん'), null);
});

test('シナリオIDは共通ルールの形', () => {
  for (const sc of BIT_SCENARIOS) assert.match(sc.id, /^[a-z0-9][a-z0-9-]*$/);
  assert.equal(scenarioById('count-bulbs')?.title, '③ 合図の数から、電球の数を考えよう');
});

/** シナリオを正しい操作と答えで最後まで進める */
function walk(sc: BitScenario): boolean[] {
  const done = sc.steps.map(() => false);
  const b = new Board(sc.start);
  let showBits = false;
  for (let guard = 0; guard < 50; guard++) {
    const i = currentStep(done);
    if (i < 0) break;
    const st = sc.steps[i];
    if (st.kind === 'quiz') {
      const k = st.choices.findIndex((c) => c.correct);
      assert.equal(answerQuiz(sc, done, i, k).correct, true, `${sc.id} 手順${i + 1}`);
    } else if (st.kind === 'num') {
      assert.equal(answerNum(sc, done, i, String(st.answer)).correct, true, `${sc.id} 手順${i + 1}`);
    } else if (st.kind === 'make') {
      const want = /電球を(\d)個/.exec(st.text)?.[1];
      if (want) b.setCount(Number(want));
      b.setValue(st.target);
      assert.equal(answerMake(sc, done, i, b.key).correct, true, `${sc.id} 手順${i + 1}`);
    } else if (st.kind === 'bulbs') {
      b.setCount(minBulbs(st.need));
      assert.equal(answerBulbs(sc, done, i, b.count).correct, true, `${sc.id} 手順${i + 1}`);
    } else {
      // 操作の手順：手順の文に合わせて動かす
      const want = /電球(\d)個/.exec(st.text)?.[1] ?? /(\d)個にして/.exec(st.text)?.[1];
      if (st.text.includes('0と1で書く')) {
        showBits = true;
        judgeDo(sc, done, ctxOf(b, 'bits', showBits));
        continue;
      }
      if (want) b.setCount(Number(want));
      if (st.text.includes('0から7まで数える')) {
        b.resetCount();
        let last: BitEvent = 'inc';
        for (let k = 0; k < 7; k++) last = b.increment() ? 'wrap' : 'inc';
        judgeDo(sc, done, ctxOf(b, last, showBits));
      } else if (st.text.includes('7（111）で')) {
        b.setValue(7);
        judgeDo(sc, done, ctxOf(b, b.increment() ? 'wrap' : 'inc', showBits));
      } else if (st.text.includes('8まで数える')) {
        b.resetCount();
        for (let k = 0; k < 8; k++) b.increment();
        judgeDo(sc, done, ctxOf(b, 'inc', showBits));
      } else if (st.text.includes('1個だけつけて')) {
        for (let k = 0; k < b.count; k++) { b.resetCount(); b.toggle(k); judgeDo(sc, done, ctxOf(b, 'toggle', showBits)); }
      } else if (st.text.includes('101')) {
        setKey(b, '101');
        judgeDo(sc, done, ctxOf(b, 'toggle', showBits));
      } else if (st.text.includes('全部の光り方を見て')) {
        b.reveal();
        judgeDo(sc, done, ctxOf(b, 'reveal', showBits));
      } else {
        registerAll(b);
        judgeDo(sc, done, ctxOf(b, 'register', showBits));
      }
      assert.equal(done[i], true, `${sc.id} 手順${i + 1}「${st.text}」がクリアにならない`);
    }
  }
  return done;
}

test('どのシナリオも、正しく進めると最後まで終わる', () => {
  for (const sc of BIT_SCENARIOS) {
    const done = walk(sc);
    assert.equal(done.every(Boolean), true, sc.id);
    assert.equal(currentStep(done), -1);
  }
});

test('③ 17パターン：4個と答えると「あと1パターン足りません」', () => {
  const sc = scenarioById('count-bulbs')!;
  const done = [true, true, false, false];
  const r = answerBulbs(sc, done, 2, 4);
  assert.equal(r.correct, false);
  assert.match(r.message, /16通り/);
  assert.match(r.message, /あと1パターン足りません/);
  assert.equal(done[2], false);
  const many = answerBulbs(sc, done, 2, 6);
  assert.equal(many.correct, false);
  assert.match(many.message, /もっと少ない/);
  assert.equal(answerBulbs(sc, done, 2, 5).correct, true);
  assert.equal(done[2], true);
});

test('② 4個で何パターン：よくあるまちがいに合った助言が出る', () => {
  const sc = scenarioById('count-patterns')!;
  const done = sc.steps.map(() => false);
  assert.match(answerNum(sc, done, 0, '8').message, /電球3個のとき/);
  assert.match(answerNum(sc, done, 0, '4').message, /電球の数と、合図の数はちがいます/);
  assert.match(answerNum(sc, done, 0, '12').message, /少ない/);
  assert.match(answerNum(sc, done, 0, 'わからない').message, /数字で/);
  assert.equal(answerNum(sc, done, 0, '１６').correct, true);
});

test('① 全部消えている光り方を忘れると、そのことを教える', () => {
  const sc = scenarioById('make-signals')!;
  const done = sc.steps.map(() => false);
  done[0] = true; done[1] = true;
  const b = new Board(2);
  for (const k of ['01', '10', '11']) { setKey(b, k); b.register(); }
  const r = judgeDo(sc, done, ctxOf(b, 'register'));
  assert.equal(r.cleared, null);
  assert.match(r.advice ?? '', /全部消えている/);
  setKey(b, '00');
  b.register();
  assert.equal(judgeDo(sc, done, ctxOf(b, 'register')).cleared, 2);
});

test('問題は、今の手順でなければ答えにならない', () => {
  const sc = scenarioById('count-bulbs')!;
  const done = sc.steps.map(() => false);
  assert.equal(answerBulbs(sc, done, 1, 4).correct, false);
  assert.equal(done[1], false);
});

test('記録と保存JSON：途中は「進めた」、全部で「終わった」、提出の判定', () => {
  const store = new MemStore();
  const sc = scenarioById('count-bulbs')!;
  recordProgress(store, sc.id, [true, false, false, false], 1);
  assert.equal(readBitRecord(store, sc.id)?.status, 'doing');
  assert.match(validateBitLocal(store, sc.id).message, /手順2/);
  recordProgress(store, sc.id, [true, true, true, true], 2);
  assert.equal(readBitRecord(store, sc.id)?.status, 'done');
  assert.equal(validateBitLocal(store, sc.id).valid, true);
  assert.equal(validateBitLocal(store, 'bit-name').valid, false);

  const data = buildSaveData(sc.id, [true, true, true, true], 0);
  assert.deepEqual(readSaveData(data, sc.id), { done: [true, true, true, true], misses: 0 });
  assert.equal(validateBitSave(sc.id, data).valid, true);
  assert.equal(validateBitSave('bit-name', data).valid, false);
  assert.equal(validateBitSave(sc.id, { simulator: 'transaction-simulator' }).valid, false);
  assert.equal(readSaveData({ ...data, scenario: { ...data.scenario, steps: [{ done: true }] } }, sc.id), null);
});

test('2進数と10進数：重み・足し算・光り方への直し方', () => {
  assert.equal(valueOf('1011'), 11);
  assert.equal(valueOf('0000'), 0);
  assert.equal(sumText('1011'), '8＋2＋1');
  assert.equal(sumText('000'), '0');
  assert.deepEqual([0, 1, 2, 3].map((i) => weightOf(4, i)), [8, 4, 2, 1]);
  assert.equal(keyFromValue(13, 4), '1101');
  assert.equal(keyFromValue(16, 4), null);
});

test('➕1で数える：くり上がり、全部ついていたらあふれて0、数えたノート', () => {
  const b = new Board(3);
  const seen: string[] = [];
  for (let k = 0; k < 7; k++) { assert.equal(b.increment(), false); seen.push(b.key); }
  assert.deepEqual(seen, ['001', '010', '011', '100', '101', '110', '111']);
  assert.deepEqual(b.counted, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(b.increment(), true);
  assert.equal(b.key, '000');
  assert.deepEqual(b.counted, [0]);
  b.setCount(4);
  for (let k = 0; k < 8; k++) b.increment();
  assert.equal(b.key, '1000');
  b.toggle(0);
  assert.deepEqual(b.counted, []);
});

test('電球を1個だけつけると、その重みを見たことになる', () => {
  const b = new Board(4);
  b.toggle(3);
  b.toggle(2);
  assert.deepEqual(b.singles, [1]);
  b.toggle(3);
  assert.deepEqual(b.singles, [1, 2]);
});

test('位の表：123＝1×100＋2×10＋3×1、1011は8・4・2・1', () => {
  assert.deepEqual(placeRows({ base: 10, digits: '123' }), { weights: [100, 10, 1], digits: [1, 2, 3], products: [100, 20, 3], total: 123 });
  assert.equal(placeRows({ base: 2, digits: '1011' }).total, 11);
  assert.deepEqual(placeRows({ base: 2, digits: '1011' }).weights, [8, 4, 2, 1]);
});

test('⑥ 2進数を10進数に：10進数の位の重みから入り、よくあるまちがいに助言が出る', () => {
  const sc = scenarioById('binary-to-decimal')!;
  assert.equal(sc.steps[0].kind, 'quiz');
  const done = sc.steps.map(() => false);
  for (let k = 0; k < 4; k++) done[k] = true;
  assert.match(answerNum(sc, done, 4, '101').message, /2進数のまま/);
  assert.match(answerNum(sc, done, 4, '2').message, /1が2個/);
  assert.equal(answerNum(sc, done, 4, '5').correct, true);
  assert.match(answerNum(sc, done, 5, '13').message, /1101/);
  done[5] = true; done[6] = true;
  assert.match(answerNum(sc, done, 7, '256').message, /通り/);
});

test('⑦ 10進数を2進数に：電球で答える。足りない・多い・電球が足りないを教える', () => {
  const sc = scenarioById('decimal-to-binary')!;
  const done = sc.steps.map(() => false);
  assert.match(answerMake(sc, done, 0, '0100').message, /あと2足りません/);
  assert.match(answerMake(sc, done, 0, '0111').message, /4＋2＋1＝7.*1多い/);
  assert.equal(answerMake(sc, done, 0, '0110').correct, true);
  done.fill(true, 0, 5);
  assert.match(answerMake(sc, done, 5, '1111').message, /電球が5個いります/);
  assert.equal(answerMake(sc, done, 5, '10100').correct, true);
});

test('⑤ 8を2進数で：10進数のまま書くと教える。2進数っぽい答えは10進数でいくつか教える', () => {
  const sc = scenarioById('count-binary')!;
  const done = sc.steps.map(() => false);
  done.fill(true, 0, 4);
  assert.match(answerNum(sc, done, 4, '8').message, /10進数の書き方/);
  assert.match(answerNum(sc, done, 4, '100').message, /10進数で4/);
  assert.equal(answerNum(sc, done, 4, '1000').correct, true);
  assert.match(answerNum(sc, done, 5, '16').message, /0から数えはじめる/);
});
