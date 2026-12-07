// 単元の地図（共通ルール §5「あとから増える・並べ替えるときのルール」）
//
// 問題演習の一覧の「並び・どの単元に入るか」は、ここにだけ書く。記録（端末の保存）には書かない。
// - 一度公開したID（問題演習のID・シナリオID）は変えない。消したIDは使い回さない（永久欠番）
// - 表示名（タイトル）は各問題のYAMLや、ここの title で自由に変えてよい
// - 新しい問題演習を足すときは、public/questions/index.yaml と、ここの order の両方に追加する
//   （ここに書かないと、問題演習の一覧に出ない）

export interface UnitGroup {
  /** 小見出し */
  title: string;
  /** 問題演習のID（並べたい順） */
  order: string[];
}

export interface UnitCategory {
  /** カテゴリID（/quiz#database のように開ける。変えない） */
  id: string;
  /** 一覧の見出し（'kadai' = いちばん上の課題、'unit' = 単元） */
  section: 'kadai' | 'unit';
  title: string;
  icon: string;
  /** 開いたときにいちばん上に出すお知らせ */
  note?: string;
  /** 問題演習のID（並べたい順）。groups があるときは書かない（groups から作る） */
  order?: string[];
  /** カテゴリの中をさらに小見出しで分けるとき */
  groups?: UnitGroup[];
  /** プログラミング問題（/programming-exercise/ID へ開く） */
  isProgramming?: boolean;
}

export const UNIT_MAP: UnitCategory[] = [
  {
    id: 'kadai-joho1',
    section: 'kadai',
    title: '情報Ⅰ',
    icon: '1️⃣',
    note: '📢 2026年の情報Ⅰの冬休み課題は、このサイトにはありません。担当の先生の指示にしたがってください。',
    groups: [
      { title: '冬休み課題2025（Pythonのコードトレース）', order: ['winter-break-01', 'winter-break-02', 'winter-break-03', 'winter-break-04', 'winter-break-05', 'winter-break-06'] },
    ],
  },
  {
    id: 'kadai-joho2',
    section: 'kadai',
    title: '情報Ⅱ',
    icon: '2️⃣',
    groups: [
      { title: '冬休み課題2026（データの分析）', order: ['winter-da-1', 'winter-da-2', 'winter-da-3', 'winter-da-4', 'winter-da-5', 'winter-da-6'] },
      { title: '夏休み課題（提出できなかった人向け）', order: ['summer-lit-1', 'summer-lit-2', 'summer-lit-3', 'summer-lit-4', 'summer-lit-5', 'summer-lit-6'] },
    ],
  },
  {
    id: 'digital',
    section: 'unit',
    title: 'デジタル化',
    icon: '💾',
    order: ['binary_conversion', 'hex_conversion', 'image_digitization', 'logic-circuits'],
  },
  {
    id: 'ethics',
    section: 'unit',
    title: '情報モラル',
    icon: '⚖️',
    order: ['copyright', 'industrial', 'portrait', 'moraru', 'sports_festival_smartphone'],
  },
  {
    id: 'network',
    section: 'unit',
    title: 'ネットワーク',
    icon: '🌐',
    order: [
      'network1', 'network2',
      'network-construction', 'network-troubleshooting', 'network-construction-3',
      'network-construction-4', 'network-construction-5',
      'subnet_mask_conversion', 'subnet_calculation', 'subnet_address_calculation',
      'network-construction-6', 'network-construction-7',
    ],
  },
  {
    id: 'error-detection',
    section: 'unit',
    title: '通信の誤り検出',
    icon: '📡',
    order: ['parity-1', 'parity-2'],
  },
  {
    id: 'cryptography',
    section: 'unit',
    title: '暗号・認証',
    icon: '🔑',
    order: ['key-exchange-dh', 'key-exchange-passkey', 'key-exchange-phish', 'key-exchange-sig', 'key-exchange-cert', 'key-exchange-three', 'key-exchange-mitm', 'key-exchange-three-min', 'key-exchange-replay', 'key-exchange-swap'],
  },
  {
    id: 'programming',
    section: 'unit',
    title: 'プログラミング',
    icon: '🐍',
    order: ['hello-world', 'multiplication', 'conditional', 'for-loop', 'list-loop', 'sum-calculation', 'linear-search', 'binary-search', 'bubble-sort', 'selection-sort', 'leap-year', 'gcd-euclidean', 'prime-number', 'decimal-to-binary-conversion', 'binary-to-decimal-conversion'],
    isProgramming: true,
  },
  {
    id: 'python-lesson',
    section: 'unit',
    title: 'Pythonシナリオレッスン',
    icon: '🐍',
    order: ['python-lesson-1', 'python-lesson-2', 'python-lesson-3', 'python-lesson-4', 'python-lesson-5', 'python-lesson-6', 'python-lesson-7', 'python-lesson-8'],
  },
  {
    id: 'database',
    section: 'unit',
    title: 'データベース',
    icon: '🗄️',
    order: ['words-db-1', 'words-db-2', 'database-normalization', 'database-normalization-2', 'database-normalization-3', 'sql-select', 'sql-exercise-2'],
  },
  {
    id: 'data-analysis',
    section: 'unit',
    title: 'データの分析',
    icon: '📊',
    order: ['words-da-1', 'words-da-2', 'words-da-3', 'data-analysis-1', 'data-analysis-2', 'data-analysis-3', 'data-analysis-4', 'data-analysis-5', 'data-analysis-6', 'data-analysis-7', 'data-analysis-8', 'data-analysis-9', 'data-analysis-10', 'data-analysis-11', 'data-analysis-12', 'data-analysis-13'],
  },
];

/**
 * 問題演習とシミュレータのシナリオのつながり（共通ルール §4「問題演習の一覧は、この記録を読んで終わった印をつける」）。
 * 問題演習のID → そのシナリオの記録（joholife:ツールID:v1:progress のシナリオID）。
 * シミュレータが §4 の形で記録するようになったら、ここに足す。足すと一覧に ✅ が出る。
 */
export const SCENARIO_OF: Record<string, { tool: string; scenario: string }> = {};

/** カテゴリの問題演習のID（groups があればそこから作る） */
export const orderOf = (c: UnitCategory): string[] => (c.groups ? c.groups.flatMap((g) => g.order) : c.order ?? []);
