import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDataset } from '../csv.ts';
import { boxSummary, quantile, quantilePosition } from '../stats.ts';
import { SAMPLES, SCENARIOS, SCENARIO_LIST } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';

const FILE = fileURLToPath(new URL('../../../../public/data/sample/quiz-scores.csv', import.meta.url));
const loadQuiz = () => readDataset(readFileSync(FILE), 'quiz-scores.csv', { unitOf: SAMPLES['quiz-scores'].unitOf });

test('四分位数：包括的（INC）と排他的（EXC）はExcelと同じ値になる', () => {
  const a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  // Excel：QUARTILE.INC → 3.75 / 9.25、QUARTILE.EXC → 3.25 / 9.75（中央値はどちらも 6.5）
  assert.equal(quantile(a, 0.25, 'inc'), 3.75);
  assert.equal(quantile(a, 0.75, 'inc'), 9.25);
  assert.equal(quantile(a, 0.25, 'exc'), 3.25);
  assert.equal(quantile(a, 0.75, 'exc'), 9.75);
  assert.equal(quantile(a, 0.5, 'exc'), 6.5);
  assert.equal(quantilePosition(11, 0.25, 'inc'), 3.5);
  assert.equal(quantilePosition(11, 0.25, 'exc'), 3);
  assert.equal(boxSummary(a, 'exc').iqr, 6.5);
  assert.equal(quantile([1, 2], 0.25, 'exc'), 1, 'データが少なく範囲外になるときは最小値にとどめる');
});

test('小テストのデータは、INC・EXC・数学Ⅰの方法のどれでも 5・7・8 になる', () => {
  const vals = loadQuiz().rows.map((r) => Number(r.cells[1]));
  assert.equal(vals.length, 11);
  assert.deepEqual([...vals].sort((x, y) => x - y), [2, 4, 5, 5, 6, 7, 7, 8, 8, 9, 10]);
  for (const m of ['inc', 'exc'] as const) {
    const b = boxSummary(vals, m);
    assert.deepEqual([b.min, b.q1, b.median, b.q3, b.max], [2, 5, 7, 8, 10], m);
    assert.equal(b.outliers.length, 0);
  }
  const s = [...vals].sort((x, y) => x - y);
  const med = (a: number[]) => a[(a.length - 1) / 2];
  assert.deepEqual([med(s.slice(0, 5)), med(s.slice(6))], [5, 8], '数学Ⅰ：前半5人・後半5人の中央値');
});

test('シナリオの並び：①量的・質的 → ②グラフの選び方 → ③箱ひげ図 → ④標準偏差 → ⑤偏差値 → ⑥ぎょうざ → ⑦クラス → ⑧相関 → ⑨第3の変数 → ⑩回帰 → ⑪尺度 → ⑫t検定 → ⑬カイ二乗検定 → ⑭自分で問いを立てる。最初は①', () => {
  assert.deepEqual(SCENARIO_LIST.map((s) => s.id), ['data-types', 'choose-graph', 'box-basics', 'spread-sd', 'deviation-score', 'describe-gyoza', 'groups-test', 'corr-spending', 'third-variable', 'regression', 'scales', 'ttest', 'chisq', 'my-research']);
  assert.equal(new AnalysisSession().scenario?.id, 'data-types');
  SCENARIO_LIST.forEach((s, i) => assert.ok(s.title.startsWith('①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭'[i]), s.title));
});

const play = (w: AnalysisSession) => {
  assert.equal(w.currentStep(), 0);
  w.setDataset(loadQuiz());
  assert.equal(w.x, '点数', '調べる項目は自動で決まる');
  assert.equal(w.currentStep(), 1);
  assert.equal(w.tapRank(6).ok, false, '並べる前はタップしても進まない');
  w.sortPoints();
  assert.equal(w.currentStep(), 2);
  const sorted = w.sortedRows().map((r) => w.dataset!.rows[r].label);
  assert.deepEqual(sorted.slice(0, 3), ['S06', 'S02', 'S04'], '同じ点数はもとの順');
  const miss = w.tapRank(4);
  assert.equal(miss.ok, false);
  assert.match(miss.message, /中央値はもっと右/);
  assert.equal(w.tapRank(6).part, 'median');
  assert.equal(w.currentStep(), 3);
  assert.equal(w.tapRank(1).ok, false, '今は四分位数を探す手順');
  assert.equal(w.tapRank(9).part, 'q3');
  assert.equal(w.tapRank(3).part, 'q1');
  assert.equal(w.currentStep(), 4);
  w.tapRank(11); w.tapRank(1);
  assert.equal(w.currentStep(), 5);
  assert.equal(w.answerQuiz('box-share', 0), false);
  assert.equal(w.answerQuiz('box-share', 1), true);
  assert.equal(w.quiz['box-share'].tries, 2);
  w.answerQuiz('iqr', 0);
  assert.equal(w.scenario?.completed, false);
  w.answerQuiz('whisker', 0);
};

test('シナリオ①を最初から最後まで進める（読み取り問題に全問正解で完了）', () => {
  const w = new AnalysisSession(undefined, 'box-basics');
  play(w);
  assert.equal(w.scenario?.completed, true);
  assert.equal(w.currentStep(), 6);
});

test('包括的なら四分位数は前後2人のどちらでも正解、排他的なら3番目・9番目', () => {
  const w = new AnalysisSession(undefined, 'box-basics');
  w.setDataset(loadQuiz());
  assert.deepEqual(w.expectedRanks('q1'), [3, 4]);
  assert.deepEqual(w.expectedRanks('q3'), [8, 9]);
  w.setQuartileMethod('exc');
  assert.deepEqual(w.expectedRanks('q1'), [3]);
  assert.deepEqual(w.expectedRanks('q3'), [9]);
  assert.deepEqual(w.expectedRanks('median'), [6]);
});

test('四分位数の求め方は、ぎょうざの値にも反映され、保存JSONにも残る', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.setDataset(readDataset(readFileSync(fileURLToPath(new URL('../../../../public/data/ssdse/SSDSE-C-2026.csv', import.meta.url))), 'SSDSE-C-2026.csv'));
  w.setAxes('ぎょうざ');
  const inc = w.describe()!.box;
  w.setQuartileMethod('exc');
  const exc = w.describe()!.box;
  assert.equal(inc.q1, 1680.5);
  assert.notEqual(exc.q1, inc.q1, '47市では求め方で値が変わる');
  assert.equal(exc.median, inc.median, '中央値は同じ');
  const j = JSON.parse(JSON.stringify(w.toJSON()));
  assert.equal(j.quartileMethod, 'exc');
  const r = new AnalysisSession(undefined, 'box-basics');
  r.load(j);
  assert.equal(r.quartileMethod, 'exc');
});

test('保存→読込：組み立ての進み具合と問題の答えが戻る', () => {
  const w = new AnalysisSession(undefined, 'box-basics');
  w.setDataset(loadQuiz());
  w.sortPoints(); w.tapRank(6); w.tapRank(3);
  const j = JSON.parse(JSON.stringify(w.toJSON()));
  assert.equal(j.scenario.step, 3);
  const r = new AnalysisSession(undefined, 'corr-spending');
  r.load(j);
  assert.equal(r.scenario?.id, 'box-basics');
  assert.equal(r.currentStep(), 3);
  r.attachDataset(loadQuiz());
  assert.deepEqual(r.awaitedParts(), ['q3']);
  assert.ok(SCENARIOS['box-basics']);
});
