// 豆電球の合図シミュレータ：シナリオ（UI非依存）
// 手順は上から順番に進む。今の手順だけを判定し、一度クリアした手順は戻らない。
//   do:    電球を操作する手順。check(ctx) が true になったらクリア。まちがえたら advise(ctx) の助言
//   quiz:  選ぶ問題
//   num:   数を書いて答える問題（合図は何通り？ など）。答える間も電球は自由に操作できる
//   bulbs: 電球の数で答える問題。画面の電球を増やしたり減らしたりして「この数で答える」を押す
//   make:  電球の光り方で答える問題（10進数の数を電球で表す）。電球をタップして「この光り方で答える」を押す
// ⑤〜⑦は「数のモード」（mode: 'number'）：合図のノートの代わりに、➕1で数える・重み・10進数の表示を使う
import { minBulbs, patternCount, sumText, valueOf } from './board.ts';

export type BitEvent = 'toggle' | 'register' | 'dup' | 'count' | 'reveal' | 'bits' | 'clear' | 'inc' | 'wrap' | 'reset';

/** 判定に渡す、電球の今の様子 */
export interface StepContext {
  event: BitEvent;
  count: number;
  key: string;
  /** いまの電球の数で、合図に決めた数 */
  found: number;
  foundAll: boolean;
  /** まだ見つけていない光り方 */
  missing: string[];
  revealed: number[];
  showBits: boolean;
  /** いまの光り方を10進数にした数 */
  value: number;
  /** 電球を1個だけつけたときに見た数 */
  singles: number[];
}

export interface DoStep {
  kind: 'do';
  text: string;
  hint: string;
  /** この手順をクリアすると、電球この数のときの合図の数がわかる（記録から再開したとき、表に出す） */
  teaches?: number;
  check: (ctx: StepContext) => boolean;
  advise?: (ctx: StepContext) => string | null;
}

/** 位の表（桁の重み・数字・かけ算）。10進数を分解して見せ、同じ形で2進数を読む */
export interface PlaceTable {
  base: 2 | 10;
  digits: string;
  /** かけ算と合計の行も出す */
  products?: boolean;
}

/** 位の表の中身（UI非依存）。weights は左の桁から */
export function placeRows(t: PlaceTable): { weights: number[]; digits: number[]; products: number[]; total: number } {
  const ds = [...t.digits].map(Number);
  const weights = ds.map((_, i) => t.base ** (ds.length - 1 - i));
  const products = ds.map((d, i) => d * weights[i]);
  return { weights, digits: ds, products, total: products.reduce((a, b) => a + b, 0) };
}

export interface QuizChoice {
  text: string;
  correct?: boolean;
  why?: string;
}

export interface QuizStep {
  kind: 'quiz';
  text: string;
  question: string;
  choices: QuizChoice[];
  explain: string;
  /** 問題といっしょに出す位の表 */
  place?: PlaceTable;
}

export interface NumStep {
  kind: 'num';
  text: string;
  question: string;
  answer: number;
  /** 答えの単位（「通り」「個」など） */
  unit: string;
  hint: string;
  /** まちがえたときの助言（答えた数をもらう） */
  advise: (value: number) => string;
  explain: string;
  /** この問題のあいだは、10進数の表示をかくす */
  hideValue?: boolean;
  /** 問題といっしょに出す位の表 */
  place?: PlaceTable;
}

export interface MakeStep {
  kind: 'make';
  text: string;
  question: string;
  /** 電球で表す10進数の数 */
  target: number;
  hint: string;
  explain: string;
  /** この問題のあいだは、10進数の表示をかくす */
  hideValue?: boolean;
}

export interface BulbsStep {
  kind: 'bulbs';
  text: string;
  question: string;
  /** 送りたい合図の数 */
  need: number;
  hint: string;
  explain: string;
}

export type BitStep = DoStep | QuizStep | NumStep | BulbsStep | MakeStep;

export interface BitScenario {
  id: string;
  title: string;
  desc: string;
  /** はじめの電球の数 */
  start: number;
  /** 見つけた合図につける名前（電球の数ごと）。ないときは「合図1」「合図2」… */
  labels?: Record<number, string[]>;
  /** 「電球の数と合図の数」の表に、はじめから出しておく電球の数（前のシナリオでわかったこと） */
  known?: number[];
  /** 送れる合図の数を、電球の下にいつも出す（①②は自分で数えるので出さない） */
  showTotal?: boolean;
  /** 「👀 全部の光り方を見る」を押せるようになる手順の番号（ないときははじめから） */
  revealFrom?: number;
  /** 「0と1で書く」スイッチを出す */
  bitsSwitch?: boolean;
  /** はじめから「0と1で書く」をオンにしておく */
  bitsOn?: boolean;
  /** 'number'：数のモード（合図のノート・表・全部の光り方の代わりに、数と2進数を見る） */
  mode?: 'signal' | 'number';
  /** 「➕1 次の数」で数えるボタンを出す */
  counter?: boolean;
  /** 電球の光り方を10進数にした数を出す */
  showValue?: boolean;
  /** 電球の上に重み（1, 2, 4, 8…）を出しはじめる手順の番号（ないときは出さない） */
  weightsFrom?: number;
  steps: BitStep[];
  doneText: string;
  /** 終わったあとにすすめる次の一歩 */
  next?: { href: string; label: string };
}

// ---------- 助言で使うもの ----------
const ALL_OFF = (n: number) => '0'.repeat(n);

