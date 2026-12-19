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
  /** 打つ行に最初から入れておく文字（字下げの空白など） */
  start?: string;
  /** input() に渡す値（テスト用。ブラウザでは生徒が入力する） */
  sampleInputs?: string[];
  /** 模範解答（テストで判定が通ることを確かめる） */
  answer: string;
  /** よくあるまちがい（テストで判定が通らないことを確かめる） */
  wrong?: string[];
  check: (c: CheckContext) => Verdict;
  /**
   * 準備の行を別のデータに変えて、打った行をもう一度動かす（答えの決め打ちを見分ける）。
   * check が通ったあとに、before をこれに差し替えて実行し、recheck.check が true になれば正解。
   */
  recheck?: Recheck;
  /** できたときのひとこと */
  done: string;
}

export interface Recheck {
  /** 差し替える準備の行（行の数は step.before と同じにする） */
  before: string;
  inputs?: string[];
  /** 差し替えたデータで正しく動いたか */
  check: (c: CheckContext) => boolean;
  /** 動かなかったときの助言 */
  advice: string;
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
/** 答えを数字で決め打ちしているか（「変数 = 数値」の行、print(数値)）。range(3) や i + 1 は引っかけない */
const hardcodes = (typed: string) =>
  /^\s*\w+(\s*\[[^\]]*\])?\s*=\s*-?\d+(\.\d+)?\s*$/m.test(typed) || /\bprint\(\s*-?\d+(\.\d+)?\s*\)/.test(typed);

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
        recheck: {
          before: 'a = 4\nb = 9',
          check: (c) => num(c, 'a') === 9 && num(c, 'b') === 4,
          advice: 'a と b の中身を別の数に変えて試したら、入れ替わりませんでした。数を決め打ちせずに、箱から箱へ移そう。',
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
  {
    id: 'if',
    title: 'if（比べて分ける）',
    icon: '🔀',
    lead: 'if で、条件に合うときだけ実行する行を決めます。',
    toSort: 'ソートは「2つを比べて、順番が逆なら入れ替える」のくり返しです。最後の手順でその1回ぶんを作ります。',
    steps: [
      {
        id: 'if-indent-tab',
        title: '字下げ（Tab キー）',
        task: 'if の行の次の行は、行の頭を右にずらして書きます（字下げ）。Tab キーを1回押して字下げしてから、print(a) と打とう。',
        hints: [
          { text: 'Tab キーは、キーボードの左はし（Q の左）にあります。1回押すと、空白4つぶん右にずれます。エディタの細い縦線が、字下げ1段の目じるしです。' },
          { text: '    print(a)', code: true },
        ],
        before: 'a = 8\n# a が 5 より大きいときだけ、a を表示する\nif a > 5:',
        answer: '    print(a)',
        wrong: ['print(a)', '  print(a)'],
        check: (c) => {
          if (!/^ +\S/.test(c.typed)) return '字下げされていません。行の頭で Tab キーを1回押そう。';
          if (!/^ {4}\S/.test(c.typed)) return '動きますが、字下げは空白4つ（Tab 1回）にそろえよう。幅がそろっていないと、行が増えたときにエラーになります。';
          return has(c, '8') ? true : false;
        },
        done: '字下げした行が「if の中身」です。条件に合ったときだけ実行されます。',
      },
      {
        id: 'if-basic',
        title: ': のあとで Enter（自動で字下げ）',
        task: 'a が b より大きいときだけ、a を表示しよう。if の行の最後の :（コロン）を打って Enter を押すと、次の行が自動で字下げされるのを確かめよう。',
        hints: [
          { text: 'if 条件: と書いて Enter を押すと、カーソルが自動で右（字下げした位置）に動きます。そのまま print(a) と打てば OK。: を忘れると自動で字下げされません。' },
          { text: 'if a > b:\n    print(a)', code: true },
        ],
        before: 'a = 8\nb = 5\n# a が b より大きいときだけ、a を表示する',
        answer: 'if a > b:\n    print(a)',
        wrong: ['print(a)', 'if a < b:\n    print(a)', 'if a > b\n    print(a)', 'if a > b:\nprint(a)'],
        check: (c) => {
          if (!/\bif\b/.test(c.typed)) return 'if を使って書こう。';
          return has(c, '8') ? true : '条件が逆かもしれません。a が b より「大きい」は a > b です。';
        },
        done: ': のあとで Enter を押すと、エディタが字下げしてくれます。Tab キーを押す必要はありません。',
      },
      {
        id: 'if-indent-out',
        title: '字下げを戻す（if の外に書く）',
        task: 'if の外（字下げなし）に print("end") を書こう。カーソルは今、字下げされた位置にあります。Backspace を1回押して行の頭まで戻してから打とう。',
        hints: [
          { text: '字下げした行は if の中、字下げしていない行は if の外です。a は 3 なので、if の中は実行されません。if の外に書いた行は、いつも実行されます。' },
          { text: 'Backspace を1回押すと、字下げが1段（空白4つ）戻ります。' },
          { text: 'print("end")', code: true },
        ],
        before: 'a = 3\nif a > 5:\n    print("big")',
        start: '    ',
        answer: 'print("end")',
        wrong: ['    print("end")', '  print("end")'],
        check: (c) => {
          if (has(c, 'end') && !/^\s/.test(c.typed)) return true;
          if (/^ {4}\S/.test(c.typed)) return 'print("end") が字下げされたままなので、if の中に入っています。a は 3 で条件に合わないので、実行されませんでした。Backspace で字下げを戻そう。';
          return false;
        },
        done: '同じ print でも、字下げがあるかないかで「if の中か外か」が変わります。',
      },
      {
        id: 'if-else',
        title: 'そうでないときの処理',
        task: '条件に合わなかったときは b を表示するように、else を書き足そう。',
        hints: [
          { text: 'else: は if と同じ位置（字下げなし）に書きます。その下の行を字下げします。' },
          { text: 'else:\n    print(b)', code: true },
        ],
        before: 'a = 3\nb = 7\n# 大きいほうを表示する\nif a > b:\n    print(a)',
        answer: 'else:\n    print(b)',
        wrong: ['print(b)', 'else:\n    print(a)'],
        check: (c) => {
          if (!/^else\s*:/m.test(c.typed)) return 'else: を、if と同じ位置に書こう。';
          return has(c, '7') ? true : false;
        },
        done: 'if と else で、どちらか片方だけが実行されます。',
      },
      {
        id: 'if-max',
        title: '大きいほうを箱に残す',
        task: 'big には今 a が入っています。b のほうが大きければ、big を b に入れ替えよう（7 と直接書くのはなし）。',
        hints: [
          { text: '「b が big より大きいなら、big に b を入れる」と書きます。' },
          { text: 'if b > big:\n    big = b', code: true },
        ],
        before: 'a = 3\nb = 7\nbig = a',
        answer: 'if b > big:\n    big = b',
        wrong: ['big = b', 'big = 7'],
        check: (c) => {
          if (!/\bif\b/.test(c.typed)) return 'このままだと、b が小さいときも big が b になってしまいます。if で比べてから入れよう。';
          return num(c, 'big') === 7 ? true : false;
        },
        recheck: {
          before: 'a = 2\nb = 9\nbig = a',
          check: (c) => num(c, 'big') === 9,
          advice: 'a と b の中身を別の数に変えて試したら、big が b になりませんでした。7 と決め打ちせずに、big に b を入れよう。',
        },
        done: '「いちばん大きい値を箱に残していく」考え方は、for の単元で最大値を探すときに使います。',
      },
      {
        id: 'if-swap',
        title: '順番が逆なら入れ替える',
        task: 'a のほうが大きければ入れ替えて、a ≦ b（小さい順）にしよう。3 や 7 を直接書くのはなし。',
        hints: [
          { text: '入れ替えは、変数の単元の3行のほかに、a, b = b, a と1行でも書けます。' },
          { text: 'if a > b:\n    a, b = b, a', code: true },
        ],
        before: 'a = 7\nb = 3\n# a のほうが大きければ入れ替える',
        after: 'print(a, b)',
        answer: 'if a > b:\n    a, b = b, a',
        wrong: ['a, b = b, a', 'if a > b:\n    a = b\n    b = a'],
        check: (c) => {
          if (hasNumberLiteral(c.typed)) return '3 や 7 を直接書かずに、箱の中身を入れ替えよう。';
          if (!/\bif\b/.test(c.typed)) return '最初から小さい順だったときは、入れ替えてはいけません。if で比べてから入れ替えよう。';
          const a = num(c, 'a');
          const b = num(c, 'b');
          if (a === 3 && b === 7) return true;
          if (a === b) return '入れ替えの途中で値が消えています。右の箱を1行ずつ見てみよう。';
          return false;
        },
        recheck: {
          before: 'a = 9\nb = 4\n# a のほうが大きければ入れ替える',
          check: (c) => num(c, 'a') === 4 && num(c, 'b') === 9,
          advice: 'a と b の中身を別の数に変えて試したら、小さい順になりませんでした。数を決め打ちせずに、箱の中身を入れ替えよう。',
        },
        done: '「比べて、逆なら入れ替える」。これがソートのいちばん小さな部品です。',
      },
    ],
  },
  {
    id: 'list',
    title: 'リスト（並んだ箱）',
    icon: '📋',
    lead: 'リストは、番号のついた箱が並んだものです。番号は 0 から始まります。',
    toSort: 'ソートで並べ替えるのは、このリストの中身です。最後の手順の「リストの中の入れ替え」が、そのまま交換の形になります。',
    steps: [
      {
        id: 'list-make',
        title: 'リストを作る',
        task: '5、2、8 の順に並んだリスト nums を作ろう。',
        hints: [
          { text: '[ ] の中に、値をカンマ（,）で区切って並べます。' },
          { text: 'nums = [5, 2, 8]', code: true },
        ],
        before: '# 5, 2, 8 が並んだリストを作る',
        answer: 'nums = [5, 2, 8]',
        wrong: ['nums = [5 2 8]', 'nums = [2, 5, 8]'],
        check: (c) => {
          const v = c.vars.nums;
          if (!v?.items) return false;
          const xs = v.items.map((it) => it.value);
          if (JSON.stringify(xs) === '[5,2,8]') return true;
          return '並べる順番も、やることと同じにしよう。';
        },
        done: '右の箱の下の小さな数字が、それぞれの番号（インデックス）です。',
      },
      {
        id: 'list-get',
        title: '番号で取り出す',
        task: 'nums の先頭（いちばん左）の値を表示しよう。',
        hints: [
          { text: 'リスト名[番号] で取り出せます。先頭の番号は 1 ではなく 0 です。' },
          { text: 'print(nums[0])', code: true },
        ],
        before: 'nums = [5, 2, 8]',
        answer: 'print(nums[0])',
        wrong: ['print(nums[1])', 'print(5)'],
        check: (c) => {
          if (!/nums\s*\[/.test(c.typed)) return 'nums[番号] の形で取り出そう。';
          if (has(c, '5')) return true;
          if (has(c, '2')) return 'それは2番目の値です。番号は 0 から数えます。';
          return false;
        },
        done: '番号が 0 から始まるのは、プログラミングではよくあることです。',
      },
      {
        id: 'list-set',
        title: '中身を書き換える',
        task: 'nums の 1番（真ん中）の値を 9 に書き換えよう。',
        hints: [
          { text: 'リスト名[番号] = 値 で、その番号の箱だけ入れ直せます。' },
          { text: 'nums[1] = 9', code: true },
        ],
        before: 'nums = [5, 2, 8]',
        answer: 'nums[1] = 9',
        wrong: ['nums[2] = 9', 'nums = [5, 9, 8]'],
        check: (c) => {
          const xs = c.vars.nums?.items?.map((it) => it.value);
          if (!/nums\s*\[\s*\d+\s*\]\s*=/.test(c.typed)) return 'リスト全体を作り直さずに、nums[番号] = 値 で1か所だけ書き換えよう。';
          if (JSON.stringify(xs) === '[5,9,8]') return true;
          if (JSON.stringify(xs) === '[5,2,9]') return '書き換わったのは右はしです。番号は 0 から数えます。';
          return false;
        },
        done: '1つの箱だけが入れ替わりました。',
      },
      {
        id: 'list-swap',
        title: 'リストの中で入れ替える',
        task: 'nums の 0番と1番の値を入れ替えて、[2, 5, 8] にしよう。2 や 5 を直接書くのはなし。',
        hints: [
          { text: '変数の入れ替えと同じです。a や b のかわりに nums[0] と nums[1] を使います。' },
          { text: 't = nums[0]\nnums[0] = nums[1]\nnums[1] = t', code: true },
        ],
        before: 'nums = [5, 2, 8]\n# 0番と1番を入れ替える',
        answer: 't = nums[0]\nnums[0] = nums[1]\nnums[1] = t',
        wrong: ['nums[0] = nums[1]\nnums[1] = nums[0]', 'nums = [2, 5, 8]'],
        check: (c) => {
          if (/=\s*\[|=\s*\d/.test(c.typed)) return '値を直接書かずに、nums[0] と nums[1] の中身を移そう。';
          const xs = JSON.stringify(c.vars.nums?.items?.map((it) => it.value));
          if (xs === '[2,5,8]') return true;
          if (xs === '[2,2,8]') return 'nums[0] を上書きした時点で 5 が消えています。別の箱 t にとっておこう。';
          return false;
        },
        done: 'これがソートの「交換」です。次の for の単元で、これをくり返します。',
      },
    ],
  },
  {
    id: 'for',
    title: 'for（決まった回数くり返す）',
    icon: '🔁',
    lead: 'for で、決まった回数や、リストの要素の数だけくり返します。「1行ずつ」で、くり返しのたびに箱が変わるのを見てみよう。',
    toSort: '最後の手順で、となり同士を比べて入れ替えるのをくり返し、いちばん大きい値をいちばん右に運びます。これをくり返すとソート（バブルソート）になります。',
    steps: [
      {
        id: 'for-range',
        title: '決まった回数くり返す',
        task: '0 から 4 までの数を、1行に1つずつ表示しよう。',
        hints: [
          { text: 'for i in range(5): と書くと、i が 0, 1, 2, 3, 4 と変わりながら、字下げした行を5回くり返します。' },
          { text: 'for i in range(5):\n    print(i)', code: true },
        ],
        before: '# 0 から 4 まで表示する',
        answer: 'for i in range(5):\n    print(i)',
        wrong: ['for i in range(4):\n    print(i)', 'for i in range(1, 6):\n    print(i)'],
        check: (c) => {
          if (!/\bfor\b/.test(c.typed)) return 'for を使ってくり返そう。';
          if (c.lines.join(',') === '0,1,2,3,4') return true;
          if (c.lines.join(',') === '0,1,2,3') return 'range(4) だと 3 で終わります。range( ) の数は「くり返す回数」です。';
          if (c.lines.join(',') === '1,2,3,4,5') return '0 から始めよう。';
          return false;
        },
        done: 'range(5) は 0〜4 の5回。最後の数（5）は入りません。',
      },
      {
        id: 'for-sum',
        title: '合計する',
        task: '1 から 5 までの合計を total に入れよう（15 と直接書くのはなし）。',
        hints: [
          { text: 'range(1, 6) で、i が 1 から 5 まで変わります。くり返すたびに total に i を足します。' },
          { text: 'for i in range(1, 6):\n    total = total + i', code: true },
        ],
        before: 'total = 0',
        after: 'print(total)',
        answer: 'for i in range(1, 6):\n    total = total + i',
        wrong: ['total = 15', 'for i in range(1, 6):\n    total = i', 'for i in range(5):\n    total = total + i'],
        check: (c) => {
          if (!/\bfor\b/.test(c.typed)) return 'for を使ってくり返そう。';
          const t = num(c, 'total');
          if (t === 15) return true;
          if (t === 5) return 'total に i を入れているだけで、足していません。total = total + i にしよう。';
          if (t === 10) return '0 から 4 までを足しています。range(1, 6) にしよう。';
          return false;
        },
        recheck: {
          before: 'total = 100',
          check: (c) => num(c, 'total') === 115,
          advice: 'total の最初の値を 100 に変えて試したら、115 になりませんでした。15 と決め打ちせずに、くり返しで total に i を足していこう。',
        },
        done: '「total = total + i」は、変数の単元の「自分の中身を使って増やす」と同じ形です。',
      },
      {
        id: 'for-list',
        title: 'リストの要素を順に見る',
        task: 'scores の点数を、先頭から1つずつ表示しよう。',
        hints: [
          { text: 'for s in scores: と書くと、s に先頭から順に要素が入ります。' },
          { text: 'for s in scores:\n    print(s)', code: true },
        ],
        before: 'scores = [70, 85, 60]',
        answer: 'for s in scores:\n    print(s)',
        wrong: ['print(scores)'],
        check: (c) => {
          if (!/\bfor\b/.test(c.typed)) return 'for を使って、1つずつ取り出そう。';
          return c.lines.join(',') === '70,85,60' ? true : false;
        },
        done: 'range を使わずに、リストの中身を直接1つずつ取り出せます。',
      },
      {
        id: 'for-max',
        title: 'いちばん大きい値を探す',
        task: 'scores の中でいちばん大きい点数を big に入れよう（85 と直接書くのはなし）。',
        hints: [
          { text: 'if の単元の「大きいほうを箱に残す」を、リストの要素1つずつに対してくり返します。' },
          { text: 'for s in scores:\n    if s > big:\n        big = s', code: true },
        ],
        before: 'scores = [70, 85, 60]\nbig = 0',
        after: 'print(big)',
        answer: 'for s in scores:\n    if s > big:\n        big = s',
        wrong: ['for s in scores:\n    big = s', 'big = 85'],
        check: (c) => {
          if (hardcodes(c.typed)) return '点数を直接書かずに、リストから探そう。';
          if (!/\bfor\b/.test(c.typed)) return 'for で1つずつ見ていこう。';
          const b = num(c, 'big');
          if (b === 85) return true;
          if (b === 60) return '最後の要素が残っています。if で「今の big より大きいときだけ」入れよう。';
          return false;
        },
        recheck: {
          before: 'scores = [95, 40, 30]\nbig = 0',
          check: (c) => num(c, 'big') === 95,
          advice: 'scores の中身を [95, 40, 30] に変えて試したら、big が 95 になりませんでした。scores[1] のように場所を決め打ちせず、for で1つずつ比べよう。',
        },
        done: '最大値を探す考え方は、ソート（選択ソート）にもそのまま使えます。',
      },
      {
        id: 'for-bubble',
        title: 'となり同士を比べて入れ替える',
        task: 'となり同士を比べて、左のほうが大きければ入れ替えよう。くり返しが終わると、いちばん大きい 8 が右はしに来れば成功です。',
        hints: [
          { text: 'i が 0, 1 と変わるので、nums[i] と nums[i + 1] がとなり同士です。if の単元の「順番が逆なら入れ替える」と同じ形で書きます。' },
          { text: 'くり返しの中なので、行の頭に空白4つ（if の中はさらに4つ）が必要です。' },
          { text: '    if nums[i] > nums[i + 1]:\n        nums[i], nums[i + 1] = nums[i + 1], nums[i]', code: true },
        ],
        before: 'nums = [8, 5, 2]\nfor i in range(2):',
        start: '    ',
        after: 'print(nums)',
        answer: '    if nums[i] > nums[i + 1]:\n        nums[i], nums[i + 1] = nums[i + 1], nums[i]',
        wrong: ['    nums[i], nums[i + 1] = nums[i + 1], nums[i]', '    if nums[i] > nums[i + 1]:\n        nums[i] = nums[i + 1]\n        nums[i + 1] = nums[i]'],
        check: (c) => {
          if (!/\bif\b/.test(c.typed)) return '比べずに入れ替えています。if で「左のほうが大きいとき」だけ入れ替えよう。';
          const xs = JSON.stringify(c.vars.nums?.items?.map((it) => it.value));
          if (xs === '[5,2,8]') return true;
          if (xs && new Set(JSON.parse(xs)).size < 3) return '入れ替えの途中で値が消えています。a, b = b, a の形で入れ替えよう。';
          return false;
        },
        done: '8 が右はしまで運ばれました！ これをあと何回かくり返すと全部が小さい順になります。これがバブルソートです。',
      },
    ],
  },
  {
    id: 'while',
    title: 'while（条件の間くり返す）',
    icon: '🔄',
    lead: 'while は、条件が成り立っている間ずっとくり返します。何回くり返すか、最初に決まっていないときに使います。',
    toSort: '「もう入れ替えが起きなくなるまでくり返す」とき（ソートが終わったかの判定）に使えます。',
    steps: [
      {
        id: 'while-count',
        title: '数えながらくり返す',
        task: 'n が 3 になるまで、n を 1 ずつ増やそう。',
        hints: [
          { text: 'while 条件: の下の字下げした行を、条件が成り立つ間くり返します。n を増やすのを忘れると、終わらなくなります。' },
          { text: 'while n < 3:\n    n = n + 1', code: true },
        ],
        before: 'n = 0',
        after: 'print(n)',
        answer: 'while n < 3:\n    n = n + 1',
        wrong: ['n = 3', 'while n < 3:\n    n = n + 2'],
        check: (c) => {
          if (!/\bwhile\b/.test(c.typed)) return 'while を使ってくり返そう。';
          const n = num(c, 'n');
          if (n === 3) return true;
          if (n === 4) return '3 をこえてしまいました。1 ずつ増やそう。';
          return false;
        },
        done: '「1行ずつ」で見ると、条件を確かめる → 増やす、をくり返しているのがわかります。',
      },
      {
        id: 'while-print',
        title: '表示しながらくり返す',
        task: '1 から 5 までの数を、1行に1つずつ表示しよう。',
        hints: [
          { text: 'くり返す中身は2行（表示する・1 増やす）です。どちらも字下げします。' },
          { text: 'while n <= 5:\n    print(n)\n    n = n + 1', code: true },
        ],
        before: 'n = 1',
        answer: 'while n <= 5:\n    print(n)\n    n = n + 1',
        wrong: ['while n < 5:\n    print(n)\n    n = n + 1', 'while n <= 5:\n    n = n + 1\n    print(n)'],
        check: (c) => {
          if (!/\bwhile\b/.test(c.typed)) return 'while を使ってくり返そう。';
          const s = c.lines.join(',');
          if (s === '1,2,3,4,5') return true;
          if (s === '1,2,3,4') return '5 が表示されていません。< と <= のちがいを考えよう。';
          if (s === '2,3,4,5,6') return '増やしてから表示しているので、1 つずれています。行の順番を入れ替えよう。';
          return false;
        },
        done: '行の順番や < と <= のちがいで、結果が1つずれます。よくあるまちがいです。',
      },
      {
        id: 'while-double',
        title: '回数がわからないくり返し',
        task: 'x を2倍にしていき、100 をこえたら止めよう。何回くり返すかは書かずに、条件だけで止めます。',
        hints: [
          { text: '「x が 100 以下の間、2倍にする」と書きます。' },
          { text: 'while x <= 100:\n    x = x * 2', code: true },
        ],
        before: 'x = 1',
        after: 'print(x)',
        answer: 'while x <= 100:\n    x = x * 2',
        wrong: ['x = 128', 'for i in range(7):\n    x = x * 2'],
        check: (c) => {
          if (!/\bwhile\b/.test(c.typed)) return '何回くり返すかを書かずに、while の条件で止めよう。';
          return num(c, 'x') === 128 ? true : false;
        },
        done: '7回くり返して 128 になりました。回数がわからなくても、条件で止められます。',
      },
    ],
  },
  {
    id: 'function',
    title: '関数（命令を自分で作る）',
    icon: '🧩',
    lead: 'def で、何行かの処理にまとめて名前をつけます。print( ) や input( ) と同じように、自分で作った命令を呼び出せます。',
    toSort: 'ソートの処理を関数にまとめておくと、どんなリストでも1行で並べ替えられるようになります。',
    steps: [
      {
        id: 'func-def',
        title: '関数を作って呼び出す',
        task: 'Hi と表示する関数 hello を作ろう。下の灰色の行で2回呼び出しています。',
        hints: [
          { text: 'def 名前(): と書き、次の行から字下げして中身を書きます。' },
          { text: 'def hello():\n    print("Hi")', code: true },
        ],
        before: '# Hi と表示する関数 hello を作る',
        after: 'hello()\nhello()',
        answer: 'def hello():\n    print("Hi")',
        wrong: ['print("Hi")\nprint("Hi")'],
        check: (c) => {
          if (!/\bdef\s+hello\s*\(/.test(c.typed)) return 'def hello(): で関数を作ろう。';
          return c.lines.join(',') === 'Hi,Hi' ? true : false;
        },
        done: '作った関数は、呼び出した回数だけ実行されます。',
      },
      {
        id: 'func-arg',
        title: '値を渡す（引数）',
        task: '渡された数 n の2倍を表示する関数 double を作ろう。',
        hints: [
          { text: '( ) の中に書いた n に、呼び出したときの値（3 や 10）が入ります。' },
          { text: 'def double(n):\n    print(n * 2)', code: true },
        ],
        before: '# 渡された数の2倍を表示する',
        after: 'double(3)\ndouble(10)',
        answer: 'def double(n):\n    print(n * 2)',
        wrong: ['def double(n):\n    print(6)', 'def double(n):\n    print(n + 2)'],
        check: (c) => {
          if (!/\bdef\s+double\s*\(\s*\w+\s*\)/.test(c.typed)) return 'def double(n): で関数を作ろう。';
          return c.lines.join(',') === '6,20' ? true : false;
        },
        done: '同じ関数でも、渡す値によって結果が変わります。',
      },
      {
        id: 'func-return',
        title: '答えを返す（return）',
        task: '2つの数のうち大きいほうを返す関数 bigger の中身を書こう。',
        hints: [
          { text: 'return 値 で、関数を呼び出したところに値を返します。return したら、関数はそこで終わります。' },
          { text: 'if の単元と同じように a と b を比べます。行の頭の空白（字下げ）に気をつけよう。' },
          { text: '    if a > b:\n        return a\n    return b', code: true },
        ],
        before: 'def bigger(a, b):',
        start: '    ',
        after: 'print(bigger(3, 7))\nprint(bigger(9, 4))',
        answer: '    if a > b:\n        return a\n    return b',
        wrong: ['    return a', '    if a > b:\n        print(a)\n    print(b)'],
        check: (c) => {
          if (!/\breturn\b/.test(c.typed)) return 'print ではなく return で返そう。';
          const s = c.lines.join(',');
          if (s === '7,9') return true;
          if (s.includes('None')) return 'return していない場合があります（None は「何も返さなかった」という意味）。';
          return false;
        },
        done: 'return で返した値は、print したり、変数に入れたりして使えます。',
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

/**
 * 実行結果をその手順で判定する。エラーがあるときは判定しない。
 * step.recheck がある手順は、rerun（打った行をデータを変えて動かす関数）を渡す。
 * check が通ったときだけ、recheckDoc() のコードで rerun を呼んで確かめる。
 */
export function judge(
  step: Step,
  result: RunResult,
  typed: string,
  rerun?: (code: string, inputs: string[]) => RunResult,
): { ok: boolean; advice: string | null } {
  if (!result.ok) return { ok: false, advice: null };
  if (!typed.trim()) return { ok: false, advice: 'まだ何も打っていません。' };
  const v = step.check({ vars: result.vars, lines: outputLines(result.output), typed });
  if (v !== true) return { ok: false, advice: typeof v === 'string' ? v : 'まだできていません。やることをもう一度読んで、ヒントも見てみよう。' };
  if (!step.recheck) return { ok: true, advice: null };
  if (!rerun) return { ok: false, advice: '判定の準備ができていません。ページを読み込み直してください。' };
  let again: RunResult;
  try {
    again = rerun(recheckDoc(step, typed)!, step.recheck.inputs ?? step.sampleInputs ?? []);
  } catch {
    return { ok: false, advice: step.recheck.advice };
  }
  const ok = again.ok && step.recheck.check({ vars: again.vars, lines: outputLines(again.output), typed });
  return ok ? { ok: true, advice: null } : { ok: false, advice: step.recheck.advice };
}

/** データを変えて確かめるときのコード（recheck のない手順は null） */
export function recheckDoc(step: Step, typed: string): string | null {
  if (!step.recheck) return null;
  return initialDoc({ ...step, before: step.recheck.before }, typed).doc;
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
