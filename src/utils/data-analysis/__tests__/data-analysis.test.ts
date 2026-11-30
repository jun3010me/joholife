import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildDataset, decodeCsv, findVariable, pairColumns, parseCsv, readDataset } from '../csv.ts';
import { describe, judgeCorrelation, niceTicks, pearson, tTwoSided } from '../stats.ts';
import { SAMPLES, sentenceTemplate, canFinishSentence } from '../scenarios.ts';
import { AnalysisSession } from '../session.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const SAMPLE_C = here('../../../../public/data/ssdse/SSDSE-C-2026.csv');
const loadC = () => readDataset(readFileSync(SAMPLE_C), 'SSDSE-C-2026.csv', { unitOf: SAMPLES['ssdse-c-2026'].unitOf });
const close = (a: number, b: number, eps: number, msg?: string) => assert.ok(Math.abs(a - b) < eps, `${msg ?? ''} ${a} ≒ ${b}`);

// 期待値は Python（pandas・scipy.stats.pearsonr、標準偏差は ddof=0）で求めたもの
test('SSDSE-C-2026：Shift_JISで読める。「全国」を除いた47市・226列', () => {
  const ds = loadC();
  assert.equal(ds.encoding, 'Shift_JIS');
  assert.equal(ds.headerRow, 1);
  assert.equal(ds.rows.length, 47);
  assert.equal(ds.dropped, 1);
  assert.equal(ds.variables.length, 226);
  assert.equal(ds.rows[0].label, '札幌市');
  assert.ok(!ds.rows.some((r) => r.label === '全国'));
  assert.equal(findVariable(ds, 'カップ麺')?.unit, '円');
  assert.equal(findVariable(ds, '世帯人員')?.unit, '人');
  assert.equal(findVariable(ds, '穀類（合計）')?.group, '穀類', '分類の合計は「〇〇（合計）」として、その分類にまとめる');
  assert.equal(findVariable(ds, '米')?.group, '穀類');
});

test('相関係数・p値・平均・標準偏差（STDEV.P）がPythonの値と一致する', () => {
  const ds = loadC();
  const cases: [string, string, number, number, number, number, number, number][] = [
    ['カップ麺', '炭酸飲料', 0.7125682474116475, 1.9304072170608574e-8, 5824.893617021276, 833.4919681815101, 7849.744680851064, 1138.4671940084215],
    ['カレールウ', 'じゃがいも', 0.03839011999601238, 0.7977989290851487, 1498.4255319148936, 127.65957801418433, 2900.3617021276596, 319.5820692072772],
    ['合いびき肉', '納豆', -0.7535725178770661, 9.779282175229908e-10, 3469.4893617021276, 1195.3028793118012, 4903.31914893617, 1145.2427059757968],
  ];
  for (const [x, y, r, p, mx, sx, my, sy] of cases) {
    const { xs, ys } = pairColumns(ds, findVariable(ds, x)!, findVariable(ds, y)!);
    const c = pearson(xs, ys);
    assert.equal(c.n, 47);
    close(c.r, r, 1e-12, `${x}×${y} r`);
    assert.ok(Math.abs(c.p - p) / p < 1e-6, `${x}×${y} p ${c.p} ≒ ${p}`);
    const dx = describe(xs), dy = describe(ys);
    close(dx.mean, mx, 1e-9); close(dx.sd, sx, 1e-9); close(dy.mean, my, 1e-9); close(dy.sd, sy, 1e-9);
  }
});

test('t分布の両側確率（参考値）', () => {
  close(tTwoSided(2.0141, 45), 0.05, 1e-4, 'df=45, t=2.0141 → p≒0.05');
  close(tTwoSided(0, 10), 1, 1e-12);
});

test('相関の強さの7段階', () => {
  assert.equal(judgeCorrelation(0.71), '強い正の相関あり');
  assert.equal(judgeCorrelation(0.7), '強い正の相関あり');
  assert.equal(judgeCorrelation(0.52), '正の相関あり');
  assert.equal(judgeCorrelation(0.3), 'やや正の相関あり');
  assert.equal(judgeCorrelation(0.04), 'ほぼ相関なし');
  assert.equal(judgeCorrelation(-0.3), 'やや負の相関あり');
  assert.equal(judgeCorrelation(-0.5), '負の相関あり');
  assert.equal(judgeCorrelation(-0.75), '強い負の相関あり');
});