/** 全部の合図を見つける手順の助言（数がちがう・あと少し・全部消えているのを忘れている） */
const findAllAdvice = (want: number) => (c: StepContext): string | null => {
  if (c.event === 'count') {
    if (c.count < want) return `「＋」で電球を${want}個にしましょう。`;
    if (c.count > want) return `電球が多すぎます。「−」で${want}個にしましょう。`;
    return null;
  }
  if (c.event !== 'register' || c.count !== want) return null;
  const left = c.missing.length;
  if (left === 1 && c.missing[0] === ALL_OFF(want)) return 'あと1つです。電球が全部消えているのも、1つの合図になります。';
  if (left > 0 && c.found >= 3) return `あと${left}つです。まだ使っていない光り方をさがしましょう。`;
  return null;
};

/** 合図の数を答える問題の、よくあるまちがい */
const countAdvice = (n: number) => (v: number): string => {
  const right = patternCount(n);
  if (v === patternCount(n - 1)) return `それは電球${n - 1}個のときの数です。${n}個目の電球が「消えている」「ついている」の2通りで、さらに2倍になります。`;
  if (v === n * 2) return '「電球の数×2」ではありません。電球が1個増えるたびに、合図の数が2倍になります。';
  if (v === n * n) return `「${n}×${n}」ではありません。2を${n}回かけます。`;
  if (v === n) return '電球の数と、合図の数はちがいます。電球を操作して、光り方を数えてみましょう。';
  if (v < right) return `少ないようです。${n <= 6 ? `電球を${n}個にして「👀 全部の光り方を見る」で数えてみましょう。` : '電球が1個増えるたびに2倍になることを使いましょう。'}`;
  return `多いようです。${n <= 6 ? `電球を${n}個にして「👀 全部の光り方を見る」で数えてみましょう。` : '電球が1個増えるたびに2倍になることを使いましょう。'}`;
};

// ---------- ① 豆電球で合図を作ろう ----------
const makeSignals: BitScenario = {
  id: 'make-signals',
  title: '① 豆電球で合図を作ろう',
  desc: '豆電球には「ついている」「消えている」の2つの状態があります。光り方を決めておけば、遠くの友だちに合図を送れます。電球の数を変えながら、合図をいくつ作れるか調べよう。',
  start: 1,
  labels: { 1: ['はい', 'いいえ'], 2: ['晴れ', 'くもり', '雨', '雪'] },
  revealFrom: 4,
  steps: [
    {
      kind: 'do',
      text: '電球1個で、「はい」「いいえ」の2つの合図を作る',
      hint: '電球をタップすると、ついたり消えたりします。光り方を決めたら「📌 この光り方を合図にする」を押します。ついている・消えているの2つを合図にしましょう。',
      teaches: 1,
      check: (c) => c.count === 1 && c.foundAll,
      advise: findAllAdvice(1),
    },
    {
      kind: 'quiz',
      text: '電球1個で天気を送れるか考える',
      question: '「晴れ・くもり・雨・雪」の4つの天気を送りたいです。電球1個で送れますか？',
      choices: [
        { text: '送れない（電球1個の光り方は2通りしかない）', correct: true },
        { text: '送れる（電球1個で4通りの光り方がある）', why: 'さっき試したとおり、電球1個の光り方は「ついている」「消えている」の2つだけでした。' },
        { text: '送れる（電球1個で3通りの光り方がある）', why: 'さっき試したとおり、電球1個の光り方は「ついている」「消えている」の2つだけでした。' },
      ],
      explain: '電球1個では2通りだけなので、4つの天気には足りません。電球を増やしてみましょう。',
    },
    {
      kind: 'do',
      text: '電球を2個にして、4つの天気の合図を作る',
      hint: '「＋」で電球を2個にします。2個の電球の光り方を変えて、ちがう光り方を4つ合図にしましょう。',
      teaches: 2,
      check: (c) => c.count === 2 && c.foundAll,
      advise: findAllAdvice(2),
    },
    {
      kind: 'do',
      text: '電球を3個にして、作れる合図を全部見つける',
      hint: '「＋」で電球を3個にします。もう新しい光り方が作れなくなるまで、合図を増やしましょう。',
      teaches: 3,
      check: (c) => c.count === 3 && c.foundAll,
      advise: findAllAdvice(3),
    },
    {
      kind: 'quiz',
      text: '電球が増えると、合図の数がどう変わるか考える',
      question: '電球を1個、2個、3個と増やしたとき、作れる合図の数はどう変わりましたか？（下の「電球の数と合図の数」の表を見よう）',
      choices: [
        { text: '1個増えるごとに、2倍になる（2 → 4 → 8）', correct: true },
        { text: '1個増えるごとに、2ずつ増える', why: '2ずつ増えるなら 2 → 4 → 6 のはずです。表を見ると、3個のときは8通りでした。' },
        { text: '1個増えるごとに、1ずつ増える', why: '表を見ると 2 → 4 → 8 と増えています。' },
        { text: '電球の数と同じだけ増える', why: '表を見ると 2 → 4 → 8 と増えています。' },
      ],
      explain: '電球を1個足すと、前の合図の全部に「新しい電球が消えている」「ついている」の2通りがつきます。だから合図の数は2倍になります。「👀 全部の光り方を見る」で、左の電球で2つに分かれているのを見てみよう。',
    },
  ],
  doneText: '🎉 シナリオ完了！ 電球が1個増えるごとに、送れる合図の数は2倍になりました（1個で2通り、2個で4通り、3個で8通り）。',
  next: { href: '/bit-signal?scenario=count-patterns', label: '② 電球の数から、合図の数を考えよう へ' },
};

