// データ分析：シナリオとサンプルデータの定義（UI非依存）。
// 手順の文は「操作」ではなく「やること」で書く。具体的な操作はマニュアル・口頭で補う方針。

/** 一文のひな形の空欄。埋めないと完了できない */
export const BLANK = '（　　）';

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

const fictional = (what: string) => `架空のデータです（じょうほうらいふ作成）。${what}`;

/**
 * SSDSE-B・E（都道府県のデータ）の単位。項目名から確かにわかるものだけ付け、わからないものは空にする
 * （くわしくは統計センターの「SSDSEの解説」を見る）
 */
export function prefUnit(name: string): string {
  if (name === '年度') return '';
  if (/（二人以上の世帯）$/.test(name)) return '円';
  if (/気温/.test(name)) return '℃';
  if (name === '降水量（年間）') return 'mm';
  if (name === '降水日数（年間）') return '日';
  if (name === '合計特殊出生率' || /率$/.test(name) || /^1住宅当たり|^1人1日当たり/.test(name)) return '';
  if (/人口|者数|児童数|生徒数|学生数|在園者数|在所児数|教員数|医師数|薬剤師数|保育士数|人員数/.test(name)) return '人';
  if (/件数$/.test(name)) return '件';
  return '';
}

export const SAMPLES: Record<string, Sample> = {
  'class-survey': {
    id: 'class-survey',
    title: 'クラスのアンケート（架空）',
    path: '/data/sample/class-survey.csv',
    fileName: 'class-survey.csv',
    credit: fictional('30人のクラスのアンケート'),
    creditUrl: '',
    unitOf: (name) => ({ 通学時間: '分', 身長: 'cm' } as Record<string, string>)[name] ?? '',
  },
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
  'ssdse-b-2026': {
    id: 'ssdse-b-2026',
    title: 'SSDSE-B（県別推移）',
    path: '/data/ssdse/SSDSE-B-2026.csv',
    fileName: 'SSDSE-B-2026.csv',
    credit: '出典：独立行政法人統計センター SSDSE-県別推移（SSDSE-B-2026）',
    creditUrl: 'https://www.nstac.go.jp/use/literacy/ssdse/',
    // 47都道府県×2012〜2023年度。単位は項目名からわかるものだけ
    unitOf: prefUnit,
  },
  'ssdse-e-2026': {
    id: 'ssdse-e-2026',
    title: 'SSDSE-E（都道府県の基本データ）',
    path: '/data/ssdse/SSDSE-E-2026.csv',
    fileName: 'SSDSE-E-2026.csv',
    credit: '出典：独立行政法人統計センター SSDSE-基本素材（SSDSE-E-2026）',
    creditUrl: 'https://www.nstac.go.jp/use/literacy/ssdse/',
    unitOf: prefUnit,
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
  'quiz-scores': {
    id: 'quiz-scores',
    title: '小テストの点数（架空）',
    path: '/data/sample/quiz-scores.csv',
    fileName: 'quiz-scores.csv',
    credit: '架空のデータです（じょうほうらいふ作成）。11人分の10点満点の小テスト',
    creditUrl: '',
    unitOf: (name) => (name === '点数' ? '点' : ''),
  },
  'spread-scores': {
    id: 'spread-scores',
    title: '2つの組の小テスト（架空）',
    path: '/data/sample/spread-scores.csv',
    fileName: 'spread-scores.csv',
    credit: fictional('A組・B組5人ずつの10点満点の小テスト'),
    creditUrl: '',
    unitOf: (name) => (name === '点数' ? '点' : ''),
  },
  'two-subjects': {
    id: 'two-subjects',
    title: '国語と数学のテスト（架空）',
    path: '/data/sample/two-subjects.csv',
    fileName: 'two-subjects.csv',
    credit: fictional('40人のクラスの国語と数学の点数'),
    creditUrl: '',
    unitOf: (name) => (name === '国語' || name === '数学' ? '点' : ''),
  },
  'scale-survey': {
    id: 'scale-survey',
    title: 'クラスのアンケート2（架空）',
    path: '/data/sample/scale-survey.csv',
    fileName: 'scale-survey.csv',
    credit: fictional('①と同じ30人のクラスのアンケートに、授業の満足度と登校したときの気温を足したもの'),
    creditUrl: '',
    unitOf: (name) => ({ 通学時間: '分', 気温: '℃' } as Record<string, string>)[name] ?? '',
  },
  'grade-survey': {
    id: 'grade-survey',
    title: '学年のアンケート（架空）',
    path: '/data/sample/grade-survey.csv',
    fileName: 'grade-survey.csv',
    credit: fictional('6クラス・240人の学年のアンケート'),
    creditUrl: '',
    unitOf: (name) => (name === '通学時間' ? '分' : ''),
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
  /** 箱ひげ図を自分の手で組み立てる流れ（並べ替え→中央値→四分位数→最小・最大→読み取り問題） */
  build?: { questions: QuizQuestion[] };
  steps: ScenarioStep[];
  /** 完了後に出す「もう一歩」。next があれば、そのシナリオへ進むボタンにする */
  extra: { x: string; text: string; next?: string };
}

/** 読み取り問題（選択式。正解するまで答え直せる） */
export interface QuizQuestion {
  id: string;
  text: string;
  choices: string[];
  /** 正解の choices の番号 */
  answer: number;
  /** まちがえたときに出す一言 */
  hint: string;
  /** 選んだ選択肢ごとの一言（あればこちらを優先。グラフ選びで「なぜ伝わらないか」を出す） */
  choiceHints?: (string | undefined)[];
}

/** グラフの種類（②で選ぶ） */
export type GraphKind = 'bar' | 'line' | 'pie' | 'band' | 'hist' | 'scatter';

/**
 * ②で描くデータ。読み込んだデータから作るもの（top・share・all・pair）と、
 * シナリオに直接書いた架空のデータ（series）がある
 */
export type GraphSource =
  /** 数値の列の上位n件（市ごと） */
  | { src: 'top'; col: string; n: number }
  /** 時間の順に並んだ値（架空） */
  | { src: 'series'; name: string; unit: string; labels: string[]; values: number[]; credit: string }
  /** 食料の支出の内訳（分類の合計の列）。上位 keep 個＋「その他」にまとめる */
  | { src: 'share'; rows: string[]; total: string; keep: number }
  /** 数値の列の全部の行 */
  | { src: 'all'; col: string }
  /** 2つの数値の列 */
  | { src: 'pair'; x: string; y: string };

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

/** 図と問題で、用語や考え方を順番に学ぶ（量的・質的データ、標準偏差、偏差値） */
export type LessonView =
  /** データの表（先頭の数行） */
  | { type: 'table' }
  /** 文字の列の、種類ごとの数（棒グラフ） */
  | { type: 'bar'; col: string }
  /** 数値の列のヒストグラムと平均値 */
  | { type: 'hist'; col: string }
  /** グループごとの点と平均値。偏差・偏差の2乗（正方形）・標準偏差を順に重ねる */
  | { type: 'spread'; col: string; group: string; show: 'mean' | 'dev' | 'square' | 'sd' }
  /** 2つの列のヒストグラムに、ある人の位置を重ねる。標準偏差の目盛り・偏差値を順に重ねる */
  | { type: 'zscore'; cols: string[]; target: string; show: 'raw' | 'sd' | 'score' }
  /** 問題 q で選んだグラフ（選択肢の順に kinds）で、data を描く。合わないグラフを選んでも、そのまま描く */
  | { type: 'pick'; data: GraphSource; q: string; kinds: GraphKind[] }
  /** グラフの仕上げ：問題に正解するごとに、タイトル・軸ラベル・単位・出典を書き足す */
  | { type: 'finish'; data: GraphSource; adds: { title: string; axis: string; unit: string; source: string } }
  /** 立体の円グラフ（架空のアンケート）。answer の問題に正解すると、割合と傾きのスライダーを出す */
  | { type: 'pie3d'; labels: string[]; values: number[]; front: number; answer: string }
  /** 立体の棒グラフと、縦軸が0から始まらない棒グラフ。それぞれの問題に正解すると、正しい描き方を並べる */
  /** ⑨第3の変数：x と y の散布図。mode：plain そのまま／color z の多い・中・少で色分け／per z あたりに直す（1万あたり） */
  | { type: 'tv'; x: string; y: string; z: string; mode: 'plain' | 'color' | 'per' }
  /** ⑨第3の変数：cols のそれぞれと z の散布図を並べる */
  | { type: 'tv-z'; cols: string[]; z: string }
  /** ⑩回帰：x と y の散布図。at の位置に縦の点線（目で予測する） */
  | { type: 'rg-guess'; x: string; y: string; at: number }
  /** ⑩回帰：平均の点を通る候補の線（slopes。null が回帰直線）。問題 q で選んだ線について、ずれの2乗を正方形で描く */
  | { type: 'rg-lines'; x: string; y: string; slopes: (number | null)[]; q: string }
  /** ⑩回帰：回帰直線と式。show：slope 傾きの三角形／predict at での予測と、名前を出す市（labels）／range データの範囲の外まで線をのばす */
  | { type: 'rg-line'; x: string; y: string; show: 'slope' | 'predict' | 'range'; at?: number; labels?: string[] }
  /** ⑨第3の変数：col の多い順（そのまま）と、z（食費）1万円あたりの多い順（answer の問題に正解後）を上下に並べる。mark の市に色をつける */
  | { type: 'tv-rank'; col: string; z: string; n: number; mark: string; answer: string }
  /** ⑨第3の変数：x と y の散布図を、そのまま（左）と z あたりに直したもの（右、answer の問題に正解後）で並べる */
  | { type: 'tv-cmp'; x: string; y: string; z: string; answer: string }
  /** ⑪尺度：段階で答えるアンケートの列（1〜labels.length）の人数。中央値と平均値の位置も出す */
  | { type: 'ordinal'; col: string; labels: string[] }
  /** ⑪尺度：偏差値の目盛り（2人の位置）と、通学時間の目盛り（0からの長さ）を並べる。answer の問題に正解すると、偏差値0の位置を出す */
  | { type: 'ruler'; answer: string }
  /** ⑪尺度：4つの尺度でできる計算の表（HTML）。reveal の問題に正解するごとに、その列の ✓・✗ を出す */
  | { type: 'scales'; reveal: { order: string; diff: string; ratio: string } }
  /** ⑫t検定：グループごとの値（1人1点）と平均値 */
  | { type: 'tgroups'; col: string; group: string; groups: string[] }
  /** ⑫t検定：2つのグループをくじで分け直した平均値の差のヒストグラム。min 回くじを引くまで問題を出さない */
  | { type: 'shuffle'; col: string; group: string; a: string; b: string; min: number }
  /** ⑫t検定：グループの組み合わせごとの p 値と、5% の目安 */
  | { type: 'pvalues'; col: string; group: string; pairs: [string, string][] }
  /** ⑬カイ二乗検定：表に直接書いたクロス集計表（⑪のクラス30人。読み込んだデータとは別） */
  | { type: 'xsmall'; title: string; rows: string[]; cols: string[]; counts: number[][] }
  /** ⑬カイ二乗検定：row×col のクロス集計（帯グラフと人数の表）。expected：関係がないとしたらの人数を、answer の問題に正解したら表に出す */
  | (XPair & { type: 'xtab'; show: 'percent' | 'expected'; answer?: string })
  /** ⑬カイ二乗検定：col の答えをくじで配り直したときのカイ二乗値のヒストグラム。min 回くじを引くまで問題を出さない。table：割合の表も出す */
  | (XPair & { type: 'chishuffle'; min: number; table?: boolean })
  /** ⑬カイ二乗検定：組み合わせごとの p 値と、5% の目安 */
  | { type: 'chipvalues'; pairs: XPair[] }
  | { type: 'tricks'; bar3d: { labels: string[]; values: number[]; q: string }; cut: { labels: string[]; values: number[]; from: number; unit: string; q: string } };

/** ⑬カイ二乗検定：クロス集計する2つの文字の列と、表の並び */
export interface XPair { row: string; col: string; rows: string[]; cols: string[] }

export interface LessonPart {
  view: LessonView;
  /** 問題の前に出す短い説明（答えそのものは書かない） */
  note?: string;
  questions: QuizQuestion[];
}

export interface LessonScenario {
  kind: 'lesson';
  id: string;
  title: string;
  description: string;
  sample: string;
  /** steps は「読み込む」＋ parts の数＋「一文で書く」 */
  parts: LessonPart[];
  steps: ScenarioStep[];
  /** 一文のひな形（（　　）を埋める） */
  template: string;
  placeholder: string;
  extra: { text: string; next?: string };
}

/**
 * ⑭自分で問いを立てて分析する（テーマ→仮説→調べ方→分析→わかったこと→考察→A4のレポート）。
 * 正解はないので、手順は「書いたか・分析を入れたか」で進む。中身はルーブリックで先生が見る
 */
export interface ResearchScenario {
  kind: 'research';
  id: string;
  title: string;
  description: string;
  /** 最初に読み込むデータ（読み込みボタンを出すのは samples のすべて） */
  sample: string;
  samples: string[];
  steps: ScenarioStep[];
}

export type Scenario = DescribeScenario | CorrelationScenario | LessonScenario | ResearchScenario;

// ---- ②グラフの選び方 ----
/** 伝えたいことの5つ（②の問題の選択肢） */
export const PURPOSES = ['比べる', '移り変わり', '割合', '散らばり', '関係'];
export const GRAPH_NAMES: Record<GraphKind, string> = {
  bar: '棒グラフ', line: '折れ線グラフ', pie: '円グラフ', band: '帯グラフ', hist: 'ヒストグラム', scatter: '散布図',
};
/** 合わないグラフを選んだときの一言（グラフの種類ごと） */
const WHY_NOT: Record<GraphKind, string> = {
  bar: '棒グラフは、項目ごとの量を「比べる」グラフ。この図で、伝えたいことが一目でわかるかな。',
  line: '折れ線グラフは、線のつながりで「移り変わり」を表すグラフ。点と点のあいだを線でつなぐことに、意味はあるかな。',
  pie: '円グラフは、「全体の中の割合」を表すグラフ。全部を合わせた「全体」に、意味はあるかな。',
  band: '帯グラフは、割合をいくつか並べて比べるグラフ。この図で、伝えたいことが一目でわかるかな。',
  hist: 'ヒストグラムは、量的データの「散らばり」を表すグラフ。この図で、伝えたいことが一目でわかるかな。',
  scatter: '散布図は、2つの量の「関係」を表すグラフ。この図で、伝えたいことが一目でわかるかな。',
};

/** グラフ選びの部分：①伝えたいことを選ぶ ②グラフを選ぶ（選んだグラフがそのまま描かれる） */
function pickPart(id: string, odai: string, purpose: number, purposeHint: string, data: GraphSource, kinds: GraphKind[], answer: GraphKind, hints: Partial<Record<GraphKind, string>> = {}): LessonPart {
  const q = `${id}-graph`;
  return {
    view: { type: 'pick', data, q, kinds },
    note: `お題：${odai}`,
    questions: [
      { id: `${id}-purpose`, text: '伝えたいことは、5つのうちどれ？', choices: PURPOSES, answer: purpose, hint: purposeHint },
      {
        id: q, text: 'どのグラフで表す？（選ぶと、そのグラフが描かれます）', choices: kinds.map((k) => GRAPH_NAMES[k]),
        answer: kinds.indexOf(answer), hint: 'グラフを見て、お題の伝えたいことが一目でわかるか考えよう。',
        choiceHints: kinds.map((k) => (k === answer ? undefined : `これで伝わるかな？ ${hints[k] ?? WHY_NOT[k]}`)),
      },
    ],
  };
}

/** お題1（お題の文に、答えの「比べる」などの言葉を入れない） */
const CMP_ODAI = 'ぎょうざの支出が多い上位10市。どの市がどれくらい多いのかを見せたい。';

/** 図書室の月ごとの貸出冊数（架空）。8月（夏休み）に少なく、10月（読書週間）に多い */
export const LIBRARY_LOANS = {
  labels: ['4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月', '1月', '2月', '3月'],
  values: [120, 180, 210, 150, 30, 160, 230, 200, 140, 90, 170, 110],
};
// ---- ⑬カイ二乗検定 ----
/** 通学手段・好きな教科・通学中の勉強の、表の並び */
export const TRANSPORTS = ['自転車', '電車', '徒歩', 'バス'];
export const SUBJECTS = ['情報', '体育', '数学', '英語', '国語', '理科'];
export const STUDY = ['する', 'しない'];
const STUDY_PAIR: XPair = { row: '通学手段', col: '通学中の勉強', rows: TRANSPORTS, cols: STUDY };
const SUBJECT_PAIR: XPair = { row: '通学手段', col: '好きな教科', rows: TRANSPORTS, cols: SUBJECTS };
/** ⑪のクラス30人（scale-survey.csv）の、通学手段×好きな教科（並びは TRANSPORTS × SUBJECTS） */
export const CLASS30_XTAB = [
  [3, 3, 3, 2, 1, 2],
  [2, 2, 1, 2, 1, 0],
  [2, 1, 1, 0, 1, 0],
  [1, 1, 1, 0, 0, 0],
];

/** 自由モードの調べ方（1つの項目／2つの項目） */
export type Kind = 'describe' | 'correlation';

export const SCENARIOS: Record<string, Scenario> = {
  'data-types': {
    kind: 'lesson',
    id: 'data-types',
    title: '①量的データと質的データ',
    description: 'あるクラスのアンケート（架空のデータ）の列を、「量的データ」と「質的データ」に仕分けて、それぞれの扱い方を確かめます。',
    sample: 'class-survey',
    parts: [
      {
        view: { type: 'table' },
        note: '量的データ：数の大きさに意味があり、足したり平均したりできるデータ（例：体重、気温）。質的データ：種類や区別を表すデータ（例：血液型、都道府県）。',
        questions: [
          { id: 'col-no', text: '「出席番号」は？', choices: ['量的データ', '質的データ'], answer: 1, hint: '出席番号どうしを足したり平均したりして、意味があるかな。' },
          { id: 'col-way', text: '「通学手段」は？', choices: ['量的データ', '質的データ'], answer: 1, hint: '「自転車」「電車」は、何を表しているかな。' },
          { id: 'col-time', text: '「通学時間」は？', choices: ['量的データ', '質的データ'], answer: 0, hint: '10分と20分なら、20分は10分の2倍の長さだね。' },
          { id: 'col-height', text: '「身長」は？', choices: ['量的データ', '質的データ'], answer: 0, hint: '大きさを比べたり、平均したりできるかな。' },
          { id: 'col-subject', text: '「好きな教科」は？', choices: ['量的データ', '質的データ'], answer: 1, hint: '「数学」と「情報」を足すことはできるかな。' },
        ],
      },
      {
        view: { type: 'bar', col: '通学手段' },
        questions: [
          { id: 'mode-way', text: 'いちばん多い通学手段は？', choices: ['自転車', '電車', '徒歩'], answer: 0, hint: 'いちばん高い棒を探そう。' },
          { id: 'mean-way', text: '「通学手段の平均」は求められる？', choices: ['求められない（種類ごとの人数を数えることはできる）', '求められる'], answer: 0, hint: '「自転車」と「電車」を足すことはできるかな。' },
        ],
      },
      {
        view: { type: 'hist', col: '通学時間' },
        questions: [
          { id: 'mean-time', text: '通学時間の平均値は、およそ何分？', choices: ['およそ18分', 'およそ26分', 'およそ45分'], answer: 1, hint: 'グラフの中の、平均値の線と数値を見よう。' },
          { id: 'range-time', text: '通学時間の「最大値−最小値」（範囲）は計算できる？', choices: ['計算できる', '計算できない'], answer: 0, hint: '通学時間どうしの引き算に、意味があるかな。' },
        ],
      },
      {
        view: { type: 'hist', col: '出席番号' },
        note: 'コンピュータは、数字が入っている列なら平均値を計算してしまいます。その計算に意味があるかどうかを決めるのは、人間です。',
        questions: [
          { id: 'mean-no', text: '出席番号の平均値は15.5。ここからわかることは？', choices: ['クラスの平均的な生徒は15番か16番', '何もわからない（出席番号の平均には意味がない）', 'このクラスは30人より多い'], answer: 1, hint: '出席番号は、名前のかわりに一人ひとりを区別するための番号だね。' },
          { id: 'which-num', text: '数字で書かれていても質的データなのは、次のうちどれ？', choices: ['郵便番号', '気温', 'テストの点数'], answer: 0, hint: '足したり平均したりして、意味があるか考えよう。' },
        ],
      },
    ],
    steps: [
      { title: 'アンケートのデータを読み込む', hint: '「クラスのアンケート（架空）を読み込む」を押す。' },
      { title: '列を量的データと質的データに仕分ける', hint: '数の大きさに意味があるか（足したり平均したりできるか）で考える。' },
      { title: '質的データは、種類ごとの数を数える', hint: '棒グラフで、通学手段ごとの人数を確かめる。' },
      { title: '量的データは、平均などを計算できる', hint: 'ヒストグラムと平均値を確かめる。' },
      { title: '数字で書かれていても、質的データのことがある', hint: '出席番号の平均に意味があるか考える。' },
      { title: 'わかったことを一文で書く', hint: '量的データと質的データの違いを書く。' },
    ],
    template: `量的データは、平均などの${BLANK}ができるが、質的データは${BLANK}を数えて比べる。出席番号は数字で書かれているが、${BLANK}データである。`,
    placeholder: '例：量的データは…、質的データは…。',
    extra: { text: 'データの種類がわかったら、次は「伝えたいこと」に合うグラフの選び方を練習しよう。', next: 'choose-graph' },
  },
  'choose-graph': {
    kind: 'lesson',
    id: 'choose-graph',
    title: '②伝えたいことに合うグラフはどれ？',
    description: '県庁所在市の家計の支出（SSDSE-C）などを使って、「何を伝えたいか」からグラフを選びます。最後に、見る人をだましてしまうグラフも確かめます。',
    sample: 'ssdse-c-2026',
    parts: [
      {
        ...pickPart('cmp', CMP_ODAI, 0, 'どの市が多くて、どの市が少ないのか。市と市の大小を見せたいね。',
          { src: 'top', col: 'ぎょうざ', n: 10 }, ['line', 'bar', 'pie'], 'bar'),
        note: 'グラフは「何を伝えたいか」で選びます。伝えたいことは、おもに「比べる」「移り変わり」「割合」「散らばり」「関係」の5つです。\nお題：' + CMP_ODAI,
      },
      pickPart('trend', 'ある高校の図書室の、4月から3月までの月ごとの貸出冊数（架空のデータ）。夏休みや読書週間のころ、借りる人はどうだったのかを見せたい。', 1, '4月→5月→…と、並ぶ順番に意味があるデータだね。',
        { src: 'series', name: '貸出冊数', unit: '冊', ...LIBRARY_LOANS, credit: '架空のデータです（じょうほうらいふ作成）' }, ['pie', 'line', 'hist'], 'line',
        { hist: 'ヒストグラムにすると、月の順番が消えてしまう。何月に多くて、何月に少なかったか、わかるかな。' }),
      pickPart('share', '名古屋市の世帯の、食費の内訳。外食・野菜・お菓子などに、食費のうちどれくらいずつ使っているのかを見せたい。', 2, '食費ぜんぶを100%としたとき、それぞれがどれくらいを占めるかを見せたいね。',
        { src: 'share', rows: ['名古屋市'], total: '食料（合計）', keep: 8 }, ['line', 'hist', 'pie'], 'pie'),
      pickPart('share2', '名古屋市と那覇市の、食費の内訳。食費の使い方が、2つの市でどう違うのかを見せたい。', 2, 'それぞれの市の食費ぜんぶを100%としたときの、使い方の違いを見せたいね。',
        { src: 'share', rows: ['名古屋市', '那覇市'], total: '食料（合計）', keep: 8 }, ['pie', 'band', 'line'], 'band',
        { pie: '円グラフを2つ並べると、角度どうしを見比べないといけない。帯グラフなら、帯の長さをそろえて、区切りの位置で比べられるよ。' }),
      pickPart('dist', '47市のぎょうざの支出。たいていの市はいくらくらいで、とびぬけて多い市や少ない市はあるのかを見せたい。', 3, '1つの量（支出金額）について、どのあたりの金額に市が集まっているかを見せたいね。',
        { src: 'all', col: 'ぎょうざ' }, ['bar', 'pie', 'hist'], 'hist',
        { bar: '市ごとの棒が47本並ぶと、どの金額のあたりに市が多いのか、わかるかな。' }),
      pickPart('rel', '47市のカップ麺と炭酸飲料の支出。カップ麺にお金を使う市ほど、炭酸飲料にも使っているのかを見せたい。', 4, '2つの量が、いっしょに増えたり減ったりしているかを見せたいね。',
        { src: 'pair', x: 'カップ麺', y: '炭酸飲料' }, ['line', 'scatter', 'pie'], 'scatter',
        { line: '2本の折れ線を市の順に並べても、市の並び順に意味はないね。片方が多い市で、もう片方も多いか、一目でわかるかな。' }),
      {
        view: { type: 'finish', data: { src: 'top', col: 'ぎょうざ', n: 10 }, adds: { title: 'ぎょうざの年間支出金額が多い10市', axis: '1世帯あたりの年間支出金額', unit: '円', source: '出典：統計センター SSDSE-C-2026' } },
        note: '最初に選んだ棒グラフに、まだ大事なものが足りません。自分でグラフを作るときも、この4つは必ず入れます。',
        questions: [
          { id: 'fin-title', text: '見た人が「何のグラフ？」と迷わないように、上に書くものは？', choices: ['タイトル（何を表したグラフか）', '作った人の名前', 'グラフの種類（棒グラフ）'], answer: 0, hint: '何について調べたグラフなのかが、ひと目でわかるものだね。' },
          { id: 'fin-axis', text: '目盛りの数字が「何の量」なのか、わかるように書くものは？', choices: ['いちばん大きい値', '軸ラベル（その軸が何を表すか）', '平均値の線'], answer: 1, hint: '軸のそばに書く、短い説明だよ。' },
          { id: 'fin-unit', text: '目盛りの「3,000」は3,000円？3,000世帯？わかるように書くものは？', choices: ['小数点', '色の説明', '単位'], answer: 2, hint: '円・人・cm など、数の後ろにつけるものだね。' },
          { id: 'fin-source', text: '見た人が、元のデータを自分で確かめられるように書くものは？', choices: ['出典（どこのデータか）', 'グラフを作った日', 'グラフの感想'], answer: 0, hint: 'データをどこから持ってきたかを書くんだね。' },
        ],
      },
      {
        view: { type: 'pie3d', labels: ['お化け屋敷', 'ゲーム', '展示', '喫茶店', '劇'], values: [22, 16, 16, 28, 18], front: 0, answer: '3d-more' },
        note: 'あるクラスの「文化祭でやりたい出し物」のアンケート（架空のデータ）を、立体の円グラフにしました。',
        questions: [
          { id: '3d-more', text: '実際にいちばん多いのは？', choices: ['手前の「お化け屋敷」', '奥の「喫茶店」', 'どちらも同じくらい'], answer: 1, hint: '手前は、厚みの側面まで見えているね。上の面の「角度」だけで比べてみよう。' },
          { id: '3d-why', text: '立体にすると、手前の項目が大きく見えるのはなぜ？', choices: ['手前は側面（厚み）まで描かれて、面積が大きく見えるから', '手前の項目のほうが、色が明るいから', '立体にすると、割合が計算し直されるから'], answer: 0, hint: 'スライダーで傾きを変えて、手前の見え方を確かめよう。' },
        ],
      },
      {
        view: {
          type: 'tricks',
          bar3d: { labels: ['A', 'B', 'C'], values: [45, 40, 50], q: '3d-bar' },
          cut: { labels: ['A店', 'B店'], values: [98, 102], from: 96, unit: '人', q: 'axis-cut' },
        },
        note: '立体の円グラフのほかにも、見る人をまちがえさせてしまうグラフがあります（どちらも架空のデータ）。',
        questions: [
          { id: '3d-bar', text: '上の立体の棒グラフ（A・B・Cを手前から奥へ並べたもの）。実際にいちばん多いのは？', choices: ['いちばん手前のA', '真ん中のB', 'いちばん奥のC'], answer: 2, hint: '立体の絵では、奥にあるものほど小さく描かれるね。見た目の高さだけで比べてよいかな？' },
          { id: 'axis-cut', text: '下の棒グラフ、B店の1日の来店者数はA店の約何倍？', choices: ['約3倍', 'ほとんど同じ（約1.04倍）', '約2倍'], answer: 1, hint: '縦軸の目盛りをよく見よう。0から始まっているかな。' },
        ],
      },
    ],
    steps: [
      { title: 'SSDSE-Cを読み込む', hint: '「SSDSE-C（家計消費）を読み込む」を押す。' },
      { title: 'お題1：ぎょうざの上位10市', hint: '伝えたいことを選んでから、グラフを選ぶ。' },
      { title: 'お題2：図書室の貸出冊数', hint: '伝えたいことを選んでから、グラフを選ぶ。' },
      { title: 'お題3：名古屋市の食費の内訳', hint: '伝えたいことを選んでから、グラフを選ぶ。' },
      { title: 'お題4：名古屋市と那覇市の食費', hint: '伝えたいことを選んでから、グラフを選ぶ。' },
      { title: 'お題5：47市のぎょうざの支出', hint: '伝えたいことを選んでから、グラフを選ぶ。' },
      { title: 'お題6：カップ麺と炭酸飲料', hint: '伝えたいことを選んでから、グラフを選ぶ。' },
      { title: 'グラフに必要な4つを書き足す', hint: 'タイトル・軸ラベル・単位・出典。' },
      { title: '立体の円グラフにだまされない', hint: '手前と奥、どちらが多い？' },
      { title: 'ほかのだまされやすいグラフを見破る', hint: '立体の棒グラフと、縦軸の目盛り。' },
      { title: 'わかったことを一文で書く', hint: 'グラフの選び方と、立体のグラフについて書く。' },
    ],
    template: `「比べる」なら${BLANK}グラフ、「割合」なら${BLANK}グラフのように、伝えたいことに合わせてグラフを選ぶ。立体のグラフは${BLANK}ので、使わない。`,
    placeholder: '例：「比べる」なら…グラフ、「割合」なら…グラフ。立体のグラフは…',
    extra: { text: '次は、量的データ（小テストの点数）の散らばり方を表す箱ひげ図を、自分の手で組み立ててみよう。', next: 'box-basics' },
  },
  'box-basics': {
    kind: 'describe',
    id: 'box-basics',
    title: '③箱ひげ図はどうやってできている？',
    description: '11人の小テストの点数（架空のデータ）を小さい順に並べて、箱ひげ図を自分の手で組み立ててみます。',
    sample: 'quiz-scores',
    x: '点数',
    build: {
      questions: [
        {
          id: 'box-share', text: '箱（第1四分位数から第3四分位数まで）の中には、全体のおよそ何％のデータが入っている？',
          choices: ['およそ25％', 'およそ50％', 'およそ75％'], answer: 1,
          hint: '第1四分位数は下から4分の1、第3四分位数は下から4分の3の位置だよ。',
        },
        {
          id: 'iqr', text: 'このデータの四分位範囲（第3四分位数−第1四分位数）は何点？',
          choices: ['3点', '5点', '8点'], answer: 0,
          hint: '箱の右端と左端の値を引き算しよう。',
        },
        {
          id: 'whisker', text: '点数の散らばりが大きいのは、低い点数の側と高い点数の側のどっち？',
          choices: ['低い点数の側（左のひげ）', '高い点数の側（右のひげ）', 'どちらも同じ'], answer: 0,
          hint: '左右のひげの長さを比べてみよう。',
        },
      ],
    },
    steps: [
      { title: '小テストの点数を読み込む', hint: '「小テストの点数（架空）を読み込む」を押す。' },
      { title: '点数を小さい順に並べる', hint: '「小さい順に並べる」を押して、1番目から11番目まで並べる。' },
      { title: '中央値を見つける', hint: 'ちょうど真ん中にある人のカードをタップする。' },
      { title: '第1四分位数・第3四分位数を見つける', hint: '中央値より前の半分・後ろの半分の、それぞれ真ん中をタップする。' },
      { title: '最小値・最大値を見つける', hint: 'いちばん小さい点といちばん大きい点をタップすると、ひげが伸びる。' },
      { title: '箱ひげ図を読み取る問題に答える', hint: 'できあがった箱ひげ図を見て、3問に答える。' },
    ],
    extra: {
      x: '点数', next: 'spread-sd',
      text: '次は、平均値が同じ2つの組で、散らばりの大きさ（標準偏差）を比べてみよう。',
    },
  },
  'spread-sd': {
    kind: 'lesson',
    id: 'spread-sd',
    title: '④平均が同じなら、同じようにできた？',
    description: 'A組とB組の5人ずつの小テストの点数（架空のデータ）で、散らばりの大きさを表す「標準偏差」を求めてみます。',
    sample: 'spread-scores',
    parts: [
      {
        view: { type: 'spread', col: '点数', group: 'クラス', show: 'mean' },
        questions: [
          { id: 'mean-ab', text: 'A組とB組の平均値は？', choices: ['どちらも6点', 'A組のほうが高い', 'B組のほうが高い'], answer: 0, hint: 'オレンジの線（平均値）の位置を比べよう。' },
          { id: 'spread-ab', text: '点数の散らばりが大きいのはどっち？', choices: ['A組', 'B組', 'どちらも同じ'], answer: 1, hint: '点が平均値から遠くまで広がっているのはどっちかな。' },
        ],
      },
      {
        view: { type: 'spread', col: '点数', group: 'クラス', show: 'dev' },
        note: '一人ひとりの「点数−平均値」を偏差といいます。平均値より高ければプラス、低ければマイナスです（偏差は、後で相関係数を求めるときにも使います）。',
        questions: [
          { id: 'dev-b10', text: 'B組で10点の人の偏差は？', choices: ['+4点', '+10点', '−4点'], answer: 0, hint: '点数から平均値（6点）を引こう。' },
          { id: 'dev-sum', text: 'B組の5人の偏差を、全部足すと？', choices: ['0点', '+20点', '+12点'], answer: 0, hint: '+4、+2、0、−2、−4 を足してみよう。' },
        ],
      },
      {
        view: { type: 'spread', col: '点数', group: 'クラス', show: 'square' },
        note: '偏差を全部足すと、プラスとマイナスが打ち消し合って必ず0になります。そこで偏差を2乗して（図の正方形の面積にして）から平均します。これを分散といいます。分散は、標準偏差を出すための途中の計算です。',
        questions: [
          { id: 'var-a', text: 'A組の偏差を2乗すると 4, 1, 0, 1, 4。この平均（分散）は？', choices: ['2', '0', '10'], answer: 0, hint: '5つを足して、5で割ろう。' },
          { id: 'var-b', text: 'B組の偏差を2乗すると 16, 4, 0, 4, 16。この平均（分散）は？', choices: ['8', '40', '0'], answer: 0, hint: '5つを足して、5で割ろう。' },
        ],
      },
      {
        view: { type: 'spread', col: '点数', group: 'クラス', show: 'sd' },
        note: '分散は2乗したので、単位が「点²」になっていて読み取りにくい値です。分散の平方根（√）をとると、点数と同じ「点」の単位にもどります。これが標準偏差です。',
        questions: [
          { id: 'sd-b', text: 'B組の標準偏差（√8）は？', choices: ['約2.83点', '8点', '4点'], answer: 0, hint: '2.83を2乗すると、およそ8になるね。' },
          { id: 'sd-ratio', text: 'A組の標準偏差は約1.41点（√2）。B組の標準偏差は、A組の何倍？', choices: ['2倍', '4倍', '同じ'], answer: 0, hint: '2.83 ÷ 1.41 を計算しよう。' },
        ],
      },
    ],
    steps: [
      { title: '2つの組の小テストを読み込む', hint: '「2つの組の小テスト（架空）を読み込む」を押す。' },
      { title: '平均値を比べる', hint: '2つの組の点の並び方と、平均値の線を見る。' },
      { title: '平均からのずれ（偏差）を見る', hint: '偏差＝点数−平均値。' },
      { title: '偏差を2乗して平均する（分散）', hint: '正方形の面積の平均を求める。' },
      { title: '分散の平方根をとる（標準偏差）', hint: '単位が点数と同じにもどる。' },
      { title: 'わかったことを一文で書く', hint: '平均値と標準偏差を使って書く。' },
    ],
    template: `A組とB組は、平均値はどちらも6点で同じだが、標準偏差はB組のほうが${BLANK}。B組のほうが、点数の散らばりが${BLANK}。`,
    placeholder: '例：A組とB組は、平均値は同じだが、標準偏差は…',
    extra: { text: 'この標準偏差を使うと、科目の違うテストの点数も比べられるようになるよ。', next: 'deviation-score' },
  },
  'deviation-score': {
    kind: 'lesson',
    id: 'deviation-score',
    title: '⑤国語70点と数学60点、よくできたのはどっち？',
    description: '40人のクラスの国語と数学のテストの点数（架空のデータ）で、生徒S12の成績を偏差値で比べてみます。',
    sample: 'two-subjects',
    parts: [
      {
        view: { type: 'zscore', cols: ['国語', '数学'], target: 'S12', show: 'raw' },
        note: 'S12の点数は、国語が70点、数学が60点でした。',
        questions: [
          { id: 'gap-j', text: '国語の平均値は65点。S12の国語は、平均値より何点高い？', choices: ['5点', '70点', '15点'], answer: 0, hint: 'S12の点数から平均値を引こう。' },
          { id: 'gap-m', text: '数学の平均値は45点。S12の数学は、平均値より何点高い？', choices: ['15点', '5点', '60点'], answer: 0, hint: 'S12の点数から平均値を引こう。' },
        ],
      },
      {
        view: { type: 'zscore', cols: ['国語', '数学'], target: 'S12', show: 'sd' },
        note: '国語の標準偏差は5点、数学の標準偏差は10点です。散らばりの大きさが違うので、「平均値から何点離れているか」だけでは比べられません。標準偏差を物差しにして、「標準偏差の何個分離れているか」で比べます。',
        questions: [
          { id: 'z-j', text: 'S12の国語は、平均値より標準偏差の何個分高い？（5 ÷ 5）', choices: ['1個分', '5個分', '0.5個分'], answer: 0, hint: '平均値との差を、標準偏差で割ろう。' },
          { id: 'z-m', text: 'S12の数学は、平均値より標準偏差の何個分高い？（15 ÷ 10）', choices: ['1.5個分', '15個分', '1個分'], answer: 0, hint: '平均値との差を、標準偏差で割ろう。' },
        ],
      },
      {
        view: { type: 'zscore', cols: ['国語', '数学'], target: 'S12', show: 'score' },
        note: '偏差値＝50＋10×（標準偏差の何個分か）。平均値ちょうどなら偏差値50、標準偏差1個分高ければ偏差値60になります。',
        questions: [
          { id: 'score-j', text: 'S12の国語の偏差値は？', choices: ['60', '70', '55'], answer: 0, hint: '50＋10×（標準偏差の何個分か）。' },
          { id: 'score-m', text: 'S12の数学の偏差値は？', choices: ['65', '60', '75'], answer: 0, hint: '50＋10×（標準偏差の何個分か）。' },
          { id: 'score-50', text: '偏差値50の人の点数は？', choices: ['その科目の平均値と同じ', 'どの科目でも50点', '満点の半分'], answer: 0, hint: '標準偏差の「0個分」高い、ということだね。' },
        ],
      },
    ],
    steps: [
      { title: '国語と数学のテストを読み込む', hint: '「国語と数学のテスト（架空）を読み込む」を押す。' },
      { title: '平均値と比べる', hint: 'S12の点数と平均値の位置を見る。' },
      { title: '標準偏差の何個分高いかを考える', hint: '平均値との差 ÷ 標準偏差。' },
      { title: '偏差値を求める', hint: '偏差値＝50＋10×（点数−平均値）÷標準偏差' },
      { title: 'わかったことを一文で書く', hint: '点数と偏差値を使って書く。' },
    ],
    template: `S12は、点数では国語のほうが高いが、偏差値では${BLANK}のほうが高い。クラスの中では、${BLANK}のほうがよくできたといえる。`,
    placeholder: '例：S12は、点数では…が高いが、偏差値では…',
    extra: { text: '次は、本物のデータ（47市のぎょうざの支出）の特徴をつかんでみよう。', next: 'describe-gyoza' },
  },
  'describe-gyoza': {
    kind: 'describe',
    id: 'describe-gyoza',
    title: '⑥ぎょうざの支出の特徴をつかもう',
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
  'groups-test': {
    kind: 'describe',
    id: 'groups-test',
    title: '⑦どのクラスがいちばんよくできた？',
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
  'corr-spending': {
    kind: 'correlation',
    id: 'corr-spending',
    title: '⑧2つの品目の支出に関係はある？',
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
  'third-variable': {
    kind: 'lesson',
    id: 'third-variable',
    title: '⑨その相関、本当に関係ある？',
    description: '県庁所在市の家計の支出（SSDSE-C）で、「パスタ」と「喫茶代」の相関を調べます。2つの品目のほかに、両方に関係している「第3の変数」がないか確かめます。',
    sample: 'ssdse-c-2026',
    parts: [
      {
        view: { type: 'tv', x: 'パスタ', y: '喫茶代', z: '食料（合計）', mode: 'plain' },
        note: '横軸はパスタ（お店で買ったもの）、縦軸は喫茶代（喫茶店やカフェで使ったお金）の、1世帯あたりの年間支出です。点は47の県庁所在市です。',
        questions: [
          { id: 'tv-dir', text: 'パスタと喫茶代には、どんな相関がある？', choices: ['正の相関がある', '負の相関がある', 'ほとんど相関はない'], answer: 0, hint: '散布図は右上がり？右下がり？ 相関係数 r も見てみよう。' },
          {
            id: 'tv-say', text: 'このデータから言えることは？',
            choices: ['パスタを多く買う市ほど、喫茶代も多い傾向がある', 'パスタを食べると、カフェに行きたくなる', 'パスタをよく買う人は、カフェにもよく行く'],
            answer: 0, hint: 'データにあるのは、市ごとの支出の金額だけだね。',
            choiceHints: [undefined,
              'それは「原因と結果」の話。このデータは支出の金額だけで、なぜそうなるのかまではわからないよ。',
              '数値は市ごとの平均。同じ人（同じ世帯）がパスタもカフェも、とは言えないよ。'],
          },
        ],
      },
      {
        view: { type: 'tv-z', cols: ['パスタ', '喫茶代'], z: '食料（合計）' },
        note: '「食料（合計）」は、食べ物や飲み物、外食に使ったお金ぜんぶ（食費）です。食費とパスタ、食費と喫茶代の散布図を並べました。',
        questions: [
          { id: 'tv-z', text: '食費と、パスタ・喫茶代の関係は？', choices: ['パスタだけ、食費と正の相関がある', 'どちらも、食費と正の相関がある', 'どちらも、食費とは関係がない'], answer: 1, hint: '2つの散布図の r を両方見てみよう。' },
        ],
      },
      {
        view: { type: 'tv', x: 'パスタ', y: '喫茶代', z: '食料（合計）', mode: 'color' },
        note: 'パスタと喫茶代の散布図にもどって、点を食費の多い市・中くらいの市・少ない市で色分けしました。',
        questions: [
          { id: 'tv-where', text: '食費の多い市（オレンジ）は、散布図のどこに集まっている？', choices: ['左下', 'まんべんなく散らばっている', '右上'], answer: 2, hint: 'オレンジの点だけを目で追ってみよう。' },
          { id: 'tv-why', text: 'ここから考えられることは？', choices: ['食費が多い市は、パスタにも喫茶代にもお金を使うので、両方とも多くなる', '喫茶代が多いと、パスタを買うお金が増える', '食費が少ない市の人は、パスタが好きではない'], answer: 0, hint: '色分けに使ったのは「食費」だね。食費が、2つの品目の両方とどうつながっていたか思い出そう。' },
        ],
      },
      {
        view: { type: 'tv', x: 'パスタ', y: '喫茶代', z: '食料（合計）', mode: 'per' },
        note: '食費の多い・少ないの影響を取りのぞくため、どちらも「食費1万円あたりの支出」に直しました。食費が多い市も少ない市も、同じ1万円の中でどれくらい使っているかで比べます。',
        questions: [
          { id: 'tv-per', text: '食費1万円あたりに直すと、パスタと喫茶代の相関はどうなった？', choices: ['強くなった', 'ほとんどなくなった', '変わらなかった'], answer: 1, hint: '直す前の r（0.57くらい）と比べてみよう。' },
          { id: 'tv-term', text: '「食費」のように、2つの変数の両方に関係して、見かけの相関を生み出す変数を何という？', choices: ['外れ値', '第3の変数（交絡因子）', '相関係数'], answer: 1, hint: 'このシナリオのテーマだね。' },
        ],
      },
      {
        view: { type: 'tv-rank', col: '喫茶代', z: '食料（合計）', n: 6, mark: '岐阜市', answer: 'tv-rank-top' },
        note: '喫茶代の多い市を、そのままの金額と、食費1万円あたりにそろえた金額で、多い順に並べます。食費の多い・少ないをそろえると、順位は変わるでしょうか。',
        questions: [
          { id: 'tv-rank-top', text: '食費1万円あたりにそろえたとき、喫茶代がいちばん多い市は？', choices: ['東京都区部', '那覇市', '名古屋市'], answer: 2, hint: 'そのままの金額で1位の市は、食費をそろえても多いかな？ 喫茶店でモーニングを食べる文化の地域を思い出そう。' },
          { id: 'tv-rank-gifu', text: 'そのままの金額では3位だった岐阜市（オレンジ）は、食費1万円あたりにそろえると？', choices: ['東京都区部をぬいて、2位に上がった', '10位より下に下がった', '3位のまま変わらない'], answer: 0, hint: '下のランキングで、オレンジの棒を探そう。' },
        ],
      },
      {
        view: { type: 'tv-cmp', x: 'カップ麺', y: '炭酸飲料', z: '食料（合計）', answer: 'tv-cup' },
        note: '⑧で調べたカップ麺と炭酸飲料（r = 0.71）でも、同じように食費1万円あたりに直してみます。',
        questions: [
          { id: 'tv-cup', text: '食費1万円あたりに直すと、カップ麺と炭酸飲料の相関はどうなる？', choices: ['ほとんどなくなる', '負の相関になる', '相関は残る'], answer: 2, hint: 'カップ麺や炭酸飲料は、食費の多い市ほど多い品目かな？' },
          { id: 'tv-lesson', text: 'パスタと喫茶代、カップ麺と炭酸飲料の2つからわかることは？', choices: ['相関はすべて見せかけなので、信じてはいけない', '相関が第3の変数のせいかどうかは、組み合わせごとに確かめないとわからない', '食費1万円あたりに直せば、どんな相関も消える'], answer: 1, hint: '片方は相関が消えて、もう片方は残ったね。' },
        ],
      },
    ],
    steps: [
      { title: 'SSDSE-Cを読み込む', hint: '「SSDSE-C（家計消費）を読み込む」を押す。' },
      { title: 'パスタと喫茶代の散布図を見る', hint: '相関と、そこから言えることを考える。' },
      { title: '食費との関係を見る', hint: '2つの散布図の r を見る。' },
      { title: '食費で色分けする', hint: '食費の多い市は、どこに集まっている？' },
      { title: '食費1万円あたりに直す', hint: '直す前の r と比べる。' },
      { title: '喫茶代のランキングを比べる', hint: '食費1万円あたりにそろえると、順位は変わる？' },
      { title: 'カップ麺と炭酸飲料でも確かめる', hint: '⑧の組み合わせでも同じことをする。' },
      { title: 'わかったことを一文で書く', hint: '何が、2つの品目の両方を多くしていたかを書く。' },
    ],
    template: `パスタと喫茶代の相関は、${BLANK}が多い市ほど両方とも多くなるために生まれていた。このような${BLANK}があると、直接の関係がなくても相関が出ることがある。`,
    placeholder: '例：パスタと喫茶代の相関は、…が多い市ほど…',
    extra: { text: '余裕があれば：自由モードで、ほかの品目の組み合わせの相関も調べてみよう。相関が見つかったら、「両方に関係している第3の変数はないかな？」と考えてみよう。' },
  },
  regression: {
    kind: 'lesson',
    id: 'regression',
    title: '⑩カップ麺から炭酸飲料を予測できる？',
    description: '⑧・⑨で調べたカップ麺と炭酸飲料の関係を、1本の直線（回帰直線）で表して、予測に使います。予測を使うときの注意も確かめます。',
    sample: 'ssdse-c-2026',
    parts: [
      {
        view: { type: 'rg-guess', x: 'カップ麺', y: '炭酸飲料', at: 7000 },
        note: '⑧のカップ麺と炭酸飲料の散布図です（r = 0.71）。⑨で、食費をそろえても相関が残ることを確かめました。この関係を使って、予測をしてみます。',
        questions: [
          { id: 'rg-guess', text: 'カップ麺に7,000円使う市なら、炭酸飲料はいくらくらい？（点線のあたりの点を見て）', choices: ['約6,000円', '約9,000円', '約12,000円'], answer: 1, hint: '点線（7,000円）の近くにある点は、縦軸でどのくらいの高さにあるかな。' },
        ],
      },
      {
        view: { type: 'rg-lines', x: 'カップ麺', y: '炭酸飲料', slopes: [1.6, 0.4, null], q: 'rg-best' },
        note: '点の集まりに合う直線を、A・B・Cの3本から選びます。選んだ線と点の「ずれ」を辺とする正方形が描かれます。正方形の面積（ずれの2乗）の合計が小さいほど、点によく合っている線です。',
        questions: [
          { id: 'rg-best', text: 'ずれの2乗の合計がいちばん小さい線は？（選ぶと、正方形と合計が出ます）', choices: ['A', 'B', 'C'], answer: 2, hint: '3本とも選んで、正方形の大きさと合計をくらべてみよう。' },
          { id: 'rg-name', text: 'このように、ずれの2乗の合計がいちばん小さくなるように線を引く方法を何という？', choices: ['最小二乗法', '相関係数', '四分位数'], answer: 0, hint: '「2乗」の合計を「最も小さく」する方法だね。' },
        ],
      },
      {
        view: { type: 'rg-line', x: 'カップ麺', y: '炭酸飲料', show: 'slope' },
        note: 'Cの線が回帰直線です。式は「炭酸飲料 ＝ 0.97 × カップ麺 ＋ 2,180」です。0.97 は「傾き」で、カップ麺が1増えると、炭酸飲料がどれだけ増えるかを表します。',
        questions: [
          { id: 'rg-slope', text: 'カップ麺の支出が1,000円多い市は、炭酸飲料の支出が約何円多い？', choices: ['約970円', '約2,180円', '約7,850円'], answer: 0, hint: '傾き 0.97 に1,000をかけてみよう。図の三角形も見てみよう。' },
        ],
      },
      {
        view: { type: 'rg-line', x: 'カップ麺', y: '炭酸飲料', show: 'predict', at: 7000, labels: ['札幌市', '和歌山市'] },
        note: '回帰直線を使って、カップ麺に7,000円使う市の炭酸飲料を予測します。式の「カップ麺」に7,000を入れます。',
        questions: [
          { id: 'rg-pred', text: '回帰直線で予測すると、カップ麺7,000円の市の炭酸飲料は？', choices: ['約7,000円', '約8,990円', '約11,000円'], answer: 1, hint: '0.97 × 7,000 ＋ 2,180 を計算しよう。' },
          { id: 'rg-out', text: '札幌市（線より上の点）は、回帰直線の予測とくらべてどう？', choices: ['予測より約1,700円少ない', '予測とほぼ同じ', '予測より約1,700円多い'], answer: 2, hint: '線より上にある点は、予測より多いか、少ないか。' },
        ],
      },
      {
        view: { type: 'rg-line', x: 'カップ麺', y: '炭酸飲料', show: 'range' },
        note: '回帰直線を、データのない範囲までのばしました。色のついた帯が、データのある範囲（カップ麺 4,484〜8,326円）です。',
        questions: [
          { id: 'rg-range', text: 'カップ麺を1円も買わない市の炭酸飲料を「2,180円」と予測してよい？', choices: ['よい。式のカップ麺に0を入れた答えだから', 'よくない。データのある範囲から遠く離れていて、この直線が当てはまるかわからないから'], answer: 1, hint: '帯（データのある範囲）の外では、点が1つもないね。' },
          { id: 'rg-cause', text: '「カップ麺をたくさん買えば、炭酸飲料の支出も増える」と言える？', choices: ['言える。回帰直線の傾きがプラスだから', '言えない。予測に使えることと、原因と結果の関係があることは別だから'], answer: 1, hint: '⑨で、相関があっても直接の関係があるとは限らないことを確かめたね。' },
        ],
      },
    ],
    steps: [
      { title: 'SSDSE-Cを読み込む', hint: '「SSDSE-C（家計消費）を読み込む」を押す。' },
      { title: '散布図から目で予測する', hint: '点線のあたりの点の高さを見る。' },
      { title: 'いちばん合う線を選ぶ', hint: '3本とも選んで、ずれの2乗の合計をくらべる。' },
      { title: '傾きを読む', hint: '傾きは、横が1増えたときの縦の増え方。' },
      { title: '回帰直線で予測する', hint: '式に7,000を入れる。外れる市も見る。' },
      { title: '予測の使い方に気をつける', hint: 'データの範囲と、原因と結果。' },
      { title: 'わかったことを一文で書く', hint: '傾きの意味と、予測の注意を書く。' },
    ],
    template: `カップ麺の支出が1,000円多い市は、炭酸飲料の支出が約${BLANK}円多い。ただし、回帰直線での予測は${BLANK}のある範囲の中で使い、原因と結果の関係を表すとは限らない。`,
    placeholder: '例：カップ麺の支出が1,000円多い市は、炭酸飲料の支出が約…円多い。',
    extra: { text: '余裕があれば：⑧の自由モードで、ほかの品目の組み合わせの散布図も見てみよう。相関が強いほど、点が直線の近くに集まって、予測が当たりやすくなるよ。' },
  },
  scales: {
    kind: 'lesson',
    id: 'scales',
    title: '⑪その計算、意味ある？（4つの尺度）',
    description: '①と同じクラスのアンケート（架空のデータ）に、授業の満足度と登校したときの気温を足したデータで、4つの尺度（名義・順序・間隔・比例）を確かめます。尺度によって、意味のある計算が違うことを学びます。',
    sample: 'scale-survey',
    parts: [
      {
        view: { type: 'ordinal', col: '満足度', labels: ['とても不満', '不満', 'ふつう', '満足', 'とても満足'] },
        note: '①で「質的データ」とした列は、さらに2つに分けられます。「通学手段」のように、区別するためだけのデータを名義尺度、順番に意味があるデータを順序尺度といいます。\n「満足度」は、情報の授業の満足度を 1（とても不満）〜5（とても満足）の5段階で答えてもらったものです。',
        questions: [
          { id: 'sc-sat', text: '「満足度」は、名義尺度と順序尺度のどちら？', choices: ['名義尺度', '順序尺度'], answer: 1, hint: '「5 とても満足」と「4 満足」には、どちらが上かという順番があるかな。' },
          { id: 'sc-way', text: '「通学手段」は、名義尺度と順序尺度のどちら？', choices: ['名義尺度', '順序尺度'], answer: 0, hint: '「自転車」と「電車」は、どちらが上かな。' },
          { id: 'sc-gap', text: '「5 とても満足」と「4 満足」の差と、「2 不満」と「1 とても不満」の差。同じ大きさと言える？', choices: ['同じ大きさと言える（どちらも数字の差は1だから）', '同じとは限らない（数字は順番を表しているだけ）'], answer: 1, hint: '気持ちの「1つ分」が、どこでも同じ大きさかな。' },
          {
            id: 'sc-center', text: '満足度の代表値として、まず使いたいのは？', choices: ['中央値', '平均値', '合計'], answer: 0,
            hint: '順番に並べて、真ん中を見るだけで求められる代表値はどれかな。',
            choiceHints: [undefined, 'アンケートでは平均値もよく見かけるけれど、平均値は「1つ分の差がどこも同じ」と考えないと計算できない値だよ。まずは、順番だけで求められる代表値を選ぼう。', '満足度を全員分足した合計に、意味はあるかな。'],
          },
          {
            id: 'sc-mean', text: 'それでも満足度の平均値（3.6）を使うときに、気をつけることは？',
            choices: ['「1つ分の差がどこも同じ」と考えて計算していること', '平均値は、どんなときも使ってはいけないこと', '気をつけることは何もない'], answer: 0,
            hint: '差が同じとは限らない、という問題を思い出そう。',
            choiceHints: [undefined, '実際のアンケートでは、平均値もよく使われているよ。使ってはいけないのではなく、何を仮定しているかをわかって使うことが大切。', undefined],
          },
        ],
      },
      {
        view: { type: 'hist', col: '気温' },
        note: '量的データも、2つに分けられます。決め手は「0」の意味です。0が「何もない」という意味ではなく、差（目盛りの間隔）に意味があるデータを間隔尺度、0が「何もない」という意味で、「何倍か」まで言えるデータを比例尺度（比尺度）といいます。\n「気温」は、アンケートに答えた日の朝、登校したときの気温（℃）です。',
        questions: [
          { id: 'sc-zero-time', text: '通学時間の「0分」は、どういう意味？', choices: ['通学に時間がまったくかからない（何もない）', '通学時間が平均と同じ', '特に意味はない'], answer: 0, hint: '家の目の前が学校なら、通学時間は何分かな。' },
          { id: 'sc-zero-temp', text: '気温の「0℃」は、どういう意味？', choices: ['温度がまったくない（何もない）', '水がこおる温度。「温度がない」わけではない'], answer: 1, hint: 'グラフには、0℃より低いマイナスの気温もあるね。' },
          { id: 'sc-temp-x2', text: '朝5℃の日と10℃の日。10℃の日は、5℃の日の「2倍あたたかい」と言える？', choices: ['言える', '言えない（「5℃あたたかい」とは言える）'], answer: 1, hint: '0℃は「温度がない」ではなかったね。「何倍か」は、0が「何もない」ときにしか言えないよ。' },
          { id: 'sc-time-x2', text: '通学時間40分の人は、20分の人の「2倍かかる」と言える？', choices: ['言える', '言えない'], answer: 0, hint: '通学時間の0分は「何もない」だったね。' },
          { id: 'sc-temp', text: '「気温」は、間隔尺度と比例尺度のどちら？', choices: ['間隔尺度', '比例尺度'], answer: 0, hint: '「何倍」と言えたかどうかで考えよう。' },
        ],
      },
      {
        view: { type: 'hist', col: '出席番号' },
        note: '①で、ツールは出席番号の平均値（15.5）まで計算してしまいました。ツールは、数字なら何でも計算します。どの計算に意味があるかを決めるのは、人間です。',
        questions: [
          {
            id: 'sc-no', text: '出席番号は、4つの尺度のどれ？', choices: ['名義尺度', '順序尺度', '比例尺度'], answer: 0,
            hint: '出席番号は、名前のかわりに一人ひとりを区別するための番号だったね。',
            choiceHints: [undefined, '出席番号は五十音順などで決まるけれど、1番の人が30番の人より「上」というわけではないね。', '出席番号の0番は「何もない」かな。そもそも、足したり平均したりして意味があったかな。'],
          },
          { id: 'sc-tel', text: '次のうち、出席番号と同じ名義尺度なのは？', choices: ['電話番号', 'マラソン大会の順位', '体重'], answer: 0, hint: '区別するためだけに使う番号はどれかな。' },
          { id: 'sc-rank', text: '「マラソン大会の順位」は、4つの尺度のどれ？', choices: ['名義尺度', '順序尺度', '比例尺度'], answer: 1, hint: '1位と2位のタイムの差と、2位と3位のタイムの差は、同じとは限らないね。' },
        ],
      },
      {
        view: { type: 'ruler', answer: 'sc-dev' },
        note: '⑤では、テストの点数を偏差値に直しました。偏差値は、平均値を50、標準偏差1個分を10とした目盛りです。下には、比べるために通学時間の目盛りを並べました。',
        questions: [
          { id: 'sc-dev-gap', text: '偏差値60と50の差、50と40の差。同じ大きさの差と言える？', choices: ['同じ大きさと言える（どちらも標準偏差1個分）', '同じとは限らない'], answer: 0, hint: '偏差値の目盛りの10は、いつも標準偏差1個分だね。' },
          {
            id: 'sc-dev-x2', text: '偏差値60のBさんは、偏差値30のAさんの「2倍できる」と言える？', choices: ['言える', '言えない'], answer: 1,
            hint: '偏差値0は「何もできない」という意味かな。下の通学時間の目盛り（0分からの長さ）と比べてみよう。',
          },
          { id: 'sc-dev', text: '偏差値は、4つの尺度のどれ？', choices: ['順序尺度', '間隔尺度', '比例尺度'], answer: 1, hint: '差は比べられるけれど、「何倍」とは言えなかったね。' },
        ],
      },
      {
        view: { type: 'hist', col: '通学時間' },
        note: '⑥〜⑩で使った支出金額（円）は、どの尺度でしょう。支出金額の0円は「まったく買っていない」という意味です。',
        questions: [
          { id: 'sc-yen', text: '⑥で、ぎょうざの支出がいちばん多い宮崎市は3,478円、いちばん少ない高知市は1,243円でした。宮崎市は高知市の何倍？', choices: ['約2.8倍', '約2,235倍', '「何倍」とは言えない'], answer: 0, hint: '3,478 ÷ 1,243 を計算しよう。' },
          { id: 'sc-yen-kind', text: '支出金額は、4つの尺度のどれ？', choices: ['間隔尺度', '比例尺度', '順序尺度'], answer: 1, hint: '0円は「何もない」で、「何倍」まで言えたね。グラフの通学時間と同じ仲間だよ。' },
        ],
      },
      {
        view: { type: 'scales', reveal: { order: 'sc-t-order', diff: 'sc-t-diff', ratio: 'sc-t-ratio' } },
        note: '4つの尺度でできる計算を、表にまとめます。どの尺度でも「同じか・違うか」の区別はできます。問題に正解すると、表の列が埋まります。',
        questions: [
          { id: 'sc-t-order', text: '「順番（大きい・小さい）」に意味があるのは？', choices: ['順序・間隔・比例尺度', '比例尺度だけ', '4つすべて'], answer: 0, hint: '名義尺度の「通学手段」に、順番はあったかな。' },
          { id: 'sc-t-diff', text: '「差（いくつ違うか）」に意味があるのは？', choices: ['順序・間隔・比例尺度', '間隔・比例尺度', '比例尺度だけ'], answer: 1, hint: '満足度の「1つ分の差」は、同じ大きさとは限らなかったね。' },
          { id: 'sc-t-ratio', text: '「何倍か」に意味があるのは？', choices: ['間隔・比例尺度', '比例尺度だけ', '4つすべて'], answer: 1, hint: '気温や偏差値は「何倍」と言えたかな。' },
          {
            id: 'sc-next', text: '「通学手段」と「好きな教科」に関係があるか調べたい。どちらも名義尺度のとき、使えるのは？',
            choices: ['組み合わせごとの人数を数える（クロス集計）', '通学手段の平均値と、好きな教科の平均値を比べる', '2つの相関係数を求める'], answer: 0,
            hint: '名義尺度でできるのは、「同じか・違うか」の区別と、数を数えることだけだね。',
          },
        ],
      },
    ],
    steps: [
      { title: 'アンケートのデータを読み込む', hint: '「クラスのアンケート2（架空）を読み込む」を押す。' },
      { title: '質的データを2つに分ける', hint: '順番に意味があるかで、名義尺度と順序尺度に分ける。' },
      { title: '量的データを2つに分ける', hint: '0が「何もない」という意味かで、間隔尺度と比例尺度に分ける。' },
      { title: '①の出席番号をふり返る', hint: '出席番号は、4つの尺度のどれ？' },
      { title: '⑤の偏差値をふり返る', hint: '偏差値60は、偏差値30の2倍できる？' },
      { title: '⑥の支出金額をふり返る', hint: '支出金額は「何倍」と言える？' },
      { title: 'できる計算の表を完成させる', hint: '尺度ごとに、順番・差・何倍に意味があるか考える。' },
      { title: 'わかったことを一文で書く', hint: '「何倍」と言える尺度と、言えない尺度を書く。' },
    ],
    template: `データには4つの尺度がある。${BLANK}尺度は「何倍」まで言えるが、${BLANK}尺度は差は比べられても「何倍」とは言えない。`,
    placeholder: '例：データには4つの尺度がある。…尺度は「何倍」まで言えるが、…',
    extra: { text: '余裕があれば：身のまわりの数字（背番号・学年・体温・身長・テストの順位）を、4つの尺度に仕分けてみよう。尺度がわかると、使える分析が決まるよ。' },
  },
  ttest: {
    kind: 'lesson',
    id: 'ttest',
    title: '⑫その差、偶然じゃない？（t検定）',
    description: '⑦と同じテストの点数（架空のデータ）で、2つのクラスの平均値の差が「たまたま」でも出る差なのかを、くじで分け直す実験とp値で確かめます。',
    sample: 'test-scores',
    parts: [
      {
        view: { type: 'tgroups', col: '点数', group: 'クラス', groups: ['C組', 'D組', 'F組'] },
        note: '⑦のテストの点数を、C組・D組・F組で見てみます。平均値はC組がいちばん高く、D組・F組とは差があります。',
        questions: [
          { id: 't-cf', text: 'C組とF組の平均値の差は？', choices: ['8.85点', '5.55点', '3.30点'], answer: 0, hint: '図のオレンジの線（平均値）の数字を引き算しよう。' },
          { id: 't-cd', text: 'C組とD組の平均値の差は？', choices: ['8.85点', '5.55点', '3.30点'], answer: 1, hint: '72.45 − 66.90 を計算しよう。' },
          { id: 't-same', text: '同じ80人を、くじで40人ずつの2組に分けたら、2組の平均値はぴったり同じになる？', choices: ['ぴったり同じになる', 'たまたま、少し差が出る'], answer: 1, hint: 'くじで、点数の高い人が片方に多く入ることもあるね。' },
          {
            id: 't-check', text: '「C組とF組には実力の差がある」と言うには、何を確かめればよい？',
            choices: ['その差が、たまたま（くじで分けただけ）でも出る程度の差かどうか', '平均値が1点でも違うかどうか', 'どちらのクラスの人数が多いか'], answer: 0,
            hint: 'くじで分けただけでも差が出るなら、その差は実力の差とは言いにくいね。',
          },
        ],
      },
      {
        view: { type: 'shuffle', col: '点数', group: 'クラス', a: 'C組', b: 'F組', min: 200 },
        note: 'C組とF組の80人をまぜて、くじで40人ずつに分け直し、平均値の差を記録します。本当はクラスによる差がないなら、実際の差も、この「くじの差」と同じようなものになるはずです。\nボタンで、合わせて200回以上くじを引こう。',
        questions: [
          { id: 't-range', text: 'くじの差は、ほとんどがどのくらいの範囲に入った？', choices: ['−7〜＋7点くらい', '−1〜＋1点くらい', '−20〜＋20点くらい'], answer: 0, hint: '青い棒が集まっているところを見よう。' },
          { id: 't-cf-rare', text: '実際の差（8.85点）と同じか、それより大きく離れたくじの差（オレンジ）は？', choices: ['ほとんど出なかった（数回くらい）', '半分くらい出た'], answer: 0, hint: '図の上の「…離れた差：○回」を見よう。' },
          { id: 't-cf-judge', text: 'C組とF組の差（8.85点）は？', choices: ['たまたま（くじ）では、めったに出ない差', 'たまたまでも、よく出る差'], answer: 0, hint: 'くじで、実際の差ほど離れたのは何回だったかな。' },
        ],
      },
      {
        view: { type: 'shuffle', col: '点数', group: 'クラス', a: 'C組', b: 'D組', min: 200 },
        note: 'C組とD組でも、同じようにくじを引こう。実際の差は5.55点です。',
        questions: [
          { id: 't-cd-rare', text: '実際の差（5.55点）と同じか、それより大きく離れたくじの差は、C組とF組のときと比べてどうだった？', choices: ['C組とF組のときより、たくさん出た', 'C組とF組のときより、少なかった'], answer: 0, hint: 'オレンジの棒の回数を、前の手順と比べよう。' },
          { id: 't-cd-judge', text: 'C組とD組の差（5.55点）は？', choices: ['たまたま（くじ）でも、ときどき出る差', 'たまたまでは、めったに出ない差'], answer: 0, hint: '5点以上違っても、くじで分けただけで出ることがあるね。' },
        ],
      },
      {
        view: { type: 'pvalues', col: '点数', group: 'クラス', pairs: [['C組', 'F組'], ['C組', 'D組']] },
        note: 'くじを何回も引くかわりに、「本当は差がないとしたら、たまたまこれ以上の差が出る確率」を計算で求めたものを p値 といいます（t検定）。\np値が5%（0.05）より小さければ「たまたまとは考えにくい＝差がある」と判断するのが、よく使われる目安です。',
        questions: [
          { id: 't-p-cf', text: 'C組×F組のp値（0.0124）は、5%と比べて？', choices: ['小さい → 差があると言える', '大きい → 差があるとは言い切れない'], answer: 0, hint: '0.0124 と 0.05 を比べよう。' },
          { id: 't-p-cd', text: 'C組×D組のp値（0.0727）は、5%と比べて？', choices: ['小さい → 差があると言える', '大きい → 差があるとは言い切れない'], answer: 1, hint: '0.0727 と 0.05 を比べよう。' },
          { id: 't-p-match', text: 'くじの実験で、実際の差以上に離れた割合と、p値を比べると？', choices: ['だいたい同じくらい（C組×F組は約1%、C組×D組は約7%）', 'まったく関係ない'], answer: 0, hint: 'p値は、くじの実験を計算でやったものだったね。' },
        ],
      },
      {
        view: { type: 'pvalues', col: '点数', group: 'クラス', pairs: [['C組', 'F組'], ['C組', 'D組']] },
        note: '⑧の相関の画面にも、p値が出ていました。カップ麺×炭酸飲料（r = 0.71）のp値は「< 0.0001」でした。',
        questions: [
          {
            id: 't-r', text: '⑧のp値が「< 0.0001」だったのは、どういう意味？',
            choices: ['本当は相関がないとしたら、たまたまこれほど強い相関が出ることは、まずない', '相関係数が0.0001より小さい'], answer: 0,
            hint: 'p値は「たまたまでこれ以上が出る確率」だったね。',
          },
          {
            id: 't-not-same', text: 'C組とD組は「差があるとは言い切れない」。では「C組とD組の実力は同じ」と言える？',
            choices: ['言えない（差がないことが確かめられたわけではない）', '言える'], answer: 0,
            hint: '「差があるとは言い切れない」は、「差がない」とは違うよ。人数がもっと多ければ、差が見えてくるかもしれない。',
          },
          {
            id: 't-5', text: '5%の目安について、正しいのは？', choices: ['よく使われる目安で、絶対の決まりではない', '5%より小さければ、必ず本当に差がある'], answer: 0,
            hint: 'p値が5%より小さくても、たまたま（5%以下の確率）で差が出た可能性は残っているね。',
          },
        ],
      },
    ],
    steps: [
      { title: 'テストの点数を読み込む', hint: '「テストの点数（架空）を読み込む」を押す。' },
      { title: '平均値の差を見る', hint: 'C組とF組、C組とD組の平均値の差を確かめる。' },
      { title: 'くじで分け直す（C組とF組）', hint: 'くじを200回以上引いて、実際の差と比べる。' },
      { title: 'くじで分け直す（C組とD組）', hint: 'くじを200回以上引いて、C組とF組のときと比べる。' },
      { title: 'p値で確かめる', hint: 'p値を5%と比べる。' },
      { title: 'p値の意味をふり返る', hint: '⑧のp値と、「差があるとは言い切れない」の意味を確かめる。' },
      { title: 'わかったことを一文で書く', hint: '2つの組み合わせのp値と、言えることを書く。' },
    ],
    template: `C組とF組の平均値の差は、p値が${BLANK}で5%より小さいので、たまたまとは考えにくい。C組とD組の差は、p値が5%より大きいので、差があるとは${BLANK}。`,
    placeholder: '例：C組とF組の平均値の差は、p値が…で5%より小さいので、…',
    extra: { text: '余裕があれば：同じ5.55点の差でも、1クラスの人数がもっと多かったら、くじの差の広がりやp値はどうなるか考えてみよう。' },
  },
  chisq: {
    kind: 'lesson',
    id: 'chisq',
    title: '⑬その関係、偶然じゃない？（カイ二乗検定）',
    description: '学年240人のアンケート（架空のデータ）をクロス集計し、名義尺度どうしの関係が「たまたま」でも出る程度のものなのかを、くじで配り直す実験とp値で確かめます。',
    sample: 'grade-survey',
    parts: [
      {
        view: { type: 'xsmall', title: '⑪のクラス30人：通学手段×好きな教科（人）', rows: TRANSPORTS, cols: SUBJECTS, counts: CLASS30_XTAB },
        note: '⑪の最後で、「通学手段」と「好きな教科」のような名義尺度どうしの関係は、組み合わせごとの人数を数えて（クロス集計）調べるとわかりました。\nまずは⑪と同じクラス30人で、クロス集計表を作ってみます。',
        questions: [
          { id: 'x-small', text: '0人か1人のマスは、24マスのうちいくつある？', choices: ['15マス', '3マス', '1つもない'], answer: 0, hint: '表の中の「0」と「1」を数えよう。' },
          {
            id: 'x-bus', text: 'バス通学の3人のうち、1人が情報が好き。「バス通学の人の33%は情報が好き」と言ってよさそう？',
            choices: ['3人だけでは、たまたまかもしれない（1人ちがうだけで0%や67%になる）', '言ってよい'], answer: 0,
            hint: 'もう1人情報が好きな人がいたら、何%になるかな。',
          },
          {
            id: 'x-more', text: '通学手段と好きな教科の関係を調べるには、どうすればよい？',
            choices: ['もっと多くの人に聞く（学年全体など）', '30人のまま、通学手段の平均値を求める', '0人のマスを消して計算する'], answer: 0,
            hint: '1つのマスに入る人数を増やすには、どうすればよいかな。',
          },
        ],
      },
      {
        view: { type: 'xtab', ...STUDY_PAIR, show: 'percent' },
        note: '読み込んだのは、学年240人（6クラス）のアンケートです。「通学中の勉強」は、行き帰りの時間（駅やバス停での待ち時間も含む）に、単語帳やアプリで勉強することがあるかを聞いたものです。\n下の表は人数、図は通学手段ごとの割合（帯グラフ）です。',
        questions: [
          {
            id: 'x-rate', text: '通学手段ごとに人数がちがうとき、比べるのに向いているのは？', choices: ['それぞれの通学手段の中での割合（％）', '人数そのもの'], answer: 0,
            hint: '自転車は90人、バスは40人。もとの人数がちがうね。',
          },
          { id: 'x-top', text: '通学中に勉強する人の割合がいちばん高いのは？', choices: ['電車', 'バス', '自転車'], answer: 0, hint: '帯グラフの「する」の長さを比べよう。' },
          {
            id: 'x-diff', text: '通学中に勉強する人の割合は、通学手段によって？', choices: ['大きくちがう（電車は約5割、自転車は1割未満）', 'ほとんど同じ'], answer: 0,
            hint: '帯グラフの「する」の長さを、上から順に見比べよう。',
          },
        ],
      },
      {
        view: { type: 'xtab', ...STUDY_PAIR, show: 'expected', answer: 'e-rail' },
        note: 'もし通学手段と勉強に関係がないなら、どの通学手段でも、勉強する人の割合は学年全体と同じになるはずです。学年全体では、240人のうち60人（25%）が勉強します。',
        questions: [
          { id: 'e-rail', text: '関係がないとしたら、電車通学の70人のうち、勉強する人は何人のはず？', choices: ['17.5人（70人の25%）', '34人', '35人（70人の半分）'], answer: 0, hint: '70 × 0.25 を計算しよう。' },
          { id: 'e-bike', text: '自転車通学の90人では、何人のはず？', choices: ['22.5人', '5人', '45人'], answer: 0, hint: '90 × 0.25 を計算しよう。' },
          {
            id: 'e-gap', text: '実際の人数と「関係がないとしたら」の人数のずれが大きいほど？', choices: ['関係がありそう', '関係がなさそう'], answer: 0,
            hint: '関係がないなら、実際の人数は「関係がないとしたら」の人数に近くなるはずだね。',
          },
          {
            id: 'e-chi', text: 'ずれを全部のマスで合わせたものを、カイ二乗値といいます（表の下）。カイ二乗値が0になるのは？',
            choices: ['すべてのマスで、実際の人数が「関係がないとしたら」の人数とぴったり同じとき', '関係がとても強いとき'], answer: 0,
            hint: 'ずれが1つもなければ、足し合わせても0だね。',
          },
        ],
      },
      {
        view: { type: 'chishuffle', ...STUDY_PAIR, min: 200 },
        note: '⑫と同じように、くじで確かめます。240人の「通学中の勉強」の答えをまぜて、くじで配り直すと、通学手段との関係はなくなります（勉強する人数は60人のまま）。配り直すたびに、カイ二乗値を記録します。\nボタンで、合わせて200回以上くじを引こう。',
        questions: [
          { id: 'c1-range', text: 'くじのカイ二乗値は、ほとんどがどのくらいの範囲に入った？', choices: ['0〜10くらい', '30〜50くらい', 'どれも0ぴったり'], answer: 0, hint: '青い棒が集まっているところを見よう。' },
          { id: 'c1-rare', text: '実際のカイ二乗値（42.22）と同じか、それより大きくなったくじは？', choices: ['ほとんど出なかった', '半分くらい出た'], answer: 0, hint: '図の上の「…以上になった回数」を見よう。' },
          { id: 'c1-judge', text: '通学手段と通学中の勉強のずれ（42.22）は？', choices: ['たまたま（くじ）では、まず出ない大きさ', 'たまたまでも、よく出る大きさ'], answer: 0, hint: 'くじで、実際の値以上になったのは何回だったかな。' },
        ],
      },
      {
        view: { type: 'chishuffle', ...SUBJECT_PAIR, min: 200, table: true },
        note: 'こんどは⑪の問い、「通学手段」と「好きな教科」です。学年240人なら、どのマスも「関係がないとしたら」の人数が5人以上になります（下の表は割合）。\nマスが多い表では、たまたまのずれも、足し合わせると大きくなります。だから、くじと比べることが大切です。合わせて200回以上くじを引こう。',
        questions: [
          { id: 'c2-bus', text: 'バス通学の人のうち、情報が好きな人の割合は？（学年全体は21%）', choices: ['30%', '10%', '21%'], answer: 0, hint: '表の「バス」の行の「情報」を見よう。' },
          {
            id: 'c2-wide', text: 'くじのカイ二乗値は、通学中の勉強のとき（ほとんど0〜10）と比べて？',
            choices: ['大きい値が多い（マスが多いので、たまたまのずれの合計も大きくなる）', '小さい値が多い'], answer: 0, hint: '青い棒が集まっているところを、前の手順と比べよう。',
          },
          { id: 'c2-rare', text: '実際のカイ二乗値（17.37）と同じか、それより大きくなったくじは？', choices: ['3割くらい（よく出る）', 'ほとんど出なかった'], answer: 0, hint: '図の上の「…以上になった回数」を、引いた回数と比べよう。' },
          {
            id: 'c2-judge', text: '「バス通学の人は、情報が好きな人が多い」と言える？',
            choices: ['言い切れない（たまたまでも出るくらいのずれ）', '言える（30%と21%でちがうから）'], answer: 0,
            hint: 'くじで配り直しただけでも、このくらいのずれはよく出たね。',
          },
        ],
      },
      {
        view: { type: 'chipvalues', pairs: [STUDY_PAIR, SUBJECT_PAIR] },
        note: 'くじを何回も引くかわりに、「本当は関係がないとしたら、たまたまこれ以上のずれが出る確率」を計算で求めたものが p値 です（カイ二乗検定）。⑫のt検定と同じく、5%（0.05）を目安にします。',
        questions: [
          { id: 'p-study', text: '通学手段×通学中の勉強のp値（< 0.0001）は、5%と比べて？', choices: ['小さい → 関係があると言える', '大きい → 関係があるとは言い切れない'], answer: 0, hint: '0.0001 より小さい値と、0.05 を比べよう。' },
          { id: 'p-subject', text: '通学手段×好きな教科のp値（0.2971）は、5%と比べて？', choices: ['小さい → 関係があると言える', '大きい → 関係があるとは言い切れない'], answer: 1, hint: '0.2971 と 0.05 を比べよう。' },
          {
            id: 'p-none', text: 'では「通学手段と好きな教科には、まったく関係がない」と言える？', choices: ['言えない（関係がないことが確かめられたわけではない）', '言える'], answer: 0,
            hint: '⑫で、「差があるとは言い切れない」は「差がない」とは違ったね。',
          },
          {
            id: 'p-cause', text: '「電車通学にすれば、通学中に勉強するようになる」と言える？', choices: ['言い切れない（関係がある ≠ 原因と結果）', '言える'], answer: 0,
            hint: '⑨で、相関があっても直接つながっているとは限らなかったね。',
            choiceHints: [undefined, '電車の中は手が空く、という理由はありそう。でも、このアンケートだけでは確かめられないよ。たとえば、学校から遠くて通学時間が長い人ほど電車を使い、時間があるから勉強している、のかもしれない。'],
          },
        ],
      },
    ],
    steps: [
      { title: '学年のアンケートを読み込む', hint: '「学年のアンケート（架空）を読み込む」を押す。' },
      { title: '⑪の問いを、クラス30人で試す', hint: 'クロス集計表に、0人や1人のマスがいくつあるか見る。' },
      { title: 'クロス集計して、割合で比べる', hint: '通学手段ごとに、通学中に勉強する人の割合を比べる。' },
      { title: '関係がないとしたら、何人？', hint: '学年全体の割合から、それぞれの通学手段の人数を計算する。' },
      { title: 'くじで配り直す（通学中の勉強）', hint: 'くじを200回以上引いて、実際のカイ二乗値と比べる。' },
      { title: 'くじで配り直す（好きな教科）', hint: 'くじを200回以上引いて、通学中の勉強のときと比べる。' },
      { title: 'p値で確かめる', hint: 'p値を5%と比べ、言えることと言えないことを確かめる。' },
      { title: 'わかったことを一文で書く', hint: '2つの組み合わせのp値と、言えることを書く。' },
    ],
    template: `通学手段と通学中の勉強は、p値が${BLANK}で5%より小さいので、関係があると言える。通学手段と好きな教科は、p値が5%より大きいので、関係があるとは${BLANK}。`,
    placeholder: '例：通学手段と通学中の勉強は、p値が…で5%より小さいので、…',
    extra: { text: '余裕があれば：バス通学で情報が好きな人の割合（30%）と学年全体（21%）の差が同じでも、学年の人数がもっと多かったら、p値はどうなるか考えてみよう。' },
  },
  'my-research': {
    kind: 'research',
    id: 'my-research',
    title: '⑭自分で問いを立てて分析しよう',
    description: '用意されたデータから、自分で調べたいテーマを決めて仮説を立て、分析した結果と考察を1枚のレポート（A4）にまとめます。正解はひとつではありません。',
    sample: 'ssdse-e-2026',
    samples: ['ssdse-e-2026', 'ssdse-b-2026', 'ssdse-c-2026'],
    steps: [
      { title: '使うデータを選んで読み込む', hint: '3つのデータのどれかを読み込む。どんな項目があるか、項目の一覧をながめてみよう。' },
      { title: 'テーマと仮説を書く', hint: '「〜ほど、〜だろう」のように、データで確かめられる形で書く。' },
      { title: '調べ方を選ぶ', hint: '仮説を確かめるには、1つの項目の特徴と2つの項目の関係のどちらを見ればよいか考える。' },
      { title: '分析して、結果をレポートに入れる', hint: '項目を選んでグラフと数値を確かめ、「この結果をレポートに入れる」を押す（2つまで）。' },
      { title: 'わかったことを書く', hint: 'グラフと数値から言えることを、数値を入れて書く。' },
      { title: '考察を書く', hint: '仮説は当たった？ほかに考えられる理由（第3の変数）は？原因と結果と言える？' },
      { title: 'レポートを仕上げる', hint: '組・番号・名前を入れて「完成」を押し、A4のレポートを書き出す。' },
    ],
  },
};

export const SCENARIO_LIST = Object.values(SCENARIOS);

/** 一文の下書き（ひな形）。空欄（　　）を埋めないと完了できない */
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