test('SSDSEの他の種類も、見出しの行を正しく見つける（A・E は3行、B・D・F は2行）', () => {
  const expect: Record<string, { header: number; label: string }> = {
    'SSDSE-A-2026': { header: 2, label: '市区町村' },
    'SSDSE-B-2026': { header: 1, label: '都道府県' },
    'SSDSE-D-2023': { header: 1, label: '都道府県' },
    'SSDSE-E-2026': { header: 2, label: '都道府県' },
    'SSDSE-F-2023v3': { header: 1, label: '市' },
  };
  for (const [name, e] of Object.entries(expect)) {
    const buf = readFileSync(here(`./fixtures/${name}-head.csv`));
    const { text, encoding } = decodeCsv(buf);
    assert.equal(encoding, 'Shift_JIS', name);
    const rows = parseCsv(text);
    const ds = buildDataset(rows, `${name}.csv`, encoding);
    assert.equal(ds.headerRow, e.header, `${name} の見出し行`);
    assert.ok(rows[ds.headerRow].includes(e.label), `${name} の見出しに「${e.label}」がある`);
    assert.ok(ds.variables.length > 0, `${name} に数値の列がある`);
    assert.ok(!ds.rows.some((r) => r.cells.includes('全国')), `${name} は「全国」の行を除く`);
  }
});

test('自分で作ったCSV（UTF-8・BOMつき・引用符つき・空欄あり）も読める', () => {
  const csv = '﻿名前,数学,英語,メモ\n"佐藤, 一郎",70,65,"よく""できた"\n鈴木,80,,\n高橋,90,88,\n田中,60,58,\n';
  const ds = readDataset(new TextEncoder().encode(csv), 'test.csv');
  assert.equal(ds.encoding, 'UTF-8');
  assert.equal(ds.headerRow, 0);
  assert.deepEqual(ds.variables.map((v) => v.name), ['数学', '英語']);
  assert.equal(ds.rows[0].label, '佐藤, 一郎');
  const { xs, labels } = pairColumns(ds, findVariable(ds, '数学')!, findVariable(ds, '英語')!);
  assert.equal(xs.length, 3, '空欄のある行（鈴木）は、その組み合わせからだけ除く');
  assert.ok(!labels.includes('鈴木'));
});

test('目盛りはきりのよい値で、データの範囲を含む', () => {
  const t = niceTicks(4484, 8326, 6);
  assert.ok(t[0] <= 4484 && t[t.length - 1] >= 8326);
  assert.deepEqual(t.slice(0, 3), [4000, 4500, 5000]);
});

test('一文のひな形は、空欄を埋めないと完了できない', () => {
  const s = sentenceTemplate('カップ麺', '炭酸飲料', 0.7126);
  assert.equal(s, 'カップ麺の支出が多い市ほど、炭酸飲料の支出も（　　）傾向がある（r = 0.71）。');
  assert.equal(canFinishSentence(s), false);
  assert.equal(canFinishSentence(s.replace('（　　）', '多い')), true);
  assert.equal(canFinishSentence('短い'), false);
});

const playScenario = (w: AnalysisSession) => {
  w.setDataset(loadC());
  assert.equal(w.currentStep(), 1);
  w.setAxes('炭酸飲料', 'カップ麺');
  assert.equal(w.currentStep(), 1, '軸が逆だとシナリオの手順2は終わらない');
  w.setAxes('カップ麺', '炭酸飲料');
  assert.equal(w.currentStep(), 2);
  assert.equal(w.reveal(), null, '予想する前は相関係数を確かめられない');
  w.predict('pos');
  assert.equal(w.currentStep(), 3);
  const c = w.reveal();
  assert.ok(c && 'r' in c);
  close(c.r, 0.7126, 1e-4);
  assert.equal(w.currentStep(), 4);
  assert.equal(w.finish('カップ麺の支出が多い市ほど、炭酸飲料の支出も（　　）傾向がある'), false);
  assert.equal(w.finish('カップ麺の支出が多い市ほど、炭酸飲料の支出も多い傾向がある（r = 0.71）。'), true);
};

