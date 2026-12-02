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
    id: 'data-analysis-1', scenarioId: 'data-types', title: 'データ分析課題①量的データと質的データ',
    description: 'アンケートの列を仕分けて、量的データと質的データの扱い方の違いを確かめる', icon: '🏷️', difficulty: 'easy', estimatedTime: 10,
    body: `**課題**\nデータ分析ページのシナリオ「**①量的データと質的データ**」を、最後まで完了してください。\n\n- アンケートの列を、量的データと質的データに仕分ける\n- 質的データは種類ごとの数を数え、量的データは平均などを計算できることを確かめる\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '数字で書かれていても、足したり平均したりして意味がなければ質的データとして扱います。',
  },
  {
    id: 'data-analysis-2', scenarioId: 'choose-graph', title: 'データ分析課題②伝えたいことに合うグラフはどれ？',
    description: '「何を伝えたいか」からグラフを選び、立体のグラフなどにだまされない見方を身につける', icon: '📊', difficulty: 'easy', estimatedTime: 20,
    body: `**課題**\nデータ分析ページのシナリオ「**②伝えたいことに合うグラフはどれ？**」を、最後まで完了してください。\n\n- 伝えたいこと（比べる・移り変わり・割合・散らばり・関係）を選んでから、グラフを選ぶ\n- グラフに必要な4つ（タイトル・軸ラベル・単位・出典）を書き足す\n- 立体のグラフや、縦軸が0から始まらないグラフにだまされない\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: 'グラフは見た目ではなく「何を伝えたいか」で選びます。立体のグラフは、手前が大きく見えたり値が読みにくくなったりするので、正確に伝えたいときは使いません。',
  },
  {
    id: 'data-analysis-3', scenarioId: 'box-basics', title: 'データ分析課題③箱ひげ図はどうやってできている？',
    description: '11人の小テストの点数から、箱ひげ図を自分の手で組み立てる', icon: '📦', difficulty: 'easy', estimatedTime: 10,
    body: `**課題**\nデータ分析ページのシナリオ「**③箱ひげ図はどうやってできている？**」を、最後まで完了してください。\n\n- 点数を小さい順に並べ、中央値・四分位数・最小値・最大値を見つけて箱ひげ図を組み立てる\n- 読み取り問題3問にすべて正解する${SAVE}`,
    explanation: '箱ひげ図は、データを小さい順に並べて4つに区切った位置（最小値・第1四分位数・中央値・第3四分位数・最大値）を表した図です。',
  },
  {
    id: 'data-analysis-4', scenarioId: 'spread-sd', title: 'データ分析課題④平均が同じなら、同じようにできた？',
    description: '偏差・分散を順に求めて、散らばりの大きさを表す標準偏差を出す', icon: '📏', difficulty: 'easy', estimatedTime: 15,
    body: `**課題**\nデータ分析ページのシナリオ「**④平均が同じなら、同じようにできた？**」を、最後まで完了してください。\n\n- 平均値が同じ2つの組の、点数の散らばり方を比べる\n- 偏差 → 分散 → 標準偏差の順に求める\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '標準偏差は、データの散らばりの大きさを、もとのデータと同じ単位で表した値です。',
  },
  {
    id: 'data-analysis-5', scenarioId: 'deviation-score', title: 'データ分析課題⑤国語70点と数学60点、よくできたのはどっち？',
    description: '平均値と標準偏差から偏差値を求め、科目の違うテストの成績を比べる', icon: '🎯', difficulty: 'medium', estimatedTime: 15,
    body: `**課題**\nデータ分析ページのシナリオ「**⑤国語70点と数学60点、よくできたのはどっち？**」を、最後まで完了してください。\n\n- 平均値との差を、標準偏差の何個分かで表す\n- 偏差値を求めて、2つの科目の成績を比べる\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '偏差値は、平均値と標準偏差がちがうテストどうしでも比べられるように、成績を同じ物差しにそろえた値です。',
  },
  {
    id: 'data-analysis-6', scenarioId: 'describe-gyoza', title: 'データ分析課題⑥ぎょうざの支出の特徴をつかもう',
    description: 'ヒストグラムと箱ひげ図で、外れ値と代表値の関係を調べる', icon: '🥟', difficulty: 'easy', estimatedTime: 15,
    body: `**課題**\nデータ分析ページのシナリオ「**⑥ぎょうざの支出の特徴をつかもう**」を、最後まで完了してください。\n\n- 階級の幅を変えてヒストグラムを確かめる\n- 平均値と中央値を予想してから確かめる\n- 箱ひげ図で外れ値の市を見つけ、わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '平均値は外れ値に引っ張られやすく、中央値は引っ張られにくい代表値です。',
  },
  {
    id: 'data-analysis-7', scenarioId: 'groups-test', title: 'データ分析課題⑦どのクラスがいちばんよくできた？',
    description: 'クラスごとの箱ひげ図で比べ、外れ値の扱いを考える', icon: '🏫', difficulty: 'medium', estimatedTime: 15,
    body: `**課題**\nデータ分析ページのシナリオ「**⑦どのクラスがいちばんよくできた？**」を、最後まで完了してください。\n\n- クラスごとの箱ひげ図を並べ、平均値と中央値で比べる\n- 外れ値の生徒の備考を読み、計算から除くかどうかを自分で決める\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '外れ値は機械的に除くのではなく、その値が出た理由を確かめてから扱いを決めます。',
  },
  {
    id: 'data-analysis-8', scenarioId: 'corr-spending', title: 'データ分析課題⑧2つの品目の支出に関係はある？',
    description: '散布図と相関係数で、2つの品目の関係を調べる', icon: '📈', difficulty: 'medium', estimatedTime: 15,
    body: `**課題**\nデータ分析ページのシナリオ「**⑧2つの品目の支出に関係はある？**」を、最後まで完了してください。\n\n- 散布図を見て関係を予想してから、相関係数を確かめる\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '相関があっても、片方がもう片方の原因だとは限りません。',
  },
  {
    id: 'data-analysis-9', scenarioId: 'third-variable', title: 'データ分析課題⑨その相関、本当に関係ある？',
    description: '相関があっても直接の関係があるとは限らないことを、第3の変数（食費）を手がかりに確かめる', icon: '📊', difficulty: 'medium', estimatedTime: 20,
    body: `**課題**\nデータ分析ページのシナリオ「**⑨その相関、本当に関係ある？**」を、最後まで完了してください。\n\n- パスタと喫茶代の相関から、言えることと言えないことを考える\n- 食費で色分けしたり、食費1万円あたりに直したりして、第3の変数を確かめる\n- ⑧のカップ麺と炭酸飲料でも確かめる\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '2つの変数の両方に関係する第3の変数があると、直接の関係がなくても相関が出ることがあります。相関があるからといって、すぐに「関係がある」「原因だ」と決めつけず、ほかの変数を確かめることが大切です。',
  },
  {
    id: 'data-analysis-10', scenarioId: 'regression', title: 'データ分析課題⑩カップ麺から炭酸飲料を予測できる？',
    description: '回帰直線を使って予測し、予測を使うときの注意を確かめる', icon: '📊', difficulty: 'medium', estimatedTime: 20,
    body: `**課題**\nデータ分析ページのシナリオ「**⑩カップ麺から炭酸飲料を予測できる？**」を、最後まで完了してください。\n\n- 3本の線から、ずれの2乗の合計がいちばん小さい線（回帰直線）を選ぶ\n- 回帰直線の傾きを読み、予測に使う\n- データの範囲の外での予測や、原因と結果について考える\n- わかったことを一文で書く\n\n書いた一文は、修了証に載ります。${SAVE}`,
    explanation: '回帰直線は、点とのずれの2乗の合計がいちばん小さくなるように引いた直線（最小二乗法）です。傾きは、横の値が1増えたときの縦の値の増え方を表します。予測はデータのある範囲の中で使い、原因と結果の関係を表すとは限らないことに注意します。',
  },
];

export const taskById = (id: string): DataAnalysisTask | undefined => DATA_ANALYSIS_TASKS.find((t) => t.id === id);
