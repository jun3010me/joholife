// ⑬その関係、偶然じゃない？（カイ二乗検定）のテスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDataset } from '../csv.ts';
import { formatP, mean } from '../stats.ts';
import { atLeast, chiSquareP, chiTest, colTotals, crossTab, expected, pairTexts, rowTotals, shuffleChi } from '../chi-data.ts';
import { BLANK, CLASS30_XTAB, SAMPLES, SCENARIOS, STUDY, SUBJECTS, TRANSPORTS, type LessonScenario } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { validateSubmission } from '../submission.ts';
import { drawLesson } from '../../../components/data-analysis/lesson-view.ts';
import { chiTableHtml } from '../../../components/data-analysis/chi-view.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const load = (id: string) => {
  const s = SAMPLES[id];
  return readDataset(readFileSync(root(`public${s.path}`)), s.fileName, { unitOf: s.unitOf });
};
const ds = load('grade-survey');
const l = SCENARIOS.chisq as LessonScenario;
const q = Object.fromEntries(l.parts.flatMap((p) => p.questions).map((x) => [x.id, x]));
const ans = (id: string) => q[id].choices[q[id].answer];
const study = crossTab(ds, '通学手段', '通学中の勉強', TRANSPORTS, STUDY);
const subject = crossTab(ds, '通学手段', '好きな教科', TRANSPORTS, SUBJECTS);
/** 決まった並びの乱数（テストで毎回同じ結果にする） */
const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

test('学年のアンケート：240人（6クラス×40人）。通学手段・好きな教科の人数', () => {
  assert.equal(ds.rows.length, 240);
  const cls = pairTexts(ds, 'クラス', '通学手段').a;
  for (const c of ['A組', 'B組', 'C組', 'D組', 'E組', 'F組']) assert.equal(cls.filter((x) => x === c).length, 40, c);
  assert.deepEqual(rowTotals(study), [90, 70, 40, 40]);
  assert.deepEqual(colTotals(subject), [50, 48, 42, 38, 32, 30]);
  // 表に無い値（書きまちがい）が無い
  assert.equal(rowTotals(study).reduce((s, v) => s + v, 0), 240);
  assert.equal(rowTotals(subject).reduce((s, v) => s + v, 0), 240);
  assert.equal(ds.variables[0].name, '通学時間');
});

test('⑪のクラス30人のクロス集計表（CLASS30_XTAB）は、scale-survey.csv と同じ。0人か1人のマスは15', () => {
  const t = crossTab(load('scale-survey'), '通学手段', '好きな教科', TRANSPORTS, SUBJECTS);
  assert.deepEqual(t.counts, CLASS30_XTAB);
  assert.equal(CLASS30_XTAB.flat().filter((n) => n <= 1).length, 15);
  assert.equal(ans('x-small'), '15マス');
  assert.deepEqual(CLASS30_XTAB[3], [1, 1, 1, 0, 0, 0]);   // バスは3人で、情報が1人
  // 30人では、関係がないとしたらの人数が5人未満のマスばかり
  assert.ok(chiTest(t).minExpected < 1);
});

test('通学手段×通学中の勉強：割合と「関係がないとしたら」の人数。問題の数値と合っている', () => {
  assert.deepEqual(study.counts, [[5, 85], [34, 36], [7, 33], [14, 26]]);
  const rate = study.counts.map((r, i) => r[0] / rowTotals(study)[i]);
  assert.equal(TRANSPORTS[rate.indexOf(Math.max(...rate))], ans('x-top'));
  assert.ok(rate[1] > 0.45 && rate[1] < 0.5 && rate[0] < 0.1);
  assert.deepEqual(colTotals(study), [60, 180]);
  const E = expected(study);
  assert.equal(E[1][0], 17.5);
  assert.equal(E[0][0], 22.5);
  assert.match(ans('e-rail'), /^17\.5人/);
  assert.equal(ans('e-bike'), '22.5人');
});

test('カイ二乗検定：勉強は 42.22・p < 0.0001、好きな教科は 17.37・自由度15・p = 0.2971。どのマスも期待度数5以上', () => {
  const a = chiTest(study), b = chiTest(subject);
  assert.equal(a.x2.toFixed(2), '42.22');
  assert.equal(a.df, 3);
  assert.equal(formatP(a.p), '< 0.0001');
  assert.equal(b.x2.toFixed(2), '17.37');
  assert.equal(b.df, 15);
  assert.equal(formatP(b.p), '0.2971');
  assert.ok(a.minExpected >= 5 && b.minExpected >= 5, `${a.minExpected} ${b.minExpected}`);
  for (const [id, v] of [['c1-rare', '42.22'], ['c1-judge', '42.22'], ['c2-rare', '17.37'], ['p-subject', '0.2971'], ['p-study', '< 0.0001']]) assert.ok(q[id].text.includes(v), id);
  assert.match(ans('p-study'), /^小さい/);
  assert.match(ans('p-subject'), /^大きい/);
  // バス通学で情報が好きな人は30%（全体は21%）
  assert.equal(subject.counts[3][0] / 40, 0.3);
  assert.equal(Math.round((50 / 240) * 100), 21);
  assert.equal(ans('c2-bus'), '30%');
});

