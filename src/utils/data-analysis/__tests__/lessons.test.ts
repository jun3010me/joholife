// 図と問題で学ぶシナリオ（①量的・質的データ、③標準偏差、④偏差値）と、問題演習の課題番号のテスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findText, findVariable, readDataset } from '../csv.ts';
import { mean, sdP } from '../stats.ts';
import { BLANK, SAMPLES, SCENARIOS, SCENARIO_LIST, type LessonScenario } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { validateSubmission } from '../submission.ts';
import { DATA_ANALYSIS_TASKS } from '../../../components/quiz/data-analysis-tasks.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const load = (id: string) => {
  const s = SAMPLES[id];
  return readDataset(readFileSync(root(`public${s.path}`)), s.fileName, { unitOf: s.unitOf });
};
const col = (id: string, name: string) => {
  const ds = load(id), v = findVariable(ds, name)!;
  return ds.rows.map((r) => Number(r.cells[v.index]));
};
const lesson = (id: string) => SCENARIOS[id] as LessonScenario;
const choice = (sid: string, qid: string) => {
  const q = lesson(sid).parts.flatMap((p) => p.questions).find((x) => x.id === qid)!;
  return q.choices[q.answer];
};

test('アンケート：出席番号は数値の列として読まれる（コンピュータには区別がつかない）。通学手段・好きな教科は文字の列', () => {
  const ds = load('class-survey');
  assert.equal(ds.rows.length, 30);
  assert.ok(findVariable(ds, '出席番号'), '出席番号は数値の列');
  assert.equal(findVariable(ds, '通学時間')!.unit, '分');
  assert.equal(findVariable(ds, '身長')!.unit, 'cm');
  assert.ok(findText(ds, '好きな教科') && findText(ds, '通学手段'), '通学手段・好きな教科は文字の列');
  const way = findText(ds, '通学手段')!, count = new Map<string, number>();
  for (const r of ds.rows) count.set(r.cells[way.index], (count.get(r.cells[way.index]) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1])[0];
  assert.equal(top[0], choice('data-types', 'mode-way'));
  // 通学時間の平均（およそ26分）と、出席番号の平均（15.5）
  assert.equal(Math.round(mean(col('class-survey', '通学時間'))), 26);
  assert.match(choice('data-types', 'mean-time'), /26分/);
  assert.equal(mean(col('class-survey', '出席番号')), 15.5);
});

test('2つの組の小テスト：平均値はどちらも6点。分散は2と8、標準偏差は√2と√8（B組はA組の2倍）', () => {
  const ds = load('spread-scores'), g = findText(ds, 'クラス')!, v = findVariable(ds, '点数')!;
  const by = (k: string) => ds.rows.filter((r) => r.cells[g.index] === k).map((r) => Number(r.cells[v.index]));
  const a = by('A組'), b = by('B組');
  assert.deepEqual([mean(a), mean(b)], [6, 6]);
  assert.equal(b.reduce((s, x) => s + (x - 6), 0), 0, '偏差の合計は0');
  assert.deepEqual([sdP(a) ** 2, sdP(b) ** 2].map((x) => Math.round(x * 1e9) / 1e9), [2, 8]);
  assert.equal(sdP(b).toFixed(2), '2.83');
  assert.equal(sdP(a).toFixed(2), '1.41');
  assert.equal(Math.round(sdP(b) / sdP(a)), 2);
  assert.deepEqual([...b].sort((x, y) => x - y).map((x) => (x - 6) ** 2), [16, 4, 0, 4, 16]);
});

test('国語と数学：国語は平均65点・標準偏差5点、数学は平均45点・標準偏差10点（ちょうど）。S12は偏差値60と65', () => {
  const ds = load('two-subjects');
  assert.equal(ds.rows.length, 40);
  const j = col('two-subjects', '国語'), m = col('two-subjects', '数学');
  assert.deepEqual([mean(j), sdP(j), mean(m), sdP(m)], [65, 5, 45, 10]);
  const s12 = ds.rows.find((r) => r.label === 'S12')!;
  const jj = Number(s12.cells[findVariable(ds, '国語')!.index]), mm = Number(s12.cells[findVariable(ds, '数学')!.index]);
  assert.deepEqual([jj, mm], [70, 60]);
  assert.deepEqual([50 + 10 * (jj - 65) / 5, 50 + 10 * (mm - 45) / 10], [60, 65]);
  assert.equal(choice('deviation-score', 'score-j'), '60');
  assert.equal(choice('deviation-score', 'score-m'), '65');
});