// ---------- ② 電球の数から、合図の数を考えよう ----------
const countPatterns: BitScenario = {
  id: 'count-patterns',
  title: '② 電球の数から、合図の数を考えよう',
  desc: '電球の数がわかれば、送れる合図の数がわかります。画面の電球を使って試しながら答えましょう。',
  start: 3,
  known: [1, 2, 3],
  steps: [
    {
      kind: 'num',
      text: '電球4個で送れる合図の数を答える',
      question: '4個の豆電球を用意しました。やりとりできる合図は何パターンですか？',
      answer: 16,
      unit: '通り',
      hint: '電球3個のときは8通りでした。電球が1個増えると、どうなるでしょう？ 画面の電球を4個にして試してもかまいません。',
      advise: countAdvice(4),
      explain: '電球3個の8通りが、4個目の電球で2倍になって16通りです。2を4回かけて 2×2×2×2＝16 とも計算できます。',
    },
    {
      kind: 'do',
      text: '電球を4個にして、全部の光り方を見て確かめる',
      hint: '電球を4個にして「👀 全部の光り方を見る」を押します。左の電球が消えているもの8通りと、ついているもの8通りに分かれています。',
      teaches: 4,
      check: (c) => c.count === 4 && c.revealed.includes(4),
      advise: (c) => (c.event === 'reveal' && c.count !== 4 ? `いまは電球${c.count}個です。電球を4個にしてから見てみましょう。` : null),
    },
    {
      kind: 'num',
      text: '電球5個で送れる合図の数を答える',
      question: '豆電球を5個にしました。やりとりできる合図は何パターンですか？',
      answer: 32,
      unit: '通り',
      hint: '電球4個で16通りでした。1個増えると2倍です。',
      advise: countAdvice(5),
      explain: '16通りの2倍で32通りです。2を5回かけて 2×2×2×2×2＝32 です。',
    },
    {
      kind: 'num',
      text: '電球8個で送れる合図の数を答える',
      question: '豆電球を8個にしました。やりとりできる合図は何パターンですか？',
      answer: 256,
      unit: '通り',
      hint: '5個で32通り、6個で64通り…と、1個増えるごとに2倍にしていきます。',
      advise: countAdvice(8),
      explain: '32 → 64 → 128 → 256 で、256通りです。2を8回かけた数です。この「8個ぶんのまとまり」は、あとで「1バイト」として出てきます。',
    },
  ],
  doneText: '🎉 シナリオ完了！ 電球が n 個なら、合図の数は「2を n 回かけた数」です。4個で16通り、5個で32通り、8個で256通りでした。',
  next: { href: '/bit-signal?scenario=count-bulbs', label: '③ 合図の数から、電球の数を考えよう へ' },
};

// ---------- ③ 合図の数から、電球の数を考えよう ----------
const countBulbs: BitScenario = {
  id: 'count-bulbs',
  title: '③ 合図の数から、電球の数を考えよう',
  desc: '今度は反対です。送りたい合図の数が決まっているとき、豆電球はいくつ必要でしょう？ 画面の電球を増やしたり減らしたりして、「✅ 電球○個で答える」を押して答えます。',
  start: 1,
  known: [1, 2, 3, 4],
  showTotal: true,
  steps: [
    {
      kind: 'bulbs',
      text: '8パターン送るのに必要な電球の数を答える',
      question: '8パターンの合図を送りたいです。必要な豆電球の数はいくつですか？',
      need: 8,
      hint: '「＋」「−」で電球の数を変えると、送れる合図の数が下に出ます。8パターン送れる、いちばん少ない数にしましょう。',
      explain: '電球3個で 2×2×2＝8 通り。ちょうど8パターン送れます。',
    },
    {
      kind: 'bulbs',
      text: '16パターン送るのに必要な電球の数を答える',
      question: '16パターンの合図を送りたいです。必要な豆電球の数はいくつですか？',
      need: 16,
      hint: '8パターンのときは3個でした。16パターンは8パターンの2倍です。',
      explain: '電球4個で16通り。8パターンの2倍なので、電球は1個増えるだけです。',
    },
    {
      kind: 'bulbs',
      text: '17パターン送るのに必要な電球の数を答える（応用）',
      question: '17パターンの合図が必要です。豆電球はいくつ必要ですか？',
      need: 17,
      hint: '16パターンなら4個でした。17パターンは、16より1つだけ多いです。4個で足りるでしょうか？',
      explain: '電球4個では16通りで、1パターン足りません。5個にすると32通りになり、17パターン送れます。1つでも足りないと、電球を1個増やす必要があります。',
    },
    {
      kind: 'num',
      text: '電球5個で17パターン送るとき、使わない合図の数を答える',
      question: '電球5個で17パターンの合図を送ります。使わずに余る光り方は何通りですか？',
      answer: 15,
      unit: '通り',
      hint: '電球5個で送れる合図は何通りでしたか？ そこから、使う17通りを引きます。',
      advise: (v) => {
        if (v === 32) return '32通りは、電球5個で送れる合図の全部です。そのうち17通りを使うと、残りはいくつでしょう？';
        if (v === 16) return '16は、電球4個で送れる合図の数です。電球5個では32通りでした。';
        if (v === 17) return '17通りは使う合図の数です。余る光り方を答えましょう。';
        return '電球5個で送れる32通りから、使う17通りを引きましょう。';
      },
      explain: '32 − 17 ＝ 15通りが余ります。余るのはかまいませんが、1つでも足りないと送れません。だから「足りるいちばん少ない数」を選びます。',
    },
  ],
  doneText: '🎉 シナリオ完了！ 送りたい合図の数から、2倍していって初めて届く電球の数を選びます。17パターンは、4個（16通り）では1つ足りず、5個（32通り）が必要でした。',
  next: { href: '/bit-signal?scenario=bit-name', label: '④ 電球1個が「ビット」 へ' },
};

