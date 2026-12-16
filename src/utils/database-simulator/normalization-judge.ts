// データベース正規化課題①〜③の判定（UI非依存）。
// シミュレータの保存JSONの、テーブルの形（列・主キー・リレーション）だけを見る。テーブル名は問わない。

export interface JudgeResult { valid: boolean; message: string }
interface Column { name: string; isPrimaryKey?: boolean }
interface Table { columns: Column[]; sampleData?: Record<string, unknown>[] }
interface Relation { columnName: string }
interface Saved { tables?: Table[]; relations?: Relation[] }

const bad = (message: string): JudgeResult => ({ valid: false, message });
const names = (t: Table) => t.columns.map((c) => c.name);
const pks = (t: Table) => t.columns.filter((c) => c.isPrimaryKey).map((c) => c.name);
const has = (t: Table, cols: string[]) => cols.every((c) => names(t).includes(c));
const keyIsUnique = (t: Table, keys: string[]) => {
  const values = (t.sampleData || []).map((r) => keys.map((k) => String(r[k] ?? '')).join('|'));
  return new Set(values).size === values.length;
};
const countMessage = (n: number, tables?: Table[]) => `テーブル数が${n}つではありません（現在: ${tables ? tables.length : 0}個）`;

/** 課題①：列がそろっているかを見る（余分な列や重複レコードは問わない） */
function judgeLibrary({ tables, relations }: Saved): JudgeResult {
  if (!tables || tables.length !== 3) return bad(countMessage(3, tables));
  const defs = [
    { label: '貸出トランザクションテーブル', find: ['貸出ID', '貸出日', '返却予定日'], cols: ['貸出ID', '貸出日', '返却予定日', '会員ID', '書籍ID', '貸出状態'], pk: '貸出ID' },
    { label: '会員マスタテーブル', find: ['会員ID', '会員名', '会員電話番号'], cols: ['会員ID', '会員名', '会員電話番号', '会員住所'], pk: '会員ID' },
    { label: '書籍マスタテーブル', find: ['書籍ID', '書籍名', '著者名'], cols: ['書籍ID', '書籍名', '著者名', '出版社', 'ISBN', '分類'], pk: '書籍ID' },
  ];
  // 1つのテーブルは1つの役にだけ当てはめる（上の順で先に合ったもの。同じ役が2つあれば後のもの）
  const found: (Table | undefined)[] = [undefined, undefined, undefined];
  for (const t of tables) {
    const i = defs.findIndex((d) => has(t, d.find));
    if (i >= 0) found[i] = t;
  }
  for (const [i, d] of defs.entries()) {
    if (!found[i]) return bad(`${d.label}が見つかりません。${d.find.join('、')}を含むテーブルを作成してください。`);
  }
  for (const [i, d] of defs.entries()) {
    const missing = d.cols.filter((c) => !names(found[i]!).includes(c));
    if (missing.length > 0) return bad(`${d.label}に必要な列が不足しています: ${missing.join(', ')}`);
  }
  for (const [i, d] of defs.entries()) {
    if (!pks(found[i]!).includes(d.pk)) return bad(`${d.label}の主キーが正しく設定されていません。${d.pk}を主キーに設定してください。`);
  }
  if (!relations || relations.length < 2) return bad('テーブル間のリレーションが不足しています。会員IDと書籍IDを使って適切なリレーションを設定してください。');
  if (!relations.some((r) => r.columnName === '会員ID')) return bad('会員マスタと貸出トランザクション間のリレーション（会員ID）が設定されていません。');
  if (!relations.some((r) => r.columnName === '書籍ID')) return bad('書籍マスタと貸出トランザクション間のリレーション（書籍ID）が設定されていません。');
  return { valid: true, message: '全ての条件を満たしています！データベースが正しく第3正規形まで正規化されました。' };
}

interface TableDef { label: string; find: string[]; cols: string[]; pk: string[] }
interface StrictRule {
  defs: TableDef[];
  /** 重複した行が残っていないかを見るテーブル（defs の順番の番号）と、残っていたときのことば */
  unique: number[];
  duplicate: (d: TableDef) => string;
  relations: string[];
  ok: string;
}

