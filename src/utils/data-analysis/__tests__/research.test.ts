// ⑭自分で問いを立てて分析しよう・SSDSE-B／E・行の絞り込みのテスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { applyFilter, filterOptions, findVariable, readDataset } from '../csv.ts';
import { SAMPLES, SCENARIOS, SCENARIO_LIST, prefUnit, type ResearchScenario } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';
import { LIMITS, MAX_RESULTS, emptyResearch, filterLabel, loadResearch, missing, reportBlocks, researchStep, resultNumbers, type CorrelationResult, type DescribeResult } from '../research.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const load = (id: string) => {
  const s = SAMPLES[id];
  return readDataset(readFileSync(root(`public${s.path}`)), s.fileName, { unitOf: s.unitOf });
};
const R = SCENARIOS['my-research'] as ResearchScenario;

test('SSDSE-E：47都道府県（「全国」は除く）、Shift_JISのまま読める。単位は項目名からわかるものだけ', () => {
  const ds = load('ssdse-e-2026');
  assert.equal(ds.encoding, 'Shift_JIS');
  assert.equal(ds.rows.length, 47);
  assert.equal(ds.dropped, 1);
  assert.equal(ds.rows[0].label, '北海道');
  assert.equal(ds.rows[46].label, '沖縄県');
  assert.equal(findVariable(ds, '総人口')!.unit, '人');
  assert.equal(findVariable(ds, '食料費（二人以上の世帯）')!.unit, '円');
  assert.equal(findVariable(ds, '合計特殊出生率')!.unit, '');
  assert.equal(filterOptions(ds), null, '1都道府県1行なので、絞り込みはいらない');
});

test('SSDSE-B：47都道府県×12年度。年度で絞ると47行、都道府県で絞ると12年分', () => {
  const ds = load('ssdse-b-2026');
  assert.equal(ds.rows.length, 47 * 12);
  const fo = filterOptions(ds)!;
  assert.ok(fo, '同じ都道府県が何行もあるので、絞り込みの選択肢がある');
  assert.equal(fo.years[0], '2023', '年度は新しい順');
  assert.equal(fo.years.length, 12);
  assert.equal(fo.labels.length, 47);
  assert.equal(fo.labelCol, '都道府県');
  const y = applyFilter(ds, { col: '年度', value: '2023' });
  assert.equal(y.rows.length, 47);
  const a = applyFilter(ds, { col: '都道府県', value: '愛知県' });
  assert.equal(a.rows.length, 12);
  assert.ok(a.rows.every((r) => r.label === '愛知県'));
  assert.equal(findVariable(ds, '年平均気温')!.unit, '℃');
  assert.equal(findVariable(ds, '年度')!.unit, '');
  assert.equal(filterLabel({ col: '年度', value: '2023' }), '2023年度だけ');
  assert.equal(filterLabel({ col: '都道府県', value: '愛知県' }), '愛知県だけ');
});

test('単位の決まり（わからないものは空）', () => {
  assert.equal(prefUnit('消費支出（二人以上の世帯）'), '円');
  assert.equal(prefUnit('降水量（年間）'), 'mm');
  assert.equal(prefUnit('小学校児童数'), '人');
  assert.equal(prefUnit('婚姻件数'), '件');
  assert.equal(prefUnit('ごみのリサイクル率'), '');
  assert.equal(prefUnit('総面積（北方地域及び竹島を除く）'), '');
});

test('⑭はシナリオ一覧の最後。使えるデータは E・B・C の3つで、最初は E', () => {
  assert.equal(SCENARIO_LIST[SCENARIO_LIST.length - 1], R);
  assert.equal(R.kind, 'research');
  assert.deepEqual(R.samples, ['ssdse-e-2026', 'ssdse-b-2026', 'ssdse-c-2026']);
  assert.equal(R.sample, 'ssdse-e-2026');
  assert.equal(R.steps.length, 7);
  for (const id of R.samples) assert.ok(SAMPLES[id], id);
});