// ---------- ④ 電球1個が「ビット」 ----------
const bitName: BitScenario = {
  id: 'bit-name',
  title: '④ 電球1個が「ビット」',
  desc: 'ここまでの豆電球の話に、コンピュータの言葉で名前をつけます。コンピュータの中も、電気が「流れている」「流れていない」の2つで情報を表しています。',
  start: 3,
  bitsSwitch: true,
  known: [1, 2, 3, 4],
  showTotal: true,
  steps: [
    {
      kind: 'do',
      text: '「0と1で書く」をオンにして、光り方を0と1で見る',
      hint: '上の「0と1で書く」をオンにします。ついている電球を1、消えている電球を0と書きます。',
      check: (c) => c.showBits,
    },
    {
      kind: 'do',
      text: '電球を3個にして、「101」の光り方にする',
      hint: '左から「ついている・消えている・ついている」にします。電球の下の0と1を見ながら操作しましょう。',
      check: (c) => c.count === 3 && c.key === '101',
      advise: (c) => (c.event === 'count' && c.count !== 3 ? '電球を3個にしましょう。' : c.count === 3 && c.key === '010' ? '反対になっています。1がついている電球です。' : null),
    },
    {
      kind: 'quiz',
      text: '電球1個ぶんの情報の名前を答える',
      question: '電球1個ぶんのように、「1か0か」の2通りのどちらかを表す、情報のいちばん小さい単位を何といいますか？',
      choices: [
        { text: 'ビット（bit）', correct: true },
        { text: 'バイト（byte）', why: 'バイトは、ビットを8個まとめたものです。いちばん小さい単位ではありません。' },
        { text: 'ピクセル（画素）', why: 'ピクセルは、画像をつくる小さな点のことです。' },
        { text: 'ヘルツ（Hz）', why: 'ヘルツは、1秒間に何回くり返すかを表す単位です。' },
      ],
      explain: '電球1個ぶん、つまり「1か0か」を表す情報のいちばん小さい単位を「ビット」といいます。電球3個なら3ビットで、8通りを表せます。',
    },
    {
      kind: 'quiz',
      text: '0と1の並べ方の名前を答える',
      question: '「101」のように、0と1の2つの数字だけを並べて数を表す方法を何といいますか？',
      choices: [
        { text: '2進数', correct: true },
        { text: '10進数', why: '10進数は、ふだん使っている0〜9の10個の数字で表す方法です。' },
        { text: '16進数', why: '16進数は、0〜9とA〜Fの16個の記号で表す方法です。' },
      ],
      explain: '0と1だけで表す方法を「2進数」といいます。電球の光り方を1と0で書いたものは、そのまま2進数になっています。',
    },
    {
      kind: 'num',
      text: '32通りを区別するのに必要なビットの数を答える',
      question: '32通りのものを区別したいです。何ビットあれば足りますか？',
      answer: 5,
      unit: 'ビット',
      hint: '電球の数を考えたときと同じです。1ビットで2通り、2ビットで4通り…と2倍にしていきます。',
      advise: (v) => {
        if (v === 16) return '16は「通り」の数です。何ビット（電球何個）か、を答えましょう。';
        if (v === 4) return '4ビットでは16通りなので、32通りには足りません。';
        if (v === 6) return '6ビットなら64通りで送れますが、もっと少なくても足ります。';
        if (v > 6) return '多すぎます。1ビットで2通り、2ビットで4通り…と数えてみましょう。';
        return '足りません。1ビットで2通り、2ビットで4通り…と数えてみましょう。';
      },
      explain: '5ビットで 2×2×2×2×2＝32 通りです。電球5個と同じ考え方です。',
    },
  ],
  doneText: '🎉 シナリオ完了！ 電球1個ぶんが「ビット」、0と1の並べ方が「2進数」です。n ビットで「2を n 回かけた数」の通りを表せます。次は、2進数で数を数えてみよう。',
  next: { href: '/bit-signal?scenario=count-binary', label: '⑤ 2進数で数えよう へ' },
};

// ---------- 2進数で答える問題の助言 ----------
/** 0と1だけで書かれた答えか */
const looksBinary = (v: number): boolean => /^[01]+$/.test(String(v));

/** 10進数で答える問題（2進数 bin を直す）の、よくあるまちがい */
const toDecimalAdvice = (bin: string, mixups: Record<number, string> = {}) => (v: number): string => {
  const ones = [...bin].filter((c) => c === '1').length;
  if (mixups[v]) return mixups[v];
  if (String(v) === bin) return `${bin}は2進数のままです。ついている電球の重みを足して、10進数に直しましょう。`;
  if (v === ones) return `「1が${ones}個」ではありません。1が書いてある桁の重みを足します。`;
  return `電球を「${bin.padStart(4, '0')}」にして、ついている電球の上の重みを足してみましょう。`;
};

