import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SORT_SCENARIOS, scenarioById, checkSort, answerSort, answerQuiz, currentStep, solvedPlacement,
  type SortStep, type Placement,
} from '../scenarios.ts';
import { buildSaveData, recordProgress, readSortRecord, readSaveData, validateSortLocal, validateSortSave } from '../record.ts';
import { SCENARIO_ID_RE } from '../../joholife-storage/progress.ts';
import type { StorageLike } from '../../joholife-storage/keys.ts';

class MemStore implements StorageLike {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

const sortSteps = () => SORT_SCENARIOS.flatMap((sc) => sc.steps.filter((s): s is SortStep => s.kind === 'sort'));

/** シナリオを最後まで正しく進める */
function solveAll(id: string): boolean[] {
  const sc = scenarioById(id)!;
  const done = sc.steps.map(() => false);
  sc.steps.forEach((st, i) => {
    const r = st.kind === 'sort'
      ? answerSort(sc, done, i, solvedPlacement(st))
      : answerQuiz(sc, done, i, st.choices.findIndex((c) => c.correct));
    assert.equal(r.correct, true, `${id} 手順${i + 1}`);
  });
  return done;
}

test('シナリオIDは共通ルールの形で、重ならない', () => {
  const ids = SORT_SCENARIOS.map((s) => s.id);
  assert.deepEqual(ids, ['thing-or-info', 'media-kind', 'comm-forms', 'rights-and-ip', 'organize-info', 'pictogram-color', 'universal-design']);
  for (const id of ids) assert.match(id, SCENARIO_ID_RE);
  assert.equal(new Set(ids).size, ids.length);
});

test('問題は、正解がちょうど1つで、まちがいの選択肢にはどれも助言がある', () => {
  for (const sc of SORT_SCENARIOS) for (const st of sc.steps) {
    if (st.kind !== 'quiz') continue;
    assert.equal(st.choices.filter((c) => c.correct).length, 1, st.text);
    for (const c of st.choices) if (!c.correct) assert.ok(c.why, `${st.text}：${c.text}`);
  }
});

test('仕分けのカードは、正しい箱があり、IDが重ならず、境目のカードにはひとことがある', () => {
  for (const st of sortSteps()) {
    const bins = new Set(st.bins.map((b) => b.id));
    const ids = st.cards.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, st.text);
    for (const c of st.cards) {
      assert.ok(c.ok.length > 0 && c.ok.every((b) => bins.has(b)), `${st.text}：${c.label}`);
      assert.ok(c.miss, c.label);
      if (c.ok.length > 1) assert.ok(c.note, `境目のカード「${c.label}」には、ほかの見方を書く`);
    }
    // どの箱にも、正しいカードが少なくとも1枚ある（からっぽの箱を作らない）
    for (const b of st.bins) assert.ok(st.cards.some((c) => c.ok.includes(b.id)), `${st.text}：${b.label}`);
  }
});

test('どのシナリオにも、境目で迷うカードがある', () => {
  for (const sc of SORT_SCENARIOS) {
    const boundary = sc.steps.some((s) => s.kind === 'sort' && s.cards.some((c) => c.ok.length > 1 || c.ok.includes('both')));
    assert.ok(boundary, sc.id);
  }
});

test('答え合わせ：置いていないカードがあると判定しない', () => {
  const sc = scenarioById('thing-or-info')!;
  const st = sc.steps[0] as SortStep;
  const done = sc.steps.map(() => false);
  const half: Placement = Object.fromEntries(st.cards.slice(0, 3).map((c) => [c.id, c.ok[0]]));
  const r = answerSort(sc, done, 0, half);
  assert.equal(r.correct, false);
  assert.match(r.message, /まだ箱に入れていないカードが5枚/);
  assert.equal(done[0], false);
});

test('答え合わせ：まちがったカードを教え、そのカードの助言を出す', () => {
  const sc = scenarioById('thing-or-info')!;
  const st = sc.steps[0] as SortStep;
  const done = sc.steps.map(() => false);
  const p = solvedPlacement(st);
  p.eraser = 'info';
  p.weather = 'thing';
  const r = answerSort(sc, done, 0, p);
  assert.equal(r.correct, false);
  assert.deepEqual(new Set(r.wrong), new Set(['eraser', 'weather']));
  assert.match(r.message, /2枚、ちがう箱/);
  assert.equal(done[0], false);
  assert.deepEqual(checkSort(st, p).wrong.sort(), ['eraser', 'weather']);
});

test('境目のカードは、どちらの箱でも正解', () => {
  const sc = scenarioById('media-kind')!;
  const i = sc.steps.findIndex((s) => s.kind === 'sort' && s.cards.some((c) => c.id === 'smartphone'));
  const st = sc.steps[i] as SortStep;
  for (const bin of ['transmission', 'record']) {
    const p = { ...solvedPlacement(st), smartphone: bin };
    assert.equal(checkSort(st, p).correct, true, bin);
  }
  assert.deepEqual(checkSort(st, { ...solvedPlacement(st), smartphone: 'expression' }).wrong, ['smartphone']);
});

