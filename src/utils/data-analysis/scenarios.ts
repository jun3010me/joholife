// データ分析：シナリオとサンプルデータの定義（UI非依存）。
// 手順の文は「操作」ではなく「やること」で書く。具体的な操作はマニュアル・口頭で補う方針。

export interface Sample {
  id: string;
  /** 読み込みボタンに出す名前 */
  title: string;
  /** public からのパス（元のファイルをそのまま置く） */
  path: string;
  fileName: string;
  /** 出典（統計センターの利用ルールにより必須） */
  credit: string;
  creditUrl: string;
  unitOf: (name: string) => string;
}

export const SAMPLES: Record<string, Sample> = {
  'ssdse-c-2026': {
    id: 'ssdse-c-2026',
    title: 'SSDSE-C（家計消費）',
    path: '/data/ssdse/SSDSE-C-2026.csv',
    fileName: 'SSDSE-C-2026.csv',
    credit: '出典：独立行政法人統計センター SSDSE-家計消費（SSDSE-C-2026）',
    creditUrl: 'https://www.nstac.go.jp/use/literacy/ssdse/',
    // 県庁所在市ごとの「2人以上の世帯の1世帯あたり年間支出金額」。世帯人員だけは人数
    unitOf: (name) => (name === '世帯人員' ? '人' : '円'),
  },
  'test-scores': {
    id: 'test-scores',
    title: 'テストの点数（架空）',
    path: '/data/sample/test-scores.csv',
    fileName: 'test-scores.csv',
    credit: '架空のデータです（じょうほうらいふ作成）。実在の学校・生徒の成績ではありません',
    creditUrl: '',
    unitOf: (name) => (name === '点数' ? '点' : ''),
  },
};

export interface ScenarioStep {
  title: string;
  /** 今の手順のときだけ出す一行の補足 */
  hint: string;
}

/** 1つの項目の特徴をつかむ（代表値・散布度・ヒストグラム・箱ひげ図） */
export interface DescribeScenario {
  kind: 'describe';
  id: string;
  title: string;
  description: string;
  sample: string;
  /** シナリオで調べる項目 */
  x: string;
  /** グループ分けに使う文字の列（あるときは、グループごとの箱ひげ図で比べる流れになる） */
  group?: string;
  steps: ScenarioStep[];
  /** 完了後に出す「もう一歩」 */
  extra: { x: string; text: string };
}

/** 2つの項目の関係を調べる（散布図・相関係数） */
export interface CorrelationScenario {
  kind: 'correlation';
  id: string;
  title: string;
  description: string;
  sample: string;
  /** シナリオで選ぶ品目 */
  x: string;
  y: string;
  steps: ScenarioStep[];
  /** 完了後に出す「もう一歩」 */
  extra: { x: string; y: string; text: string };
}

export type Scenario = DescribeScenario | CorrelationScenario;
export type Kind = Scenario['kind'];