/** 図と問題で学ぶシナリオを、最後まで進める */
const play = (id: string, sentence?: string) => {
  const l = lesson(id), w = new AnalysisSession(undefined, id);
  assert.equal(w.isLesson, true);
  assert.equal(w.currentStep(), 0);
  assert.equal(w.lessonPart(), -1);
  w.setDataset(load(l.sample));
  assert.equal(w.currentStep(), 1);
  l.parts.forEach((p, i) => {
    assert.equal(w.lessonPart(), i);
    // まだ進んでいない部分の問題には答えられない
    const later = l.parts[i + 1]?.questions[0];
    if (later) assert.equal(w.answerQuiz(later.id, later.answer), false);
    p.questions.forEach((q) => {
      const wrong = (q.answer + 1) % q.choices.length;
      assert.equal(w.answerQuiz(q.id, wrong), false);
      assert.equal(w.answerQuiz(q.id, q.answer), true);
    });
  });
  assert.equal(w.currentStep(), l.steps.length - 1, '最後は一文を書く手順');
  assert.equal(w.scenario?.completed, false, '問題に全部正解しただけでは完了しない');
  assert.equal(w.finish(l.template), false, '（　　）が残っていると完了できない');
  const text = sentence ?? l.template.replaceAll(BLANK, '大きい');
  assert.equal(w.finish(text), true);
  assert.equal(w.currentStep(), l.steps.length);
  return w;
};

test('①③④：部分ごとに問題に正解すると次に進み、最後に一文を書いて完了。提出すると合格し、一文が修了証に載る', () => {
  for (const id of ['data-types', 'spread-sd', 'deviation-score']) {
    const l = lesson(id);
    assert.equal(l.steps.length, l.parts.length + 2, `${id}：手順は「読み込む」＋部分＋「一文」`);
    const w = play(id);
    const r = validateSubmission(JSON.parse(JSON.stringify(w.toJSON())), id);
    assert.equal(r.valid, true, `${id}：${r.message}`);
    assert.equal(r.sentence, w.scenario?.sentence);
  }
});

test('①③④：保存→読込で続きから。問題を書き換えたファイルや途中のファイルは不合格', () => {
  const w = new AnalysisSession(undefined, 'spread-sd');
  w.setDataset(load('spread-scores'));
  w.answerQuiz('mean-ab', 0); w.answerQuiz('spread-ab', 1);
  const saved = JSON.parse(JSON.stringify(w.toJSON()));
  const r = new AnalysisSession();
  r.load(saved);
  r.attachDataset(load('spread-scores'));
  assert.equal(r.currentStep(), 2);
  assert.equal(r.lessonPart(), 1);
  assert.match(validateSubmission(saved, 'spread-sd').message, /次の手順は「平均からのずれ（偏差）を見る」/);

  const done = JSON.parse(JSON.stringify(play('deviation-score').toJSON()));
  const forged = JSON.parse(JSON.stringify(done));
  forged.log = forged.log.filter((e: any) => !(e.action === 'quiz' && String(e.id).startsWith('score-')));
  assert.match(validateSubmission(forged, 'deviation-score').message, /偏差値を求める/);
  const forged2 = JSON.parse(JSON.stringify(done));
  forged2.current.quiz['z-m'].correct = false;
  assert.match(validateSubmission(forged2, 'deviation-score').message, /正解していない問題/);
});

test('問題演習の課題は①〜⑬の13個。番号・シナリオ・一覧（index.yaml と categoryConfig）がそろっている', () => {
  assert.deepEqual(DATA_ANALYSIS_TASKS.map((t) => t.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => `data-analysis-${i}`));
  const yaml = readFileSync(root('public/questions/index.yaml'), 'utf-8');
  const page = readFileSync(root('src/pages/quiz/index.astro'), 'utf-8');
  DATA_ANALYSIS_TASKS.forEach((t, i) => {
    const s = SCENARIOS[t.scenarioId];
    assert.equal(s, SCENARIO_LIST[i], `${t.id} はシナリオの${i + 1}番目`);
    assert.ok(t.title.includes(s.title), `${t.id}：課題名にシナリオ名「${s.title}」が入っている`);
    assert.ok(yaml.includes(`- id: ${t.id}\n  title: ${t.title}\n`), `${t.id} が index.yaml にある`);
    assert.ok(page.includes(`'${t.id}'`), `${t.id} が categoryConfig にある`);
    assert.ok(readFileSync(root(`src/pages/quiz/${t.id}.astro`), 'utf-8').includes(`taskById('${t.id}')`));
  });
});