/** 2進数で答える問題（10進数 dec を直す）の、よくあるまちがい */
const toBinaryAdvice = (dec: number, hint: string) => (v: number): string => {
  if (v === dec) return `${dec}は10進数の書き方です。電球のつき方を、0と1で書きましょう。`;
  if (looksBinary(v)) return `「${v}」は10進数で${valueOf(String(v))}です。${hint}`;
  return '2進数は、0と1だけで書きます。';
};

// ---------- ⑤ 2進数で数えよう ----------
const countBinary: BitScenario = {
  id: 'count-binary',
  title: '⑤ 2進数で数えよう',
  desc: '豆電球の光り方は、そのまま数にもなります。「➕1 次の数」で1つずつ数を増やして、電球のつき方がどう変わるかを見よう。10進数で9の次が10になるように、2進数にも「くり上がり」があります。',
  start: 3,
  mode: 'number',
  counter: true,
  showValue: true,
  showTotal: true,
  bitsSwitch: true,
  bitsOn: true,
  steps: [
    {
      kind: 'do',
      text: '「➕1」を押して、0から7まで数える',
      hint: '「➕1 次の数」を押すと、電球のつき方が次の数に変わります。下の「数えたノート」に、10進数と2進数が並んでいきます。7になるまで押しましょう。',
      check: (c) => c.event === 'inc' && c.count === 3 && c.value === 7,
      advise: (c) => (c.event === 'count' && c.count !== 3 ? '電球を3個にもどしましょう。' : null),
    },
    {
      kind: 'quiz',
      text: '1の次の2で、電球がどう変わったか考える',
      question: '1（001）に「➕1」をすると、2（010）になりました。いちばん右の電球が消えて、まん中の電球がついたのはなぜでしょう？',
      choices: [
        { text: '右の電球は0と1しか書けないので、0にもどして左の電球に「くり上げた」', correct: true },
        { text: '電球がこわれて、となりに移った', why: '電球はこわれていません。2進数の書き方のきまりです。' },
        { text: '2進数では、数がでたらめに並ぶ', why: '数えたノートを見ると、きまった順に並んでいます。右の電球は、1回ごとに「つく・消える」をくり返しています。' },
        { text: '本当は「11」になるはずだった', why: '「11」は3です。数えたノートで確かめよう。' },
      ],
      explain: '10進数では、9の次は1の位に書ける数字がないので0にもどし、左の位に1をくり上げて「10」にします。2進数は0と1しか使えないので、1の次でもうくり上がって「10」になります。',
    },
    {
      kind: 'do',
      text: '7（111）で「➕1」を押して、どうなるか見る',
      hint: '電球が全部ついている7（111）のときに、「➕1」を押してみましょう。',
      check: (c) => c.event === 'wrap' && c.count === 3,
      advise: (c) => (c.count !== 3 && (c.event === 'count' || c.event === 'inc') ? '電球を3個にもどしましょう。' : null),
    },
    {
      kind: 'do',
      text: '電球を4個にして、8まで数える',
      hint: '「＋」で電球を4個にします。左に電球が1個足されます。「➕1」で数えて、8になったときの光り方を見ましょう。',
      check: (c) => c.event === 'inc' && c.count === 4 && c.value === 8,
      advise: (c) => {
        if (c.event === 'wrap' && c.count === 3) return '電球3個では、8は表せません。「＋」で電球を4個にしましょう。';
        if (c.event === 'count' && c.count > 4) return '電球を4個にしましょう。';
        return null;
      },
    },
    {
      kind: 'num',
      text: '8を2進数で書く',
      question: '電球4個で、8の光り方を2進数（0と1）で書くと？',
      answer: 1000,
      unit: '（2進数）',
      hint: '電球の下の0と1を、左から読みます。',
      advise: (v) => {
        if (v === 8) return '8は10進数の書き方です。電球のつき方を、0と1で書きましょう。';
        if (v === 111) return '111は7です。7に1を足すと、くり上がりが続きます。';
        if (looksBinary(v)) return `「${v}」は10進数で${valueOf(String(v))}です。数えたノートで、8のところを見てみましょう。`;
        return '2進数は、0と1だけで書きます。';
      },
      explain: '8は2進数で「1000」です。10進数で 999 の次が 1000 になるのと同じように、全部1の「111」に1を足すと、くり上がりが続いて「1000」になります。',
    },
    {
      kind: 'num',
      text: '電球4個で数えられる、いちばん大きい数を答える',
      question: '電球4個（4ビット）で0から数えていくと、いちばん大きい数は10進数でいくつですか？',
      answer: 15,
      unit: '',
      hint: '「➕1」で、電球が全部つくまで数えてみましょう。',
      advise: (v) => {
        if (v === 16) return '電球4個で表せるのは16通りです。でも0から数えはじめるので、いちばん大きい数は16ではありません。';
        if (v === 1111) return '1111は2進数の書き方です。10進数で答えましょう。';
        if (v < 15) return `${v}より大きい数も、電球4個で表せます。「➕1」で、電球が全部つくまで数えてみましょう。`;
        return '電球4個では表せません。「➕1」で、電球が全部つくまで数えてみましょう。';
      },
      explain: '0から15までの16通りです。電球4個で16通り（②でやったこと）なので、0から数えると最後は15（1111）になります。8ビットなら、0〜255の256通りです。',
    },
  ],
  doneText: '🎉 シナリオ完了！ 2進数は0と1だけで数えます。1の次は「10」、111の次は「1000」と、2になるたびにくり上がります。電球4個なら0〜15の16通りです。',
  next: { href: '/bit-signal?scenario=binary-to-decimal', label: '⑥ 2進数を10進数に直そう へ' },
};

