// ②伝えたいことに合うグラフはどれ？（グラフの選び方・立体のグラフ）のテスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDataset } from '../csv.ts';
import { graphData, type CatData, type ShareData } from '../graph-data.ts';
import { BLANK, GRAPH_NAMES, PURPOSES, SAMPLES, SCENARIOS, type LessonScenario } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { validateSubmission } from '../submission.ts';
import { drawGraphLesson } from '../../../components/data-analysis/graph-view.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const ssdse = () => {
  const s = SAMPLES['ssdse-c-2026'];
  return readDataset(readFileSync(root(`public${s.path}`)), s.fileName, { unitOf: s.unitOf });
};
const l = SCENARIOS['choose-graph'] as LessonScenario;

test('②は①の次。①を終えると②へ、②を終えると③箱ひげ図へ進む', () => {
  const d = SCENARIOS['data-types'] as LessonScenario;
  assert.equal(d.extra.next, 'choose-graph');
  assert.equal(l.extra.next, 'box-basics');
  assert.equal(l.steps.length, l.parts.length + 2, '手順は「読み込む」＋部分＋「一文」');
});

test('グラフ選びの部分：伝えたいこと → グラフ。正解のグラフは、伝えたいことに合っている', () => {
  const expect: Record<string, [string, string]> = {
    cmp: ['比べる', '棒グラフ'], trend: ['移り変わり', '折れ線グラフ'], share: ['割合', '円グラフ'],
    share2: ['割合', '帯グラフ'], dist: ['散らばり', 'ヒストグラム'], rel: ['関係', '散布図'],
  };
  const picks = l.parts.filter((p) => p.view.type === 'pick');
  assert.equal(picks.length, 6);
  for (const p of picks) {
    if (p.view.type !== 'pick') continue;
    const [purpose, graph] = p.questions;
    const id = purpose.id.replace('-purpose', '');
    assert.equal(PURPOSES[purpose.answer], expect[id][0], `${id}：伝えたいこと`);
    assert.equal(graph.choices[graph.answer], expect[id][1], `${id}：グラフ`);
    assert.equal(p.view.q, graph.id, '図は、グラフの問題で選んだもので描く');
    assert.deepEqual(graph.choices, p.view.kinds.map((k) => GRAPH_NAMES[k]), '選択肢と描くグラフの順番が同じ');
    // まちがいの選択肢には、そのグラフでは伝わらない理由の一言がある
    graph.choices.forEach((_, i) => assert.equal(!!graph.choiceHints?.[i], i !== graph.answer));
  }
});

test('お題の文と手順名に、答え（伝えたいことの言葉）が書かれていない', () => {
  l.parts.forEach((p, i) => {
    if (p.view.type !== 'pick') return;
    const answer = PURPOSES[p.questions[0].answer];
    const note = p.note ?? '', odai = note.slice(note.lastIndexOf('お題：'));
    assert.ok(!odai.includes(answer), `お題${i + 1}の文に「${answer}」`);
    assert.ok(!l.steps[i + 1].title.includes(answer), `手順「${l.steps[i + 1].title}」に「${answer}」`);
    assert.ok(!l.steps[i + 1].hint.includes(answer));
  });
});

test('データ：ぎょうざの上位10市（宮崎市が1位）、名古屋市・那覇市の食料の内訳（合計100％）、47市', () => {
  const ds = ssdse();
  const top = graphData(ds, { src: 'top', col: 'ぎょうざ', n: 10 }) as CatData;
  assert.equal(top.labels.length, 10);
  assert.deepEqual(top.labels.slice(0, 2), ['宮崎市', '宇都宮市']);
  assert.ok(top.values.every((v, i) => i === 0 || top.values[i - 1] >= v), '多い順');
  const sh = graphData(ds, { src: 'share', rows: ['名古屋市', '那覇市'], total: '食料（合計）', keep: 8 }) as ShareData;
  assert.equal(sh.cats.length, 9);
  assert.equal(sh.cats[0], '外食', '名古屋市でいちばん多いのは外食');
  assert.equal(sh.cats[8], 'その他');
  for (const r of sh.rows) assert.ok(Math.abs(r.pct.reduce((a, b) => a + b, 0) - 100) < 1e-9, `${r.name}：合計100％`);
  // 分類の合計を足すと、食料（合計）とほぼ同じ（四捨五入の差だけ）
  assert.ok(Math.abs(sh.rows[0].total - 1162432) <= 12);
  assert.deepEqual(sh.rows.map((r) => r.name), ['名古屋市', '那覇市']);
  const all = graphData(ds, { src: 'all', col: 'ぎょうざ' }) as CatData;
  assert.equal(all.values.length, 47);
});