test('シナリオを最初から最後まで進める', () => {
  const w = new AnalysisSession(undefined, 'corr-spending');
  assert.equal(w.currentStep(), 0);
  playScenario(w);
  assert.equal(w.currentStep(), 5);
  assert.equal(w.scenario?.completed, true);
  assert.equal(w.scenario?.prediction, 'pos');
});

test('完了後に別の品目を選んでも、シナリオの進度は戻らない。組み合わせごとに予想→確かめる', () => {
  const w = new AnalysisSession(undefined, 'corr-spending');
  playScenario(w);
  w.setAxes('カレールウ', 'じゃがいも');
  assert.equal(w.currentStep(), 5, '完了のまま');
  assert.equal(w.prediction, null, '新しい組み合わせでは予想し直す');
  assert.equal(w.reveal(), null);
  w.predict('pos');
  const c = w.reveal();
  assert.ok(c && 'r' in c);
  close(c.r, 0.0384, 1e-4);
  assert.equal(w.scenario?.prediction, 'pos', '主題の組み合わせの予想は上書きしない');
  assert.deepEqual(w.explored.map((e) => [e.x, e.kind === 'describe' ? null : e.y, e.prediction]), [['カップ麺', '炭酸飲料', 'pos'], ['カレールウ', 'じゃがいも', 'pos']]);
});

test('自由モードでは予想なしで確かめられ、シナリオの記録は持たない', () => {
  const w = new AnalysisSession(undefined, 'corr-spending');
  w.start('free', 'correlation');
  w.setDataset(loadC());
  w.setAxes('合いびき肉', '納豆');
  w.recordFree();
  assert.equal(w.currentStep(), -1);
  assert.equal(w.explored[0].prediction, null);
  const e0 = w.explored[0];
  assert.ok(e0.kind !== 'describe');
  close(e0.r, -0.7536, 1e-4);
});

test('保存JSONの形：データ本体は入れず、進み具合・予想・一文・調べた組み合わせ・ログを入れる', () => {
  const w = new AnalysisSession(() => new Date('2026-12-01T00:00:00Z'), 'corr-spending');
  playScenario(w);
  const j = w.toJSON() as any;
  assert.equal(j.version, '1.0');
  assert.equal(j.simulator, 'data-analysis');
  assert.equal(j.mode, 'scenario');
  assert.equal(j.scenario.id, 'corr-spending');
  assert.equal(j.scenario.completed, true);
  assert.equal(j.scenario.step, 5);
  assert.equal(j.scenario.total, 5);
  assert.equal(j.data.fileName, 'SSDSE-C-2026.csv');
  assert.ok(!JSON.stringify(j).includes('札幌市'), '市の名前（データの中身）は入らない');
  assert.deepEqual(j.log.map((e: any) => e.action), ['start', 'load-data', 'axes', 'axes', 'predict', 'reveal', 'finish']);
});

test('保存→読込で状態が戻る（JSON文字列を経由）。データを読み込み直すと続きができる', () => {
  const w = new AnalysisSession(undefined, 'corr-spending');
  w.setDataset(loadC());
  w.setAxes('カップ麺', '炭酸飲料');
  w.predict('neg');
  const r = new AnalysisSession(undefined, 'corr-spending');
  r.load(JSON.parse(JSON.stringify(w.toJSON())));
  assert.equal(r.currentStep(), 3, 'データ本体がなくても、進み具合は戻る');
  assert.equal(r.prediction, 'neg');
  r.attachDataset(loadC());
  assert.ok(r.reveal());
  assert.equal(r.currentStep(), 4);
  const lastSeq = r.log[r.log.length - 1].seq;
  assert.ok(lastSeq > w.log[w.log.length - 1].seq, '読込後のログの番号は続きから振る');
});

test('別のシミュレータのファイルは読み込まない', () => {
  const r = new AnalysisSession();
  assert.throws(() => r.load({ version: '1.0', simulator: 'key-exchange', log: [] }), /データ分析の保存ファイルではありません/);
  assert.throws(() => r.load(null));
});