// ---------- ⑥ 2進数を10進数に直そう ----------
// 授業の流れ：まず、ふだんの10進数を位の重み（1、10、100…＝10の累乗）で分けて見せ（123＝1×100＋2×10＋3×1）、
// 同じ考え方で2進数の重み（1、2、4、8…＝2の累乗）を見つけて、2進数を10進数に直す。
const binaryToDecimal: BitScenario = {
  id: 'binary-to-decimal',
  title: '⑥ 2進数を10進数に直そう',
  desc: 'まず、ふだん使っている10進数の「123」が、どうやってできているかを見直します。同じ考え方で、豆電球1個1個が表す数の大きさ「重み」を見つけて、2進数を10進数に直そう。',
  start: 4,
  mode: 'number',
  showValue: true,
  weightsFrom: 3,
  bitsSwitch: true,
  bitsOn: true,
  steps: [
    {
      kind: 'quiz',
      text: '10進数の「123」の「1」が表す数を考える',
      question: '10進数の「123」。いちばん左の「1」は、いくつを表していますか？',
      place: { base: 10, digits: '123' },
      choices: [
        { text: '100（百の位の1）', correct: true },
        { text: '1', why: '数字は1ですが、百の位にあるので、ただの1ではありません。' },
        { text: '10', why: '十の位にあるのは「2」です。「1」は、もう1つ左の位にあります。' },
        { text: '123', why: '123は、数ぜんたいです。「1」だけが表す数を考えましょう。' },
      ],
      explain: '10進数の位には、右から 1、10、100、1000… という「重み」があります。10倍ずつで、10を0回・1回・2回・3回かけた数（10の0乗・1乗・2乗・3乗）です。「1」は百の位にあるので100を表します。',
    },
    {
      kind: 'quiz',
      text: '「123」を、位の重みのかけ算と足し算で表す',
      question: '「123」を、位の重みを使って式にすると、どれになりますか？',
      place: { base: 10, digits: '123' },
      choices: [
        { text: '1×100 ＋ 2×10 ＋ 3×1', correct: true },
        { text: '1 ＋ 2 ＋ 3', why: '数字をそのまま足すと6になってしまいます。それぞれの数字に、位の重みをかけます。' },
        { text: '1×1 ＋ 2×10 ＋ 3×100', why: 'これだと321になります。重みは右から 1、10、100 です。' },
        { text: '1×100 × 2×10 × 3×1', why: 'かけ算でつなぐと、123よりずっと大きくなります。位ごとの数を足します。' },
      ],
      explain: '1×100＋2×10＋3×1 ＝ 100＋20＋3 ＝ 123。数は「位の数字 × 位の重み」を全部足したものです。2進数も、この同じ考え方で読めます。',
    },
    {
      kind: 'do',
      text: '電球を1個だけつけて、10進数のいくつになるか見る（4個とも）',
      hint: '今度は豆電球（2進数）の重みをさがします。電球を1個だけつけると、下に10進数でいくつかが出ます。右の電球から順に、1個ずつつけて見てみましょう。つけた電球は、もう一度タップすると消えます。',
      check: (c) => c.count === 4 && [1, 2, 4, 8].every((w) => c.singles.includes(w)),
      advise: (c) => {
        if (c.event === 'count' && c.count !== 4) return '電球を4個にしましょう。';
        if (c.event !== 'toggle' || c.count !== 4) return null;
        const seen = [1, 2, 4, 8].filter((w) => c.singles.includes(w));
        if (!seen.length) return '電球を1個だけつけてみましょう。2個以上ついているときは、タップして消します。';
        return `見た数：${seen.join('、')}。あと${4 - seen.length}個の電球を、1個だけつけて見てみましょう。`;
      },
    },
    {
      kind: 'quiz',
      text: '電球が左に1つずれると、表す数がどう変わるか考える',
      question: '右の電球から 1 → 2 → 4 → 8 となりました。電球が左に1つずれると、表す数はどう変わりますか？',
      choices: [
        { text: '2倍になる', correct: true },
        { text: '1ずつ増える', why: '1 → 2 → 4 → 8 です。2の次が3ではなく、4になっています。' },
        { text: '2ずつ増える', why: '2ずつなら 1 → 3 → 5 → 7 です。' },
        { text: '10倍になる', why: '10倍ずつ（1、10、100…）になるのは、10進数の位です。' },
      ],
      explain: '10進数の位の重みは10倍ずつ（1、10、100）、2進数の位の重みは2倍ずつ（1、2、4、8）です。2を0回・1回・2回・3回かけた数（2の0乗〜3乗）です。ここからは、電球の上に重みを出します。',
    },
    {
      kind: 'num',
      text: '「101」を10進数に直す',
      question: '2進数の「101」は、10進数でいくつですか？',
      answer: 5,
      unit: '',
      hint: '電球を「0101」にして、ついている電球の重みを足します。123のときと同じで、「数字 × 重み」を足します。',
      place: { base: 2, digits: '101' },
      advise: toDecimalAdvice('101'),
      explain: '1×4＋0×2＋1×1 ＝ 4＋1 ＝ 5 です。0の桁は足さなくてよいので、1が書いてある桁（ついている電球）の重みだけを足します。',
    },
    {
      kind: 'num',
      text: '「1011」を10進数に直す',
      question: '2進数の「1011」は、10進数でいくつですか？',
      answer: 11,
      unit: '',
      hint: '重みは左から 8・4・2・1 です。1が書いてある桁の重みを足します。',
      place: { base: 2, digits: '1011' },
      advise: toDecimalAdvice('1011', { 13: '「1101」と読みちがえていませんか？ 左から 8・4・2・1 の重みです。' }),
      explain: '8＋2＋1＝11 です。',
    },
    {
      kind: 'num',
      text: '「1101」を10進数に直す（10進数の表示なし）',
      question: '今度は10進数の表示が消えます。2進数の「1101」は、10進数でいくつですか？',
      answer: 13,
      unit: '',
      hint: '重みは左から 8・4・2・1 です。1が書いてある桁の重みを、自分で足しましょう。',
      hideValue: true,
      advise: toDecimalAdvice('1101', { 11: '「1011」と読みちがえていませんか？ 左から 8・4・2・1 の重みです。' }),
      explain: '8＋4＋1＝13 です。',
    },
    {
      kind: 'num',
      text: '8ビットの「11111111」を10進数に直す',
      question: '電球を8個（8ビット＝1バイト）にして、全部つけました。2進数の「11111111」は、10進数でいくつですか？',
      answer: 255,
      unit: '',
      hint: '「＋」で電球を8個にして、全部つけてみましょう。重みは左から 128・64・32・16・8・4・2・1 です。',
      advise: (v) => {
        if (v === 256) return '256は、8ビットで表せる「通り」の数です。0から数えるので、いちばん大きい数は256ではありません。';
        if (v === 8) return '「1が8個」ではありません。全部の重みを足します。';
        if (v === 128) return '128は、いちばん左の電球だけの重みです。全部の重みを足しましょう。';
        return '電球を8個にして全部つけ、重みを全部足してみましょう（128＋64＋…＋1）。';
      },
      explain: '128＋64＋32＋16＋8＋4＋2＋1＝255 です。8ビットで表せるのは0〜255の256通りなので、いちばん大きい数は255です。',
    },
  ],
  doneText: '🎉 シナリオ完了！ 10進数の位の重みは 1、10、100…（10倍ずつ）、2進数の桁の重みは 1、2、4、8…（2倍ずつ）。どちらも「数字 × 重み」を足すと数になります（1011 → 8＋2＋1＝11）。',
  next: { href: '/bit-signal?scenario=decimal-to-binary', label: '⑦ 10進数を2進数に直そう へ' },
};

