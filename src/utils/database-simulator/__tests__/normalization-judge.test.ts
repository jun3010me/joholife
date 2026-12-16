import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeNormalization } from '../normalization-judge.ts';

type Row = Record<string, string>;
/** '*' を付けた列が主キー */
const table = (cols: string, sampleData: Row[] = []) => ({
  name: 'なんでもよい',
  columns: cols.split(' ').map((c) => ({ name: c.replace('*', ''), isPrimaryKey: c.startsWith('*') })),
  sampleData,
});
const rel = (...names: string[]) => names.map((columnName) => ({ columnName }));

const good = {
  library: () => ({
    tables: [table('*貸出ID 貸出日 返却予定日 会員ID 書籍ID 貸出状態'), table('*会員ID 会員名 会員電話番号 会員住所'), table('*書籍ID 書籍名 著者名 出版社 ISBN 分類')],
    relations: rel('会員ID', '書籍ID'),
  }),
  festival: () => ({
    tables: [table('*売上ID 売上日時 商品ID 数量'), table('*商品ID 商品名 価格 クラスID'), table('*クラスID クラス名 出店名 担任ID'), table('*担任ID 担任名 担当教科')],
    relations: rel('商品ID', 'クラスID', '担任ID'),
  }),
  grades: () => ({
    tables: [table('*生徒ID *科目ID 点数'), table('*生徒ID 生徒名 クラス'), table('*科目ID 科目名 担当教員')],
    relations: rel('生徒ID', '科目ID'),
  }),
};

for (const id of ['library', 'festival', 'grades'] as const) {
  test(`${id}：正しく正規化できていれば合格（テーブルの順番は問わない）`, () => {
    assert.equal(judgeNormalization(id, good[id]()).valid, true);
    const d = good[id]();
    d.tables.reverse();
    assert.equal(judgeNormalization(id, d).valid, true);
  });

  test(`${id}：テーブルの数・主キー・列・リレーションが足りないと不合格`, () => {
    let d = good[id]();
    d.tables.pop();
    assert.match(judgeNormalization(id, d).message, /テーブル数が\dつではありません/);

    for (let i = 0; i < good[id]().tables.length; i++) {
      d = good[id]();
      d.tables[i].columns.forEach((c) => { c.isPrimaryKey = false; });
      assert.match(judgeNormalization(id, d).message, /主キーが正しく設定されていません/);
    }
    for (let i = 0; i < good[id]().relations.length; i++) {
      d = good[id]();
      d.relations.splice(i, 1);
      assert.match(judgeNormalization(id, d).message, /リレーション/);
    }
    d = good[id]();
    d.tables[1].columns.pop();
    assert.match(judgeNormalization(id, d).message, /必要な列が不足しています/);
    assert.equal(judgeNormalization(id, {}).valid, false);
  });
}

test('①は余分な列や重複した行を問わない', () => {
  const d = good.library();
  d.tables[0].columns.push({ name: '会員名', isPrimaryKey: false });
  d.tables[1].sampleData = [{ 会員ID: 'M1' }, { 会員ID: 'M1' }];
  assert.equal(judgeNormalization('library', d).valid, true);
});

test('②③は余分な列が残っていると不合格', () => {
  const f = good.festival();
  f.tables[0].columns.push({ name: 'クラスID', isPrimaryKey: false });
  assert.match(judgeNormalization('festival', f).message, /売上テーブルに、ほかのテーブルに分けるべき列が残っています: クラスID/);
  const g = good.grades();
  g.tables[0].columns.push({ name: '生徒名', isPrimaryKey: false });
  assert.match(judgeNormalization('grades', g).message, /残っています: 生徒名/);
});

test('②③は重複した行が残っていると不合格', () => {
  const f = good.festival();
  f.tables[1].sampleData = [{ 商品ID: 'P1' }, { 商品ID: 'P1' }];
  assert.match(judgeNormalization('festival', f).message, /商品IDが同じ行が残っています/);
  const g = good.grades();
  g.tables[0].sampleData = [{ 生徒ID: 'S1', 科目ID: 'K1' }, { 生徒ID: 'S1', 科目ID: 'K2' }];
  assert.equal(judgeNormalization('grades', g).valid, true);
  g.tables[0].sampleData.push({ 生徒ID: 'S1', 科目ID: 'K1' });
  assert.match(judgeNormalization('grades', g).message, /成績テーブルに、主キー（生徒ID＋科目ID）が同じ行が残っています/);
});

test('③の成績テーブルは複合主キーでないと不合格', () => {
  const g = good.grades();
  g.tables[0].columns[1].isPrimaryKey = false;
  assert.match(judgeNormalization('grades', g).message, /両方に🔑を付けて、複合主キーに/);
});

test('形のこわれたJSONは例外を投げる（画面が「形式を確認してください」と出す）', () => {
  assert.throws(() => judgeNormalization('library', { tables: [{}, {}, {}] }));
  assert.throws(() => judgeNormalization('festival', null));
});