test('手順は上から順番。今の手順でなければ答えても進まない', () => {
  const sc = scenarioById('thing-or-info')!;
  const done = sc.steps.map(() => false);
  const quiz = sc.steps[1];
  assert.equal(quiz.kind, 'quiz');
  if (quiz.kind === 'quiz') assert.equal(answerQuiz(sc, done, 1, quiz.choices.findIndex((c) => c.correct)).correct, false);
  assert.equal(currentStep(done), 0);
});

test('どのシナリオも、最後まで進められる', () => {
  for (const sc of SORT_SCENARIOS) {
    const done = solveAll(sc.id);
    assert.ok(done.every(Boolean));
    assert.equal(currentStep(done), -1);
  }
});

test('記録と保存JSON：途中は doing、全部クリアで done。提出の判定も通る', () => {
  const store = new MemStore();
  const sc = scenarioById('media-kind')!;
  const half = sc.steps.map((_, i) => i < 2);
  recordProgress(store, sc.id, half, 1);
  assert.equal(readSortRecord(store, sc.id)?.status, 'doing');
  assert.equal(validateSortLocal(store, sc.id).valid, false);
  assert.match(validateSortLocal(store, sc.id).message, /手順3/);

  const done = solveAll(sc.id);
  recordProgress(store, sc.id, done, 2);
  assert.equal(readSortRecord(store, sc.id)?.status, 'done');
  const ok = validateSortLocal(store, sc.id);
  assert.equal(ok.valid, true);
  assert.equal(ok.misses, 2);

  const saved = buildSaveData(sc.id, done, 0);
  assert.equal(validateSortSave(sc.id, saved).valid, true);
  assert.equal(validateSortSave('thing-or-info', saved).valid, false);
  assert.equal(validateSortSave(sc.id, { simulator: 'bit-signal' }).valid, false);
});

test('保存JSONは、手順の数がちがったり、とちゅうに抜けがあったりすると読まない', () => {
  const sc = scenarioById('thing-or-info')!;
  const good = buildSaveData(sc.id, sc.steps.map((_, i) => i < 3), 0);
  assert.deepEqual(readSaveData(good, sc.id)?.done.filter(Boolean).length, 3);
  const short = buildSaveData(sc.id, [true, true], 0);
  assert.equal(readSaveData(short, sc.id), null);
  const gap = buildSaveData(sc.id, sc.steps.map((_, i) => i !== 1), 0);
  assert.equal(readSaveData(gap, sc.id), null);
});

test('表（grid）に並べる手順は、箱の数が行×列で、見出しがそろっている', () => {
  const grids = sortSteps().filter((st) => st.grid);
  assert.ok(grids.length >= 2, '③には2×2の表の手順が2つある');
  for (const st of grids) {
    const g = st.grid!;
    assert.equal(st.bins.length, g.rows.length * g.cols.length, st.text);
    assert.ok(g.rows.every(Boolean) && g.cols.every(Boolean), st.text);
  }
});

test('③：2×2の表は、上の行が対面・左の列が同期の順に並ぶ', () => {
  const sc = scenarioById('comm-forms')!;
  const st = sc.steps.find((s): s is SortStep => s.kind === 'sort' && !!s.grid)!;
  assert.deepEqual(st.bins.map((b) => b.id), ['face-sync', 'face-async', 'remote-sync', 'remote-async']);
  assert.match(st.grid!.cols[0], /同期/);
  assert.match(st.grid!.cols[1], /非同期/);
  assert.match(st.grid!.rows[0], /対面/);
  assert.match(st.grid!.rows[1], /リモート/);
});

test('③：LINEは同期・非同期のどちらに置いても正解。対面のマスはまちがい', () => {
  const sc = scenarioById('comm-forms')!;
  const st = sc.steps.find((s): s is SortStep => s.kind === 'sort' && s.cards.some((c) => c.id === 'line'))!;
  for (const bin of ['remote-sync', 'remote-async']) assert.equal(checkSort(st, { ...solvedPlacement(st), line: bin }).correct, true, bin);
  assert.deepEqual(checkSort(st, { ...solvedPlacement(st), line: 'face-sync' }).wrong, ['line']);
});

test('③：授業の録画を「同期」に置くと、まちがいとして助言が出る', () => {
  const sc = scenarioById('comm-forms')!;
  const done = sc.steps.map(() => false);
  const i = sc.steps.findIndex((s) => s.kind === 'sort' && s.cards.some((c) => c.id === 'record'));
  for (let k = 0; k < i; k++) done[k] = true;
  const st = sc.steps[i] as SortStep;
  const r = answerSort(sc, done, i, { ...solvedPlacement(st), record: 'remote-sync' });
  assert.equal(r.correct, false);
  assert.deepEqual(r.wrong, ['record']);
  assert.match(r.message, /録画/);
});

