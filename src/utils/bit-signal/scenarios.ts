// 豆電球の合図シミュレータ：シナリオ（UI非依存）
// 手順は上から順番に進む。今の手順だけを判定し、一度クリアした手順は戻らない。
//   do:    電球を操作する手順。check(ctx) が true になったらクリア。まちがえたら advise(ctx) の助言
//   quiz:  選ぶ問題
//   num:   数を書いて答える問題（合図は何通り？ など）。答える間も電球は自由に操作できる
//   bulbs: 電球の数で答える問題。画面の電球を増やしたり減らしたりして「この数で答える」を押す
import { minBulbs, patternCount } from './board.ts';

export type BitEvent = 'toggle' | 'register' | 'dup' | 'count' | 'reveal' | 'bits' | 'clear';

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

export type BitStep = DoStep | QuizStep | NumStep | BulbsStep;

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
  doneText: '🎉 シナリオ完了！ 電球1個ぶんが「ビット」、0と1の並べ方が「2進数」です。n ビットで「2を n 回かけた数」の通りを表せます。続きは語句スライドで学ぼう。',
  next: { href: '/quiz/words-dg-1', label: 'デジタル化の語句①数と文字の表し方 へ' },
};

export const BIT_SCENARIOS: BitScenario[] = [makeSignals, countPatterns, countBulbs, bitName];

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
