// 単元の地図（共通ルール §5「あとから増える・並べ替えるときのルール」）
//
// 問題演習の一覧の「並び・どの単元に入るか」は、ここにだけ書く。記録（端末の保存）には書かない。
// - 一度公開したID（問題演習のID・シナリオID）は変えない。消したIDは使い回さない（永久欠番）
//   欠番：network1・network2（ネットワーク基礎①②、2026-12-16 に削除）
//   一覧から外したもの（ページは残っている）：network-construction・network-troubleshooting・network-construction-3〜7（ネットワーク構築課題①〜⑦、2026-12-16。ネットワークシナリオ課題①〜⑦に置きかえ）
// - 表示名（タイトル）は各問題のYAMLや、ここの title で自由に変えてよい
// - 新しい問題演習を足すときは、public/questions/index.yaml と、ここの order の両方に追加する
//   （ここに書かないと、問題演習の一覧に出ない）
import { scenarioHref } from '../../utils/joholife-storage/scenario-url.ts';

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
    id: 'society',
    section: 'unit',
    title: '情報社会',
    icon: '🗃️',
    order: ['info-sort-1', 'info-sort-2', 'info-sort-3'],
  },
  {
    id: 'info-design',
    section: 'unit',
    title: '情報デザイン',
    icon: '🎨',
    order: ['info-sort-5', 'info-sort-6', 'info-sort-7'],
  },
  {
    id: 'digital',
    section: 'unit',
    title: 'デジタル化',
    icon: '💾',
    order: ['bit-signal-1', 'bit-signal-2', 'bit-signal-3', 'bit-signal-4', 'bit-signal-5', 'bit-signal-6', 'bit-signal-7', 'words-dg-1', 'words-dg-2', 'words-dg-3', 'binary_conversion', 'hex_conversion', 'image_digitization', 'logic-circuits'],
  },
  {
    id: 'ethics',
    section: 'unit',
    title: '情報モラル',
    icon: '⚖️',
    order: ['info-sort-4', 'copyright', 'industrial', 'portrait', 'moraru', 'sports_festival_smartphone'],
  },
  {
    id: 'network',
    section: 'unit',
    title: 'ネットワーク',
    icon: '🌐',
    order: [
      'words-nw-1', 'words-nw-2', 'words-nw-3',
      'network-scenario-lan', 'network-scenario-trouble', 'network-scenario-two-lan',
      'network-scenario-web-server', 'network-scenario-dns', 'network-scenario-http-tcp',
      'subnet_mask_conversion', 'subnet_calculation', 'subnet_address_calculation',
      'network-scenario-subnet',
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
    order: ['words-cr-1', 'words-cr-2', 'words-cr-3', 'key-exchange-dh', 'key-exchange-passkey', 'key-exchange-phish', 'key-exchange-sig', 'key-exchange-cert', 'key-exchange-three', 'key-exchange-mitm', 'key-exchange-three-min', 'key-exchange-replay', 'key-exchange-swap'],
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
    order: ['words-pg-1', 'words-pg-2', 'words-pg-3', 'python-lesson-1', 'python-lesson-2', 'python-lesson-3', 'python-lesson-4', 'python-lesson-5', 'python-lesson-6', 'python-lesson-7', 'python-lesson-8'],
  },
  {
    id: 'database',
    section: 'unit',
    title: 'データベース',
    icon: '🗄️',
    order: ['words-db-1', 'words-db-2', 'database-normalization', 'database-normalization-2', 'database-normalization-3', 'sql-scenario-search', 'sql-scenario-edit', 'sql-scenario-join', 'transaction-1', 'transaction-2', 'transaction-3', 'transaction-4', 'transaction-5'],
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
export const SCENARIO_OF: Record<string, { tool: string; scenario: string }> = {
  // 鍵交換シミュレータ（自由モードの課題⑥〜⑩はシナリオではないので入れない）
  'key-exchange-dh': { tool: 'key-exchange', scenario: 'dh' },
  'key-exchange-passkey': { tool: 'key-exchange', scenario: 'passkey' },
  'key-exchange-phish': { tool: 'key-exchange', scenario: 'phish' },
  'key-exchange-sig': { tool: 'key-exchange', scenario: 'sig' },
  'key-exchange-cert': { tool: 'key-exchange', scenario: 'cert' },
  // データ分析
  'data-analysis-1': { tool: 'data-analysis', scenario: 'data-types' },
  'data-analysis-2': { tool: 'data-analysis', scenario: 'choose-graph' },
  'data-analysis-3': { tool: 'data-analysis', scenario: 'box-basics' },
  'data-analysis-4': { tool: 'data-analysis', scenario: 'spread-sd' },
  'data-analysis-5': { tool: 'data-analysis', scenario: 'deviation-score' },
  'data-analysis-6': { tool: 'data-analysis', scenario: 'describe-gyoza' },
  'data-analysis-7': { tool: 'data-analysis', scenario: 'groups-test' },
  'data-analysis-8': { tool: 'data-analysis', scenario: 'corr-spending' },
  'data-analysis-9': { tool: 'data-analysis', scenario: 'third-variable' },
  'data-analysis-10': { tool: 'data-analysis', scenario: 'regression' },
  'data-analysis-11': { tool: 'data-analysis', scenario: 'scales' },
  'data-analysis-12': { tool: 'data-analysis', scenario: 'ttest' },
  'data-analysis-13': { tool: 'data-analysis', scenario: 'chisq' },
  // Pythonシナリオレッスン（単元がそのままシナリオ）
  'python-lesson-1': { tool: 'python-scenario', scenario: 'print' },
  'python-lesson-2': { tool: 'python-scenario', scenario: 'variables' },
  'python-lesson-3': { tool: 'python-scenario', scenario: 'input' },
  'python-lesson-4': { tool: 'python-scenario', scenario: 'if' },
  'python-lesson-5': { tool: 'python-scenario', scenario: 'list' },
  'python-lesson-6': { tool: 'python-scenario', scenario: 'for' },
  'python-lesson-7': { tool: 'python-scenario', scenario: 'while' },
  'python-lesson-8': { tool: 'python-scenario', scenario: 'function' },
  // パリティチェック（課題の条件を満たしたら「終わった」）
  'parity-1': { tool: 'parity-check', scenario: 'even-odd' },
  'parity-2': { tool: 'parity-check', scenario: 'two-dim' },
  // DB正規化シミュレータ（正規化①〜③・SQL④〜⑥）
  'database-normalization': { tool: 'database-simulator', scenario: 'library' },
  'database-normalization-2': { tool: 'database-simulator', scenario: 'festival' },
  'database-normalization-3': { tool: 'database-simulator', scenario: 'grades' },
  'sql-scenario-search': { tool: 'database-simulator', scenario: 'sql-search' },
  'sql-scenario-edit': { tool: 'database-simulator', scenario: 'sql-edit' },
  'sql-scenario-join': { tool: 'database-simulator', scenario: 'sql-join' },
  // ネットワーク構築シミュレータ（シナリオ①②）
  'network-scenario-lan': { tool: 'network-simulator', scenario: 'pc-lan' },
  'network-scenario-trouble': { tool: 'network-simulator', scenario: 'trouble' },
  'network-scenario-two-lan': { tool: 'network-simulator', scenario: 'two-lan' },
  'network-scenario-web-server': { tool: 'network-simulator', scenario: 'web-server' },
  'network-scenario-dns': { tool: 'network-simulator', scenario: 'dns' },
  'network-scenario-http-tcp': { tool: 'network-simulator', scenario: 'http-tcp' },
  'network-scenario-subnet': { tool: 'network-simulator', scenario: 'subnet' },
  // 豆電球の合図シミュレータ（ビット・2進数の入口①〜④）
  'bit-signal-1': { tool: 'bit-signal', scenario: 'make-signals' },
  'bit-signal-2': { tool: 'bit-signal', scenario: 'count-patterns' },
  'bit-signal-3': { tool: 'bit-signal', scenario: 'count-bulbs' },
  'bit-signal-4': { tool: 'bit-signal', scenario: 'bit-name' },
  'bit-signal-5': { tool: 'bit-signal', scenario: 'count-binary' },
  'bit-signal-6': { tool: 'bit-signal', scenario: 'binary-to-decimal' },
  'bit-signal-7': { tool: 'bit-signal', scenario: 'decimal-to-binary' },
  // 情報の仕分けシミュレータ（情報Ⅰ第1章：モノと情報・メディアの分類）
  'info-sort-1': { tool: 'info-sort', scenario: 'thing-or-info' },
  'info-sort-2': { tool: 'info-sort', scenario: 'media-kind' },
  'info-sort-3': { tool: 'info-sort', scenario: 'comm-forms' },
  'info-sort-4': { tool: 'info-sort', scenario: 'rights-and-ip' },
  'info-sort-5': { tool: 'info-sort', scenario: 'organize-info' },
  'info-sort-6': { tool: 'info-sort', scenario: 'pictogram-color' },
  'info-sort-7': { tool: 'info-sort', scenario: 'universal-design' },
  // トランザクションシミュレーター（排他制御①〜③・障害回復④⑤）
  'transaction-1': { tool: 'transaction-simulator', scenario: 'no-lock' },
  'transaction-2': { tool: 'transaction-simulator', scenario: 'lock' },
  'transaction-3': { tool: 'transaction-simulator', scenario: 'deadlock' },
  'transaction-4': { tool: 'transaction-simulator', scenario: 'rollback' },
  'transaction-5': { tool: 'transaction-simulator', scenario: 'rollforward' },
  // 語句スライド（確認問題に合格したら「終わった」。記録は utils/joholife-storage/quiz-record.ts）
  'words-db-1': { tool: 'quiz', scenario: 'words-db-1-check' },
  'words-db-2': { tool: 'quiz', scenario: 'words-db-2-check' },
  'words-da-1': { tool: 'quiz', scenario: 'words-da-1-check' },
  'words-da-2': { tool: 'quiz', scenario: 'words-da-2-check' },
  'words-da-3': { tool: 'quiz', scenario: 'words-da-3-check' },
  'words-pg-1': { tool: 'quiz', scenario: 'words-pg-1-check' },
  'words-pg-2': { tool: 'quiz', scenario: 'words-pg-2-check' },
  'words-pg-3': { tool: 'quiz', scenario: 'words-pg-3-check' },
  'words-nw-1': { tool: 'quiz', scenario: 'words-nw-1-check' },
  'words-nw-2': { tool: 'quiz', scenario: 'words-nw-2-check' },
  'words-nw-3': { tool: 'quiz', scenario: 'words-nw-3-check' },
  'words-cr-1': { tool: 'quiz', scenario: 'words-cr-1-check' },
  'words-cr-2': { tool: 'quiz', scenario: 'words-cr-2-check' },
  'words-cr-3': { tool: 'quiz', scenario: 'words-cr-3-check' },
  'words-dg-1': { tool: 'quiz', scenario: 'words-dg-1-check' },
  'words-dg-2': { tool: 'quiz', scenario: 'words-dg-2-check' },
  'words-dg-3': { tool: 'quiz', scenario: 'words-dg-3-check' },
};

/** シミュレータの URL（ツールID → ページ）。問題演習からシナリオを開くリンクに使う */
export const TOOL_PATH: Record<string, string> = {
  'key-exchange': '/key-exchange-simulator',
  'data-analysis': '/data-analysis',
  'python-scenario': '/python-scenario',
  'parity-check': '/parity-check',
  'database-simulator': '/database-simulator',
  'transaction-simulator': '/transaction-simulator',
  'network-simulator': '/network-simulator',
  'bit-signal': '/bit-signal',
  'info-sort': '/info-sort',
};

/** シナリオから、それを提出する問題演習のID（なければ null）。「問題演習にもどる」ボタンに使う */
export function quizIdOf(tool: string, scenario: string): string | null {
  for (const [id, s] of Object.entries(SCENARIO_OF)) if (s.tool === tool && s.scenario === scenario) return id;
  return null;
}

/** 問題演習から、そのシナリオを開くリンク（つながっていなければ null） */
export function scenarioLinkOf(quizId: string): string | null {
  const s = SCENARIO_OF[quizId];
  const path = s && TOOL_PATH[s.tool];
  return path ? scenarioHref(path, s.scenario) : null;
}

/** カテゴリの問題演習のID（groups があればそこから作る） */
export const orderOf = (c: UnitCategory): string[] => (c.groups ? c.groups.flatMap((g) => g.order) : c.order ?? []);
