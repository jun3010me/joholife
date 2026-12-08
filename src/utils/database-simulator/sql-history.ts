// DB正規化シミュレータ：SQLターミナルで打ったコマンドの履歴
// 保存名：joholife:database-simulator:v1:sql-history（共通ルールの形なので、学習記録の書き出し・読み込みに自動で入る）
// 中身：{ updatedAt, clearedAt, commands: [{ at, sql, where }] }
//   where … どこで打ったか（シナリオID、自由モードなら 'free'）
//   clearedAt … 「履歴を消す」を押したとき。読み込みで合わせるとき、これより前のコマンドは戻さない
// UI非依存（storage を受け取る）。ブラウザでは exposeSqlHistory() が window.JoholifeSqlHistory を用意し、素のJSから使う。
import { joholifeKey, type StorageLike } from '../joholife-storage/keys.ts';

export const SQL_HISTORY_KEY = joholifeKey('database-simulator', 1, 'sql-history');
/** 残しておく最大の件数（古いものから消える） */
export const SQL_HISTORY_MAX = 2000;

export interface SqlHistoryEntry { at: string; sql: string; where: string }
export interface SqlHistory { updatedAt: string | null; clearedAt: string | null; commands: SqlHistoryEntry[] }

const empty = (): SqlHistory => ({ updatedAt: null, clearedAt: null, commands: [] });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const time = (s: unknown): number => {
  const n = typeof s === 'string' ? Date.parse(s) : NaN;
  return Number.isNaN(n) ? -Infinity : n;
};

/** 形をととのえる（こわれた行は捨てる） */
export function normalizeSqlHistory(v: unknown): SqlHistory {
  if (!isObj(v)) return empty();
  const commands = Array.isArray(v.commands)
    ? v.commands.filter((c): c is SqlHistoryEntry => isObj(c) && typeof c.sql === 'string' && typeof c.at === 'string')
      .map((c) => ({ at: c.at, sql: c.sql, where: typeof c.where === 'string' ? c.where : 'free' }))
    : [];
  return {
    updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : null,
    clearedAt: typeof v.clearedAt === 'string' ? v.clearedAt : null,
    commands,
  };
}

export function readSqlHistory(storage: StorageLike | null): SqlHistory {
  if (!storage) return empty();
  try {
    const raw = storage.getItem(SQL_HISTORY_KEY);
    return raw ? normalizeSqlHistory(JSON.parse(raw)) : empty();
  } catch {
    return empty();
  }
}

function write(storage: StorageLike | null, h: SqlHistory): void {
  if (!storage) return;
  try { storage.setItem(SQL_HISTORY_KEY, JSON.stringify(h)); } catch { /* 容量いっぱいなど */ }
}

/** 1回分（Enter 1回）の入力を足す */
export function appendSqlHistory(storage: StorageLike | null, sql: string, where: string, now = new Date()): SqlHistory {
  const h = readSqlHistory(storage);
  const text = String(sql).trim();
  if (!text) return h;
  h.commands.push({ at: now.toISOString(), sql: text, where: where || 'free' });
  if (h.commands.length > SQL_HISTORY_MAX) h.commands = h.commands.slice(-SQL_HISTORY_MAX);
  h.updatedAt = now.toISOString();
  write(storage, h);
  return h;
}

/** 履歴だけを消す（テーブルやシナリオの進み具合はそのまま） */
export function clearSqlHistory(storage: StorageLike | null, now = new Date()): SqlHistory {
  const h: SqlHistory = { updatedAt: now.toISOString(), clearedAt: now.toISOString(), commands: [] };
  write(storage, h);
  return h;
}

/** 学習記録の読み込みで合わせる：両方のコマンドを時刻順にまとめる。どちらかで消した時刻より前のものは戻さない */
export function mergeSqlHistory(mine: unknown, theirs: unknown): SqlHistory {
  const a = normalizeSqlHistory(mine), b = normalizeSqlHistory(theirs);
  const clearedAt = time(a.clearedAt) >= time(b.clearedAt) ? a.clearedAt : b.clearedAt;
  const cut = time(clearedAt);
  const seen = new Set<string>();
  const commands = [...a.commands, ...b.commands]
    .filter((c) => time(c.at) > cut)
    .filter((c) => {
      const k = `${c.at}\u0001${c.sql}\u0001${c.where}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((x, y) => time(x.at) - time(y.at))
    .slice(-SQL_HISTORY_MAX);
  const updatedAt = time(a.updatedAt) >= time(b.updatedAt) ? a.updatedAt : b.updatedAt;
  return { updatedAt, clearedAt, commands };
}

/** シミュレータ（素のJS）から使えるようにする */
export function exposeSqlHistory(): void {
  const store = (): StorageLike | null => {
    try { return window.localStorage; } catch { return null; }
  };
  (window as unknown as { JoholifeSqlHistory: unknown }).JoholifeSqlHistory = {
    read: () => readSqlHistory(store()),
    append: (sql: string, where: string) => appendSqlHistory(store(), sql, where),
    clear: () => clearSqlHistory(store()),
  };
}