/** レポートに入れる結果（グラフはテストでは空） */
const corrResult = (x = '年平均気温', y = '光熱・水道費（二人以上の世帯）'): CorrelationResult => ({
  kind: 'correlation', data: 'SSDSE-B（県別推移）', credit: SAMPLES['ssdse-b-2026'].credit, filter: '2023年度だけ', svg: '<svg/>', w: 720, h: 470,
  x, y, ux: '℃', uy: '円', n: 47, r: -0.41, p: 0.004,
});
const descResult = (): DescribeResult => ({
  kind: 'describe', data: 'SSDSE-E（都道府県の基本データ）', credit: SAMPLES['ssdse-e-2026'].credit, filter: '', svg: '<svg/>', w: 720, h: 470,
  x: '図書館数', unit: '', group: null, n: 47, mean: 70.4, median: 52, sd: 50.2, min: 23, max: 389, outliers: ['東京都', '埼玉県'], excluded: [],
});

test('⑭の手順：データ → テーマと仮説 → 調べ方 → 結果を入れる → わかったこと → 考察 → 完成', () => {
  const s = new AnalysisSession(() => new Date('2026-12-11T00:00:00Z'), 'my-research');
  assert.ok(s.isResearch && s.freeLike);
  assert.equal(s.currentStep(), 0);
  s.setDataset(load('ssdse-c-2026'));
  assert.equal(s.currentStep(), 1, 'C も使える');
  s.setDataset(load('class-survey'));
  assert.equal(s.currentStep(), 0, '⑭で使わないデータでは進まない');
  const b = load('ssdse-b-2026');
  s.setDataset(b);
  s.setFilter({ col: '年度', value: '2023' }, applyFilter(b, { col: '年度', value: '2023' }));
  assert.equal(s.dataset!.rows.length, 47);
  assert.equal(s.currentStep(), 1);

  s.setResearch('theme', '暑い県ほど光熱費は多い？');
  s.setResearch('hypothesis', '短い');
  assert.equal(s.currentStep(), 1, '仮説が短い');
  s.setResearch('hypothesis', '年平均気温が高い県ほど、冷房を使うので光熱・水道費が多いだろう。');
  assert.equal(s.currentStep(), 2);
  assert.equal(s.kind, 'describe', '調べ方を選ぶ前は1つの項目の画面');
  s.chooseMethod('correlation');
  assert.equal(s.kind, 'correlation');
  assert.equal(s.currentStep(), 2, '理由がまだ');
  s.setResearch('reason', '2つの項目の関係を見たいので。');
  assert.equal(s.currentStep(), 3);

  s.setAxes('年平均気温', '光熱・水道費（二人以上の世帯）');
  assert.ok(s.ready);
  assert.notEqual(s.reveal(), null, '⑭では予想なしで結果を見られる');
  const c = s.correlation()!;
  assert.equal(c.n, 47);
  assert.equal(s.addResult(corrResult()), null);
  assert.match(s.addResult(corrResult())!, /もう/, '同じ分析は2回入れられない');
  assert.equal(s.currentStep(), 4);
  assert.equal(s.addResult(descResult()), null);
  assert.match(s.addResult(corrResult('年平均気温', '食料費（二人以上の世帯）'))!, new RegExp(`${MAX_RESULTS}つまで`));
  s.removeResult(1);
  assert.equal(s.research.results.length, 1);

  s.setResearch('finding', '相関係数は-0.41で、気温が高い県ほど光熱・水道費は少ない傾向がある。');
  assert.equal(s.currentStep(), 5);
  s.setResearch('hit', '当たらなかった。暑い県のほうが光熱・水道費は少なかったから。');
  s.setResearch('other', '寒い県は暖房に灯油や電気をたくさん使うからかもしれない。');
  assert.equal(s.currentStep(), 6);
  assert.equal(missing(s.research).length, 0);
  assert.ok(s.completeResearch());
  assert.equal(s.currentStep(), R.steps.length);
  assert.ok(s.scenario!.completed);
  assert.equal(s.completeResearch(), false, '2回は完成しない');
});