// ---------- ⑦ 10進数を2進数に直そう ----------
const decimalToBinary: BitScenario = {
  id: 'decimal-to-binary',
  title: '⑦ 10進数を2進数に直そう',
  desc: '反対に、10進数の数を豆電球の光り方（2進数）にしてみよう。重みの中から、足して目当ての数になる電球をつけます。',
  start: 4,
  mode: 'number',
  showValue: true,
  weightsFrom: 0,
  bitsSwitch: true,
  bitsOn: true,
  steps: [
    {
      kind: 'make',
      text: '電球で6を表す',
      question: '電球をつけて、10進数の6を表しましょう。',
      target: 6,
      hint: '電球の上の重みを見て、足して6になる電球をつけます。',
      explain: '4＋2＝6 なので、重み4と2の電球をつけて「0110」です。',
    },
    {
      kind: 'make',
      text: '電球で13を表す',
      question: '電球をつけて、10進数の13を表しましょう。',
      target: 13,
      hint: '大きい重みから考えます。13に8は入る？ 残りの5に4は入る？ 残りの1は？',
      explain: '8＋4＋1＝13 なので「1101」です。',
    },
    {
      kind: 'make',
      text: '電球で10を表す（10進数の表示なし）',
      question: '今度は10進数の表示が消えます。電球をつけて、10を表しましょう。',
      target: 10,
      hint: '10に8は入ります。残りはいくつでしょう？',
      hideValue: true,
      explain: '8＋2＝10 なので「1010」です。',
    },
    {
      kind: 'num',
      text: '9を2進数で書く',
      question: '10進数の9を、電球4個の2進数で書くと？（0と1で答えよう）',
      answer: 1001,
      unit: '（2進数）',
      hint: '9に8は入ります。残りは1です。',
      hideValue: true,
      advise: toBinaryAdvice(9, '9＝8＋1 です。'),
      explain: '9＝8＋1 なので、重み8と1の桁が1で「1001」です。',
    },
    {
      kind: 'quiz',
      text: '大きい数を2進数にするとき、最初につける電球を考える',
      question: '10進数の20を2進数にします。電球5個（重み 16・8・4・2・1）のうち、最初につけるのはどの電球ですか？',
      choices: [
        { text: '重み16の電球（20に入る、いちばん大きい重み）', correct: true },
        { text: '重み1の電球', why: '小さい重みから考えると、どれをつけるか決めにくくなります。大きい重みから、入るかどうかを考えます。' },
        { text: '重み8の電球', why: '20には16が入ります。入るいちばん大きい重みから使います。' },
        { text: '重み4の電球を5個', why: '同じ重みの電球は1個しかありません。それぞれの重みは「使う（1）」か「使わない（0）」かだけです。' },
      ],
      explain: '20に16が入るので、16の電球をつけます。残りは4なので、8は入らず、4の電球をつけて残りは0。だから 20＝16＋4 で「10100」です。',
    },
    {
      kind: 'make',
      text: '電球を5個にして、20を表す（10進数の表示なし）',
      question: '電球を5個にして、10進数の20を表しましょう。',
      target: 20,
      hint: '「＋」で電球を5個にします。重み16の電球が出てきます。',
      hideValue: true,
      explain: '16＋4＝20 なので「10100」です。',
    },
  ],
  doneText: '🎉 シナリオ完了！ 10進数を2進数にするときは、入るいちばん大きい重みから順に、使う（1）か使わない（0）かを決めます（13＝8＋4＋1 → 1101）。2で割っていく方法もあります。語句スライドで確かめよう。',
  next: { href: '/quiz/words-dg-1', label: 'デジタル化の語句①数と文字の表し方 へ' },
};

