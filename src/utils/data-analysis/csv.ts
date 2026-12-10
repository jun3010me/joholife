// データ分析：CSVの読み込み（UI非依存）。
// - 文字コードは UTF-8 を試し、だめなら Shift_JIS とみなす（SSDSEや、Excelで書き出したCSVはShift_JISが多い）
// - SSDSEは見出しが2〜3行（項目コード・年度・項目名）あるので、項目名の行を探して使う
// - 「全国」の行は、都道府県・市と同じ並びで比べると混乱するので分析から除く

export interface Variable {
  /** CSVの列番号（0始まり） */
  index: number;
  /** 画面に出す名前（SSDSE-Cの「01　穀類」のような分類の合計は「穀類（合計）」にする） */
  name: string;
  /** 選択メニューでまとめる見出し */
  group: string;
  /** 単位（わかる場合だけ） */
  unit: string;
}

/** 文字の列（クラス・性別・備考など）。グループ分けや、点をタップしたときの表示に使う */
export interface TextColumn {
  index: number;
  name: string;
  /** 中身の種類の数（グループ分けに向くかの目安） */
  distinct: number;
  /** 空欄でない行の数 */
  filled: number;
}

export interface DataRow {
  /** 点の名前（市・都道府県など） */
  label: string;
  cells: string[];
}

export interface Dataset {
  fileName: string;
  encoding: 'UTF-8' | 'Shift_JIS';
  /** 項目名として使った行の番号（0始まり） */
  headerRow: number;
  variables: Variable[];
  /** 文字の列（点の名前に使った列も含む） */
  texts: TextColumn[];
  /** 点の名前に使った列の番号（無ければ -1） */
  labelIndex: number;
  rows: DataRow[];
  /** 「全国」として除いた行の数 */
  dropped: number;
}

/** 項目名の行の先頭に来る見出し（SSDSE A〜F で使われているもの） */
const HEADER_FIRST_CELLS = ['地域コード', '年度', '男女の別'];
/** 点の名前に使う列の候補（先にあるものを優先） */
const LABEL_COLUMNS = ['市', '市区町村', '都道府県'];
/** 分類の合計を表す列名（例：「01　穀類」） */
const GROUP_TOTAL = /^\d{2}[\s　]+(.+)$/;

export function decodeCsv(buf: ArrayBuffer | Uint8Array): { text: string; encoding: Dataset['encoding'] } {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: text.replace(/^﻿/, ''), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('shift_jis').decode(bytes), encoding: 'Shift_JIS' };
  }
}

/** ダブルクォートで囲まれたセル（中のカンマ・改行・""）にも対応する */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

export const toNumber = (v: string | undefined): number => Number(String(v ?? '').trim().replace(/,/g, ''));
export const isNumeric = (v: string | undefined): boolean => v != null && v.trim() !== '' && Number.isFinite(toNumber(v));

export interface BuildOptions {
  /** 列名から単位を決める（サンプルデータ用） */
  unitOf?: (name: string) => string;
}

export function buildDataset(rows: string[][], fileName: string, encoding: Dataset['encoding'], opts: BuildOptions = {}): Dataset {
  if (rows.length < 2) throw new Error('データの行が見つかりません。');
  let headerRow = 0;
  for (let i = 0; i < Math.min(6, rows.length); i++) {
    if (HEADER_FIRST_CELLS.includes((rows[i][0] ?? '').trim())) { headerRow = i; break; }
  }
  const names = rows[headerRow].map((s, j) => s.trim() || `列${j + 1}`);
  const body = rows.slice(headerRow + 1);
  if (!body.length) throw new Error('データの行が見つかりません。');
  // 空欄でないセルの9割以上が数値で、空欄が半分以下なら「数値の列」とみなす（ところどころの空欄・文字は許し、その行は組み合わせごとに除く）
  const numeric = names.map((_, j) => {
    const filled = body.filter((r) => (r[j] ?? '').trim() !== '').length;
    return filled > 0 && filled >= body.length / 2 && body.filter((r) => isNumeric(r[j])).length >= filled * 0.9;
  });
  const textCols = names.map((_, j) => j).filter((j) => !numeric[j]);
  const labelIndex = LABEL_COLUMNS.map((n) => names.indexOf(n)).find((j) => j >= 0 && !numeric[j]) ?? textCols[0] ?? -1;
  const kept = body.filter((r) => !textCols.some((j) => (r[j] ?? '').trim() === '全国'));
  const unitOf = opts.unitOf ?? (() => '');

  const variables: Variable[] = [];
  let group = '全体';
  names.forEach((name, index) => {
    if (!numeric[index]) return;
    const m = name.match(GROUP_TOTAL);
    if (m) {
      group = m[1];
      variables.push({ index, name: `${m[1]}（合計）`, group, unit: unitOf(name) });
    } else variables.push({ index, name, group, unit: unitOf(name) });
  });
  if (!variables.length) throw new Error('数値の列が見つかりません。');

  const texts: TextColumn[] = textCols.map((index) => ({
    index, name: names[index],
    distinct: new Set(kept.map((r) => (r[index] ?? '').trim()).filter((v) => v !== '')).size,
    filled: kept.filter((r) => (r[index] ?? '').trim() !== '').length,
  }));

  return {
    fileName, encoding, headerRow, variables, texts, labelIndex,
    rows: kept.map((cells) => ({ label: labelIndex >= 0 ? (cells[labelIndex] ?? '').trim() : '', cells })),
    dropped: body.length - kept.length,
  };
}