test('カイ二乗分布の上側確率（Excel の CHISQ.DIST.RT と同じ値）', () => {
  assert.ok(Math.abs(chiSquareP(3.841459, 1) - 0.05) < 1e-6);
  assert.ok(Math.abs(chiSquareP(7.814728, 3) - 0.05) < 1e-6);
  assert.ok(Math.abs(chiSquareP(24.99579, 15) - 0.05) < 1e-6);
  assert.ok(Math.abs(chiSquareP(2, 2) - Math.exp(-1)) < 1e-12);
  assert.equal(chiSquareP(0, 4), 1);
});

test('くじで配り直す：人数は変わらず、ほとんどが0〜10。実際以上になる割合は p 値に近い（勉強はほぼ0、好きな教科は約3割）', () => {
  const s = pairTexts(ds, '通学手段', '通学中の勉強'), t = pairTexts(ds, '通学手段', '好きな教科');
  const da = shuffleChi(s.a, s.b, TRANSPORTS, STUDY, 5000, seeded(11));
  const db = shuffleChi(t.a, t.b, TRANSPORTS, SUBJECTS, 5000, seeded(12));
  assert.ok(da.filter((d) => d <= 10).length / da.length > 0.95);
  assert.equal(atLeast(da, 42.22), 0);
  const rb = atLeast(db, chiTest(subject).x2) / db.length;
  assert.ok(rb > 0.24 && rb < 0.36, `好きな教科 ${rb}`);
  // マスが多いぶん、好きな教科のくじのほうが大きい値が多い（平均は自由度に近い）
  assert.ok(mean(db) > mean(da) * 3, `${mean(da)} ${mean(db)}`);
  // 200回でも、好きな教科は実際以上がかなり出る（1000通りの乱数で確かめる）
  let ok = 0;
  for (let k = 1; k <= 1000; k++) {
    const n = atLeast(shuffleChi(t.a, t.b, TRANSPORTS, SUBJECTS, 200, seeded(k)), chiTest(subject).x2);
    if (n >= 35 && n <= 85) ok++;
  }
  assert.ok(ok >= 980, `200回で3割くらい：${ok}/1000`);
  // 元のデータは並べ替えられない
  assert.deepEqual(crossTab(ds, '通学手段', '通学中の勉強', TRANSPORTS, STUDY).counts, study.counts);
});

test('図と表：どの図もスマホ幅とPC幅で描ける。くじの図は、引いた回数と実際以上の回数を出す', () => {
  const s = pairTexts(ds, '通学手段', '好きな教科');
  const draws = shuffleChi(s.a, s.b, TRANSPORTS, SUBJECTS, 300, seeded(3));
  for (const p of l.parts) for (const W of [340, 760]) {
    if (p.view.type === 'xsmall') continue;
    const svg = drawLesson(p.view, ds, W, 380, false, { pick: () => undefined, correct: () => false, tilt: 1, draws: () => draws });
    assert.ok(svg.length > 300 && !/NaN|undefined|Infinity/.test(svg), `${p.view.type} ${W}`);
  }
  const v = l.parts[4].view;
  assert.equal(v.type, 'chishuffle');
  const none = drawLesson(v, ds, 760, 380, false, { pick: () => undefined, correct: () => false, tilt: 1, draws: () => [] });
  assert.match(none, /くじを引いてみよう/);
  const svg = drawLesson(v, ds, 760, 380, false, { pick: () => undefined, correct: () => false, tilt: 1, draws: () => draws });
  assert.match(svg, new RegExp(`くじの回数：300回.*以上になった回数：${atLeast(draws, chiTest(subject).x2)}回`, 's'));
  // 表：⑪の30人、人数、期待度数（正解後）、割合
  assert.match(chiTableHtml(l.parts[0].view, ds, () => false), /クラス30人/);
  const exp = l.parts[2].view;
  assert.doesNotMatch(chiTableHtml(exp, ds, () => false), /17\.5/);
  assert.match(chiTableHtml(exp, ds, (id) => id === 'e-rail'), /（17\.5）.*カイ二乗値 42\.22/s);
  assert.match(chiTableHtml(v, ds, () => false), /30%/);
});

test('最後まで進めて一文を書くと完了。提出すると合格し、一文が修了証に載る（課題⑬）', () => {
  assert.equal(l.steps.length, l.parts.length + 2);
  const w = new AnalysisSession(undefined, 'chisq');
  w.setDataset(ds);
  for (const p of l.parts) for (const x of p.questions) {
    assert.equal(w.answerQuiz(x.id, (x.answer + 1) % x.choices.length), false);
    assert.equal(w.answerQuiz(x.id, x.answer), true);
  }
  assert.equal(w.currentStep(), l.steps.length - 1);
  const sentence = l.template.replace(BLANK, '< 0.0001').replace(BLANK, '言い切れない');
  assert.equal(w.finish(sentence), true);
  const r = validateSubmission(JSON.parse(JSON.stringify(w.toJSON())), 'chisq');
  assert.equal(r.valid, true, r.message);
  assert.equal(r.sentence, sentence);
});
