// ⑫その差、偶然じゃない？（t検定）のテスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDataset } from '../csv.ts';
import { formatP, mean, pearson } from '../stats.ts';
import { asExtreme, groupValues, shuffleDiffs, welch } from '../ttest-data.ts';
import { BLANK, SAMPLES, SCENARIOS, type LessonScenario } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { validateSubmission } from '../submission.ts';
import { drawLesson } from '../../../components/data-analysis/lesson-view.ts';
import { findVariable } from '../csv.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const load = (id: string) => {
  const s = SAMPLES[id];
  return readDataset(readFileSync(root(`public${s.path}`)), s.fileName, { unitOf: s.unitOf });
};
const ds = load('test-scores');
const cls = (c: string) => groupValues(ds, '点数', 'クラス', c);
const l = SCENARIOS.ttest as LessonScenario;
const q = Object.fromEntries(l.parts.flatMap((p) => p.questions).map((x) => [x.id, x]));
const ans = (id: string) => q[id].choices[q[id].answer];
/** 決まった並びの乱数（テストで毎回同じ結果にする） */
const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

test('クラスの平均値：C組72.45・D組66.9・F組63.6。差は8.85点と5.55点', () => {
  for (const c of ['C組', 'D組', 'F組']) assert.equal(cls(c).length, 40, c);
  assert.equal(mean(cls('C組')).toFixed(2), '72.45');
  assert.equal(mean(cls('D組')).toFixed(2), '66.90');
  assert.equal(mean(cls('F組')).toFixed(2), '63.60');
  assert.equal(ans('t-cf'), '8.85点');
  assert.equal(ans('t-cd'), '5.55点');
});

test('ウェルチのt検定：C組×F組は p=0.0124（5%未満）、C組×D組は p=0.0727（5%以上）。問題の数値と合っている', () => {
  const cf = welch(cls('C組'), cls('F組')), cd = welch(cls('C組'), cls('D組'));
  assert.equal(formatP(cf.p), '0.0124');
  assert.equal(formatP(cd.p), '0.0727');
  assert.ok(cf.p < 0.05 && cd.p > 0.05);
  assert.match(q['t-p-cf'].text, /0\.0124/);
  assert.match(q['t-p-cd'].text, /0\.0727/);
  assert.match(ans('t-p-cf'), /^小さい/);
  assert.match(ans('t-p-cd'), /^大きい/);
  // 自由度はおよそ75（ウェルチの式）
  assert.ok(cf.df > 70 && cf.df < 78, String(cf.df));
});

test('⑧のカップ麺×炭酸飲料の p 値は「< 0.0001」（問題文と合っている）', () => {
  const c = load('ssdse-c-2026'), x = findVariable(c, 'カップ麺')!, y = findVariable(c, '炭酸飲料')!;
  const rows = c.rows.filter((r) => r.label !== '全国');
  const r = pearson(rows.map((r) => Number(r.cells[x.index])), rows.map((r) => Number(r.cells[y.index])));
  assert.equal(formatP(r.p), '< 0.0001');
  assert.match(q['t-r'].text, /< 0\.0001/);
});

test('くじで分け直す：同じ人数に分け、差の平均はほぼ0。外れる割合は p 値に近い（C×F 約1%、C×D 約7%）', () => {
  const draws = (a: string, b: string) => shuffleDiffs(cls(a), cls(b), 20000, seeded(7));
  const cf = draws('C組', 'F組'), cd = draws('C組', 'D組');
  assert.ok(Math.abs(mean(cf)) < 0.2);
  const inside7 = cf.filter((d) => Math.abs(d) <= 7).length / cf.length;
  assert.ok(inside7 > 0.93, `±7点に入る割合 ${inside7}`);
  const rcf = asExtreme(cf, 8.85) / cf.length, rcd = asExtreme(cd, 5.55) / cd.length;
  assert.ok(rcf > 0.005 && rcf < 0.025, `C×F ${rcf}`);
  assert.ok(rcd > 0.05 && rcd < 0.1, `C×D ${rcd}`);
  // 200回でも、C×D のほうがほぼ必ず多く外れる（1000通りの乱数で確かめる）
  let ok = 0;
  for (let s = 1; s <= 1000; s++) {
    const a = asExtreme(shuffleDiffs(cls('C組'), cls('F組'), 200, seeded(s)), 8.85);
    const b = asExtreme(shuffleDiffs(cls('C組'), cls('D組'), 200, seeded(s + 5000)), 5.55);
    if (b > a) ok++;
  }
  assert.ok(ok >= 970, `C×D のほうが多かった：${ok}/1000`);
  // 元の点数は並べ替えられない
  assert.equal(mean(cls('C組')).toFixed(2), '72.45');
});

test('図：どの図もスマホ幅とPC幅で描ける。くじの図は、引いた回数と外れた回数を出す', () => {
  for (const p of l.parts) for (const W of [340, 760]) {
    const draws = shuffleDiffs(cls('C組'), cls('F組'), 300, seeded(3));
    const svg = drawLesson(p.view, ds, W, 380, false, { pick: () => undefined, correct: () => false, tilt: 1, draws: () => draws });
    assert.ok(svg.length > 300 && !/NaN|undefined|Infinity/.test(svg), `${p.view.type} ${W}`);
  }
  const v = l.parts[1].view;
  const none = drawLesson(v, ds, 760, 380, false, { pick: () => undefined, correct: () => false, tilt: 1, draws: () => [] });
  assert.match(none, /くじを引いてみよう/);
  const d = shuffleDiffs(cls('C組'), cls('F組'), 200, seeded(9));
  const svg = drawLesson(v, ds, 760, 380, false, { pick: () => undefined, correct: () => false, tilt: 1, draws: () => d });
  assert.match(svg, new RegExp(`くじの回数：200回.*離れた差：${asExtreme(d, 8.85)}回`, 's'));
});

test('最後まで進めて一文を書くと完了。提出すると合格し、一文が修了証に載る（課題⑫）', () => {
  assert.equal(l.steps.length, l.parts.length + 2);
  const w = new AnalysisSession(undefined, 'ttest');
  w.setDataset(ds);
  for (const p of l.parts) for (const x of p.questions) {
    assert.equal(w.answerQuiz(x.id, (x.answer + 1) % x.choices.length), false);
    assert.equal(w.answerQuiz(x.id, x.answer), true);
  }
  assert.equal(w.currentStep(), l.steps.length - 1);
  const sentence = l.template.replace(BLANK, '0.0124').replace(BLANK, '言い切れない');
  assert.equal(w.finish(sentence), true);
  const r = validateSubmission(JSON.parse(JSON.stringify(w.toJSON())), 'ttest');
  assert.equal(r.valid, true, r.message);
  assert.equal(r.sentence, sentence);
});