/** ファイルの中身から一気にデータセットを作る */
export function readDataset(buf: ArrayBuffer | Uint8Array, fileName: string, opts: BuildOptions = {}): Dataset {
  const { text, encoding } = decodeCsv(buf);
  return buildDataset(parseCsv(text), fileName, encoding, opts);
}

export const findVariable = (ds: Dataset, name: string | null): Variable | undefined =>
  name == null ? undefined : ds.variables.find((v) => v.name === name);

/** 2つの列を取り出す。どちらかが空欄・数値でない行は、両方から除く */
export function pairColumns(ds: Dataset, x: Variable, y: Variable): { xs: number[]; ys: number[]; labels: string[] } {
  const xs: number[] = [], ys: number[] = [], labels: string[] = [];
  for (const r of ds.rows) {
    if (!isNumeric(r.cells[x.index]) || !isNumeric(r.cells[y.index])) continue;
    xs.push(toNumber(r.cells[x.index])); ys.push(toNumber(r.cells[y.index])); labels.push(r.label);
  }
  return { xs, ys, labels };
}

/** グループ分けに使える文字の列（ほぼ全部の行に入っていて、中身が2〜12種類で、点の名前の列ではないもの） */
export const groupColumns = (ds: Dataset): TextColumn[] =>
  ds.texts.filter((t) => t.index !== ds.labelIndex && t.distinct >= 2 && t.distinct <= 12 && t.filled >= ds.rows.length * 0.8);

export const findText = (ds: Dataset, name: string | null): TextColumn | undefined =>
  name == null ? undefined : ds.texts.find((t) => t.name === name);

// ---- 行の絞り込み（SSDSE-B のように、同じ都道府県が年度ごとに何行もあるデータ用） ----

/** 絞り込みの条件。列の名前と、その値（文字のまま比べる） */
export interface RowFilter { col: string; value: string }

/** 絞り込みの選択肢：年度で選ぶ（47都道府県になる）・点の名前で選ぶ（その都道府県の年ごとの移り変わりになる） */
export interface FilterOptions { years: string[]; labels: string[]; yearCol: string; labelCol: string }

/**
 * 点の名前が何度も出てくる（同じ都道府県が年度ごとにある）データのときだけ、絞り込みの選択肢を返す。
 * 年度は新しい順、点の名前は最初に出てきた順
 */
export function filterOptions(ds: Dataset): FilterOptions | null {
  if (ds.labelIndex < 0) return null;
  const names = new Set(ds.rows.map((r) => r.label));
  if (names.size === ds.rows.length) return null;
  const yearVar = ds.variables.find((v) => v.name === '年度');
  const yearCol = yearVar?.index ?? ds.texts.find((t) => t.name === '年度')?.index;
  if (yearCol === undefined) return null;
  const years = [...new Set(ds.rows.map((r) => (r.cells[yearCol] ?? '').trim()).filter(Boolean))].sort((a, b) => Number(b) - Number(a));
  const labelCol = ds.texts.find((t) => t.index === ds.labelIndex)!.name;
  return { years, labels: [...names], yearCol: '年度', labelCol };
}

/** 条件に合う行だけのデータを作る（列はそのまま） */
export function applyFilter(ds: Dataset, f: RowFilter | null): Dataset {
  if (!f) return ds;
  const col = ds.variables.find((v) => v.name === f.col)?.index ?? ds.texts.find((t) => t.name === f.col)?.index;
  if (col === undefined) return ds;
  return { ...ds, rows: ds.rows.filter((r) => (r.cells[col] ?? '').trim() === f.value) };
}
