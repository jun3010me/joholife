import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDataset } from '../csv.ts';
import { SAMPLES } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { validateSubmission } from '../submission.ts';

const load = (id: string) => {
  const s = SAMPLES[id];
  return readDataset(readFileSync(fileURLToPath(new URL(`../../../../public${s.path}`, import.meta.url))), s.fileName, { unitOf: s.unitOf });
};
/** 保存→提出（JSON文字列を経由） */
const save = (w: AnalysisSession) => JSON.parse(JSON.stringify(w.toJSON()));

const doBox = () => {
  const w = new AnalysisSession(undefined, 'box-basics');
  w.setDataset(load('quiz-scores'));
  w.sortPoints();
  for (const r of [6, 3, 9, 1, 11]) w.tapRank(r);
  w.answerQuiz('box-share', 0); w.answerQuiz('box-share', 1); w.answerQuiz('iqr', 0); w.answerQuiz('whisker', 0);
  return w;
};
const GYOZA = 'ぎょうざの支出は、平均値が中央値より大きい。宮崎市と宇都宮市は外れ値で、ほかの市より多い。';
const doGyoza = (finish = true) => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.setDataset(load('ssdse-c-2026'));
  w.setAxes('ぎょうざ'); w.changeBin(100); w.predict('mean'); w.reveal();
  w.markOutlier('宮崎市'); w.markOutlier('宇都宮市');
  if (finish) w.finish(GYOZA);
  return w;
};
const doGroups = () => {
  const w = new AnalysisSession(undefined, 'groups-test');
  w.setDataset(load('test-scores'));
  w.setAxes('点数'); w.setGroup('クラス'); w.predict('B組'); w.reveal(); w.markOutlier('B32'); w.decide('exclude');
  w.finish('外れ値の生徒は試験開始直後に退室したので除いた。除くと平均値でもB組がいちばん高い。');
  return w;
};
const doCorr = () => {
  const w = new AnalysisSession(undefined, 'corr-spending');
  w.setDataset(load('ssdse-c-2026'));
  w.setAxes('カップ麺', '炭酸飲料'); w.predict('pos'); w.reveal();
  w.finish('カップ麺の支出が多い市ほど、炭酸飲料の支出も多い傾向がある（r = 0.71）。');
  return w;
};

test('4つのシナリオとも、最後までやったファイルは合格。一文は修了証用に返す', () => {
  const box = validateSubmission(save(doBox()), 'box-basics');
  assert.equal(box.valid, true, box.message);
  assert.equal(box.sentence, null, '③箱ひげ図は一文を書く手順がない');
  const g = validateSubmission(save(doGyoza()), 'describe-gyoza');
  assert.equal(g.valid, true, g.message);
  assert.equal(g.sentence, GYOZA);
  const gr = validateSubmission(save(doGroups()), 'groups-test');
  assert.equal(gr.valid, true, gr.message);
  assert.match(gr.sentence!, /B組/);
  const c = validateSubmission(save(doCorr()), 'corr-spending');
  assert.equal(c.valid, true, c.message);
});

test('完了後に別の品目を調べてから保存しても合格（おまけをやった生徒）', () => {
  const w = doGyoza();
  w.setAxes('アイスクリーム・シャーベット'); w.predict('same'); w.reveal(); w.markOutlier('那覇市');
  assert.equal(validateSubmission(save(w), 'describe-gyoza').valid, true);
});

test('違うシナリオ・自由モード・別のシミュレータ・違うデータは、理由つきで不合格', () => {
  assert.match(validateSubmission(save(doCorr()), 'describe-gyoza').message, /「⑧2つの品目の支出に関係はある？」のシナリオです/);
  const free = new AnalysisSession();
  free.start('free', 'describe');
  assert.match(validateSubmission(save(free), 'describe-gyoza').message, /自由に分析した/);
  assert.match(validateSubmission({ simulator: 'key-exchange', log: [] }, 'describe-gyoza').message, /データ分析の保存ファイルではありません/);
  assert.equal(validateSubmission(null, 'box-basics').valid, false);
  const j = save(doGyoza());
  j.data.fileName = 'my.csv';
  assert.match(validateSubmission(j, 'describe-gyoza').message, /使っているデータが違います/);
});

test('途中までのファイルは、次の手順を教えて不合格', () => {
  const r = validateSubmission(save(doGyoza(false)), 'describe-gyoza');
  assert.equal(r.valid, false);
  assert.match(r.message, /次の手順は「わかったことを一文で書く」/);
});

test('「完了」だけ書き換えても、操作ログの証拠が足りなければ不合格', () => {
  const w = new AnalysisSession(undefined, 'describe-gyoza');
  w.setDataset(load('ssdse-c-2026'));
  w.setAxes('ぎょうざ');
  const j = save(w);
  j.scenario.completed = true;
  j.scenario.sentence = GYOZA;
  assert.match(validateSubmission(j, 'describe-gyoza').message, /階級の幅を変えて確かめる/);

  const b = save(doBox());
  b.current.quiz.iqr.correct = false;
  assert.match(validateSubmission(b, 'box-basics').message, /正解していない問題/);

  const g = save(doGroups());
  g.log = g.log.filter((e: any) => e.action !== 'outlier');
  assert.match(validateSubmission(g, 'groups-test').message, /B32/);
});

test('一文を書き換えたファイルや、空欄が残った一文は不合格', () => {
  const j = save(doCorr());
  j.scenario.sentence = '友だちの答えを写した文です。ほんとうはやっていません。';
  assert.match(validateSubmission(j, 'corr-spending').message, /一致しません/);
  const k = save(doCorr());
  k.scenario.sentence = 'カップ麺の支出が多い市ほど、炭酸飲料の支出も（　　）傾向がある。';
  assert.match(validateSubmission(k, 'corr-spending').message, /埋まっていません/);
});
