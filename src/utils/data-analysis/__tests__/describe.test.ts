import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDataset } from '../csv.ts';
import { binWidthOptions, boxSummary, compareMeanMedian, histogram, modalBins, niceNumber, quantileInc } from '../stats.ts';
import { SAMPLES, canFinishSentence, describeTemplate } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';

const SAMPLE_C = fileURLToPath(new URL('../../../../public/data/ssdse/SSDSE-C-2026.csv', import.meta.url));
const loadC = () => readDataset(readFileSync(SAMPLE_C), 'SSDSE-C-2026.csv', { unitOf: SAMPLES['ssdse-c-2026'].unitOf });
const close = (a: number, b: number, eps: number, msg?: string) => assert.ok(Math.abs(a - b) < eps, `${msg ?? ''} ${a} ≒ ${b}`);

test('四分位数はExcelのQUARTILE.INCと同じ（教材の変数A・Bでも確かめる）', () => {
  // 教材 p.34 の変数A（20個）
  const A = [0, 3, 3, 5, 5, 6, 7, 8, 9, 9, 10, 10, 11, 13, 14, 15, 15, 18, 19, 20];
  assert.equal(quantileInc(A, 0.5), 9.5, '中央値は9.5');
  assert.equal(quantileInc(A, 0.25), 5.75);
  assert.equal(quantileInc(A, 0.75), 14.25);
  assert.equal(quantileInc([1, 2, 3, 4], 0.25), 1.75);
  const b = boxSummary(A);
  close(b.sd, Math.sqrt(30), 1e-12, '変数Aの分散は30（教材 p.36）');
  const B = [8, 8, 9, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 12, 12];
  close(boxSummary(B).sd, Math.sqrt(1.3), 1e-12, '変数Bの分散は1.3（教材 p.37）');
});

// 期待値は Python（numpy.percentile の linear ＝ QUARTILE.INC、標準偏差は ddof=0）で求めたもの
test('ぎょうざ：五数要約・外れ値（宮崎市・宇都宮市）・平均値と中央値', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.setDataset(loadC());
  w.setAxes('ぎょうざ');
  const d = w.describe()!;
  assert.equal(d.box.n, 47);
  close(d.box.mean, 1926.936170212766, 1e-9);
  close(d.box.sd, 389.14321622542633, 1e-9);
  assert.equal(d.box.min, 1243);
  assert.equal(d.box.q1, 1680.5);
  assert.equal(d.box.median, 1857);
  assert.equal(d.box.q3, 2066.5);
  assert.equal(d.box.max, 3478);
  assert.equal(d.box.upperFence, 2645.5);
  assert.equal(d.box.lowerFence, 1101.5);
  assert.equal(d.box.whiskerHigh, 2455, 'ひげの上端は、外れ値を除いた最大値（大津市）');
  assert.deepEqual(w.outlierNames().sort(), ['宇都宮市', '宮崎市'].sort());
  assert.equal(compareMeanMedian(d.box), 'mean', '外れ値に引っ張られて、平均値のほうが大きい');
});

test('アイスクリーム：外れ値は那覇市（いちばん少ない）。平均値と中央値はほぼ同じ', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.setDataset(loadC());
  w.setAxes('アイスクリーム・シャーベット');
  const d = w.describe()!;
  assert.deepEqual(w.outlierNames(), ['那覇市']);
  assert.equal(compareMeanMedian(d.box), 'same');
});

test('度数分布：階級の幅の候補と、度数（以上・未満）', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.setDataset(loadC());
  w.setAxes('ぎょうざ');
  const vals = w.describe()!.values;
  assert.deepEqual(binWidthOptions(vals), [100, 250, 500]);
  const h = histogram(vals, 250);
  assert.deepEqual(h.map((b) => b.count), [1, 1, 15, 15, 8, 5, 0, 0, 1, 1]);
  assert.equal(h[0].from, 1000);
  assert.equal(h[h.length - 1].to, 3500);
  assert.equal(h.reduce((s, b) => s + b.count, 0), 47);
  assert.deepEqual(histogram(vals, 500).map((b) => b.count), [2, 30, 13, 0, 2]);
  assert.deepEqual(modalBins(h).map((b) => b.from), [1500, 1750], '最も度数が多い階級（同数なら両方）');
  assert.deepEqual(histogram([0, 10, 20], 10).map((b) => b.count), [1, 1, 1], '境目の値は上の階級に入る（未満）');
  assert.equal(niceNumber(140), 100);
  assert.equal(niceNumber(280), 250);
});

