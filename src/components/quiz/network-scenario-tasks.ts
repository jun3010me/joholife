// 問題演習「ネットワークシナリオ課題①〜⑦」の課題一覧。1つの課題が1つの提出ページ（/quiz/<id>）。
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
  {
    id: 'network-scenario-two-lan', scenario: 'two-lan', steps: 6,
    title: 'ネットワークシナリオ課題③ルーターで2つのLANをつなぐ', shortTitle: '課題③',
    description: 'シミュレータのシナリオ③で、ルーターとDHCPを使って2つのLANをつなぐ',
    icon: '📡', estimatedTime: 20, difficulty: 'medium', points: 20,
    questionTitle: 'ルーターで2つのLANをつなぐ',
    body: `**課題内容**

ネットワーク構築シミュレータの${open('network-scenario-two-lan', 'シナリオ「③ ルーターで2つのLANをつなぐ」')}を開き、最後の手順まで進めてください。

- スイッチとルーターで、2つのLANを作る
- ルーターのDHCPで、4台のPCにIPアドレスを配る
- 同じLANの中と、LANをまたぐ通信を、Pingで確かめる

${HOW_TO_SUBMIT}`,
    explanation: `**ルーターの役割**
ルーターは、ちがうネットワークどうしをつなぐ機器です。LAN1（192.168.1）からLAN2（192.168.2）への通信は、必ずルーターを通ります。同じLANの中の通信は、スイッチだけで届きます。

**デフォルトゲートウェイ**
PCは、宛先がちがうネットワークのとき、デフォルトゲートウェイ（出入り口になるルーターのアドレス）にパケットを渡します。

**DHCPの役割**
DHCPを使うと、IPアドレス・サブネットマスク・デフォルトゲートウェイが自動的に設定されます。1台ずつ入力しなくてよく、アドレスの重なりも防げます。`,
  },
  {
    id: 'network-scenario-web-server', scenario: 'web-server', steps: 8,
    title: 'ネットワークシナリオ課題④インターネットのWebサーバーにアクセスする', shortTitle: '課題④',
    description: 'シミュレータのシナリオ④で、LANをインターネットにつなぎ、Webサーバーにアクセスする',
    icon: '☁️', estimatedTime: 30, difficulty: 'hard', points: 20,
    questionTitle: 'インターネットのWebサーバーにアクセスする',
    body: `**課題内容**

ネットワーク構築シミュレータの${open('network-scenario-web-server', 'シナリオ「④ インターネットのWebサーバーにアクセスする」')}を開き、最後の手順まで進めてください。

- ルーターとONUを使って、家のLANをインターネットにつなぐ
- Webサーバーも、別のISPからインターネットにつなぐ
- PCからWebサーバーへ、PingとHTTP通信を送る

${HOW_TO_SUBMIT}`,
    explanation: `**プライベートIPアドレスとグローバルIPアドレス**
PCが受け取った 192.168 で始まるアドレスは、LANの中だけで使うプライベートIPアドレスです。ルーターのWANとWebサーバーが受け取ったのは、インターネットで使うグローバルIPアドレスです。

**NAT（アドレス変換）**
プライベートIPアドレスのままでは、インターネットで通信できません。実際のルーターは、外へ出るときに、送信元を自分のグローバルIPアドレスに書き換えています。

**PingとHTTPのちがい**
Pingは、相手まで届くかを確かめるためのものです。HTTPは、Webページを要求して受け取るための約束ごとです。つながらないときは、先にPingで確かめると、原因をしぼりやすくなります。`,
  },
  {
    id: 'network-scenario-dns', scenario: 'dns', steps: 5,
    title: 'ネットワークシナリオ課題⑤DNSで名前解決をする', shortTitle: '課題⑤',
    description: 'シミュレータのシナリオ⑤で、DNSサーバーを用意して、名前でWebサーバーにアクセスする',
    icon: '🌐', estimatedTime: 20, difficulty: 'medium', points: 20,
    questionTitle: 'DNSで名前解決をする',
    body: `**課題内容**

ネットワーク構築シミュレータの${open('network-scenario-dns', 'シナリオ「⑤ DNSで名前解決をする」')}を開き、最後の手順まで進めてください。

- DNSサーバーをインターネットにつなぐ
- DNSサーバーに、名前とIPアドレスの組を登録する
- 名前を使って、Webサーバーにアクセスする

${HOW_TO_SUBMIT}`,
    explanation: `**DNSの役割**
通信の宛先に使われるのはIPアドレスですが、人には数字の並びが覚えにくいので、www.example.jp のような名前（ドメイン名）を使います。名前からIPアドレスを調べることを名前解決といい、その答えを返すのがDNSサーバーです。

**アクセスするまでの順番**
1. PCがDNSサーバーに、名前に対応するIPアドレスを問い合わせる
2. DNSサーバーがIPアドレスを答える
3. PCが、そのIPアドレスのWebサーバーにHTTP通信を送る

**名前を使うよさ**
WebサーバーのIPアドレスが変わっても、DNSサーバーの登録を直せば、使う人は同じ名前でアクセスできます。反対に、DNSサーバーが止まると、Webサーバーが動いていても名前ではアクセスできなくなります。`,
  },
  {
    id: 'network-scenario-http-tcp', scenario: 'http-tcp', steps: 6,
    title: 'ネットワークシナリオ課題⑥HTTPとTCPのパケットを見る', shortTitle: '課題⑥',
    description: 'シミュレータのシナリオ⑥で、HTTP通信のときに流れるTCPのパケットを調べる',
    icon: '📦', estimatedTime: 15, difficulty: 'easy', points: 20,
    questionTitle: 'HTTPとTCPのパケットを見る',
    body: `**課題内容**

ネットワーク構築シミュレータの${open('network-scenario-http-tcp', 'シナリオ「⑥ HTTPとTCPのパケットを見る」')}を開き、最後の手順まで進めてください。

- PCとWebサーバーを直接つなぎ、HTTP通信をする
- 「TCP詳細」をオンにして、HTTPの前後に流れるパケットを見る

${HOW_TO_SUBMIT}`,
    explanation: `**3ウェイハンドシェイク**
TCPは、データを送る前に相手と接続を確立します。SYN（接続したい）→ SYN-ACK（いいですよ、こちらも接続したい）→ ACK（分かりました）の3回のやりとりなので、3ウェイハンドシェイクといいます。

**確認しながら送る**
TCPでは、データが届くとACK（確認応答）を返します。ACKが返ってこなければ送り直すので、データを確実に届けられます。

**層に分かれたしくみ**
HTTPは「Webページを要求して受け取る」約束ごと、TCPは「データを確実に届ける」約束ごとです。HTTPは、届け方をTCPにまかせています。このように、役割を層に分けて組み合わせています。`,
  },
  {
    id: 'network-scenario-subnet', scenario: 'subnet', steps: 8,
    title: 'ネットワークシナリオ課題⑦ネットワークを分割する', shortTitle: '課題⑦',
    description: 'シミュレータのシナリオ⑦で、サブネットマスクとアドレスを計算してネットワークを分割する',
    icon: '🔢', estimatedTime: 40, difficulty: 'hard', points: 20,
    questionTitle: 'ネットワークを分割する',
    body: `**課題内容**

ネットワーク構築シミュレータの${open('network-scenario-subnet', 'シナリオ「⑦ ネットワークを分割する」')}を開き、最後の手順まで進めてください。

- 192.168.1.0/24 を16個に分けたときの、サブネットマスクとIPアドレスを計算する
- 計算したアドレスを、ルーターとPCに設定する
- 通信できる組とできない組を、Pingで確かめる

${HOW_TO_SUBMIT}`,
    explanation: `**サブネットマスクの計算**
16 = 2の4乗なので、ネットワーク部を4ビットのばして /28 にします。最後の8ビットは 1111 0000 となり、10進数で240です。サブネットマスクは 255.255.255.240 になります。

**使えるアドレスの範囲**
ホスト部は4ビットなので、1つのネットワークにアドレスは16個あります。最初のネットワークアドレスと、最後のブロードキャストアドレスは機器に使えないので、使えるのは14個です。

- 1つ目：ネットワークアドレス 192.168.1.0、ホスト 192.168.1.1〜14、ブロードキャストアドレス 192.168.1.15
- 2つ目：ネットワークアドレス 192.168.1.16、ホスト 192.168.1.17〜30、ブロードキャストアドレス 192.168.1.31

**Pingの結果の理由**
- PC-1 → PC-3：ちがうネットワークですが、ルーターが間に入って届けます
- PC-1 → PC-2：同じスイッチにつながっていても、ネットワークがちがうので直接は届きません
- PC-2 → PC-3：アドレスは同じネットワークですが、PC-2はLAN1側につながっているので届きません。アドレスと、つなぐ場所の両方をそろえる必要があります`,
  },
];

export const networkScenarioTaskById = (id: string) => NETWORK_SCENARIO_TASKS.find((t) => t.id === id);