export const SCENARIOS: Record<string, Scenario> = {
  'describe-gyoza': {
    kind: 'describe',
    id: 'describe-gyoza',
    title: '①ぎょうざの支出の特徴をつかもう',
    description: '県庁所在市ごとの「1世帯あたりのぎょうざの年間支出金額」を、グラフと統計量で調べてみます。',
    sample: 'ssdse-c-2026',
    x: 'ぎょうざ',
    steps: [
      { title: 'SSDSE-Cを読み込む', hint: '「SSDSE-C（家計消費）を読み込む」を押す。' },
      { title: '調べる品目を選ぶ', hint: '調べる品目に「ぎょうざ」を選ぶ。' },
      { title: 'ヒストグラムで散らばり方を確かめる', hint: '階級の幅を変えて、形の見え方がどう変わるか確かめる。' },
      { title: '平均値と中央値を比べる', hint: 'どちらが大きいか予想してから、確かめる。' },
      { title: '箱ひげ図で外れ値の市を見つける', hint: 'ひげの外にある点をタップして、市の名前を確かめる。' },
      { title: 'わかったことを一文で書く', hint: '平均値・中央値・外れ値の市を使って書く。' },
    ],
    extra: {
      x: 'アイスクリーム・シャーベット',
      text: '余裕があれば：アイスクリーム・シャーベット。いちばん支出が少ないのはどの市だろう？予想してから調べてみよう。',
    },
  },
  'corr-spending': {
    kind: 'correlation',
    id: 'corr-spending',
    title: '②2つの品目の支出に関係はある？',
    description: '県庁所在市ごとの「1世帯あたりの年間支出金額」から、2つの品目の支出に関係があるか調べてみます。',
    sample: 'ssdse-c-2026',
    x: 'カップ麺',
    y: '炭酸飲料',
    steps: [
      { title: 'SSDSE-Cを読み込む', hint: '「SSDSE-C（家計消費）を読み込む」を押す。' },
      { title: '横軸と縦軸に品目を選ぶ', hint: '横軸に「カップ麺」、縦軸に「炭酸飲料」を選ぶ。' },
      { title: '散布図の点の並び方から、関係を予想する', hint: '右上がり・右下がり・ばらばらのどれに見えるかで選ぶ。' },
      { title: '相関係数を確かめる', hint: '予想と比べてみる。' },
      { title: 'わかったことを一文で書く', hint: '「〜の支出が多い市ほど、〜の支出も…」の形で書く。' },
    ],
    extra: {
      x: 'カレールウ', y: 'じゃがいも',
      text: '余裕があれば：カレーに使う「カレールウ」と「じゃがいも」。関係はありそう？予想してから調べてみよう。',
    },
  },
  'groups-test': {
    kind: 'describe',
    id: 'groups-test',
    title: '③どのクラスがいちばんよくできた？',
    description: 'ある学校の定期考査の点数（架空のデータ）を、クラスごとの箱ひげ図で比べてみます。',
    sample: 'test-scores',
    x: '点数',
    group: 'クラス',
    steps: [
      { title: 'テストの点数を読み込む', hint: '「テストの点数（架空）を読み込む」を押す。' },
      { title: 'クラスごとの箱ひげ図を並べる', hint: '調べる項目に「点数」、グループに「クラス」を選ぶ。' },
      { title: 'いちばんよくできたクラスを予想して、確かめる', hint: '箱ひげ図を見て予想してから、平均値と中央値で確かめる。' },
      { title: '外れ値の生徒の備考を確かめる', hint: 'ひげの外にある点をタップして、備考を読む。' },
      { title: '外れ値を除くかどうか決めて、比べ直す', hint: '備考を読んで、計算に入れるかどうかを決める。' },
      { title: 'わかったことを一文で書く', hint: '平均値・中央値と、外れ値をどう扱ったかを書く。' },
    ],
    extra: {
      x: '点数',
      text: '余裕があれば：グループを「なし」にして、学年全体のヒストグラムも見てみよう。クラスごとに見たときと、何が違って見える？',
    },
  },
};

export const SCENARIO_LIST = Object.values(SCENARIOS);

/** 一文の下書き（ひな形）。空欄（　　）を埋めないと完了できない */
export const BLANK = '（　　）';
export const sentenceTemplate = (x: string, y: string, r: number): string =>
  `${x}の支出が多い市ほど、${y}の支出も${BLANK}傾向がある（r = ${r.toFixed(2)}）。`;
const yenText = (v: number) => Math.round(v).toLocaleString('ja-JP');
export const describeTemplate = (x: string, mean: number, median: number, outliers: string[]): string =>
  `${x}の支出は、平均値（${yenText(mean)}円）が中央値（${yenText(median)}円）より${BLANK}。` +
  (outliers.length ? `${outliers.join('と')}は外れ値で、ほかの市より${BLANK}。` : '');
export const groupTemplate = (topMean: string, topMedian: string, decision: 'exclude' | 'keep' | null): string =>
  `平均値では${topMean}、中央値では${topMedian}がいちばん高かった。外れ値の生徒は${BLANK}ので、` +
  (decision === 'exclude' ? `計算から除いた。除いて比べると、平均値でも${BLANK}がいちばん高くなった。` : `計算に入れたまま比べた。`);
export const canFinishSentence = (s: string): boolean => s.trim().length >= 10 && !s.includes(BLANK);