const playGyoza = (w: AnalysisSession) => {
  assert.equal(w.currentStep(), 0);
  w.setDataset(loadC());
  assert.equal(w.currentStep(), 1);
  w.setAxes('カップ麺');
  assert.equal(w.currentStep(), 1, 'ぎょうざ以外では手順2は終わらない');
  w.setAxes('ぎょうざ');
  assert.equal(w.currentStep(), 2);
  w.predict('mean');
  assert.equal(w.prediction, null, '階級の幅を確かめる前は予想できない');
  w.changeBin(100);
  assert.equal(w.currentStep(), 3);
  assert.equal(w.reveal(), null, '予想する前は確かめられない');
  w.predict('mean');
  assert.ok(w.reveal());
  assert.equal(w.predictionCorrect(), true);
  assert.equal(w.currentStep(), 4);
  assert.equal(w.markOutlier('大津市'), false, '外れ値でない市は数えない');
  assert.equal(w.markOutlier('宮崎市'), true);
  assert.equal(w.currentStep(), 4, '外れ値は全部見つける');
  w.markOutlier('宇都宮市');
  assert.equal(w.currentStep(), 5);
  const d = w.describe()!;
  const t = describeTemplate('ぎょうざ', d.box.mean, d.box.median, w.found);
  assert.equal(t, 'ぎょうざの支出は、平均値（1,927円）が中央値（1,857円）より（　　）。宮崎市と宇都宮市は外れ値で、ほかの市より（　　）。');
  assert.equal(canFinishSentence(t), false);
  assert.equal(w.finish(t.replace('（　　）', '大きい').replace('（　　）', '多い')), true);
};

test('シナリオ①（ぎょうざ）を最初から最後まで進める', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  assert.equal(w.kind, 'describe');
  playGyoza(w);
  assert.equal(w.currentStep(), 6);
  assert.equal(w.scenario?.completed, true);
  assert.equal(w.scenario?.prediction, 'mean');
});

test('シナリオ①の完了後に別の品目を調べても進度は戻らず、記録が増える', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  playGyoza(w);
  w.setAxes('アイスクリーム・シャーベット');
  assert.equal(w.currentStep(), 6);
  w.predict('median');
  w.reveal();
  assert.equal(w.predictionCorrect(), false);
  assert.equal(w.markOutlier('那覇市'), true);
  assert.equal(w.scenario?.prediction, 'mean', '主題の予想は上書きしない');
  assert.deepEqual(w.explored.map((e) => e.x), ['ぎょうざ', 'アイスクリーム・シャーベット']);
  const ice = w.explored[1];
  assert.ok(ice.kind === 'describe');
  assert.deepEqual(ice.outliers, ['那覇市']);
});

test('保存→読込：手順・見つけた外れ値が戻る。データを読み込み直すと続きができる', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.setDataset(loadC());
  w.setAxes('ぎょうざ');
  w.changeBin(500);
  w.predict('mean');
  w.reveal();
  w.markOutlier('宮崎市');
  const j = JSON.parse(JSON.stringify(w.toJSON()));
  assert.equal(j.kind, 'describe');
  assert.equal(j.scenario.kind, 'describe');
  assert.equal(j.scenario.step, 4);
  assert.deepEqual(j.current.found, ['宮崎市']);
  const r = new AnalysisSession(undefined, 'describe-gyoza');
  r.load(j);
  assert.equal(r.currentStep(), 4);
  r.attachDataset(loadC());
  assert.equal(r.currentStep(), 4);
  r.markOutlier('宇都宮市');
  assert.equal(r.currentStep(), 5);
});

test('前の版（相関だけ）の保存ファイルも読める', () => {
  const old = {
    version: '1.0', simulator: 'data-analysis', timestamp: '2026-11-30T06:00:00Z', mode: 'scenario',
    scenario: { id: 'corr-spending', prediction: 'pos', sentence: 'カップ麺の支出が多い市ほど、炭酸飲料の支出も多い傾向がある。', completed: true, finishedAt: '2026-11-30T06:00:00Z', title: '2つの品目の支出に関係はある？', step: 5, total: 5 },
    data: { fileName: 'SSDSE-C-2026.csv' },
    current: { x: 'カップ麺', y: '炭酸飲料', prediction: 'pos', revealed: true },
    explored: [{ x: 'カップ麺', y: '炭酸飲料', r: 0.7126, p: 1.93e-8, n: 47, prediction: 'pos' }],
    seq: 7, log: [{ seq: 7, time: '2026-11-30T06:00:00Z', action: 'finish' }],
  };
  const r = new AnalysisSession(undefined, 'describe-gyoza');
  r.load(old);
  assert.equal(r.kind, 'correlation');
  assert.equal(r.currentStep(), 5);
  assert.equal(r.y, '炭酸飲料');
});

test('自由モード（1つの項目）：予想なしで記録され、外れ値もタップで確かめられる', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.start('free', 'describe');
  w.setDataset(loadC());
  w.setAxes('かき（貝）');
  w.recordFree();
  assert.equal(w.currentStep(), -1);
  const e = w.explored[0];
  assert.ok(e.kind === 'describe');
  assert.ok(e.outliers.includes('広島市'));
  assert.equal(w.markOutlier('広島市'), true);
});

test('自分のデータでは、外れ値の呼び名に名前を使わず「N行目」で記録する（保存JSONに生徒名を入れない）', () => {
  const csv = '名前,得点\n' + ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n, i) => `${n}さん,${60 + i}`).join('\n') + '\n佐藤花子,5\n';
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.start('free', 'describe');
  w.setDataset(readDataset(new TextEncoder().encode(csv), 'my.csv'));
  w.setAxes('得点');
  w.recordFree();
  assert.deepEqual(w.outlierNames(), ['8行目']);
  assert.equal(w.markOutlier('8行目'), true);
  assert.ok(!JSON.stringify(w.toJSON()).includes('佐藤'), '名前は保存JSONに入らない');
});
