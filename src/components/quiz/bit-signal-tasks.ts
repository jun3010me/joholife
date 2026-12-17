// 問題演習「豆電球の合図①〜④」の課題一覧。1つの課題が1つの提出ページ（/quiz/<id>）。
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
];

export const bitSignalTaskById = (id: string): BitSignalTask | undefined => BIT_SIGNAL_TASKS.find((t) => t.id === id);