/** 課題②③：列の過不足・主キー・重複・リレーションまで見る */
function judgeStrict(rule: StrictRule, { tables, relations }: Saved): JudgeResult {
  const { defs } = rule;
  if (!tables || tables.length !== defs.length) return bad(countMessage(defs.length, tables));
  const found: Table[] = [];
  for (const d of defs) {
    const t = tables.find((x) => has(x, d.find));
    if (!t) return bad(`${d.label}が見つかりません。${d.find.join('、')}を含むテーブルを作成してください。`);
    const missing = d.cols.filter((c) => !names(t).includes(c));
    if (missing.length > 0) return bad(`${d.label}に必要な列が不足しています: ${missing.join(', ')}`);
    const extra = names(t).filter((c) => !d.cols.includes(c));
    if (extra.length > 0) return bad(`${d.label}に、ほかのテーブルに分けるべき列が残っています: ${extra.join(', ')}`);
    const p = pks(t);
    if (p.length !== d.pk.length || !d.pk.every((k) => p.includes(k))) {
      return bad(d.pk.length > 1
        ? `${d.label}の主キーが正しく設定されていません。${d.pk.join('と')}の両方に🔑を付けて、複合主キーにしてください。`
        : `${d.label}の主キーが正しく設定されていません。${d.pk[0]}だけを主キーにしてください。`);
    }
    found.push(t);
  }
  for (const i of rule.unique) {
    if (!keyIsUnique(found[i], defs[i].pk)) return bad(rule.duplicate(defs[i]));
  }
  for (const key of rule.relations) {
    if (!relations || !relations.some((r) => r.columnName === key)) return bad(`${key}によるテーブル間のつながり（リレーション）がありません。`);
  }
  return { valid: true, message: rule.ok };
}

const FESTIVAL: StrictRule = {
  defs: [
    { label: '売上テーブル', find: ['売上ID', '売上日時'], cols: ['売上ID', '売上日時', '商品ID', '数量'], pk: ['売上ID'] },
    { label: '商品テーブル', find: ['商品ID', '商品名'], cols: ['商品ID', '商品名', '価格', 'クラスID'], pk: ['商品ID'] },
    { label: 'クラステーブル', find: ['クラスID', 'クラス名'], cols: ['クラスID', 'クラス名', '出店名', '担任ID'], pk: ['クラスID'] },
    { label: '担任テーブル', find: ['担任ID', '担任名'], cols: ['担任ID', '担任名', '担当教科'], pk: ['担任ID'] },
  ],
  unique: [1, 2, 3],
  duplicate: (d) => `${d.pk[0]}が同じ行が残っています。「重複レコード削除」を押して、重複をなくしてください。`,
  relations: ['商品ID', 'クラスID', '担任ID'],
  ok: '全ての条件を満たしています！売上 → 商品 → クラス → 担任とたどれる、第3正規形のデータベースになりました。',
};

const GRADES: StrictRule = {
  defs: [
    { label: '成績テーブル', find: ['点数'], cols: ['生徒ID', '科目ID', '点数'], pk: ['生徒ID', '科目ID'] },
    { label: '生徒テーブル', find: ['生徒ID', '生徒名'], cols: ['生徒ID', '生徒名', 'クラス'], pk: ['生徒ID'] },
    { label: '科目テーブル', find: ['科目ID', '科目名'], cols: ['科目ID', '科目名', '担当教員'], pk: ['科目ID'] },
  ],
  unique: [0, 1, 2],
  duplicate: (d) => `${d.label}に、主キー（${d.pk.join('＋')}）が同じ行が残っています。「重複レコード削除」を押してください。`,
  relations: ['生徒ID', '科目ID'],
  ok: '全ての条件を満たしています！成績テーブルは「生徒ID＋科目ID」の複合主キーで、生徒・科目のテーブルとつながっています。',
};

/** シナリオIDごとの判定。保存JSONの形がこわれていると例外を投げる（画面が「形式を確認してください」と出す） */
export function judgeNormalization(scenario: string, data: unknown): JudgeResult {
  const saved = data as Saved;
  switch (scenario) {
    case 'library': return judgeLibrary(saved);
    case 'festival': return judgeStrict(FESTIVAL, saved);
    case 'grades': return judgeStrict(GRADES, saved);
    default: throw new Error(`知らないシナリオです: ${scenario}`);
  }
}
