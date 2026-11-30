// 問題演習「データ分析」の課題一覧。1つのシナリオが1つの課題（保存JSONを提出して修了証を発行する）。
// 課題を足すときは、ここに追加し、pages/quiz/ にページを作り、
// public/questions/index.yaml と pages/quiz/index.astro の categoryConfig にも追加する。
export interface DataAnalysisTask {
  /** 問題演習の単元ID（URLは /quiz/<id>） */
  id: string;
  /** データ分析ページのシナリオID */
  scenarioId: string;
  title: string;
  description: string;
  icon: string;
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedTime: number;
  /** 課題の説明（Markdown風） */
  body: string;
  /** 合格後に表示する短い解説（任意。解答そのものにならないこと） */
  explanation?: string;
}

const SAVE = '\n\n完了したら、データ分析ページの「💾 保存」でJSONファイルを出力し、下に提出してください。';

export const DATA_ANALYSIS_TASKS: DataAnalysisTask[] = [
  {
    id: 'data-analysis-1', scenarioId: 'box-basics', title: 'データ分析課題①箱ひげ図はどうやってできている？',
    description: '11人の小テストの点数から、箱ひげ図を自分の手で組み立てる', icon: '📦', difficulty: 'easy', estimatedTime: 10,
    body: `**課題**\nデータ分析ページのシナリオ「**①箱ひげ図はどうやってできている？**」を、最後まで完了してください。\n\n- 点数を小さい順に並べ、中央値・四分位数・最小値・最大値を見つけて箱ひげ図を組み立てる\n- 読み取り問題3問にすべて正解する${SAVE}`,
    explanation: '箱ひげ図は、データを小さい順に並べて4つに区切った位置（最小値・第1四分位数・中央値・第3四分位数・最大値）を表した図です。',
  },
  {
    id: 'data-analysis-2', scenarioId: 'describe-gyoza', title: 'データ分析課題②ぎょうざの支出の特徴をつかもう',
    description: 'ヒストグラムと箱ひげ図で、外れ値と代表値の関係を調べる', icon: '🥟', difficulty: 'easy', estimatedTime: 15,
    body: `**課題**\nデータ分析ページのシナリオ「**②ぎょうざの支出の特徴をつかもう**」を、最後まで完了してください。\n\n- 階級の幅を変えてヒストグラムを確かめる\n- 平均値と中央値を予想してから確かめる\n- 箱ひげ図で外れ値の市を見つけ、わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '平均値は外れ値に引っ張られやすく、中央値は引っ張られにくい代表値です。',
  },
  {
    id: 'data-analysis-3', scenarioId: 'groups-test', title: 'データ分析課題③どのクラスがいちばんよくできた？',
    description: 'クラスごとの箱ひげ図で比べ、外れ値の扱いを考える', icon: '🏫', difficulty: 'medium', estimatedTime: 15,
    body: `**課題**\nデータ分析ページのシナリオ「**③どのクラスがいちばんよくできた？**」を、最後まで完了してください。\n\n- クラスごとの箱ひげ図を並べ、平均値と中央値で比べる\n- 外れ値の生徒の備考を読み、計算から除くかどうかを自分で決める\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '外れ値は機械的に除くのではなく、その値が出た理由を確かめてから扱いを決めます。',
  },
  {
    id: 'data-analysis-4', scenarioId: 'corr-spending', title: 'データ分析課題④2つの品目の支出に関係はある？',
    description: '散布図と相関係数で、2つの品目の関係を調べる', icon: '📈', difficulty: 'medium', estimatedTime: 15,
    body: `**課題**\nデータ分析ページのシナリオ「**④2つの品目の支出に関係はある？**」を、最後まで完了してください。\n\n- 散布図を見て関係を予想してから、相関係数を確かめる\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '相関があっても、片方がもう片方の原因だとは限りません。',
  },
];

export const taskById = (id: string): DataAnalysisTask | undefined => DATA_ANALYSIS_TASKS.find((t) => t.id === id);
