// ⑩カップ麺から炭酸飲料を予測できる？（回帰）のテスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDataset } from '../csv.ts';
import { fit, lineThroughMean, predict, sse } from '../reg-data.ts';
import { BLANK, SAMPLES, SCENARIOS, type LessonScenario } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { validateSubmission } from '../submission.ts';
import { triple } from '../third-data.ts';
import { drawRegLesson } from '../../../components/data-analysis/reg-view.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const ssdse = () => {
  const s = SAMPLES['ssdse-c-2026'];
  return readDataset(readFileSync(root(`public${s.path}`)), s.fileName, { unitOf: s.unitOf });
};
const l = SCENARIOS.regression as LessonScenario;
const cup = () => triple(ssdse(), 'カップ麺', '炭酸飲料', '炭酸飲料')!;
const q = Object.fromEntries(l.parts.flatMap((p) => p.questions).map((x) => [x.id, x]));
const ans = (id: string) => q[id].choices[q[id].answer];

test('回帰直線は 炭酸飲料 ＝ 0.97 × カップ麺 ＋ 2,180。7,000円なら約8,990円', () => {
  const t = cup(), f = fit(t.xs, t.ys);
  assert.equal(f.slope.toFixed(2), '0.97');
  assert.equal(Math.round(f.intercept), 2180);
  assert.equal(Math.round(predict(f, 7000)), 8993);
  assert.equal(ans('rg-slope'), '約970円');
  assert.equal(ans('rg-pred'), '約8,990円');
  assert.ok(l.parts[2].note?.includes('0.97') && l.parts[2].note.includes('2,180'));
});

test('3本の候補では、回帰直線（C）のずれの2乗の合計がいちばん小さい', () => {
  const t = cup(), v = l.parts[1].view;
  if (v.type !== 'rg-lines') throw new Error();
  const totals = v.slopes.map((s) => sse(lineThroughMean(t.xs, t.ys, s), t.xs, t.ys));
  const best = totals.indexOf(Math.min(...totals));
  assert.equal(v.slopes[best], null, '回帰直線がいちばん小さい');
  assert.equal(q['rg-best'].answer, best);
  assert.equal(ans('rg-name'), '最小二乗法');
});

test('札幌市は予測より約1,700円多い。データの範囲は4,484〜8,326円', () => {
  const t = cup(), f = fit(t.xs, t.ys), i = t.labels.indexOf('札幌市');
  assert.equal(Math.round((t.ys[i] - predict(f, t.xs[i])) / 100) * 100, 1700);
  assert.match(ans('rg-out'), /約1,700円多い/);
  assert.deepEqual([Math.min(...t.xs), Math.max(...t.xs)], [4484, 8326]);
  assert.match(l.parts[4].note ?? '', /4,484〜8,326円/);
  assert.match(ans('rg-range'), /^よくない/);
  assert.match(ans('rg-cause'), /^言えない/);
});

test('図：どの図もスマホ幅とPC幅で描ける。線を選ぶと、その線のずれの正方形と合計が出る', () => {
  const ds = ssdse();
  for (const p of l.parts) for (const W of [340, 760]) for (const c of [undefined, 0, 1, 2]) {
    const svg = drawRegLesson(p.view, ds, W, 380, { pick: () => c, correct: () => c === 2, tilt: 1 });
    assert.ok(svg.length > 300 && !/NaN|undefined|Infinity/.test(svg), `${p.view.type} ${W} ${c}`);
  }
  const lines = l.parts[1].view;
  assert.match(drawRegLesson(lines, ds, 340, 380, { pick: () => undefined, correct: () => false, tilt: 1 }), /線を選ぶと/);
  assert.match(drawRegLesson(lines, ds, 340, 380, { pick: () => 2, correct: () => true, tilt: 1 }), /C：ずれの2乗の合計/);
  assert.match(drawRegLesson(l.parts[4].view, ds, 340, 380, { pick: () => undefined, correct: () => false, tilt: 1 }), /2,180円？/);
});

test('最後まで進めて一文を書くと完了。提出すると合格し、一文が修了証に載る（課題⑩）', () => {
  const w = new AnalysisSession(undefined, 'regression');
  w.setDataset(ssdse());
  for (const p of l.parts) for (const x of p.questions) {
    assert.equal(w.answerQuiz(x.id, (x.answer + 1) % x.choices.length), false);
    assert.equal(w.answerQuiz(x.id, x.answer), true);
  }
  assert.equal(w.currentStep(), l.steps.length - 1);
  const sentence = l.template.replace(BLANK, '970').replace(BLANK, 'データ');
  assert.equal(w.finish(sentence), true);
  const r = validateSubmission(JSON.parse(JSON.stringify(w.toJSON())), 'regression');
  assert.equal(r.valid, true, r.message);
  assert.equal(r.sentence, sentence);
});
