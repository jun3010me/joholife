// SQLのシナリオ（④〜⑥）を、まっさらなSQLエンジンで模範解答どおりに打ち直して、全手順がクリアになるかを確かめる。
// シミュレータの素のJS（public/database-simulator/scripts/…）を、window をまねた入れ物で読み込んで動かす。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

interface Scenario { id: string; steps: { text: string }[] }
interface Judge {
  replay: (sc: Scenario, tables: unknown[], lines: string[]) => { steps: boolean[]; completed: boolean };
  advance: (sc: Scenario, st: { steps: boolean[]; sql: (string | null)[] }, entries: unknown[], exec: unknown, tables: () => unknown) => { cls: string; text: string }[];
}
interface Engine { importTables: (t: unknown[]) => void; executeSingleCommand: (sql: string) => { success: boolean; table?: { columns: string[]; rows: string[][] } }; tables: unknown }

const root = new URL('../../../../public/database-simulator/', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');
// vm の中で作った配列は、外の配列と比べると deepEqual が通らないので、JSON で写してから比べる
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function load() {
  const window: Record<string, unknown> = { DB_SCENARIOS: [] };
  const ctx: Record<string, unknown> = { window, console };
  runInNewContext(read('scripts/core/sql-engine.js') + '\nwindow.SQLEngine = SQLEngine;', ctx);
  ctx.SQLEngine = window.SQLEngine;
  runInNewContext(read('scripts/scenario/sql-scenarios.js'), ctx);
  runInNewContext(read('scripts/scenario/sql-judge.js'), ctx);
  const scenarios = window.DB_SCENARIOS as Scenario[];
  const sc = (id: string) => scenarios.find((s) => s.id === id)!;
  const engine = (tables: unknown[]) => {
    const e = new (window.SQLEngine as new () => Engine)();
    e.importTables(JSON.parse(JSON.stringify(tables)));
    return e;
  };
  return { sc, judge: window.DBSqlJudge as Judge, engine };
}

const joinTables = () => JSON.parse(read('exercises/sql-join.json')).tables as unknown[];
const J = 'FROM 売上 JOIN 商品 ON 売上.商品ID = 商品.商品ID JOIN クラス ON 商品.クラスID = クラス.クラスID';

test('シナリオ④⑤：模範解答で全手順クリア（JOIN を足しても前のシナリオは変わらない）', () => {
  const { sc, judge } = load();
  const search = judge.replay(sc('sql-search'), JSON.parse(read('exercises/sql-select.json')).tables, [
    'SHOW TABLES', 'DESC 会員テーブル', 'SELECT * FROM 会員テーブル', 'SELECT 会員名, 会員電話番号 FROM 会員テーブル',
    "SELECT * FROM 貸出テーブル WHERE 貸出状態 = '貸出中'", "SELECT * FROM 書籍テーブル WHERE 著者名 LIKE '夏目%'",
    'SELECT 貸出ID, 返却予定日 FROM 貸出テーブル ORDER BY 返却予定日 DESC LIMIT 5',
  ]);
  assert.equal(search.completed, true);
  const edit = judge.replay(sc('sql-edit'), [], [
    'CREATE TABLE 部員テーブル (部員ID VARCHAR(10) PRIMARY KEY, 名前 VARCHAR(50), 学年 INT(1), 部活 VARCHAR(20))',
    'DESC 部員テーブル',
    "INSERT INTO 部員テーブル (部員ID, 名前, 学年, 部活) VALUES ('S001', '情報花子', 2, '情報処理部')",
    "INSERT INTO 部員テーブル (部員ID, 名前, 学年, 部活) VALUES ('S002', '工科一郎', 1, 'ロボット部'); INSERT INTO 部員テーブル (部員ID, 名前, 学年, 部活) VALUES ('S003', '小牧さくら', 2, '情報処理部')",
    'SELECT * FROM 部員テーブル', "UPDATE 部員テーブル SET 部活 = '写真部' WHERE 部員ID = 'S003'",
    "DELETE FROM 部員テーブル WHERE 部員ID = 'S002'", 'DROP TABLE 部員テーブル',
  ]);
  assert.equal(edit.completed, true);
});

test('シナリオ⑥：ヒントどおりのSQLで全手順クリア', () => {
  const { sc, judge } = load();
  const r = judge.replay(sc('sql-join'), joinTables(), [
    'SHOW TABLES',
    'SELECT * FROM 売上',
    'SELECT 売上ID, 商品名, 数量 FROM 売上 JOIN 商品 ON 売上.商品ID = 商品.商品ID',
    `SELECT 売上ID, 商品名, クラス名 ${J}`,
    `SELECT 売上ID, 商品名, 数量 ${J} WHERE クラス名 = '3年1組'`,
    `SELECT クラス名, SUM(数量) AS 個数 ${J} GROUP BY クラス名`,
    `SELECT 担任名, SUM(数量) AS 個数 ${J} JOIN 担任 ON クラス.担任ID = 担任.担任ID GROUP BY 担任名 ORDER BY 個数 DESC`,
  ]);
  assert.deepEqual(plain(r.steps), [true, true, true, true, true, true, true]);
});

test('シナリオ⑥：列を「テーブル名.列名」で書いても、集計の列名・順番を変えてもクリア', () => {
  const { sc, judge } = load();
  const r = judge.replay(sc('sql-join'), joinTables(), [
    'SHOW TABLES',
    'SELECT * FROM 売上',
    'SELECT 売上.売上ID, 商品.商品名, 売上.数量 FROM 売上 JOIN 商品 ON 売上.商品ID = 商品.商品ID',
    `SELECT * ${J}`,
    `SELECT 売上.売上ID ${J} WHERE クラス.クラス名 = '3年1組'`,
    `SELECT SUM(数量) AS 合計, クラス名 ${J} GROUP BY クラス名`,
    `SELECT 担任名, SUM(数量) ${J} JOIN 担任 ON クラス.担任ID = 担任.担任ID GROUP BY 担任名 ORDER BY SUM(数量) DESC`,
  ]);
  assert.equal(r.completed, true);
});

test('シナリオ⑥：まちがえたときはクリアにならず、ヒントが出る', () => {
  const { sc, judge, engine } = load();
  const s = sc('sql-join');
  const e = engine(joinTables());
  const exec = e.executeSingleCommand.bind(e);
  const tryAt = (stepIndex: number, sql: string) => {
    const st = { steps: s.steps.map((_, i) => i < stepIndex), sql: s.steps.map(() => null) };
    const msgs = judge.advance(s, st, [{ sql, result: exec(sql) }], exec, () => e.tables);
    return { done: st.steps[stepIndex], msgs: msgs.map((m) => m.text).join(' ') };
  };
  // COUNT(*) は「件数」で、個数の合計ではない
  const c = tryAt(5, `SELECT クラス名, COUNT(*) ${J} GROUP BY クラス名`);
  assert.equal(c.done, false);
  assert.match(c.msgs, /SUM\(数量\)/);
  // クラスをつないでいない
  const k = tryAt(5, 'SELECT クラス名, SUM(数量) FROM 売上 JOIN 商品 ON 売上.商品ID = 商品.商品ID GROUP BY クラス名');
  assert.equal(k.done, false);
  assert.match(k.msgs, /クラス/);
  // 多い順になっていない
  const o = tryAt(6, `SELECT 担任名, SUM(数量) AS 個数 ${J} JOIN 担任 ON クラス.担任ID = 担任.担任ID GROUP BY 担任名 ORDER BY 個数`);
  assert.equal(o.done, false);
  assert.match(o.msgs, /DESC/);
});

test('SQLエンジン：JOIN のあとの GROUP BY と SUM、書いた順に列が並ぶ', () => {
  const { engine } = load();
  const e = engine(joinTables());
  const g = plain(e.executeSingleCommand(`SELECT クラス名, SUM(数量) AS 個数 ${J} GROUP BY クラス名`).table!);
  assert.deepEqual(g.columns, ['クラス名', '個数']);
  assert.equal(g.rows.length, 5);
  assert.deepEqual(g.rows.find((r) => r[0] === '3年1組'), ['3年1組', '17']);
  // 集計を先に書いても、列と値がずれない
  const h = plain(e.executeSingleCommand('SELECT SUM(数量), 商品ID FROM 売上 GROUP BY 商品ID').table!);
  assert.deepEqual(h.columns, ['SUM(数量)', '商品ID']);
  assert.deepEqual(h.rows.find((r) => r[1] === 'P09'), ['10', 'P09']);
  // GROUP BY なしの集計
  assert.deepEqual(plain(e.executeSingleCommand('SELECT COUNT(*), SUM(数量) FROM 売上').table!.rows), [['30', '51']]);
});
