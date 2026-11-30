import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { groupColumns, readDataset } from '../csv.ts';
import { binWidthOptions, histogram } from '../stats.ts';
import { SAMPLES, canFinishSentence, groupTemplate } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';

const FILE = fileURLToPath(new URL('../../../../public/data/sample/test-scores.csv', import.meta.url));
const loadScores = () => readDataset(readFileSync(FILE), 'test-scores.csv', { unitOf: SAMPLES['test-scores'].unitOf });
const close = (a: number, b: number, eps: number, msg?: string) => assert.ok(Math.abs(a - b) < eps, `${msg ?? ''} ${a} ≒ ${b}`);

const grouped = () => {
  const w = new AnalysisSession(undefined, 'groups-test');
  w.setDataset(loadScores());
  w.setAxes('点数');
  w.setGroup('クラス');
  return w;
};

test('架空データ：6クラス×40人、文字の列（クラス・備考）とグループに使える列', () => {
  const ds = loadScores();
  assert.equal(ds.encoding, 'UTF-8');
  assert.equal(ds.rows.length, 240);
  assert.deepEqual(ds.variables.map((v) => v.name), ['点数']);
  assert.equal(ds.variables[0].unit, '点');
  assert.deepEqual(ds.texts.map((t) => t.name), ['生徒番号', 'クラス', '備考']);
  assert.equal(ds.rows[0].label, 'A01', '点の名前は生徒番号');
  assert.deepEqual(groupColumns(ds).map((t) => t.name), ['クラス'], '生徒番号（点の名前）と、種類の多い備考はグループに使わない');
});

// データに入れた仕掛け（public/data/sample/README.md）が成り立っていることを確かめる
test('仕掛け：B組は中央値がいちばん高いが、平均値は3番目。外れ値はB32（0点）だけ', () => {
  const w = grouped();
  const gs = w.groups()!;
  assert.deepEqual(gs.map((g) => g.name), ['A組', 'B組', 'C組', 'D組', 'E組', 'F組']);
  assert.ok(gs.every((g) => g.box.n === 40));
  const B = gs.find((g) => g.name === 'B組')!;
  assert.equal(B.box.median, 75);
  close(B.box.mean, 71.6, 1e-9);
  assert.deepEqual(w.topGroups(), { mean: 'C組', median: 'B組' });
  const byMean = [...gs].sort((a, b) => b.box.mean - a.box.mean).map((g) => g.name);
  assert.equal(byMean.indexOf('B組'), 2, 'B組の平均値は3番目');
  assert.deepEqual(w.outlierNames(), ['B32']);
  const note = w.dataset!.rows[w.outlierRows()[0]].cells[3];
  assert.match(note, /体調不良/);
});

test('B32を除くと、B組の平均値（73.44点）がいちばん高くなる。除いた行は呼び名で記録する', () => {
  const w = grouped();
  w.setExcluded('B32', true);
  const B = w.groups()!.find((g) => g.name === 'B組')!;
  assert.equal(B.box.n, 39);
  close(B.box.mean, 73.44, 0.005);
  assert.deepEqual(w.topGroups(), { mean: 'B組', median: 'B組' });
  assert.deepEqual(w.outlierNames(), ['B32'], '外れ値の判定は、除いた行も含めて行う（見つける手順のため）');
  assert.equal(w.describe()!.box.n, 239, '全体の計算からも除く');
  w.setExcluded('B32', false);
  assert.equal(w.describe()!.box.n, 240);
});

test('点数の階級の幅は 5・10・25、10点刻みなら0点から始まる', () => {
  const vals = grouped().describe()!.values;
  assert.deepEqual(binWidthOptions(vals), [5, 10, 25]);
  const h = histogram(vals, 10);
  assert.equal(h[0].from, 0);
  assert.equal(h[h.length - 1].to, 110, '100点は「100以上110未満」に入る');
});

const playGroups = (w: AnalysisSession) => {
  assert.equal(w.currentStep(), 0);
  w.setDataset(loadScores());
  assert.equal(w.currentStep(), 1);
  w.setAxes('点数');
  assert.equal(w.currentStep(), 1, 'グループを選ぶまで手順2は終わらない');
  w.setGroup('クラス');
  assert.equal(w.currentStep(), 2);
  w.predict('Z組');
  assert.equal(w.prediction, null, 'ないグループは予想できない');
  w.predict('B組');
  assert.ok(w.reveal());
  assert.equal(w.predictionCorrect(), null, 'どのクラスがいちばんかは、平均値と中央値で分かれるので正誤を決めない');
  assert.equal(w.currentStep(), 3);
  w.decide('exclude');
  assert.equal(w.decision, null, '外れ値を見つける前は決められない');
  assert.equal(w.markOutlier('B01'), false);
  assert.equal(w.markOutlier('B32'), true);
  assert.equal(w.currentStep(), 4);
  w.decide('exclude');
  assert.deepEqual(w.excluded, ['B32']);
  assert.equal(w.currentStep(), 5);
  assert.deepEqual(w.topGroups(), { mean: 'B組', median: 'B組' }, '除いた後');
  const top = w.topGroups(true)!;
  assert.deepEqual(top, { mean: 'C組', median: 'B組' }, '除く前');
  const t = groupTemplate(top.mean, top.median, w.decision);
  assert.equal(t, '平均値ではC組、中央値ではB組がいちばん高かった。外れ値の生徒は（　　）ので、計算から除いた。除いて比べると、平均値でも（　　）がいちばん高くなった。');
  assert.equal(canFinishSentence(t), false);
  assert.equal(w.finish('外れ値の生徒は試験開始直後に体調不良で退室したので除いた。除くと平均値でもB組がいちばん高くなった。'), true);
};

test('シナリオ③を最初から最後まで進める', () => {
  const w = new AnalysisSession(undefined, 'groups-test');
  playGroups(w);
  assert.equal(w.currentStep(), 6);
  assert.equal(w.scenario?.prediction, 'B組');
});

test('外れ値を除かないと決めても進める（理由を一文に書く）', () => {
  const w = grouped();
  w.predict('C組'); w.reveal(); w.markOutlier('B32');
  w.decide('keep');
  assert.deepEqual(w.excluded, []);
  assert.equal(w.currentStep(), 5);
  assert.equal(groupTemplate('C組', 'B組', 'keep'), '平均値ではC組、中央値ではB組がいちばん高かった。外れ値の生徒は（　　）ので、計算に入れたまま比べた。');
});

test('保存→読込：グループ・除いた生徒・判断が戻る', () => {
  const w = grouped();
  w.predict('B組'); w.reveal(); w.markOutlier('B32'); w.decide('exclude');
  const j = JSON.parse(JSON.stringify(w.toJSON()));
  assert.equal(j.current.group, 'クラス');
  assert.deepEqual(j.current.excluded, ['B32']);
  assert.equal(j.current.decision, 'exclude');
  assert.equal(j.scenario.step, 5);
  const r = new AnalysisSession();
  r.load(j);
  assert.equal(r.currentStep(), 5);
  r.attachDataset(loadScores());
  assert.equal(r.currentStep(), 5);
  assert.deepEqual(r.topGroups(), { mean: 'B組', median: 'B組' });
});

test('グループを変えると予想はやり直し。シナリオ①・②ではグループを使わない', () => {
  const w = grouped();
  w.predict('B組'); w.reveal();
  w.setGroup(null);
  assert.equal(w.prediction, null);
  assert.equal(w.currentStep(), 1);
  const c = new AnalysisSession(undefined, 'corr-spending');
  c.setGroup('クラス');
  assert.equal(c.group, null);
});
