// 問題演習「豆電球の合図①〜⑦」の課題一覧。1つの課題が1つの提出ページ（/quiz/<id>）。
// 豆電球の合図シミュレータ（/bit-signal）のシナリオを最後まで進めて提出する。ビット・2進数の入口。
// 画面は file-quiz.ts、判定は utils/bit-signal/record.ts。
import type { FileQuizTask } from './file-quiz.ts';
import { scenarioLinkOf } from './unit-map.ts';

export interface BitSignalTask extends FileQuizTask {
  /** シミュレータのシナリオID */
  scenario: string;
}

const open = (id: string, label: string) =>
  `<a href="${scenarioLinkOf(id)}" target="_blank" rel="noopener" style="color: #3b82f6; text-decoration: underline;">${label}</a>`;

const HOW_TO_SUBMIT = `**提出のしかた**
- シナリオを完了したら、下の「**この端末の記録で判定**」を押します
- ほかの端末で取り組んだときは、シミュレータの「💾 保存」で出したJSONファイルを、下の枠に入れて判定します`;

export const BIT_SIGNAL_TASKS: BitSignalTask[] = [
  {
    id: 'bit-signal-1', scenario: 'make-signals',
    title: '豆電球の合図①豆電球で合図を作ろう', shortTitle: '豆電球①',
    description: '豆電球をつけたり消したりして合図を作り、電球を1個増やすと合図の数が2倍になることを確かめる',
    icon: '💡', estimatedTime: 10, difficulty: 'easy', points: 10,
    questionTitle: '豆電球で合図を作ろう',
    body: `**課題内容**

豆電球の合図シミュレータの${open('bit-signal-1', 'シナリオ「① 豆電球で合図を作ろう」')}を開き、最後の手順まで進めてください。

- 電球1個・2個・3個で、作れる合図を全部見つける
- 電球が増えると、合図の数がどう変わるかを考える

${HOW_TO_SUBMIT}`,
    explanation: `**電球1個は2通り**
豆電球は「ついている」「消えている」の2つの状態だけです。だから電球1個で送れる合図は2通りです。

**電球が1個増えると2倍**
電球を1個足すと、前の合図の全部に「新しい電球が消えている」「ついている」の2通りがつきます。だから 2 → 4 → 8 と2倍ずつ増えます。`,
  },
  {
    id: 'bit-signal-2', scenario: 'count-patterns',
    title: '豆電球の合図②電球の数から、合図の数を考えよう', shortTitle: '豆電球②',
    description: '「4個の豆電球で、合図は何パターン？」のように、電球の数から送れる合図の数を答える',
    icon: '💡', estimatedTime: 10, difficulty: 'easy', points: 10,
    questionTitle: '電球の数から、合図の数を考えよう',
    body: `**課題内容**

豆電球の合図シミュレータの${open('bit-signal-2', 'シナリオ「② 電球の数から、合図の数を考えよう」')}を開き、最後の手順まで進めてください。

- 電球4個・5個・8個のときの、合図の数を答える
- 電球4個の光り方を全部見て、答えを確かめる

${HOW_TO_SUBMIT}`,
    explanation: `**合図の数は「2を電球の数だけかけた数」**
電球4個なら 2×2×2×2＝16通り、5個なら32通り、8個なら256通りです。

**よくあるまちがい**
「電球の数×2」ではありません。電球が1個増えるたびに、合図の数が2倍になります。`,
  },
  {
    id: 'bit-signal-3', scenario: 'count-bulbs',
    title: '豆電球の合図③合図の数から、電球の数を考えよう', shortTitle: '豆電球③',
    description: '「8パターン送るには、豆電球はいくつ？」「17パターンなら？」のように、合図の数から必要な電球の数を答える',
    icon: '💡', estimatedTime: 10, difficulty: 'easy', points: 10,
    questionTitle: '合図の数から、電球の数を考えよう',
    body: `**課題内容**

豆電球の合図シミュレータの${open('bit-signal-3', 'シナリオ「③ 合図の数から、電球の数を考えよう」')}を開き、最後の手順まで進めてください。

- 8パターン・16パターン・17パターンを送るのに必要な電球の数を、電球を増やしたり減らしたりして答える
- 電球5個で17パターン送るとき、余る光り方の数を答える

${HOW_TO_SUBMIT}`,
    explanation: `**2倍していって、初めて届く数を選ぶ**
2 → 4 → 8 → 16 → 32 と2倍していき、送りたい数に初めて届いたところの電球の数が答えです。8パターンなら3個、16パターンなら4個です。

**1つでも足りないと送れない**
17パターンは、電球4個（16通り）では1つ足りません。電球5個（32通り）が必要です。余る光り方（15通り）があってもかまいません。`,
  },
  {
    id: 'bit-signal-4', scenario: 'bit-name',
    title: '豆電球の合図④電球1個が「ビット」', shortTitle: '豆電球④',
    description: '豆電球の光り方を0と1で書き、「ビット」と「2進数」という名前を知る',
    icon: '💡', estimatedTime: 10, difficulty: 'easy', points: 10,
    questionTitle: '電球1個が「ビット」',
    body: `**課題内容**

豆電球の合図シミュレータの${open('bit-signal-4', 'シナリオ「④ 電球1個が「ビット」」')}を開き、最後の手順まで進めてください。

- 豆電球の光り方を、0と1で書いて見る
- 電球1個ぶんの情報の名前と、0と1の並べ方の名前を答える

${HOW_TO_SUBMIT}`,
    explanation: `**ビット**
「1か0か」の2通りのどちらかを表す、情報のいちばん小さい単位です。電球1個ぶんが1ビットです。n ビットで「2を n 回かけた数」の通りを表せます。

**2進数**
0と1の2つの数字だけを並べて数を表す方法です。電球の光り方を1と0で書いたものは、そのまま2進数になっています。`,
  },
  {
    id: 'bit-signal-5', scenario: 'count-binary',
    title: '豆電球の合図⑤2進数で数えよう', shortTitle: '豆電球⑤',
    description: '「➕1」で豆電球の光り方を1つずつ進めて、2進数の数え方と「くり上がり」を確かめる',
    icon: '💡', estimatedTime: 10, difficulty: 'easy', points: 10,
    questionTitle: '2進数で数えよう',
    body: `**課題内容**

豆電球の合図シミュレータの${open('bit-signal-5', 'シナリオ「⑤ 2進数で数えよう」')}を開き、最後の手順まで進めてください。

- 「➕1」で0から順に数え、電球のつき方の変わり方を見る
- 2進数の「くり上がり」と、電球4個で数えられるいちばん大きい数を答える

${HOW_TO_SUBMIT}`,
    explanation: `**2進数のくり上がり**
2進数は0と1しか使わないので、1の次でもうくり上がり、2は「10」になります。全部1の「111」に1を足すと、くり上がりが続いて「1000」（8）になります。

**電球4個で0〜15**
電球4個（4ビット）で16通りなので、0から数えると、いちばん大きい数は15（1111）です。`,
  },
  {
    id: 'bit-signal-6', scenario: 'binary-to-decimal',
    title: '豆電球の合図⑥2進数を10進数に直そう', shortTitle: '豆電球⑥',
    description: '10進数の「123＝1×100＋2×10＋3×1」と同じ考え方で、2進数の桁の重み（1、2、4、8…）を足して10進数に直す',
    icon: '💡', estimatedTime: 15, difficulty: 'easy', points: 10,
    questionTitle: '2進数を10進数に直そう',
    body: `**課題内容**

豆電球の合図シミュレータの${open('bit-signal-6', 'シナリオ「⑥ 2進数を10進数に直そう」')}を開き、最後の手順まで進めてください。

- 10進数の「123」を、位の重み（100・10・1）で分けて考える
- 電球1個1個の重み（1・2・4・8）を見つけ、2進数を10進数に直す

${HOW_TO_SUBMIT}`,
    explanation: `**位の重み**
10進数の位の重みは、右から 1、10、100…（10倍ずつ）です。123＝1×100＋2×10＋3×1 です。

**2進数の重み**
2進数の桁の重みは、右から 1、2、4、8…（2倍ずつ）です。1が書いてある桁の重みを足すと10進数になります。1011 → 8＋2＋1＝11 です。`,
  },
  {
    id: 'bit-signal-7', scenario: 'decimal-to-binary',
    title: '豆電球の合図⑦10進数を2進数に直そう', shortTitle: '豆電球⑦',
    description: '10進数の数を、重み（16・8・4・2・1）の足し算に分けて、豆電球の光り方（2進数）で表す',
    icon: '💡', estimatedTime: 15, difficulty: 'easy', points: 10,
    questionTitle: '10進数を2進数に直そう',
    body: `**課題内容**

豆電球の合図シミュレータの${open('bit-signal-7', 'シナリオ「⑦ 10進数を2進数に直そう」')}を開き、最後の手順まで進めてください。

- 6・13・10・20などの10進数を、豆電球の光り方で表す
- 9を2進数で書く

${HOW_TO_SUBMIT}`,
    explanation: `**大きい重みから決める**
入るいちばん大きい重みから順に、使う（1）か使わない（0）かを決めます。13＝8＋4＋1 なので 1101、20＝16＋4 なので 10100 です。

**2で割っていく方法**
10進数を2で割り続け、余りを下から並べても2進数になります（13 → 1101）。`,
  },
];

export const bitSignalTaskById = (id: string): BitSignalTask | undefined => BIT_SIGNAL_TASKS.find((t) => t.id === id);
