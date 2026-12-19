import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { TRACER_PY, explainError, type RunResult } from '../tracer.ts';
import { UNITS, initialDoc, judge, outputLines } from '../scenarios.ts';

// ブラウザでは Pyodide で動かす TRACER_PY を、ここでは python3 で動かす（python3 がなければ飛ばす）
let hasPython = true;
try { execFileSync('python3', ['--version']); } catch { hasPython = false; }

function run(code: string, inputs: string[] = []): RunResult {
  const driver = `${TRACER_PY}\nimport sys, json\nreq = json.loads(sys.stdin.read())\nsys.__stdout__.write(_ps_run(req['code'], req['inputs']))\n`;
  const out = execFileSync('python3', ['-I', '-c', driver], { input: JSON.stringify({ code, inputs }), encoding: 'utf8' });
  return JSON.parse(out);
}

function runStep(stepId: string, typed: string) {
  const step = UNITS.flatMap((u) => u.steps).find((s) => s.id === stepId)!;
  const { doc } = initialDoc(step, typed);
  const r = run(doc, step.sampleInputs ?? []);
  return { r, j: judge(step, r, typed, run) };
}

test('手順のIDはすべてちがう', () => {
  const ids = UNITS.flatMap((u) => u.steps.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('最後のヒントは模範解答と同じ（打つ行そのもの）', () => {
  for (const s of UNITS.flatMap((u) => u.steps)) {
    const last = s.hints[s.hints.length - 1];
    assert.equal(last.code, true, s.id);
    assert.equal(last.text, s.answer, s.id);
  }
});

test('打つのは1〜3行だけ', () => {
  for (const s of UNITS.flatMap((u) => u.steps)) {
    const n = s.answer.split('\n').length;
    assert.ok(n >= 1 && n <= 3, `${s.id}: ${n}行`);
  }
});

test('打つ行に日本語は入れない（入力切り替えをさせない）', () => {
  for (const s of UNITS.flatMap((u) => u.steps)) {
    assert.ok(!/[^\x00-\x7f]/.test(s.answer), s.id);
  }
});

test('模範解答はすべて正解になる', { skip: !hasPython }, () => {
  for (const s of UNITS.flatMap((u) => u.steps)) {
    const { r, j } = runStep(s.id, s.answer);
    assert.equal(r.ok, true, `${s.id}: ${JSON.stringify(r.error)}`);
    assert.deepEqual(j, { ok: true, advice: null }, s.id);
  }
});

test('よくあるまちがいは正解にならない', { skip: !hasPython }, () => {
  for (const s of UNITS.flatMap((u) => u.steps)) {
    for (const w of s.wrong ?? []) {
      const { j } = runStep(s.id, w);
      assert.equal(j.ok, false, `${s.id}: ${w}`);
    }
  }
});

test('書き方が少しちがっても正解にする', { skip: !hasPython }, () => {
  assert.equal(runStep('var-swap', 'a, b = b, a').j.ok, true);
  assert.equal(runStep('var-increment', 'x += 1').j.ok, true);
  assert.equal(runStep('print-hello', "print('Hello')").j.ok, true);
  assert.equal(runStep('input-int', 'age = int(input())\n').j.ok, true);
  assert.equal(runStep('list-swap', 'nums[0], nums[1] = nums[1], nums[0]').j.ok, true);
  assert.equal(runStep('for-max', 'for s in scores:\n    big = max(big, s)').j.ok, true);
  assert.equal(runStep('while-count', 'while n != 3:\n    n += 1').j.ok, true);
  assert.equal(runStep('func-return', '    return max(a, b)').j.ok, true);
});

test('入れ替えの失敗には、どこで消えたかの助言を出す', { skip: !hasPython }, () => {
  const { j } = runStep('var-swap', 'a = b\nb = a');
  assert.match(j.advice ?? '', /3 が消えて/);
});

test('1行ずつ、実行したあとの変数を記録する', { skip: !hasPython }, () => {
  const r = run('a = 3\nb = 7\nt = a\na = b\nb = t');
  assert.deepEqual(r.steps.map((s) => s.line), [1, 2, 3, 4, 5]);
  assert.deepEqual(Object.keys(r.steps[0].vars), ['a']);
  assert.equal(r.steps[3].vars.a.value, 7);
  assert.equal(r.steps[3].vars.b.value, 7);
  assert.equal(r.steps[4].vars.b.value, 3);
});

test('くり返しは1回ごとに記録し、リストの中身も記録する', { skip: !hasPython }, () => {
  const r = run('s = 0\nfor i in range(3):\n    s = s + i\nxs = [3, 1]');
  assert.equal(r.vars.s.value, 3);
  assert.deepEqual(r.vars.xs.items!.map((v) => v.value), [3, 1]);
  assert.ok(r.steps.filter((s) => s.line === 3).length === 3);
});

test('出力は行ごとに、実行した時点までの長さを持つ', { skip: !hasPython }, () => {
  const r = run('print("あ")\nx = 1\nprint(x)');
  assert.deepEqual(outputLines(r.output), ['あ', '1']);
  assert.equal(r.output.slice(0, r.steps[0].out), 'あ\n');
});

test('エラーは種類と行番号を返し、ひとことで説明する', { skip: !hasPython }, () => {
  const a = run('x = 1\nprint(y)');
  assert.equal(a.ok, false);
  assert.equal(a.error!.kind, 'NameError');
  assert.equal(a.error!.line, 2);
  assert.match(explainError(a.error!), /2行目：「y」/);
  const b = run('print("a)');
  assert.equal(b.error!.kind, 'SyntaxError');
  assert.equal(b.error!.line, 1);
});

test('終わらないくり返しは止める', { skip: !hasPython }, () => {
  const r = run('i = 0\nwhile True:\n    i = i + 1');
  assert.equal(r.ok, false);
  assert.equal(r.error!.kind, 'TooLong');
});

test('単元はソートにつながる順に並ぶ', () => {
  assert.deepEqual(UNITS.map((u) => u.id), ['print', 'variables', 'input', 'if', 'list', 'for', 'while', 'function']);
});

test('となり同士の入れ替えは、字下げの空白から書き始められる', { skip: !hasPython }, () => {
  const step = UNITS.flatMap((u) => u.steps).find((s) => s.id === 'for-bubble')!;
  assert.equal(step.start, '    ');
  assert.equal(runStep('for-bubble', '    if nums[i] > nums[i + 1]:\n        t = nums[i]\n        nums[i] = nums[i + 1]').j.ok, false);
});

test('字下げのまちがいは、直し方がわかるひとことにする', { skip: !hasPython }, () => {
  assert.match(explainError(run('if 1 > 0:\nprint(1)').error!), /Tab キーを1回/);
  assert.match(explainError(run('if 1 > 0\n    print(1)').error!), /:（コロン）を忘れて/);
  assert.match(explainError(run('if 1 > 0：\n    print(1)').error!), /全角/);
  assert.match(explainError(run('x = 1\n    print(x)').error!), /字下げしなくてよい/);
  assert.match(explainError(run('if 1 > 0:\n    x = 1\n  print(x)').error!), /そろっていません/);
});

test('字下げを戻し忘れると、if の中に入ったと教える', { skip: !hasPython }, () => {
  assert.match(runStep('if-indent-out', '    print("end")').j.advice ?? '', /if の中に入って/);
  assert.match(runStep('if-indent-tab', '  print(a)').j.advice ?? '', /空白4つ/);
});

test('入力した文字は出力に入れず、どこで入力したかだけ記録する', { skip: !hasPython }, () => {
  const r = run('print("名前")\nname = input()\nprint(name)', ['Jun']);
  assert.deepEqual(outputLines(r.output), ['名前', 'Jun']);
  assert.deepEqual(r.inputs, [{ at: '名前\n'.length, text: 'Jun' }]);
  // print しなければ、入力した文字は出力に出ない
  assert.equal(runStep('input-echo', 'print("x")').j.ok, false);
});

test('何も打っていないときは判定しない', { skip: !hasPython }, () => {
  assert.equal(runStep('var-overwrite', '').j.advice, 'まだ何も打っていません。');
});

test('答えを決め打ちすると、データを変えて動かしたときに見分けられる', { skip: !hasPython }, () => {
  // 決め打ち（数字の直書き・場所の決め打ち・数字をこっそり作る）は正解にならない
  for (const typed of ['big = 85', 'for s in scores:\n    big = scores[1]', 'for s in scores:\n    big = 80 + 5', 'big = scores[1]\nfor s in scores:\n    pass']) {
    assert.equal(runStep('for-max', typed).j.ok, false, typed);
  }
  assert.equal(runStep('for-sum', 'for i in range(1, 6):\n    total = 15').j.ok, false);
  assert.equal(runStep('if-max', 'if b > big:\n    big = 7').j.ok, false);
  assert.equal(runStep('var-swap', 'a = len("abcdefg")\nb = len("abc")').j.ok, false);
  assert.match(runStep('for-max', 'for s in scores:\n    big = scores[1]').j.advice ?? '', /決め打ちせず/);
});

test('range(3) や len() を使った書き方は正解にする（数字があってもよい）', { skip: !hasPython }, () => {
  assert.equal(runStep('for-max', 'for i in range(3):\n    if big < scores[i]:\n        big = scores[i]').j.ok, true);
  assert.equal(runStep('for-max', 'for i in range(len(scores)):\n    if scores[i] > big:\n        big = scores[i]').j.ok, true);
  assert.equal(runStep('for-max', 'for i in range(0, 3):\n    if scores[i] > big:\n        big = scores[i]').j.ok, true);
});

test('データを変えて確かめる手順は、差し替える準備の行の数が同じ', () => {
  for (const s of UNITS.flatMap((u) => u.steps)) {
    if (!s.recheck) continue;
    assert.equal(s.recheck.before.split('\n').length, s.before.split('\n').length, s.id);
  }
});

test('データを変えて確かめる手順で、rerun を渡さないと正解にしない', { skip: !hasPython }, () => {
  const step = UNITS.flatMap((u) => u.steps).find((s) => s.id === 'for-max')!;
  const { doc } = initialDoc(step, step.answer);
  assert.equal(judge(step, run(doc), step.answer).ok, false);
});