test('②を終えると③へ進める', () => {
  assert.equal(scenarioById('media-kind')!.next?.href, '/info-sort?scenario=comm-forms');
});

test('④：人を守る権利→著作権→産業財産権の順に並ぶ', () => {
  const sc = scenarioById('rights-and-ip')!;
  const bins = sc.steps.filter((s): s is SortStep => s.kind === 'sort').map((s) => s.bins.map((b) => b.id).join(','));
  assert.deepEqual(bins, ['portrait,privacy,publicity', 'safe,out', 'patent,utility-model,design,trademark']);
  assert.equal(scenarioById('comm-forms')!.next?.href, '/info-sort?scenario=rights-and-ip');
});

test('④：アニメの画像をアイコンにするのはアウト、授業のコピーはセーフ', () => {
  const sc = scenarioById('rights-and-ip')!;
  const st = sc.steps.find((s): s is SortStep => s.kind === 'sort' && s.bins.some((b) => b.id === 'safe'))!;
  const ok = (id: string) => st.cards.find((c) => c.id === id)!.ok;
  assert.deepEqual(ok('anime-icon'), ['out']);
  assert.deepEqual(ok('class-copy'), ['safe']);
  assert.deepEqual(checkSort(st, { ...solvedPlacement(st), 'anime-icon': 'safe' }).wrong, ['anime-icon']);
});

test('⑤：整理の5つの基準（LATCH）と、抽象化・可視化・構造化の箱がある', () => {
  const sc = scenarioById('organize-info')!;
  const bins = sc.steps.filter((s): s is SortStep => s.kind === 'sort').map((s) => s.bins.map((b) => b.id).join(','));
  assert.deepEqual(bins, ['location,alphabet,time,category,hierarchy', 'abstraction,visualization,structuring']);
  assert.equal(scenarioById('rights-and-ip')!.next?.href, '/info-sort?scenario=organize-info');
});

test('⑤：色分けした路線図は、抽象化でも可視化でも正解', () => {
  const sc = scenarioById('organize-info')!;
  const st = sc.steps.find((s): s is SortStep => s.kind === 'sort' && s.cards.some((c) => c.id === 'colored-map'))!;
  for (const bin of ['abstraction', 'visualization']) assert.equal(checkSort(st, { ...solvedPlacement(st), 'colored-map': bin }).correct, true, bin);
  assert.deepEqual(checkSort(st, { ...solvedPlacement(st), 'colored-map': 'structuring' }).wrong, ['colored-map']);
});

test('⑥：色の意味（赤・黄・緑・青）と、だれにでも伝わるかの箱がある', () => {
  const sc = scenarioById('pictogram-color')!;
  const bins = sc.steps.filter((s): s is SortStep => s.kind === 'sort').map((s) => s.bins.map((b) => b.id).join(','));
  assert.deepEqual(bins, ['red,yellow,green,blue', 'clear,hard']);
  assert.equal(scenarioById('organize-info')!.next?.href, '/info-sort?scenario=pictogram-color');
});

test('⑥：色だけで区別した線は「伝わりにくい」、ピクトグラムだけの案内はどちらでも正解', () => {
  const sc = scenarioById('pictogram-color')!;
  const st = sc.steps.find((s): s is SortStep => s.kind === 'sort' && s.bins.some((b) => b.id === 'hard'))!;
  assert.deepEqual(checkSort(st, { ...solvedPlacement(st), 'line-color': 'clear' }).wrong, ['line-color']);
  for (const bin of ['clear', 'hard']) assert.equal(checkSort(st, { ...solvedPlacement(st), 'picto-only': bin }).correct, true, bin);
});

test('⑦：バリアフリーとユニバーサルデザイン、見ただけでわかるかの箱がある', () => {
  const sc = scenarioById('universal-design')!;
  const bins = sc.steps.filter((s): s is SortStep => s.kind === 'sort').map((s) => s.bins.map((b) => b.id).join(','));
  assert.deepEqual(bins, ['barrier-free,universal', 'easy,confusing']);
  assert.equal(scenarioById('pictogram-color')!.next?.href, '/info-sort?scenario=universal-design');
});

test('⑦：あとから付けたスロープはバリアフリー、駅のエレベーターはどちらでも正解', () => {
  const sc = scenarioById('universal-design')!;
  const st = sc.steps.find((s): s is SortStep => s.kind === 'sort' && s.bins.some((b) => b.id === 'barrier-free'))!;
  assert.deepEqual(checkSort(st, { ...solvedPlacement(st), slope: 'universal' }).wrong, ['slope']);
  for (const bin of ['barrier-free', 'universal']) assert.equal(checkSort(st, { ...solvedPlacement(st), elevator: bin }).correct, true, bin);
});
