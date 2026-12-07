// Pythonシナリオレッスン：単元と手順の定義、判定（UI非依存）。
// 方針（2026-12-07 決定）
// - 打つのはその手順の新しい1〜3行だけ。準備の行・日本語の文字列・コメントは最初からエディタに入れておく
// - 判定は変数の中身と出力で行い、書き方の細かいちがいは正解にする
// - 内容は最低限。情報Ⅰのゴールはソートまでなので、各単元はソートにつながる形にする
import type { PyValue, RunResult } from './tracer.ts';

export interface CheckContext {
  /** 実行が終わったときの変数 */
  vars: Record<string, PyValue>;
  /** 出力を行ごとに分けたもの（行末の空白は取る） */
  lines: string[];
  /** 生徒が打った行（固定の行は含まない） */
  typed: string;
}

/** true＝できた／文字列＝まだ（助言）／false＝まだ（助言なし） */
export type Verdict = true | string | false;

export interface Step {
  id: string;
  title: string;
  /** やること（1〜2文） */
  task: string;
  /** 順に開くヒント。最後のヒントは打つ行そのもの（code: true） */
  hints: { text: string; code?: boolean }[];
  /** 最初からエディタに入れておく、打つ場所より上の行 */
  before: string;
  /** 最初からエディタに入れておく、打つ場所より下の行 */
  after?: string;
  /** input() に渡す値（テスト用。ブラウザでは生徒が入力する） */
  sampleInputs?: string[];
  /** 模範解答（テストで判定が通ることを確かめる） */
  answer: string;
  /** よくあるまちがい（テストで判定が通らないことを確かめる） */
  wrong?: string[];
  check: (c: CheckContext) => Verdict;
  /** できたときのひとこと */
  done: string;
}

export interface Unit {
  id: string;
  title: string;
  icon: string;
  /** 単元のねらい */
  lead: string;
  /** ソートへのつながり */
  toSort: string;
  steps: Step[];
}

