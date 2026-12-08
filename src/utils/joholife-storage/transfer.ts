// 共通ルール §5「学習記録の書き出し・読み込み」（UI非依存）
//
// 書き出し：joholife: で始まる記録を全部まとめて1つのJSONにする
//   ファイル名 joholife-kiroku-YYYYMMDD.json
//   中身 { app: "joholife", format: 1, exportedAt, items: { 保存名: 中身 } }
// 読み込み：上書きではなく合わせる
//   - シナリオの記録（…:progress）：どちらかで終わっていれば終わった。途中の状態は updatedAt が新しいほう
//   - 画面の好み・名前（joholife:common:〜、…:prefs）：今の端末を優先（空ならファイルから）
//   - そのほか（ツールごとの自動保存など）：保存日時が新しいほう。比べられなければ今の端末
//   - サイトが知らない保存名も捨てずに取り込む
//   - 壊れたファイル・じょうほうらいふのものでないファイルは、一部だけ取り込まず、まるごと断る
import { isDevicePreferenceKey, isExcludedFromExport, isJoholifeKey, listJoholifeKeys, parseKey, type StorageLike } from './keys.ts';
import { legacyOf, mirrorLegacyKeys } from './legacy.ts';
import { countNewlyDone, isProgressRecord, mergeProgress } from './progress.ts';
import { mergeSqlHistory, SQL_HISTORY_KEY } from '../database-simulator/sql-history.ts';

export const APP = 'joholife';
export const FORMAT = 1;
/** これより大きいファイルは読まない（ブラウザに保存できる量より大きいため） */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ITEMS = 2000;
const MAX_KEY_LENGTH = 200;

export type ItemValue = string | Record<string, unknown> | unknown[];

export interface KirokuFile {
  app: typeof APP;
  format: typeof FORMAT;
  exportedAt: string;
  items: Record<string, ItemValue>;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 保存されている文字列を、ファイルに入れる形へ（JSONのオブジェクト・配列なら読みやすいようにほどく） */
function toItem(raw: string): ItemValue {
  try {
    const j = JSON.parse(raw);
    if (typeof j === 'object' && j !== null) return j as ItemValue;
  } catch {
    /* JSONでなければ文字列のまま */
  }
  return raw;
}
/** ファイルの中身を、保存する文字列へ */
const toRaw = (v: ItemValue): string => (typeof v === 'string' ? v : JSON.stringify(v));

const pad = (n: number) => String(n).padStart(2, '0');
export const exportFileName = (now = new Date()): string =>
  `joholife-kiroku-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.json`;

/** 端末の記録をまとめる */
export function buildExport(store: StorageLike, now = new Date()): KirokuFile {
  mirrorLegacyKeys(store);
  const items: Record<string, ItemValue> = {};
  for (const k of listJoholifeKeys(store)) {
    if (isExcludedFromExport(k)) continue;
    const raw = store.getItem(k);
    if (raw !== null) items[k] = toItem(raw);
  }
  return { app: APP, format: FORMAT, exportedAt: now.toISOString(), items };
}

export type ParseResult = { ok: true; file: KirokuFile } | { ok: false; reason: string };

/** 読み込むファイルを確かめる。おかしいところがあれば、まるごと断って理由を返す */
export function parseKirokuFile(text: string): ParseResult {
  if (text.length > MAX_FILE_BYTES) return { ok: false, reason: 'ファイルが大きすぎます。じょうほうらいふで書き出したファイルを選んでください。' };
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'ファイルが壊れているか、JSONファイルではありません。' };
  }
  if (!isObject(j) || j.app !== APP) {
    return { ok: false, reason: 'じょうほうらいふの学習記録のファイルではありません。（シミュレータの「保存」で作ったファイルは、それぞれのシミュレータで読み込んでください）' };
  }
  if (typeof j.format !== 'number' || j.format > FORMAT) {
    return { ok: false, reason: 'このサイトより新しい形のファイルです。ページを再読み込みしてから、もう一度ためしてください。' };
  }
  if (j.format !== FORMAT || !isObject(j.items)) return { ok: false, reason: 'ファイルの形がちがいます。' };
  const entries = Object.entries(j.items);
  if (entries.length > MAX_ITEMS) return { ok: false, reason: '記録の数が多すぎます。' };
  const items: Record<string, ItemValue> = {};
  for (const [k, v] of entries) {
    if (!isJoholifeKey(k) || k.length > MAX_KEY_LENGTH) return { ok: false, reason: `じょうほうらいふのものではない記録が入っています（${k.slice(0, 40)}）。` };
    if (typeof v !== 'string' && (typeof v !== 'object' || v === null)) return { ok: false, reason: `記録の中身がおかしいところがあります（${k}）。` };
    if (k.endsWith(':progress') && parseKey(k)?.version === 1 && !isProgressRecord(v)) {
      return { ok: false, reason: `シナリオの記録の形がおかしいところがあります（${k}）。` };
    }
    if (isExcludedFromExport(k)) continue; // 端末識別コードなどは持ち込まない
    items[k] = v as ItemValue;
  }
  return { ok: true, file: { app: APP, format: FORMAT, exportedAt: typeof j.exportedAt === 'string' ? j.exportedAt : '', items } };
}

// ---- 合わせ方 ----

const time = (s: unknown): number => {
  const n = typeof s === 'string' ? Date.parse(s) : NaN;
  return Number.isNaN(n) ? -Infinity : n;
};
/** 自動保存の中から、いつ保存したかを探す */
const stampOf = (v: ItemValue): number => {
  if (!isObject(v)) return -Infinity;
  return Math.max(time(v.updatedAt), time(v.savedAt), time(v.at), time(v.exportedAt));
};

