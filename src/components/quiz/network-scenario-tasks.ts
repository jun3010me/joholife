// 問題演習「ネットワークシナリオ課題①②」の課題一覧。1つの課題が1つの提出ページ（/quiz/<id>）。
// ネットワーク構築シミュレータのシナリオ（public/network-simulator/scripts/scenario/net-scenarios.js）を最後まで進めて提出する。
// 画面は file-quiz.ts、判定は utils/network-simulator/submission.ts。
import type { FileQuizTask } from './file-quiz.ts';
import { scenarioLinkOf } from './unit-map.ts';

export interface NetworkScenarioTask extends FileQuizTask {
  /** シミュレータのシナリオID */
  scenario: string;
  /** シナリオの手順の数（シミュレータの定義と同じかをテストで確かめる） */
  steps: number;
}

const open = (id: string, label: string) =>
  `<a href="${scenarioLinkOf(id)}" target="_blank" rel="noopener" style="color: #3b82f6; text-decoration: underline;">${label}</a>`;

const HOW_TO_SUBMIT = `**提出のしかた**
- シナリオを完了したら、下の「**この端末の記録で判定**」を押します
- ほかの端末で取り組んだときは、シミュレータの「💾 保存」で出したJSONファイルを、下の枠に入れて判定します`;

export const NETWORK_SCENARIO_TASKS: NetworkScenarioTask[] = [
  {
    id: 'network-scenario-lan', scenario: 'pc-lan', steps: 9,
    title: 'ネットワークシナリオ課題①PCをつないでPingを通す', shortTitle: '課題①',
    description: 'シミュレータのシナリオ①で、PCの直結からスイッチを使った3台のLANまでを作る',
    icon: '🔌', estimatedTime: 15, difficulty: 'easy', points: 20,
    questionTitle: 'PCをつないでPingを通す',
    body: `**課題内容**

ネットワーク構築シミュレータの${open('network-scenario-lan', 'シナリオ「① PCをつないでPingを通す」')}を開き、最後の手順まで進めてください。

- PC2台をケーブルで直接つなぎ、IPアドレスを設定してPingを通す
- スイッチを使って、3台のLANに広げる

${HOW_TO_SUBMIT}`,
    explanation: `**同じネットワークにそろえる**
サブネットマスクが 255.255.255.0 のとき、IPアドレスの前の3つ（192.168.0）がネットワークの番号、最後の1つが機器の番号です。ネットワークの番号が同じ機器どうしは、ルーターなしで直接通信できます。

**IPアドレスは重ならないようにする**
同じネットワークの中で同じIPアドレスを使うと、どの機器に届ければよいか決まりません。

**スイッチの役割**
PCどうしの直結では2台までしかつなげません。スイッチを使うと、同じネットワークに何台もつなげます。`,
  },
  {
    id: 'network-scenario-trouble', scenario: 'trouble', steps: 4,
    title: 'ネットワークシナリオ課題②つながらない原因を探す', shortTitle: '課題②',
    description: 'シミュレータのシナリオ②で、Pingを使って通信できない原因を見つけて直す',
    icon: '🔍', estimatedTime: 10, difficulty: 'easy', points: 20,
    questionTitle: 'つながらない原因を探す',
    body: `**課題内容**

ネットワーク構築シミュレータの${open('network-scenario-trouble', 'シナリオ「② つながらない原因を探す」')}を開き、最後の手順まで進めてください。

- Pingを使って、通信できる組とできない組を確かめる
- 原因になっている設定を見つけて直し、もう一度Pingで確かめる

${HOW_TO_SUBMIT}`,
    explanation: `**原因のしぼりこみ方**
PC-1とPC-2の間は通信できたので、スイッチやPC-1には問題がないと分かります。残るのは、PC-3とそのまわりです。このように、できることとできないことを分けると、原因の場所をしぼれます。

**今回の原因**
PC-3だけネットワークの番号がちがっていました（192.168.2）。同じスイッチにつながっていても、ネットワークの番号がちがうと、ルーターがなければ通信できません。

**直したら、必ず確かめる**
設定を直しただけで終わりにせず、もう一度Pingを送って、通信できるようになったことを確かめます。`,
  },
];

export const networkScenarioTaskById = (id: string) => NETWORK_SCENARIO_TASKS.find((t) => t.id === id);
