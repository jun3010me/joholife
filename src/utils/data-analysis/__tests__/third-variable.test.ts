// ⑨その相関、本当に関係ある？（第3の変数）のテスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDataset } from '../csv.ts';
import { BLANK, SAMPLES, SCENARIOS, type LessonScenario } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { validateSubmission } from '../submission.ts';
import { corr, perTenThousand, terciles, triple } from '../third-data.ts';
import { drawThirdLesson } from '../../../components/data-analysis/third-view.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const ssdse = () => {
  const s = SAMPLES['ssdse-c-2026'];
  return readDataset(readFileSync(root(`public${s.path}`)), s.fileName, { unitOf: s.unitOf });
};
const l = SCENARIOS['third-variable'] as LessonScenario;

test('数値：パスタ×喫茶代は0.57。どちらも食費と相関があり、食費1万円あたりに直すと0.11まで下がる', () => {
  const t = triple(ssdse(), 'パスタ', '喫茶代', '食料（合計）')!;
  assert.equal(t.xs.length, 47);
  assert.equal(corr(t.xs, t.ys).toFixed(2), '0.57');
  assert.equal(corr(t.zs, t.xs).toFixed(2), '0.66');
  assert.equal(corr(t.zs, t.ys).toFixed(2), '0.77');
  assert.equal(corr(perTenThousand(t.xs, t.zs), perTenThousand(t.ys, t.zs)).toFixed(2), '0.11');
});

test('数値：カップ麺×炭酸飲料（⑧）は、食費1万円あたりに直しても相関が残る', () => {
  const t = triple(ssdse(), 'カップ麺', '炭酸飲料', '食料（合計）')!;
  assert.equal(corr(t.xs, t.ys).toFixed(2), '0.71');
  assert.ok(corr(perTenThousand(t.xs, t.zs), perTenThousand(t.ys, t.zs)) > 0.7);
});

test('食費で3つに分けると16・15・16市。食費の多い市ほど、パスタも喫茶代も平均が多い', () => {
  const t = triple(ssdse(), 'パスタ', '喫茶代', '食料（合計）')!;
  const g = terciles(t.zs);
  assert.deepEqual([0, 1, 2].map((k) => g.filter((x) => x === k).length), [16, 15, 16]);
  const avg = (vs: number[], k: number) => { const a = vs.filter((_, i) => g[i] === k); return a.reduce((p, q) => p + q, 0) / a.length; };
  for (const vs of [t.xs, t.ys]) assert.ok(avg(vs, 0) < avg(vs, 1) && avg(vs, 1) < avg(vs, 2));
  // 食費のいちばん多い市は、多いグループに入る
  assert.equal(g[t.zs.indexOf(Math.max(...t.zs))], 2);
});

test('喫茶代のランキング：そのままでは名古屋市・東京都区部・岐阜市。食費1万円あたりでは名古屋市・岐阜市・東京都区部', () => {
  const t = triple(ssdse(), '喫茶代', '喫茶代', '食料（合計）')!;
  const top = (vs: number[]) => vs.map((v, i) => [t.labels[i], v] as const).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
  assert.deepEqual(top(t.xs), ['名古屋市', '東京都区部', '岐阜市']);
  assert.deepEqual(top(perTenThousand(t.xs, t.zs)), ['名古屋市', '岐阜市', '東京都区部']);
});

test('問題の答えが、計算した結果と合っている', () => {
  const q = Object.fromEntries(l.parts.flatMap((p) => p.questions).map((x) => [x.id, x.choices[x.answer]]));
  assert.equal(q['tv-dir'], '正の相関がある');
  assert.match(q['tv-say'], /傾向がある/);
  assert.equal(q['tv-z'], 'どちらも、食費と正の相関がある');
  assert.equal(q['tv-where'], '右上');
  assert.equal(q['tv-per'], 'ほとんどなくなった');
  assert.match(q['tv-term'], /第3の変数/);
  assert.equal(q['tv-cup'], '相関は残る');
  assert.equal(q['tv-rank-top'], '名古屋市');
  assert.match(q['tv-rank-gifu'], /2位/);
  // 「原因と結果」や「同じ人」と読みちがえたときは、それぞれ理由を出す
  const say = l.parts[0].questions[1];
  say.choices.forEach((_, i) => assert.equal(!!say.choiceHints?.[i], i !== say.answer));
});

test('図：どの図もスマホ幅とPC幅で描ける。カップ麺の比較は、正解するまで右（下）を出さない', () => {
  const ds = ssdse();
  for (const p of l.parts) for (const W of [340, 760]) for (const ok of [false, true]) {
    const svg = drawThirdLesson(p.view, ds, W, 380, () => ok);
    assert.ok(svg.length > 300 && !/NaN|undefined|Infinity/.test(svg), `${p.view.type} ${W}`);
  }
  const cmp = l.parts.find((p) => p.view.type === 'tv-cmp')!;
  assert.match(drawThirdLesson(cmp.view, ds, 340, 380, () => false), /正解すると/);
  assert.match(drawThirdLesson(cmp.view, ds, 340, 380, () => true), /食費1万円あたり/);
  const rank = l.parts.find((p) => p.view.type === 'tv-rank')!;
  assert.match(drawThirdLesson(rank.view, ds, 340, 380, () => false), /正解すると/);
  assert.match(drawThirdLesson(rank.view, ds, 340, 380, () => true), /141\.4円/);
  const color = l.parts.find((p) => p.view.type === 'tv' && p.view.mode === 'color')!;
  assert.match(drawThirdLesson(color.view, ds, 340, 380, () => false), /食費が多い市/);
});

test('最後まで進めて一文を書くと完了。提出すると合格し、一文が修了証に載る（課題⑨）', () => {
  const w = new AnalysisSession(undefined, 'third-variable');
  w.setDataset(ssdse());
  for (const p of l.parts) for (const q of p.questions) {
    assert.equal(w.answerQuiz(q.id, (q.answer + 1) % q.choices.length), false);
    assert.equal(w.answerQuiz(q.id, q.answer), true);
  }
  assert.equal(w.currentStep(), l.steps.length - 1);
  assert.equal(w.finish(l.template), false);
  const sentence = l.template.replace(BLANK, '食費').replace(BLANK, '第3の変数');
  assert.equal(w.finish(sentence), true);
  const r = validateSubmission(JSON.parse(JSON.stringify(w.toJSON())), 'third-variable');
  assert.equal(r.valid, true, r.message);
  assert.equal(r.sentence, sentence);
});