export const BIT_SCENARIOS: BitScenario[] = [makeSignals, countPatterns, countBulbs, bitName, countBinary, binaryToDecimal, decimalToBinary];

export const scenarioById = (id: string | null | undefined): BitScenario | undefined => BIT_SCENARIOS.find((s) => s.id === id);

/** 今の手順の番号（全部終わっていれば -1） */
export const currentStep = (done: boolean[]): number => done.findIndex((d) => !d);

/** do の手順を判定する。クリアしたら done を書き換える */
export function judgeDo(sc: BitScenario, done: boolean[], ctx: StepContext): { cleared: number | null; advice: string | null } {
  const i = currentStep(done);
  if (i < 0) return { cleared: null, advice: null };
  const step = sc.steps[i];
  if (step.kind !== 'do') return { cleared: null, advice: null };
  if (step.check(ctx)) {
    done[i] = true;
    return { cleared: i, advice: null };
  }
  return { cleared: null, advice: step.advise ? step.advise(ctx) : null };
}

export interface AnswerResult {
  correct: boolean;
  message: string;
}

/** quiz の手順に答える */
export function answerQuiz(sc: BitScenario, done: boolean[], stepIndex: number, choice: number): AnswerResult {
  const step = sc.steps[stepIndex];
  if (!step || step.kind !== 'quiz' || currentStep(done) !== stepIndex) return { correct: false, message: '' };
  const c = step.choices[choice];
  if (!c) return { correct: false, message: '' };
  if (c.correct) {
    done[stepIndex] = true;
    return { correct: true, message: step.explain };
  }
  return { correct: false, message: c.why ?? 'もう一度考えてみましょう。' };
}

/** 書いた答えを数に直す（全角の数字も読む）。読めなければ null */
export function parseAnswer(text: string): number | null {
  const t = text.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).replace(/[\s,，、]/g, '').replace(/(通り|とおり|個|こ|ビット|パターン)$/, '');
  if (!/^\d{1,6}$/.test(t)) return null;
  return Number(t);
}

/** num の手順に答える */
export function answerNum(sc: BitScenario, done: boolean[], stepIndex: number, text: string): AnswerResult {
  const step = sc.steps[stepIndex];
  if (!step || step.kind !== 'num' || currentStep(done) !== stepIndex) return { correct: false, message: '' };
  const v = parseAnswer(text);
  if (v === null) return { correct: false, message: '数字で答えましょう（例：10）。' };
  if (v === step.answer) {
    done[stepIndex] = true;
    return { correct: true, message: step.explain };
  }
  return { correct: false, message: step.advise(v) };
}

/** 電球の数で答える問題の、いまの電球の数で足りるかどうか（画面にずっと出しておく） */
export function meter(need: number, count: number): { send: number; enough: boolean; short: number; tooMany: boolean } {
  const send = patternCount(count);
  return { send, enough: send >= need, short: Math.max(0, need - send), tooMany: count > minBulbs(need) };
}

/** bulbs の手順に、いまの電球の数で答える */
export function answerBulbs(sc: BitScenario, done: boolean[], stepIndex: number, count: number): AnswerResult {
  const step = sc.steps[stepIndex];
  if (!step || step.kind !== 'bulbs' || currentStep(done) !== stepIndex) return { correct: false, message: '' };
  const m = meter(step.need, count);
  if (!m.enough) {
    return { correct: false, message: `電球${count}個で送れる合図は${m.send}通りです。${step.need}パターンには、あと${m.short}パターン足りません。` };
  }
  if (m.tooMany) {
    return { correct: false, message: `電球${count}個なら${m.send}通り送れますが、もっと少ない電球でも足ります。${step.need}パターン送れる、いちばん少ない数にしましょう。` };
  }
  done[stepIndex] = true;
  return { correct: true, message: step.explain };
}

/** make の手順に、いまの電球の光り方で答える */
export function answerMake(sc: BitScenario, done: boolean[], stepIndex: number, key: string): AnswerResult {
  const step = sc.steps[stepIndex];
  if (!step || step.kind !== 'make' || currentStep(done) !== stepIndex) return { correct: false, message: '' };
  const v = valueOf(key);
  if (v === step.target) {
    done[stepIndex] = true;
    return { correct: true, message: step.explain };
  }
  const need = step.target.toString(2).length;
  if (key.length < need) return { correct: false, message: `${step.target}を表すには、電球が${need}個いります。「＋」で電球を増やしましょう。` };
  const now = v === 0 ? '電球が全部消えていて、0' : `いまの光り方は ${sumText(key)}＝${v}`;
  return v > step.target
    ? { correct: false, message: `${now} です。${step.target}より${v - step.target}多いので、どれかの電球を消しましょう。` }
    : { correct: false, message: `${now} です。${step.target}まで、あと${step.target - v}足りません。` };
}