type Merger = (mine: ItemValue, theirs: ItemValue) => ItemValue;

/** Pythonシナリオレッスン（今の形）：単元ごとに、終わった手順は合わせ、打った行は新しいほう */
const mergePythonUnits: Merger = (mine, theirs) => {
  if (!isObject(mine) || !isObject(theirs)) return mine;
  const out: Record<string, unknown> = { ...mine };
  for (const [unit, t] of Object.entries(theirs)) {
    const m = out[unit];
    if (!isObject(t)) continue;
    if (!isObject(m)) { out[unit] = t; continue; }
    const [newer, older] = time(t.at) > time(m.at) ? [t, m] : [m, t];
    const done = [...new Set([...(Array.isArray(m.done) ? m.done : []), ...(Array.isArray(t.done) ? t.done : [])])];
    const typed = { ...(isObject(older.typed) ? older.typed : {}), ...(isObject(newer.typed) ? newer.typed : {}) };
    out[unit] = { ...newer, done, typed };
  }
  return out;
};

/** パリティ：問題を合わせる（同じ問題なら、正解できたほう） */
const mergeParity: Merger = (mine, theirs) => {
  if (!isObject(mine) || !isObject(theirs) || !Array.isArray(mine.problems) || !Array.isArray(theirs.problems)) return mine;
  const idOf = (p: unknown) => (isObject(p) && typeof p.id === 'string' && !p.id.startsWith('legacy-') ? p.id : JSON.stringify(p));
  const problems = [...mine.problems];
  const index = new Map(problems.map((p, i) => [idOf(p), i]));
  for (const p of theirs.problems) {
    const i = index.get(idOf(p));
    if (i === undefined) { index.set(idOf(p), problems.length); problems.push(p); continue; }
    if (isObject(p) && p.cleared && !(isObject(problems[i]) && (problems[i] as Record<string, unknown>).cleared)) problems[i] = p;
  }
  const newer = stampOf(theirs) > stampOf(mine) ? theirs : mine;
  return { ...newer, problems };
};

const SPECIAL: Record<string, Merger> = {
  'joholife:python-scenario:v1:units': mergePythonUnits,
  'joholife:parity-check:v1': mergeParity,
  // DB正規化シミュレータのSQLコマンド履歴：両方をまとめる（消した時刻より前は戻さない）
  [SQL_HISTORY_KEY]: (mine, theirs) => mergeSqlHistory(mine, theirs) as unknown as ItemValue,
};

export type Action = 'add' | 'update' | 'same' | 'keep';

/** 1つの保存名を合わせる */
export function mergeItem(key: string, mine: ItemValue | null, theirs: ItemValue): { value: ItemValue; action: Action } {
  if (mine === null || mine === '') return { value: theirs, action: 'add' };
  let value: ItemValue;
  if (isDevicePreferenceKey(key)) {
    value = mine;
  } else if (SPECIAL[key]) {
    value = SPECIAL[key](mine, theirs);
  } else if (key.endsWith(':progress') && isProgressRecord(mine) && isProgressRecord(theirs)) {
    value = mergeProgress(mine, theirs);
  } else {
    value = stampOf(theirs) > stampOf(mine) ? theirs : mine;
  }
  const same = toRaw(value) === toRaw(mine);
  return { value, action: same ? (toRaw(theirs) === toRaw(mine) ? 'same' : 'keep') : 'update' };
}

export interface ImportPlan {
  writes: { key: string; raw: string; legacy: string | null }[];
  summary: {
    /** 新しく「終わった」になるシナリオ */
    newlyDone: number;
    /** この端末になかった記録 */
    added: number;
    /** 合わせて変わる記録 */
    updated: number;
    /** 今の端末のほうを残す記録 */
    kept: number;
    /** 同じだった記録 */
    same: number;
  };
}

/** 読み込む前に、何がどう変わるかを調べる（まだ書かない） */
export function planImport(store: StorageLike, file: KirokuFile): ImportPlan {
  mirrorLegacyKeys(store);
  const plan: ImportPlan = { writes: [], summary: { newlyDone: 0, added: 0, updated: 0, kept: 0, same: 0 } };
  for (const [key, theirs] of Object.entries(file.items)) {
    const raw = store.getItem(key);
    const mine = raw === null ? null : toItem(raw);
    if (key.endsWith(':progress') && isProgressRecord(theirs)) {
      plan.summary.newlyDone += countNewlyDone(isProgressRecord(mine) ? mine : {}, theirs);
    }
    const { value, action } = mergeItem(key, mine, theirs);
    plan.summary[action === 'add' ? 'added' : action === 'update' ? 'updated' : action === 'keep' ? 'kept' : 'same']++;
    if (action === 'add' || action === 'update') plan.writes.push({ key, raw: toRaw(value), legacy: legacyOf(key) });
  }
  return plan;
}

/** 調べた内容を書く。古い名前で読んでいるページのために、古い名前にも書く。書けなかった保存名を返す */
export function applyImport(store: StorageLike, plan: ImportPlan): string[] {
  const failed: string[] = [];
  for (const w of plan.writes) {
    try {
      store.setItem(w.key, w.raw);
      if (w.legacy) store.setItem(w.legacy, w.raw);
    } catch {
      failed.push(w.key);
    }
  }
  return failed;
}
