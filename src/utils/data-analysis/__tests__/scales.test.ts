// ⑪その計算、意味ある？（4つの尺度）のテスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findText, findVariable, readDataset } from '../csv.ts';
import { mean, median } from '../stats.ts';
import { BLANK, SAMPLES, SCENARIOS, type LessonScenario } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { validateSubmission } from '../submission.ts';
import { drawLesson } from '../../../components/data-analysis/lesson-view.ts';
import { scalesTable } from '../../../components/data-analysis/scale-view.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const load = (id: string) => {
  const s = SAMPLES[id];
  return readDataset(readFileSync(root(`public${s.path}`)), s.fileName, { unitOf: s.unitOf });
};
const col = (id: string, name: string) => {
  const ds = load(id), v = findVariable(ds, name)!;
  return ds.rows.map((r) => Number(r.cells[v.index]));
};
const l = SCENARIOS.scales as LessonScenario;
const q = Object.fromEntries(l.parts.flatMap((p) => p.questions).map((x) => [x.id, x]));
const ans = (id: string) => q[id].choices[q[id].answer];

test('アンケート2：①と同じ30人（出席番号・通学手段・好きな教科・通学時間が同じ）に、満足度と気温を足したもの', () => {
  const a = load('class-survey'), b = load('scale-survey');
  assert.equal(b.rows.length, 30);
  for (const name of ['出席番号', '通学時間']) assert.deepEqual(col('scale-survey', name), col('class-survey', name), name);
  for (const name of ['通学手段', '好きな教科']) {
    const ta = findText(a, name)!, tb = findText(b, name)!;
    assert.deepEqual(b.rows.map((r) => r.cells[tb.index]), a.rows.map((r) => r.cells[ta.index]), name);
  }
  assert.equal(findVariable(b, '気温')!.unit, '℃');
  assert.equal(findVariable(b, '通学時間')!.unit, '分');
  assert.equal(mean(col('scale-survey', '出席番号')), 15.5, '①と同じく、出席番号の平均は15.5');
});

test('満足度は1〜5で、中央値4・平均値3.6。気温には0℃とマイナスの日がある', () => {
  const sat = col('scale-survey', '満足度');
  assert.ok(sat.every((x) => Number.isInteger(x) && x >= 1 && x <= 5));
  assert.equal(median(sat), 4);
  assert.equal(mean(sat), 3.6);
  assert.match(q['sc-mean'].text, /3\.6/);
  const t = col('scale-survey', '気温');
  assert.ok(t.includes(0) && t.some((x) => x < 0), '0℃とマイナスの気温がある');
  assert.ok(t.includes(5) && t.includes(10), '問題に出す5℃と10℃の日がある');
});

test('⑥のぎょうざ：宮崎市3,478円・高知市1,243円で、約2.8倍（SSDSE-Cの値と合っている）', () => {
  const ds = load('ssdse-c-2026'), v = findVariable(ds, 'ぎょうざ')!;
  const rows = ds.rows.filter((r) => r.label !== '全国').map((r) => ({ city: r.label, yen: Number(r.cells[v.index]) }));
  rows.sort((x, y) => y.yen - x.yen);
  assert.deepEqual([rows[0], rows[rows.length - 1]], [{ city: '宮崎市', yen: 3478 }, { city: '高知市', yen: 1243 }]);
  assert.equal((3478 / 1243).toFixed(1), '2.8');
  assert.match(q['sc-yen'].text, /3,478円.*1,243円/);
  assert.equal(ans('sc-yen'), '約2.8倍');
});

test('答え：満足度は順序、通学手段・出席番号は名義、気温・偏差値は間隔、支出金額は比例。「何倍」は比例尺度だけ', () => {
  assert.equal(ans('sc-sat'), '順序尺度');
  assert.equal(ans('sc-way'), '名義尺度');
  assert.equal(ans('sc-center'), '中央値');
  assert.match(ans('sc-mean'), /1つ分の差がどこも同じ/);
  assert.equal(ans('sc-temp'), '間隔尺度');
  assert.match(ans('sc-temp-x2'), /^言えない/);
  assert.equal(ans('sc-time-x2'), '言える');
  assert.equal(ans('sc-no'), '名義尺度');
  assert.equal(ans('sc-rank'), '順序尺度');
  assert.equal(ans('sc-dev'), '間隔尺度');
  assert.equal(ans('sc-dev-x2'), '言えない');
  assert.equal(ans('sc-yen-kind'), '比例尺度');
  assert.equal(ans('sc-t-ratio'), '比例尺度だけ');
  assert.match(ans('sc-next'), /クロス集計/);
});

test('図：どの図もスマホ幅とPC幅で描ける。偏差値0の位置は、尺度の問題に正解してから出る', () => {
  const ds = load('scale-survey');
  for (const p of l.parts) for (const W of [340, 760]) for (const ok of [false, true]) {
    const pick = { pick: () => undefined, correct: () => ok, tilt: 1 };
    const svg = drawLesson(p.view, ds, W, 380, ok, pick);
    if (p.view.type === 'scales') { assert.equal(svg, ''); continue; }
    assert.ok(svg.length > 300 && !/NaN|undefined|Infinity/.test(svg), `${p.view.type} ${W} ${ok}`);
  }
  const ruler = l.parts[3].view;
  assert.equal(ruler.type, 'ruler');
  const draw = (ok: boolean) => drawLesson(ruler, ds, 340, 380, ok, { pick: () => undefined, correct: () => ok, tilt: 1 });
  assert.doesNotMatch(draw(false), /標準偏差5個分低い/);
  assert.match(draw(true), /標準偏差5個分低い/);
  assert.match(drawLesson(l.parts[0].view, ds, 340, 380, false), /中央値 4.*平均値 3\.6/s);
});

test('表：「同じか・違うか」はいつも出て、ほかの列は正解するごとに埋まる', () => {
  const v = l.parts[5].view;
  if (v.type !== 'scales') throw new Error();
  const count = (h: string, cls: string) => (h.match(new RegExp(`class="${cls}"`, 'g')) ?? []).length;
  const none = scalesTable(v, () => false);
  assert.equal(count(none, 'da-scale-q'), 12, '3列×4尺度は？');
  const order = scalesTable(v, (id) => id === v.reveal.order);
  assert.equal(count(order, 'da-scale-q'), 8);
  const all = scalesTable(v, () => true);
  assert.equal(count(all, 'da-scale-q'), 0);
  assert.equal(count(all, 'da-scale-ok'), 10, '✓は 1+2+3+4');
  assert.equal(count(all, 'da-scale-ng'), 6);
});

test('最後まで進めて一文を書くと完了。提出すると合格し、一文が修了証に載る（課題⑪）', () => {
  assert.equal(l.steps.length, l.parts.length + 2);
  const w = new AnalysisSession(undefined, 'scales');
  w.setDataset(load('scale-survey'));
  for (const p of l.parts) for (const x of p.questions) {
    assert.equal(w.answerQuiz(x.id, (x.answer + 1) % x.choices.length), false);
    assert.equal(w.answerQuiz(x.id, x.answer), true);
  }
  assert.equal(w.currentStep(), l.steps.length - 1);
  const sentence = l.template.replace(BLANK, '比例').replace(BLANK, '間隔');
  assert.equal(w.finish(sentence), true);
  const r = validateSubmission(JSON.parse(JSON.stringify(w.toJSON())), 'scales');
  assert.equal(r.valid, true, r.message);
  assert.equal(r.sentence, sentence);
});