test('図：どのグラフを選んでも描ける（合わないグラフも描いて「これで伝わる？」）。選ぶ前は案内だけ', () => {
  const ds = ssdse();
  for (const p of l.parts) {
    const v = p.view;
    if (v.type !== 'pick') continue;
    const none = drawGraphLesson(v, ds, 360, 360, { pick: () => undefined, correct: () => false, tilt: 1 });
    assert.match(none, /グラフを選ぶと/);
    v.kinds.forEach((k, i) => {
      for (const W of [340, 760]) {
        const svg = drawGraphLesson(v, ds, W, 380, { pick: () => i, correct: (id) => id === v.q && i === p.questions[1].answer, tilt: 1 });
        assert.ok(svg.length > 200, `${v.q} ${k}`);
        assert.ok(!/NaN|undefined|Infinity/.test(svg), `${v.q} ${k}：数値がおかしくない`);
        assert.equal(/これで伝わる/.test(svg), i !== p.questions[1].answer);
      }
    });
  }
});

test('図：仕上げ（正解ごとに書き足す）・立体の円グラフ・ほかのだまし方', () => {
  const ds = ssdse();
  const fin = l.parts.find((p) => p.view.type === 'finish')!;
  const bare = drawGraphLesson(fin.view, ds, 360, 380, { pick: () => undefined, correct: () => false, tilt: 1 });
  assert.match(bare, /あと4つ/);
  assert.ok(!bare.includes('ぎょうざの年間支出金額が多い10市'));
  const full = drawGraphLesson(fin.view, ds, 360, 380, { pick: () => undefined, correct: () => true, tilt: 1 });
  assert.ok(full.includes('ぎょうざの年間支出金額が多い10市') && full.includes('出典') && full.includes('（円）'));
  assert.ok(!full.includes('足りないもの'));

  const pie = l.parts.find((p) => p.view.type === 'pie3d')!, pv = pie.view;
  if (pv.type !== 'pie3d') throw new Error();
  assert.ok(pv.values[pv.front] < Math.max(...pv.values), '手前の項目は、実際にはいちばん多くない');
  const q = pie.questions.find((x) => x.id === pv.answer)!;
  assert.match(q.choices[q.answer], /奥/);
  for (const tilt of [0, 0.5, 1]) {
    const before = drawGraphLesson(pv, ds, 360, 380, { pick: () => undefined, correct: () => false, tilt });
    const after = drawGraphLesson(pv, ds, 360, 380, { pick: () => undefined, correct: () => true, tilt });
    assert.ok(!/NaN/.test(before + after));
    assert.ok(!before.includes('>28%<') && after.includes('>28%<'), '正解するまで割合は出さない');
  }
  const tr = l.parts.find((p) => p.view.type === 'tricks')!;
  const t0 = drawGraphLesson(tr.view, ds, 360, 380, { pick: () => undefined, correct: () => false, tilt: 1 });
  const t1 = drawGraphLesson(tr.view, ds, 360, 380, { pick: () => undefined, correct: () => true, tilt: 1 });
  assert.match(t0, /正解すると/);
  assert.ok(t1.includes('縦軸を0から') && !/NaN/.test(t1));
  // 立体の棒グラフ：実際にいちばん多いのは奥のC。でも描かれた棒は手前のAがいちばん高い（目盛りもない）
  if (tr.view.type !== 'tricks') throw new Error();
  const bv = tr.view.bar3d.values, q3 = tr.questions.find((x) => x.id === '3d-bar')!;
  assert.equal(q3.answer, bv.indexOf(Math.max(...bv)));
  assert.ok(bv[0] < Math.max(...bv), '手前のAは、実際にはいちばん多くない');
  const front = t0.slice(0, t0.indexOf('下：'));
  const heights = [...front.matchAll(/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)" fill="#2b7de9"/g)].map((m) => Number(m[1]));
  assert.equal(heights.length, 3);
  // 奥から描くので、最後の棒が手前のA
  assert.ok(heights[2] > heights[0] && heights[2] > heights[1], '見た目では手前のAがいちばん高い');
  const cut = tr.questions.find((x) => x.id === 'axis-cut')!;
  assert.match(cut.choices[cut.answer], /1\.04倍/);
  assert.equal((102 / 98).toFixed(2), '1.04');
});

test('最後まで進めて一文を書くと完了。提出すると合格し、一文が修了証に載る（課題②）', () => {
  const w = new AnalysisSession(undefined, 'choose-graph');
  w.setDataset(ssdse());
  for (const p of l.parts) for (const q of p.questions) {
    assert.equal(w.answerQuiz(q.id, (q.answer + 1) % q.choices.length), false);
    assert.equal(w.answerQuiz(q.id, q.answer), true);
  }
  assert.equal(w.currentStep(), l.steps.length - 1);
  assert.equal(w.finish(l.template), false);
  const sentence = l.template.replace(BLANK, '棒').replace(BLANK, '円').replace(BLANK, '手前が大きく見えて、正確に伝わらない');
  assert.equal(w.finish(sentence), true);
  const r = validateSubmission(JSON.parse(JSON.stringify(w.toJSON())), 'choose-graph');
  assert.equal(r.valid, true, r.message);
  assert.equal(r.sentence, sentence);
  // ほかの課題（③箱ひげ図）には出せない
  assert.match(validateSubmission(JSON.parse(JSON.stringify(w.toJSON())), 'box-basics').message, /「②伝えたいことに合うグラフはどれ？」のシナリオです/);
});
