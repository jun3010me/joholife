import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StorageLike } from '../../joholife-storage/keys.ts';
import { applyImport, buildExport, parseKirokuFile, planImport } from '../../joholife-storage/transfer.ts';
import { appendSqlHistory, clearSqlHistory, mergeSqlHistory, readSqlHistory, SQL_HISTORY_KEY, SQL_HISTORY_MAX } from '../sql-history.ts';

class MemStore implements StorageLike {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const at = (d: number) => new Date(Date.UTC(2026, 11, d, 10));

test('打ったコマンドがたまり、消すと空になる', () => {
  const s = new MemStore();
  assert.equal(SQL_HISTORY_KEY, 'joholife:database-simulator:v1:sql-history');
  appendSqlHistory(s, 'SHOW TABLES', 'sql-search', at(1));
  appendSqlHistory(s, '  ', 'free', at(1));
  appendSqlHistory(s, 'SELECT * FROM 会員テーブル', 'free', at(2));
  assert.deepEqual(readSqlHistory(s).commands.map((c) => [c.sql, c.where]), [['SHOW TABLES', 'sql-search'], ['SELECT * FROM 会員テーブル', 'free']]);
  clearSqlHistory(s, at(3));
  const h = readSqlHistory(s);
  assert.equal(h.commands.length, 0);
  assert.equal(h.clearedAt, at(3).toISOString());
});

test('多すぎたら古いものから消える', () => {
  const s = new MemStore();
  for (let i = 0; i < SQL_HISTORY_MAX + 5; i++) appendSqlHistory(s, `SELECT ${i}`, 'free', new Date(at(1).getTime() + i * 1000));
  const h = readSqlHistory(s);
  assert.equal(h.commands.length, SQL_HISTORY_MAX);
  assert.equal(h.commands[0].sql, 'SELECT 5');
});

test('合わせると両方の履歴が時刻順にまとまり、消した時刻より前は戻らない', () => {
  const a = new MemStore(), b = new MemStore();
  appendSqlHistory(a, 'A1', 'free', at(1));
  appendSqlHistory(b, 'B2', 'free', at(2));
  appendSqlHistory(a, 'A3', 'free', at(3));
  let m = mergeSqlHistory(JSON.parse(a.getItem(SQL_HISTORY_KEY)!), JSON.parse(b.getItem(SQL_HISTORY_KEY)!));
  assert.deepEqual(m.commands.map((c) => c.sql), ['A1', 'B2', 'A3']);
  // 同じものを2回合わせても増えない
  m = mergeSqlHistory(m, m);
  assert.equal(m.commands.length, 3);
  // A で 2.5日目に消した → B の B2 は戻らない、消したあとの B4 は入る
  clearSqlHistory(a, new Date(Date.UTC(2026, 11, 2, 12)));
  appendSqlHistory(b, 'B4', 'free', at(4));
  m = mergeSqlHistory(JSON.parse(a.getItem(SQL_HISTORY_KEY)!), JSON.parse(b.getItem(SQL_HISTORY_KEY)!));
  assert.deepEqual(m.commands.map((c) => c.sql), ['B4']);
});

test('学習記録の書き出し・読み込みで運べる', () => {
  const a = new MemStore(), b = new MemStore();
  appendSqlHistory(a, 'SHOW TABLES', 'free', at(1));
  appendSqlHistory(b, 'DESC 会員テーブル', 'free', at(2));
  const parsed = parseKirokuFile(JSON.stringify(buildExport(a, at(5))));
  assert.ok(parsed.ok);
  assert.deepEqual(applyImport(b, planImport(b, parsed.file)), []);
  assert.deepEqual(readSqlHistory(b).commands.map((c) => c.sql), ['SHOW TABLES', 'DESC 会員テーブル']);
});
