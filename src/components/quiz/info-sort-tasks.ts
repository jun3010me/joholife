// 問題演習「情報の仕分け①②」の課題一覧。1つの課題が1つの提出ページ（/quiz/<id>）。
// 情報の仕分けシミュレータ（/info-sort）のシナリオを最後まで進めて提出する。情報Ⅰ第1章（情報社会）の入口。
// 画面は file-quiz.ts、判定は utils/info-sort/record.ts。
import type { FileQuizTask } from './file-quiz.ts';
import { scenarioLinkOf } from './unit-map.ts';

export interface InfoSortTask extends FileQuizTask {
  /** シミュレータのシナリオID */
  scenario: string;
}

const open = (id: string, label: string) =>
  `<a href="${scenarioLinkOf(id)}" target="_blank" rel="noopener" style="color: #3b82f6; text-decoration: underline;">${label}</a>`;

const HOW_TO_SUBMIT = `**提出のしかた**
- シナリオを完了したら、下の「**この端末の記録で判定**」を押します
- ほかの端末で取り組んだときは、シミュレータの「💾 保存」で出したJSONファイルを、下の枠に入れて判定します`;

export const INFO_SORT_TASKS: InfoSortTask[] = [
  {
    id: 'info-sort-1', scenario: 'thing-or-info',
    title: '情報の仕分け①モノ？ 情報？', shortTitle: '仕分け①',
    description: '身のまわりのものを「モノ」と「情報」に仕分けて、情報の特性（残存性・複製性・伝播性）を考える',
    icon: '🗃️', estimatedTime: 10, difficulty: 'easy', points: 10,
    questionTitle: 'モノ？ 情報？ 仕分けよう',
    body: `**課題内容**

情報の仕分けシミュレータの${open('info-sort-1', 'シナリオ「① モノ？ 情報？ 仕分けよう」')}を開き、最後の手順まで進めてください。

- 身のまわりのものを「モノ」と「情報」に仕分ける
- 情報にしかない性質を考え、「残存性」「複製性」「伝播性」に仕分ける
- 本や手紙のように、どちらとも言えそうなものも仕分ける

${HOW_TO_SUBMIT}`,
    explanation: `**モノと情報のちがい**
モノは形があって、人に渡すと手元からなくなります。情報には形がなく、人に渡しても手元に残ります。

**情報の特性**
- **残存性**：人に渡しても、なくならない（一度伝えたことは取り消せない）
- **複製性**：かんたんにコピーできる（デジタルならコピーしても質が落ちない）
- **伝播性**：短い時間で、たくさんの人に広がる

**モノに情報がのっている**
紙の本・手紙・USBメモリのように、モノに情報がのっていることも多いです。`,
  },
  {
    id: 'info-sort-2', scenario: 'media-kind',
    title: '情報の仕分け②メディアを3つに仕分けよう', shortTitle: '仕分け②',
    description: '文字・電話・USBメモリなどを「表現メディア」「伝達メディア」「記録メディア」に仕分ける',
    icon: '🗃️', estimatedTime: 10, difficulty: 'easy', points: 10,
    questionTitle: 'メディアを3つに仕分けよう',
    body: `**課題内容**

情報の仕分けシミュレータの${open('info-sort-2', 'シナリオ「② メディアを3つに仕分けよう」')}を開き、最後の手順まで進めてください。

- 文字・電話・USBメモリなどを「表現」「伝達」「記録」のメディアに仕分ける
- スマートフォンや新聞のように、見方によって入る箱が変わるものを考える

${HOW_TO_SUBMIT}`,
    explanation: `**メディアの3つの分類**
- **表現メディア**：情報をどんな形で表すか（文字・音声・図・画像・動画など）
- **伝達メディア**：情報をどうやって届けるか（電話・テレビ放送・インターネット・郵便など）
- **記録メディア**：情報をどこに残しておくか（紙・USBメモリ・DVD・SDカードなど）

**「もの」ではなく「はたらき」で考える**
新聞は、ニュースを届けるものとして見れば伝達メディア、紙に残るものとして見れば記録メディアです。スマートフォンは、1台で3つの役割をこなしています。`,
  },
];

export const infoSortTaskById = (id: string): InfoSortTask | undefined => INFO_SORT_TASKS.find((t) => t.id === id);