test('⑭の保存JSON：書いたこと・結果・絞り込みが残り、読み込み直すと同じ手順にもどる（データ本体と名前は入らない）', () => {
  const s = new AnalysisSession(() => new Date('2026-12-11T00:00:00Z'), 'my-research');
  const b = load('ssdse-b-2026');
  s.setDataset(b);
  s.setFilter({ col: '都道府県', value: '愛知県' }, applyFilter(b, { col: '都道府県', value: '愛知県' }));
  s.setResearch('theme', '愛知県の人口の移り変わり');
  s.setResearch('hypothesis', '愛知県の人口は、ここ12年で少しずつ減っているだろう。');
  s.chooseMethod('correlation');
  s.setResearch('reason', '年度と人口の関係を見たいので。');
  s.addResult(corrResult('年度', '総人口'));
  const json = JSON.parse(JSON.stringify(s.toJSON()));
  assert.equal(json.research.theme, '愛知県の人口の移り変わり');
  assert.deepEqual(json.rowFilter, { col: '都道府県', value: '愛知県' });
  assert.equal(json.research.results.length, 1);
  assert.ok(!JSON.stringify(json).includes('北海道'), 'データ本体は入らない');

  const t = new AnalysisSession();
  t.load(json);
  assert.equal(t.scenario!.id, 'my-research');
  assert.deepEqual(t.rowFilter, { col: '都道府県', value: '愛知県' });
  assert.equal(t.research.hypothesis, s.research.hypothesis);
  assert.equal(t.research.method, 'correlation');
  t.attachDataset(applyFilter(b, t.rowFilter));
  assert.equal(t.currentStep(), 4);
});

test('書ける文字数には上限がある（A4の1枚に収めるため）。形の正しくない保存データは読み飛ばす', () => {
  const s = new AnalysisSession(() => new Date(), 'my-research');
  s.setResearch('theme', 'あ'.repeat(100));
  assert.equal(s.research.theme.length, LIMITS.theme.max);
  const r = loadResearch({ theme: 3, method: 'bar', results: [{ kind: 'pie' }, descResult(), descResult(), descResult()] });
  assert.equal(r.theme, '');
  assert.equal(r.method, null);
  assert.equal(r.results.length, MAX_RESULTS);
  assert.equal(researchStep(emptyResearch(), true, false, 7), 1);
});

test('レポートの中身：6つの見出しが順に並び、結果の数値と出典が入る', () => {
  const r = { ...emptyResearch(), theme: 'テーマ', hypothesis: '仮説の文です。', method: 'correlation' as const, reason: '理由です。', results: [corrResult(), descResult()], finding: 'わかったこと', hit: '当たった', other: 'ほかの理由', next: '' };
  const blocks = reportBlocks(r);
  assert.deepEqual(blocks.map((b) => b.heading), ['1 仮説', '2 使ったデータ', '3 調べ方とその理由', '4 結果', '5 わかったこと', '6 考察']);
  assert.match(blocks[1].body, /SSDSE-B（県別推移）（2023年度だけ）、SSDSE-E/);
  assert.match(blocks[2].body, /^1つの項目の特徴を調べる（ヒストグラム・箱ひげ図と代表値）・2つの項目の関係を調べる（散布図と相関係数）。理由です。$/, 'レポートに入れた結果の調べ方を、両方書く');
  assert.ok(!blocks[5].body.includes('次に調べたいこと'), '書いていなければ出さない');
  assert.match(resultNumbers(corrResult()), /r = -0\.41（負の相関あり）、p値 0\.0040/);
  assert.match(resultNumbers(descResult()), /外れ値：東京都、埼玉県/);
});

test('自由モードの読み込み直後、B を読み込んだら絞り込みは消える（setDataset）', () => {
  const s = new AnalysisSession(() => new Date(), 'my-research');
  const b = load('ssdse-b-2026');
  s.setDataset(b);
  s.setFilter({ col: '年度', value: '2020' }, applyFilter(b, { col: '年度', value: '2020' }));
  s.setDataset(load('ssdse-e-2026'));
  assert.equal(s.rowFilter, null);
});
