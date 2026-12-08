// 問題演習「SQLシナリオ課題④⑤」の課題一覧。1つの課題が1つの提出ページ（/quiz/<id>）。
// DB正規化シミュレータのSQLのシナリオ（public/database-simulator/scripts/scenario/sql-scenarios.js）を
// 最後まで進めて「💾 保存」したJSONを提出すると、打ったコマンドを打ち直して判定し、修了証を発行する。
export interface SqlScenarioTask {
  /** 問題演習の単元ID（URLは /quiz/<id>） */
  id: string;
  /** シミュレータのシナリオID（sql-scenarios.js の id） */
  scenario: string;
  title: string;
  description: string;
  icon: string;
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedTime: number;
  /** 課題の説明（Markdown風） */
  body: string;
  /** 合格後に表示する短い解説 */
  explanation?: string;
  /** 合格後にすすめる問題演習 */
  next?: { href: string; label: string };
}

export const SQL_SCENARIO_TASKS: SqlScenarioTask[] = [
  {
    id: 'sql-scenario-search', scenario: 'sql-search', title: 'SQLシナリオ課題④図書館のデータを調べる',
    description: 'シミュレータのシナリオ④で、SELECTを使ってデータを取り出す', icon: '🔎', difficulty: 'easy', estimatedTime: 20,
    body: `**課題**\nデータベース正規化シミュレータの**シナリオ④「SQLで図書館のデータを調べる」**を、最後の手順まで進めてください。\n\n- 「💻 SQLコマンド」を開くと、ターミナルの上に今の手順が出ます。手順どおりにSQLを打つと、ひとつずつクリアになります\n- SHOW TABLES・DESC・SELECT・WHERE・LIKE・ORDER BY・LIMIT を使います\n\n**提出のしかた**\n1. シナリオを完了したら、ターミナルを閉じて「💾 保存」を押し、JSONファイルを保存する\n2. 下の枠に、そのJSONファイルを入れて「判定」を押す\n\n判定では、ファイルに残っている「打ったコマンド」を打ち直して、本当に手順どおりの結果が出るかを確かめます。`,
    explanation: '列をしぼるのが射影（SELECT のあとの列名）、行をしぼるのが選択（WHERE の条件）です。',
    next: { href: '/quiz/sql-select', label: 'SQLコマンド課題①SELECT文' },
  },
  {
    id: 'sql-scenario-edit', scenario: 'sql-edit', title: 'SQLシナリオ課題⑤部員名簿を作って書きかえる',
    description: 'シミュレータのシナリオ⑤で、テーブルを作り、データを入れて、直して、消す', icon: '🛠️', difficulty: 'easy', estimatedTime: 25,
    body: `**課題**\nデータベース正規化シミュレータの**シナリオ⑤「SQLで部員名簿を作って書きかえる」**を、最後の手順まで進めてください。\n\n- 「💻 SQLコマンド」を開くと、ターミナルの上に今の手順が出ます。手順どおりにSQLを打つと、ひとつずつクリアになります\n- CREATE TABLE・INSERT・SELECT・UPDATE・DELETE・DROP TABLE を使います\n- まちがえても大丈夫です。直してから先へ進めば、判定でもそのとおりに確かめます\n\n**提出のしかた**\n1. シナリオを完了したら、ターミナルを閉じて「💾 保存」を押し、JSONファイルを保存する\n2. 下の枠に、そのJSONファイルを入れて「判定」を押す\n\n判定では、ファイルに残っている「打ったコマンド」を打ち直して、本当に手順どおりの結果が出るかを確かめます。`,
    explanation: 'UPDATE・DELETE は WHERE で対象の行を指定します。WHERE を忘れると、すべての行が書きかわったり消えたりします。',
    next: { href: '/quiz/sql-exercise-2', label: 'SQLコマンド課題②追加・更新・削除' },
  },
];

export const sqlScenarioTaskById = (id: string): SqlScenarioTask | undefined => SQL_SCENARIO_TASKS.find((t) => t.id === id);