// ---- 判定の部品 ----
const num = (c: CheckContext, name: string): number | null => {
  const v = c.vars[name];
  return v && (v.type === 'int' || v.type === 'float') && typeof v.value === 'number' ? v.value : null;
};
const str = (c: CheckContext, name: string): string | null => {
  const v = c.vars[name];
  return v && v.type === 'str' && typeof v.value === 'string' ? v.value : null;
};
const has = (c: CheckContext, line: string) => c.lines.includes(line);
/** 打った行に、数字そのもの（例：3、7）が書かれているか */
const hasNumberLiteral = (typed: string) => /(^|[^\w.])\d/.test(typed.replace(/"[^"]*"|'[^']*'/g, ''));

export const UNITS: Unit[] = [
  {
    id: 'print',
    title: 'print（表示する）',
    icon: '🖨️',
    lead: 'print() で、文字や計算の結果を画面に出します。',
    toSort: 'プログラムが正しく動いたか確かめる手段になります。',
    steps: [
      {
        id: 'print-hello',
        title: '文字列を表示する',
        task: '画面に Hello と表示しよう。',
        hints: [
          { text: '文字列は " " で囲みます。print( ) のかっこの中に入れます。' },
          { text: 'print("Hello")', code: true },
        ],
        before: '# Hello と表示する',
        answer: 'print("Hello")',
        wrong: ['print(Hello)', 'print("hello")'],
        check: (c) => {
          if (has(c, 'Hello')) return true;
          if (c.lines.some((l) => l.toLowerCase() === 'hello')) return '大文字・小文字も同じにしよう（H は大文字）。';
          return false;
        },
        done: '" " で囲んだものは、そのまま表示されます。',
      },
      {
        id: 'print-calc',
        title: '計算の結果を表示する',
        task: '3 + 5 を計算して、その答えを表示しよう（答えを自分で計算して書くのはなし）。',
        hints: [
          { text: '" " をつけずに式を書くと、Pythonが計算してくれます。' },
          { text: 'print(3 + 5)', code: true },
        ],
        before: '# 3 + 5 の答えを表示する',
        answer: 'print(3 + 5)',
        wrong: ['print(8)', 'print("3 + 5")'],
        check: (c) => {
          if (!/3\s*\+\s*5/.test(c.typed)) return '3 + 5 という式を書こう。';
          if (has(c, '8')) return true;
          if (has(c, '3 + 5') || has(c, '3+5')) return '" " で囲むと、計算されずにそのまま表示されます。';
          return false;
        },
        done: '式を書くと、計算された答えが表示されます。',
      },
      {
        id: 'print-quote',
        title: '" " があるとき・ないとき',
        task: '下の行の上に、3 + 5 という式を「計算せずにそのまま」表示する行を書こう。',
        hints: [
          { text: '" " で囲むと、ただの文字になります。' },
          { text: 'print("3 + 5")', code: true },
        ],
        before: '# 計算せずにそのまま表示する',
        after: '# 計算して表示する\nprint(3 + 5)',
        answer: 'print("3 + 5")',
        wrong: ['print(3 + 5)'],
        check: (c) => {
          if (has(c, '3 + 5') || has(c, '3+5')) return true;
          if (c.lines.filter((l) => l === '8').length >= 2) return 'どちらも計算されています。" " をつけてみよう。';
          return false;
        },
        done: '" " があると文字、ないと計算。この区別は、このあとずっと使います。',
      },
    ],
  },
  {
    id: 'variables',
    title: '変数（箱に入れる）',
    icon: '📦',
    lead: '値を「箱（変数）」に入れて、あとで使います。右の箱の中身がどう変わるか見ながら進めよう。',
    toSort: '最後の「2つの箱の中身を入れ替える」は、ソートで値を並べ替えるときにそのまま使います。',
    steps: [
      {
        id: 'var-assign',
        title: '箱に入れる',
        task: '箱 x に 5 を入れよう。右に x の箱ができれば成功です。',
        hints: [
          { text: '「箱の名前 = 入れる値」と書きます。= は「同じ」ではなく「入れる」という意味です。' },
          { text: 'x = 5', code: true },
        ],
        before: '# 箱 x に 5 を入れる',
        answer: 'x = 5',
        wrong: ['x = "5"', 'X = 5'],
        check: (c) => {
          if (num(c, 'x') === 5) return true;
          if (str(c, 'x') === '5') return '" " をつけると、数値ではなく文字の「5」になります。';
          if (c.vars.X) return '大文字の X になっています。小文字の x にしよう。';
          return false;
        },
        done: '= の右の値が、左の箱に入りました。',
      },
      {
        id: 'var-overwrite',
        title: '中身を入れ替える（上書き）',
        task: 'x の中身を 10 に変えよう。新しい箱は作らず、同じ x に入れ直します。',
        hints: [
          { text: 'もう一度 x = … と書くと、前の中身は消えて新しい値になります。' },
          { text: 'x = 10', code: true },
        ],
        before: 'x = 5',
        answer: 'x = 10',
        check: (c) => (num(c, 'x') === 10 ? true : false),
        done: '1つの箱に入るのは1つの値だけ。前の 5 は消えました。',
      },
      {
        id: 'var-calc',
        title: '計算して入れる',
        task: 'x の2倍を、新しい箱 y に入れよう（20 と直接書くのはなし）。',
        hints: [
          { text: 'かけ算は * を使います。= の右に式を書くと、計算した結果が入ります。' },
          { text: 'y = x * 2', code: true },
        ],
        before: 'x = 10',
        answer: 'y = x * 2',
        wrong: ['y = 20'],
        check: (c) => {
          if (!/\bx\b/.test(c.typed)) return 'x を使った式にしよう。';
          return num(c, 'y') === 20 ? true : false;
        },
        done: '= の右が先に計算されて、その結果が y に入ります。',
      },
      {
        id: 'var-increment',
        title: '自分の中身を使って増やす',
        task: 'x の中身を 1 増やそう（11 と直接書くのはなし）。',
        hints: [
          { text: '「今の x に 1 を足したもの」を、x に入れ直します。' },
          { text: 'x = x + 1', code: true },
        ],
        before: 'x = 10',
        answer: 'x = x + 1',
        wrong: ['x = 11', 'x + 1'],
        check: (c) => {
          if (num(c, 'x') !== 11) return /^\s*x\s*\+\s*1\s*$/m.test(c.typed) ? '計算しただけでは箱の中身は変わりません。x = を書いて入れ直そう。' : false;
          return /x\s*=\s*x\s*\+|x\s*\+=/.test(c.typed) ? true : '今の x を使った式にしよう。';
        },
        done: 'この書き方は、くり返しで「回数を数える」ときに使います。',
      },
      {
        id: 'var-swap',
        title: '2つの箱の中身を入れ替える',
        task: 'a と b の中身を入れ替えて、a を 7、b を 3 にしよう。3 や 7 を直接書くのはなし。',
        hints: [
          { text: 'いきなり a = b と書くと、a の 3 が消えてしまいます。消える前に、別の箱にとっておこう。' },
          { text: '箱 t を1つ用意して、3行で入れ替えます。' },
          { text: 't = a\na = b\nb = t', code: true },
        ],
        before: 'a = 3\nb = 7',
        after: 'print(a, b)',
        answer: 't = a\na = b\nb = t',
        wrong: ['a = b\nb = a', 'a = 7\nb = 3'],
        check: (c) => {
          if (hasNumberLiteral(c.typed)) return '3 や 7 を直接書かずに、箱から箱へ移そう。';
          const a = num(c, 'a');
          const b = num(c, 'b');
          if (a === 7 && b === 3) return true;
          if (a === 7 && b === 7) return 'a = b をした時点で、a の 3 が消えています。右の箱を1行ずつ見て、どこで消えたか確かめよう。';
          return false;
        },
        done: 'これが「交換」です。ソートでは、この3行を何度もくり返して並べ替えます。',
      },
    ],
  },
  {
    id: 'input',
    title: 'input（入力を受け取る）',
    icon: '⌨️',
    lead: 'input() で、キーボードから入力された値を受け取ります。',
    toSort: '並べ替えるデータを、自分で入力できるようになります。',
    steps: [
      {
        id: 'input-name',
        title: '入力を受け取る',
        task: '入力された名前を、箱 name に入れよう。実行すると入力欄が出るので、名前を入れてみよう。',
        hints: [
          { text: 'input() と書くと、入力された文字が手に入ります。それを = で箱に入れます。' },
          { text: 'name = input()', code: true },
        ],
        before: 'print("名前を入力してください")',
        sampleInputs: ['たろう'],
        answer: 'name = input()',
        wrong: ['input()'],
        check: (c) => {
          if (str(c, 'name') !== null && /input\s*\(/.test(c.typed)) return true;
          if (/input\s*\(/.test(c.typed)) return '入力した値を箱 name に入れよう（name = を前に書く）。';
          return false;
        },
        done: '入力した文字が name の箱に入りました。',
      },
      {
        id: 'input-echo',
        title: '受け取った値を使う',
        task: '箱 name の中身を表示しよう。',
        hints: [
          { text: '変数を表示するときは " " をつけません。' },
          { text: 'print(name)', code: true },
        ],
        before: 'print("名前を入力してください")\nname = input()',
        after: 'print("さん、こんにちは")',
        sampleInputs: ['たろう'],
        answer: 'print(name)',
        wrong: ['print("name")'],
        check: (c) => {
          const name = str(c, 'name');
          if (name !== null && has(c, name) && /print\s*\(\s*name\s*\)/.test(c.typed)) return true;
          if (has(c, 'name')) return '" " をつけると、name という文字がそのまま出ます。';
          return false;
        },
        done: '" " なしで変数名を書くと、箱の中身が使われます。',
      },
      {
        id: 'input-int',
        title: '数値に変換する',
        task: '入力された年齢を「数値」として、箱 age に入れよう。右の箱の種類が「数値」になれば成功です。',
        hints: [
          { text: 'input() で受け取った値は、数字でも「文字列」です。int( ) で囲むと数値になります。' },
          { text: 'age = int(input())', code: true },
        ],
        before: 'print("年齢を入力してください")',
        sampleInputs: ['16'],
        answer: 'age = int(input())',
        wrong: ['age = input()'],
        check: (c) => {
          if (num(c, 'age') !== null) return true;
          if (str(c, 'age') !== null) return 'age の箱の種類が「文字列」のままです。int( ) で囲もう。';
          return false;
        },
        done: 'int() で数値にすると、計算や大小の比べっこができるようになります。',
      },
      {
        id: 'input-calc',
        title: '受け取った数値で計算する',
        task: '来年の年齢（age に 1 を足した数）を表示しよう。',
        hints: [
          { text: 'print( ) の中に式を書きます。' },
          { text: 'print(age + 1)', code: true },
        ],
        before: 'print("年齢を入力してください")\nage = int(input())\nprint("来年の年齢は")',
        sampleInputs: ['16'],
        answer: 'print(age + 1)',
        wrong: ['print("age + 1")', 'print(17)'],
        check: (c) => {
          const age = num(c, 'age');
          if (age === null) return false;
          if (!/\bage\b/.test(c.typed)) return 'age を使った式にしよう。';
          return has(c, String(age + 1)) ? true : false;
        },
        done: '入力 → 計算 → 表示。プログラムの基本の流れができました。',
      },
    ],
  },
];

export const UNIT_BY_ID: Record<string, Unit> = Object.fromEntries(UNITS.map((u) => [u.id, u]));

/** 生徒の出力を判定用に行に分ける */
export function outputLines(output: string): string[] {
  const lines = output.replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** 実行結果をその手順で判定する。エラーがあるときは判定しない */
export function judge(step: Step, result: RunResult, typed: string): { ok: boolean; advice: string | null } {
  if (!result.ok) return { ok: false, advice: null };
  if (!typed.trim()) return { ok: false, advice: 'まだ何も打っていません。' };
  const v = step.check({ vars: result.vars, lines: outputLines(result.output), typed });
  return v === true ? { ok: true, advice: null } : { ok: false, advice: typeof v === 'string' ? v : 'まだできていません。やることをもう一度読んで、ヒントも見てみよう。' };
}

/** エディタに最初に入れる文書と、打つ場所の行番号（0から） */
export function initialDoc(step: Step, typed = ''): { doc: string; typedLine: number; typedLines: number } {
  const before = step.before ? step.before.split('\n') : [];
  const mid = typed.split('\n');
  const after = step.after ? step.after.split('\n') : [];
  return { doc: [...before, ...mid, ...after].join('\n'), typedLine: before.length, typedLines: mid.length };
}

/** 打った行のぶんだけ打つ文字数（最後のヒントの長さ）。入力量の確認用 */
export function typingLength(step: Step): number {
  return step.answer.replace(/\s/g, '').length;
}
