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
  | { type: 'zscore'; cols: string[]; target: string; show: 'raw' | 'sd' | 'score' };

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

export type Scenario = DescribeScenario | CorrelationScenario | LessonScenario;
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
    extra: { text: '次は、量的データ（小テストの点数）の散らばり方を、箱ひげ図で表してみよう。', next: 'box-basics' },
  },
  'box-basics': {
    kind: 'describe',
    id: 'box-basics',
    title: '②箱ひげ図はどうやってできている？',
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
    title: '③平均が同じなら、同じようにできた？',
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
    title: '④国語70点と数学60点、よくできたのはどっち？',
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
    title: '⑤ぎょうざの支出の特徴をつかもう',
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
    title: '⑥どのクラスがいちばんよくできた？',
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
    title: '⑦2つの品目の支出に関係はある？',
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
