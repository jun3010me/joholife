// 情報の仕分けシミュレータ：シナリオ（UI非依存）
// 情報Ⅰ第1章（情報社会）の入口。カードを箱に仕分けながら、「モノと情報のちがい（情報の特性）」と
// 「メディアの3つの分類（表現・伝達・記録）」を考える。
// ③は、やりとりを「同期・非同期 × 対面・リモート」の2×2の表に置いて、コミュニケーションの形とメディアの発達を考える。
// 手順は上から順番に進む。今の手順だけを判定し、一度クリアした手順は戻らない。
//   sort: カードを箱に仕分ける。全部置いて「答え合わせ」を押す。どちらの箱でもよいカード（境目の例）もある
//   quiz: 選ぶ問題

export interface SortBin {
  id: string;
  label: string;
  icon: string;
  /** 箱の下に出す、ひとこと説明 */
  desc?: string;
}

export interface SortCard {
  id: string;
  label: string;
  icon: string;
  /** 正しい箱（2つ以上あれば、どれに置いても正解。境目の例） */
  ok: string[];
  /** まちがった箱に置いたときの助言 */
  miss: string;
  /** 答え合わせのあとに出すひとこと（境目の例では「ほかの見方」を書く） */
  note?: string;
}

/** 箱を2×2などの表に並べるときの、列と行の見出し。bins は「上の行の左から右、次の行…」の順に並べる */
export interface SortGrid {
  cols: string[];
  rows: string[];
}

export interface SortStep {
  kind: 'sort';
  text: string;
  question: string;
  hint: string;
  bins: SortBin[];
  /** あれば、箱を表（行×列）に並べる。bins の数は rows×cols */
  grid?: SortGrid;
  cards: SortCard[];
  explain: string;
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

export type SortScenarioStep = SortStep | QuizStep;

export interface SortScenario {
  id: string;
  title: string;
  desc: string;
  doneText: string;
  next?: { href: string; label: string };
  steps: SortScenarioStep[];
}

// ---------- ① モノ？ 情報？ ----------
const THING = 'thing';
const INFO = 'info';
const BOTH = 'both';
const thingBins: SortBin[] = [
  { id: THING, label: 'モノ', icon: '📦', desc: '手でさわれる・形がある' },
  { id: INFO, label: '情報', icon: '💬', desc: '形がない・伝えられる' },
];

const thingOrInfo: SortScenario = {
  id: 'thing-or-info',
  title: '① モノ？ 情報？ 仕分けよう',
  desc: '身のまわりのものを「モノ」と「情報」に仕分けて、情報にはモノとちがうどんな性質があるのかを考えよう。',
  doneText: '🎉 シナリオ完了！ 情報には形がなく、人に渡しても手元に残り（残存性）、かんたんにコピーでき（複製性）、すぐに広がります（伝播性）。本や手紙のように、モノに情報がのっていることも多いです。',
  next: { href: '/info-sort?scenario=media-kind', label: '② メディアを3つに仕分けよう へ' },
  steps: [
    {
      kind: 'sort',
      text: 'モノと情報に仕分けよう',
      question: 'カードを「モノ」と「情報」に仕分けよう。手でさわれるか、形があるかで考えてみよう。',
      hint: 'カードをタップしてから、入れたい箱をタップします。全部置いたら「✅ 答え合わせ」を押しましょう。',
      bins: thingBins,
      cards: [
        { id: 'eraser', label: '消しゴム', icon: '🧽', ok: [THING], miss: '消しゴムは手に持てますね。形があるのはどちらでしょう。' },
        { id: 'bread', label: 'パン', icon: '🍞', ok: [THING], miss: 'パンは手でさわれて、食べるとなくなります。' },
        { id: 'bike', label: '自転車', icon: '🚲', ok: [THING], miss: '自転車は形があって、さわれますね。' },
        { id: 'coin', label: '100円玉', icon: '🪙', ok: [THING], miss: '100円玉は、さわれる金属のかたまりです。' },
        { id: 'riddle', label: 'なぞなぞの答え', icon: '❓', ok: [INFO], miss: '答えそのものは手でさわれません。口で伝えることもできますね。' },
        { id: 'weather', label: '明日の天気予報', icon: '🌤️', ok: [INFO], miss: '天気予報は、テレビやスマホで見たり聞いたりするもので、さわれません。' },
        { id: 'phone-no', label: '友だちの電話番号', icon: '📇', ok: [INFO], miss: '電話番号は数字の並びで、覚えたり人に教えたりできます。形はありますか？' },
        { id: 'recipe', label: 'カレーの作り方', icon: '🍛', ok: [INFO], miss: 'カレーそのものはモノですが、「作り方」は人に教えられることです。' },
      ],
      explain: 'モノは形があって手でさわれます。情報には形がありません。天気予報や電話番号は、見たり聞いたり、人に伝えたりできるものです。',
    },
    {
      kind: 'quiz',
      text: '渡したら、手元に残る？',
      question: '消しゴムを友だちにあげると、自分の手元からなくなります。では、なぞなぞの答えを友だちに教えたら、自分の頭の中の答えはどうなる？',
      choices: [
        { text: '自分の頭にも残っている', correct: true },
        { text: '自分は忘れてしまう', why: '教えたからといって、自分が忘れるわけではありませんね。消しゴムとどこがちがうでしょう。' },
        { text: '半分だけ残る', why: '答えを教えても、自分の答えは減りません。' },
        { text: '友だちに返してもらうまで、思い出せなくなる', why: 'モノを貸すときはそうなりますが、情報はどうでしょう。' },
      ],
      explain: '情報は人に渡しても、自分の手元からなくなりません。消しゴムのように「あげたら消える」ことがないこの性質を「残存性」といいます。一度伝えたことは、取り消しても相手の記憶に残ります。',
    },
    {
      kind: 'quiz',
      text: '何人にでも配れる？',
      question: 'クラス30人に、パンを1個ずつ配るには30個のパンがいります。では、スマホで撮った1枚の写真を30人に配るには？',
      choices: [
        { text: 'コピーして送れば、1枚の写真で全員に配れる', correct: true },
        { text: '写真を30回撮り直す必要がある', why: 'スマホの写真は、撮り直さなくても送れますね。送ったとき、何が起きているでしょう。' },
        { text: '1人に送ると、自分のスマホから写真が消える', why: '写真を送っても、自分のスマホには残っていますね。' },
        { text: '30人に配ると、写真がぼやけていく', why: 'デジタルの写真は、何回コピーしても同じきれいさです。' },
      ],
      explain: '情報は、かんたんにコピー（複製）できます。この性質を「複製性」といいます。デジタルの情報は、何回コピーしても元と同じものができます。',
    },
    {
      kind: 'quiz',
      text: 'あっという間に広がる？',
      question: 'SNSに友だちのうわさを書きこんだら、すぐにたくさんの人に広がってしまった。あわてて投稿を消したら、うわさはどうなる？',
      choices: [
        { text: '見た人の記憶や、コピー（スクリーンショットなど）が残るので、消えるとはかぎらない', correct: true },
        { text: '投稿を消せば、うわさは全部消える', why: '投稿を消しても、もう見た人がいます。その人たちの中や、スマホの中には？' },
        { text: '広がるのは知り合いだけなので、心配ない', why: 'SNSの投稿は、知り合いの知り合い…と、どんどん広がることがあります。' },
        { text: '時間がたてば、自然に消える', why: '一度広がった情報は、何年たっても残っていることがあります。' },
      ],
      explain: '情報は、短い時間でたくさんの人に広がります。この性質を「伝播性」といいます。残存性・複製性と合わさると、一度広がった情報は取り消すのがとても難しくなります。',
    },
    {
      kind: 'sort',
      text: '情報の特性に仕分けよう',
      question: 'ここまでの3つの性質に、カードを仕分けよう。',
      hint: '「渡しても消えない」は残存性、「コピーできる」は複製性、「広がる」は伝播性です。',
      bins: [
        { id: 'remain', label: '残存性', icon: '🧠', desc: '渡しても、なくならない' },
        { id: 'copy', label: '複製性', icon: '📄', desc: 'かんたんにコピーできる' },
        { id: 'spread', label: '伝播性', icon: '📢', desc: 'すぐに広がる' },
      ],
      cards: [
        { id: 'teach', label: '友だちに道を教えても、自分も道を覚えている', icon: '🗺️', ok: ['remain'], miss: '教えたあとも、自分の中に残っていますね。' },
        { id: 'say', label: 'ひどいことを言ったら、「取り消し」と言っても相手は覚えている', icon: '💥', ok: ['remain'], miss: '言ったことは、相手の中に残ってしまいます。' },
        { id: 'print', label: 'プリントのデータを、40人分すぐに印刷できる', icon: '🖨️', ok: ['copy'], miss: '同じものを、何枚でも作れることに注目しよう。' },
        { id: 'music', label: '音楽のデータを、音質が落ちないままコピーできる', icon: '🎵', ok: ['copy'], miss: 'コピーしても元と同じ、というのはどの性質でしょう。' },
        { id: 'news', label: '地震のニュースが、数分で日本中に伝わる', icon: '📺', ok: ['spread'], miss: '短い時間でたくさんの人に届くのは、どの性質でしょう。' },
        { id: 'rumor', label: 'うわさが、1日で学校中に広まる', icon: '🗣️', ok: ['spread'], miss: 'どんどん広がっていく様子ですね。' },
      ],
      explain: '残存性（渡してもなくならない）・複製性（かんたんにコピーできる）・伝播性（すぐに広がる）は、どれも「情報には形がない」ことから生まれる性質です。便利な面と、こわい面の両方があります。',
    },
    {
      kind: 'sort',
      text: '迷うものを仕分けよう',
      question: '今度は「モノ」と「情報」のどちらとも言えそうなものがまざっています。「両方の面がある」の箱も使って仕分けよう。',
      hint: '「形があるところ」と「伝えている中身」に分けて考えてみよう。両方あれば「両方の面がある」です。',
      bins: [...thingBins, { id: BOTH, label: '両方の面がある', icon: '🔀', desc: 'モノに情報がのっている' }],
      cards: [
        { id: 'pencil', label: '鉛筆', icon: '✏️', ok: [THING], miss: '鉛筆そのものに、伝えたい中身はありますか？' },
        { id: 'password', label: 'ゲームのパスワード', icon: '🔑', ok: [INFO], miss: 'パスワードは文字の並びで、形はありません。教えたら相手も使えてしまいます。' },
        {
          id: 'book', label: '紙の本', icon: '📕', ok: [BOTH],
          miss: '紙の本は手でさわれますね。でも、書かれている物語は？ 両方の面がありそうです。',
          note: '紙の束はモノ、書かれている物語は情報です。本を友だちに貸すと本（モノ）は手元からなくなりますが、読んだ物語（情報）は覚えています。',
        },
        {
          id: 'letter', label: '手紙', icon: '✉️', ok: [BOTH],
          miss: '手紙は紙なのでさわれます。でも、手紙を書くのは何かを伝えたいからですね。',
          note: '便せんや封筒はモノ、書いた気持ちや用事は情報です。',
        },
        {
          id: 'usb', label: '写真が入ったUSBメモリ', icon: '💾', ok: [BOTH],
          miss: 'USBメモリは手でさわれますが、中の写真は？',
          note: 'USBメモリはモノ、中の写真は情報です。写真はコピーすれば、USBメモリがなくても残せます。',
        },
        {
          id: 'coupon', label: 'お店のクーポン（スマホの画面）', icon: '🎟️', ok: [INFO, BOTH],
          miss: 'クーポンの画面は、さわれるものでしょうか。スマホ本体と、画面に出ている中身を分けて考えよう。',
          note: 'クーポンの中身（何円引きか、コード）は情報です。スマホ本体まで入れて考えれば「両方の面がある」とも言えます。どちらで考えたか、話し合ってみよう。',
        },
      ],
      explain: '本・手紙・USBメモリのように、身のまわりには「モノに情報がのっている」ものがたくさんあります。モノは渡せば手元からなくなりますが、のっている情報はコピーしたり、覚えたりして残せます。',
    },
    {
      kind: 'quiz',
      text: 'まとめ：本を貸したら？',
      question: '友だちに、読み終わったマンガを1冊貸した。このとき、自分の手元からなくなったのはどれ？',
      choices: [
        { text: '紙のマンガ本（モノ）。読んだ話の内容（情報）は覚えている', correct: true },
        { text: 'マンガ本も、読んだ話の内容も、両方なくなった', why: '貸したからといって、読んだ話を忘れるわけではありませんね。' },
        { text: '読んだ話の内容（情報）だけがなくなった', why: '逆ですね。手元からなくなったのは、さわれるほうです。' },
        { text: '何もなくなっていない', why: '本そのものは友だちの手元にありますね。' },
      ],
      explain: '本というモノは、貸すと手元からなくなります。でも、のっている情報は自分の中に残ります（残存性）。モノと情報を分けて考えると、情報の性質がよく見えてきます。',
    },
  ],
};

// ---------- ② メディアの分類 ----------
const EXP = 'expression';
const TRA = 'transmission';
const REC = 'record';
const mediaBins: SortBin[] = [
  { id: EXP, label: '表現メディア', icon: '🎨', desc: '情報をどんな形で表すか' },
  { id: TRA, label: '伝達メディア', icon: '📡', desc: '情報をどうやって届けるか' },
  { id: REC, label: '記録メディア', icon: '💽', desc: '情報をどこに残しておくか' },
];

const mediaKind: SortScenario = {
  id: 'media-kind',
  title: '② メディアを3つに仕分けよう',
  desc: '情報を伝えるときに間に入るもの（メディア）を、「表現」「伝達」「記録」の3つに仕分けよう。1つのものを、ちがう見方で見ることもできます。',
  doneText: '🎉 シナリオ完了！ メディアは、情報を表す「表現メディア」（文字・音声・画像・動画など）、届ける「伝達メディア」（電話・放送・インターネットなど）、残しておく「記録メディア」（紙・USBメモリ・DVDなど）に分けられます。スマホのように、1つで3つの役割をこなすものもあります。',
  next: { href: '/info-sort?scenario=comm-forms', label: '③ コミュニケーションの形を表に置こう へ' },
  steps: [
    {
      kind: 'quiz',
      text: '「メディア」ってなに？',
      question: '「メディア（media）」は、もともと「間にあるもの」という意味のことばです。情報の世界で「メディア」と言うとき、何の間にあるもの？',
      choices: [
        { text: '情報を送る人と、受け取る人の間', correct: true },
        { text: 'パソコンと、スマホの間', why: '機械どうしだけの話ではありません。情報を伝えたい「人」を思いうかべてみよう。' },
        { text: '朝と、夜の間', why: '時間の話ではありません。情報を「伝える」場面を考えてみよう。' },
        { text: 'テレビ局と、新聞社の間', why: 'テレビや新聞もメディアのひとつですが、もっと広い意味です。' },
      ],
      explain: 'メディアは、情報を送る人と受け取る人の間に入って、情報を仲立ちするもの（媒体）です。メディアには「どう表すか」「どう届けるか」「どこに残すか」の3つの面があります。',
    },
    {
      kind: 'sort',
      text: 'メディアを3つに仕分けよう',
      question: 'カードを「表現メディア」「伝達メディア」「記録メディア」に仕分けよう。',
      hint: '情報の「形（見た目・聞こえ方）」なら表現、「届ける道」なら伝達、「しまっておく入れ物」なら記録です。',
      bins: mediaBins,
      cards: [
        { id: 'text', label: '文字', icon: '🔤', ok: [EXP], miss: '文字は、情報を「どんな形で表すか」の1つですね。' },
        { id: 'voice', label: '音声', icon: '🗣️', ok: [EXP], miss: '声で話すのは、情報の表し方の1つです。' },
        { id: 'movie', label: '動画', icon: '🎬', ok: [EXP], miss: '動画は、情報を動く絵と音で表す方法です。' },
        { id: 'illust', label: '図・イラスト', icon: '🖼️', ok: [EXP], miss: '図やイラストは、情報を目で見える形にしたものです。' },
        { id: 'phone', label: '電話', icon: '☎️', ok: [TRA], miss: '電話は、声を遠くの人に届けるしくみです。' },
        { id: 'tv', label: 'テレビ放送', icon: '📺', ok: [TRA], miss: 'テレビ放送は、電波で番組をたくさんの家に届けます。' },
        { id: 'internet', label: 'インターネット', icon: '🌐', ok: [TRA], miss: 'インターネットは、世界中のコンピュータの間で情報を届ける道です。' },
        { id: 'post', label: '郵便', icon: '📮', ok: [TRA], miss: '郵便は、手紙やはがきを相手に届けるしくみです。' },
        { id: 'paper', label: 'ノート（紙）', icon: '📓', ok: [REC], miss: 'ノートは、書いたことをあとで読み返せるように残しておくものです。' },
        { id: 'usb', label: 'USBメモリ', icon: '💾', ok: [REC], miss: 'USBメモリは、データをしまっておく入れ物です。' },
        { id: 'dvd', label: 'DVD', icon: '📀', ok: [REC], miss: 'DVDは、映像などを記録しておく円盤です。' },
        { id: 'sd', label: 'SDカード', icon: '🗂️', ok: [REC], miss: 'SDカードは、カメラやゲーム機でデータを保存するものです。' },
      ],
      explain: '表現メディアは情報の表し方（文字・音声・画像・動画など）、伝達メディアは情報を届けるもの（電話・放送・インターネット・郵便など）、記録メディアは情報を残しておくもの（紙・USBメモリ・DVD・SDカードなど）です。',
    },
    {
      kind: 'quiz',
      text: '表現メディアを選ぼう',
      question: '転校してきた友だちに、駅から学校までの道を教えたい。文字だけで「2つ目の角を右…」と書くより、わかりやすく伝えられる表現メディアはどれ？',
      choices: [
        { text: '図（地図）', correct: true },
        { text: 'USBメモリ', why: 'USBメモリは記録メディアです。情報を「どんな形で表すか」を選びましょう。' },
        { text: '郵便', why: '郵便は伝達メディアです。情報を「どんな形で表すか」を選びましょう。' },
        { text: 'もっと長い文字の説明', why: '文字を増やしても、道の形はなかなか伝わりません。目で見てわかる表し方は？' },
      ],
      explain: '同じ情報でも、どの表現メディアで表すかで、伝わりやすさが変わります。道順は図（地図）、気持ちは声、手順は動画…と、伝えたいことに合わせて選ぶのが大切です。',
    },
    {
      kind: 'sort',
      text: '迷うものを仕分けよう',
      question: '今度は、見方によって2つ以上の箱に入りそうなものです。あなたがいちばんぴったりだと思う箱に入れよう。答え合わせで、ほかの見方も確かめよう。',
      hint: '迷ったら「このカードは、何をしているところ？」と考えてみよう。表している？ 届けている？ 残している？',
      bins: mediaBins,
      cards: [
        {
          id: 'smartphone', label: 'スマートフォン', icon: '📱', ok: [TRA, REC],
          miss: 'スマホは文字や写真を「表す」道具ですが、スマホそのものは「表し方」ではありません。電話をかけたり写真をしまったりするのは？',
          note: '電話やLINEで届けるなら伝達メディア、写真や動画をしまっておくなら記録メディアです。画面に出る文字や写真は表現メディアなので、スマホは3つの役割を1台でこなしています。',
        },
        {
          id: 'newspaper', label: '新聞', icon: '📰', ok: [TRA, REC],
          miss: '新聞は、ニュースを家まで届けるもの？ それとも紙に残しておくもの？ どちらで考えてもよさそうです。',
          note: '毎朝ニュースを届けるものとして見れば伝達メディア、紙に印刷されてあとで読み返せるものとして見れば記録メディアです。記事の文字や写真は表現メディアです。',
        },
        {
          id: 'photo', label: '写真', icon: '📷', ok: [EXP, REC],
          miss: '写真は、景色を「画像」で表したものですね。紙に焼いた写真なら、思い出を残しておくものでもあります。',
          note: '景色を画像で表したものとして見れば表現メディア、アルバムに残しておくものとして見れば記録メディアです。',
        },
        {
          id: 'radio', label: 'ラジオ放送', icon: '📻', ok: [TRA],
          miss: 'ラジオは、電波で番組をたくさんの人に届けます。',
          note: '電波で届けるので伝達メディアです。番組の中身は「音声」という表現メディアで表されています。',
        },
        {
          id: 'emoji', label: '絵文字', icon: '😊', ok: [EXP],
          miss: '絵文字は、気持ちを小さな絵で表すものです。',
          note: '気持ちを絵で表す表現メディアです。文字だけより、気持ちが伝わりやすくなります。',
        },
        {
          id: 'cloud', label: 'クラウドの写真保存サービス', icon: '☁️', ok: [REC, TRA],
          miss: '写真をしまっておく場所ですね。インターネットの向こうにあることも、ヒントになります。',
          note: 'インターネット上に写真を残しておくので記録メディアです。インターネットを通して別の端末へ届けると考えれば、伝達メディアの面もあります。',
        },
      ],
      explain: '1つのものでも、「表す」「届ける」「残す」のどの見方をするかで、入る箱が変わります。メディアの分類は「もの」ではなく「はたらき」で考えるのがコツです。',
    },
    {
      kind: 'quiz',
      text: 'まとめ：LINEで写真を送ったら？',
      question: 'スマホで撮った写真をLINEで友だちに送った。次の日、友だちがその写真をもう一度見られるのは、どのメディアのはたらき？',
      choices: [
        { text: '記録メディア（スマホやサーバーに写真が保存されている）', correct: true },
        { text: '表現メディア（写真が画像で表されている）', why: '画像で表しているのは表現メディアですが、「次の日にもう一度見られる」のは、どこかに残っているからですね。' },
        { text: '伝達メディア（インターネットで届いた）', why: '届けたのは伝達メディアですが、届いたあとも見られるのは、どこかに残っているからです。' },
        { text: 'どのメディアも関係ない', why: '写真を表す・届ける・残す、のどこかにメディアがはたらいています。' },
      ],
      explain: 'LINEで写真を送るとき、写真（画像）が表現メディア、インターネットが伝達メディア、スマホやサーバーの保存場所が記録メディアとしてはたらいています。1つの場面に、3つのメディアがそろっています。',
    },
  ],
};

// ---------- ③ コミュニケーションの形（2×2の表） ----------
const NOW = 'now';
const LATER = 'later';
const F_SYNC = 'face-sync';
const F_ASYNC = 'face-async';
const R_SYNC = 'remote-sync';
const R_ASYNC = 'remote-async';
/** 2×2の表のマス（並びは 上の行の左・右、下の行の左・右） */
const commBins: SortBin[] = [
  { id: F_SYNC, label: '対面 × 同期', icon: '🗣️', desc: '同じ場所で、同じ時間に' },
  { id: F_ASYNC, label: '対面 × 非同期', icon: '📌', desc: '同じ場所で、時間をずらして' },
  { id: R_SYNC, label: 'リモート × 同期', icon: '📞', desc: 'はなれた場所で、同じ時間に' },
  { id: R_ASYNC, label: 'リモート × 非同期', icon: '✉️', desc: 'はなれた場所で、時間をずらして' },
];
const commGrid: SortGrid = {
  cols: ['同期（同じ時間）', '非同期（ちがう時間）'],
  rows: ['対面（同じ場所）', 'リモート（はなれた場所）'],
};

const commForms: SortScenario = {
  id: 'comm-forms',
  title: '③ コミュニケーションの形を表に置こう',
  desc: '電話・手紙・授業・LINEなどのやりとりを、「同じ時間か（同期・非同期）」と「同じ場所か（対面・リモート）」の2×2の表に置いて、メディアの発達で何が変わったかを考えよう。',
  doneText: '🎉 シナリオ完了！ コミュニケーションの形は、「同期（同じ時間）／非同期（ちがう時間）」と「対面（同じ場所）／リモート（はなれた場所）」の組み合わせで、4つのマスに分けられます。マスを決めるのは道具ではなく使い方です。メディアが発達するたびに、はなれた場所とのやりとりが手軽になってきました。',
  steps: [
    {
      kind: 'sort',
      text: 'すぐ返事が来る？ あとで見てもらう？',
      question: '相手とのやりとりを、「その場でやりとり」と「時間をずらしてやりとり」に仕分けよう。相手と同じ時間にやりとりしているかで考えてみよう。',
      hint: '相手がその場にいて（電話の向こうも含めて）すぐ返事が返ってくるなら「その場で」、相手があとで見るなら「時間をずらして」です。',
      bins: [
        { id: NOW, label: 'その場でやりとり', icon: '⏱️', desc: '同じ時間に、すぐ返事が返ってくる' },
        { id: LATER, label: '時間をずらしてやりとり', icon: '📬', desc: '相手の都合のいいときに見てもらう' },
      ],
      cards: [
        { id: 'phone', label: '電話', icon: '☎️', ok: [NOW], miss: '電話は、相手が出ないと話せませんね。話しているとき、相手も同じ時間に聞いています。' },
        { id: 'dinner', label: '家族と夕ごはんを食べながら話す', icon: '🍚', ok: [NOW], miss: '話しかけたら、その場で返事が返ってきますね。' },
        { id: 'video', label: 'ビデオ通話', icon: '📹', ok: [NOW], miss: 'ビデオ通話は、相手と同じ時間に顔を見ながら話します。' },
        { id: 'hand', label: '授業中に手を挙げて質問する', icon: '🙋', ok: [NOW], miss: '先生は、その場で答えてくれますね。' },
        { id: 'letter', label: '手紙', icon: '✉️', ok: [LATER], miss: '手紙は、書いてから相手が読むまでに時間がかかります。' },
        { id: 'mail', label: 'メール', icon: '📧', ok: [LATER], miss: 'メールは、相手が寝ていても送れて、相手は好きなときに読めます。' },
        { id: 'note', label: '冷蔵庫に貼った置き手紙', icon: '📝', ok: [LATER], miss: '置き手紙は、書いた人がいなくなったあとに、家族が読むものです。' },
        { id: 'voicemail', label: '留守番電話のメッセージ', icon: '📟', ok: [LATER], miss: '電話でも、留守番電話は相手があとで聞くものですね。' },
      ],
      explain: '電話や会話は、相手と同じ時間にやりとりします。手紙やメールは、送ったあと、相手が都合のいいときに読みます。同じ「電話」でも、留守番電話は時間をずらしたやりとりです。',
    },
    {
      kind: 'quiz',
      text: 'ことばにしよう：同期と非同期',
      question: '「同期」は「時間を同じにする」という意味です。夜おそくにクラスのグループへ連絡を書いておいたら、友だちは次の朝に読んで返事をした。このやりとりは、どちら？',
      choices: [
        { text: '非同期型（時間をずらしたやりとり）', correct: true },
        { text: '同期型（同じ時間のやりとり）', why: '書いたのは夜、読んだのは次の朝です。同じ時間にやりとりしているでしょうか。' },
        { text: '返事をしたので、同期型', why: '返事をしたかどうかではなく、同じ時間にやりとりしているかで考えます。' },
        { text: 'どちらでもない', why: '同じ時間にやりとりしているか、ずれているかの、どちらかで考えられます。' },
      ],
      explain: '同じ時間にやりとりする形を「同期型」、時間をずらしてやりとりする形を「非同期型」といいます。同期型はすぐに反応がわかり、非同期型は自分の都合のいい時間に読んだり書いたりできます。',
    },
    {
      kind: 'sort',
      text: 'コミュニケーションの形を表に置こう',
      question: '今度は「同じ場所にいるか、はなれた場所にいるか」も合わせて考えます。カードを、表の4つのマスに置こう。',
      hint: 'まず「同じ時間か（同期・非同期）」で左右を決め、次に「同じ場所にいるか（対面・リモート）」で上下を決めよう。',
      bins: commBins,
      grid: commGrid,
      cards: [
        { id: 'class', label: '教室での授業', icon: '🏫', ok: [F_SYNC], miss: '先生と生徒が、同じ教室で、同じ時間にやりとりしていますね。' },
        { id: 'chat', label: '休み時間のおしゃべり', icon: '💬', ok: [F_SYNC], miss: '友だちと、同じ場所で、すぐに返事をし合っていますね。' },
        { id: 'phone', label: '電話', icon: '☎️', ok: [R_SYNC], miss: '電話は、はなれた場所にいる相手と、同じ時間に話します。' },
        { id: 'meeting', label: 'オンライン会議（Zoomなど）', icon: '💻', ok: [R_SYNC], miss: 'それぞれ家などのはなれた場所から、同じ時間に集まって話します。' },
        { id: 'board', label: '教室の黒板に書いた明日の連絡', icon: '🧑‍🏫', ok: [F_ASYNC], miss: '同じ教室に来た人が、あとで見て知るものです。場所は同じ、時間はずれていますね。' },
        { id: 'whiteboard', label: '部室のホワイトボードの伝言', icon: '📋', ok: [F_ASYNC], miss: '部室に来た人が、あとで読みます。場所は同じで、時間がずれています。' },
        { id: 'letter', label: '手紙', icon: '✉️', ok: [R_ASYNC], miss: '手紙は、はなれた場所の相手に送り、相手はあとで読みます。' },
        { id: 'mail', label: 'メール', icon: '📧', ok: [R_ASYNC], miss: 'メールも、はなれた場所の相手に送り、相手は好きなときに読みます。' },
      ],
      explain: '「同期・非同期」と「対面・リモート」を組み合わせると、コミュニケーションの形は4つのマスに分けられます。授業は対面×同期、電話は対面ではないけれど同期（リモート×同期）、黒板の連絡は対面×非同期、手紙やメールはリモート×非同期です。',
    },
    {
      kind: 'quiz',
      text: 'メディアの発達：電話で何が変わった？',
      question: '電話が発明される前、はなれた場所の人とやりとりするには、手紙を送るしかありませんでした。電話ができて、表のどのマスのやりとりができるようになった？',
      choices: [
        { text: 'リモート × 同期（はなれた場所の人と、同じ時間に話す）', correct: true },
        { text: '対面 × 同期（会って話す）', why: '会って話すことは、電話の前からできましたね。' },
        { text: 'リモート × 非同期（はなれた場所に、あとで読むものを送る）', why: 'それは、手紙で前からできていました。電話でできるようになったのは？' },
        { text: '対面 × 非同期（同じ場所に、あとで見るものを残す）', why: '黒板や置き手紙は、電話の前からありました。電話は、はなれた人と何ができる道具でしょう。' },
      ],
      explain: '電話によって、はなれた場所の人と同じ時間に話せるようになりました（リモート×同期）。新しいメディアが生まれると、それまでできなかったマスのやりとりができるようになったり、もっと手軽になったりします。',
    },
    {
      kind: 'quiz',
      text: 'インターネットで何が変わった？',
      question: 'メールは、手紙と同じ「リモート×非同期」のマスに入ります。それでも、手紙からメールになって、大きく変わったことはどれ？',
      choices: [
        { text: '届くまでの時間が何日から数秒になり、何人にでも同じものを一度に送れるようになった', correct: true },
        { text: 'メールは、相手がすぐに読まないといけなくなった', why: 'メールも、相手は都合のいいときに読めます。非同期のままです。' },
        { text: 'メールは、同じ場所にいる人にしか送れなくなった', why: 'メールは、世界中のはなれた場所にいる人に送れます。' },
        { text: '書いたことが、記録として残るようになった', why: '手紙も、紙に書いたことが残ります。手紙とのちがいは、届く速さや送れる人数のほうです。' },
      ],
      explain: 'インターネットで、同じマスのやりとりでも、速く・安く・たくさんの人に届くようになりました。オンライン会議や動画配信のように、リモートのマスはどんどん使いやすくなっています。こうしたデジタルの道具で、学校や仕事のやり方そのものを変えていくことを、DX（デジタルトランスフォーメーション）といいます。',
    },
    {
      kind: 'sort',
      text: '迷うものを置こう',
      question: '今度は、使い方によってマスが変わりそうなものがまざっています。自分がいちばんよく使う使い方で置いてみよう。答え合わせで、ほかの見方も確かめよう。',
      hint: '道具の名前ではなく、使っている場面を思いうかべよう。「同じ時間にやりとりしている？」「同じ場所にいる？」の2つで考えます。',
      bins: commBins,
      grid: commGrid,
      cards: [
        {
          id: 'line', label: 'LINE', icon: '📱', ok: [R_ASYNC, R_SYNC],
          miss: 'LINEは、ふつう、はなれた場所にいる相手とやりとりしますね。上の段？ 下の段？',
          note: 'メッセージは相手がいつ読んでもよいので非同期ですが、既読がついてすぐ返事が来ると、同期のようにも使えます。「すぐ返さなきゃ」と感じるのは、非同期の道具を同期のように使っているからかもしれません。',
        },
        {
          id: 'notebook', label: '友だちとの交換ノート', icon: '📔', ok: [F_ASYNC, R_ASYNC],
          miss: '交換ノートは、書いてから相手が読むまで時間がずれますね。右と左、どちらの列でしょう。',
          note: '学校で手渡しして、相手はあとで読むので対面×非同期です。家で書いて家で読むところに目をつければ、リモート×非同期とも言えます。',
        },
        { id: 'live', label: '先生が生中継するオンライン授業', icon: '🔴', ok: [R_SYNC], miss: '生中継なので、先生と同じ時間に見ていますね。場所は？' },
        { id: 'record', label: '授業の録画を、あとで家で見る', icon: '▶️', ok: [R_ASYNC], miss: '同じ授業でも、録画をあとで見るなら、時間はずれていますね。' },
        { id: 'voice', label: 'オンラインゲームのボイスチャット', icon: '🎮', ok: [R_SYNC], miss: '遊びながら、はなれた場所の友だちと、同じ時間に話していますね。' },
        { id: 'nextchat', label: '授業中、となりの席の人とチャットで相談', icon: '⌨️', ok: [F_SYNC], miss: 'チャットを使っていても、相手はとなりにいて、すぐに返事をし合っていますね。' },
      ],
      explain: 'マスを決めるのは、道具ではなく使い方です。LINEでも、すぐに返事をし合えば同期、あとで読むなら非同期。同じ授業でも、生中継と録画ではマスが変わります。チャットでも、となりの人と使えば対面×同期です。',
    },
    {
      kind: 'quiz',
      text: 'まとめ：マスを選んで使い分けよう',
      question: '台風で学校が休みになった。家にいる生徒に授業を届けたいが、停電や家の用事で、生徒が見られる時間はばらばら。どのマスの方法がいちばん合っている？',
      choices: [
        { text: 'リモート × 非同期：授業を録画して配信し、見られるときに見てもらう', correct: true },
        { text: 'リモート × 同期：決まった時間にオンライン授業をする', why: '同じ時間に集まれない生徒は、見られなくなってしまいます。' },
        { text: '対面 × 同期：学校に集まって授業をする', why: '休校なので、学校には集まれません。' },
        { text: '対面 × 非同期：教室の黒板に課題を書いておく', why: '学校に来られないので、教室の黒板は見られませんね。' },
      ],
      explain: '同期型は、その場で質問したり、相手の反応を見たりできるのが強みです。非同期型は、時間や場所の都合に合わせて、自分のペースで取り組めるのが強みです。目的と相手の都合に合わせてマスを選ぶのが、上手なコミュニケーションです。',
    },
  ],
};

export const SORT_SCENARIOS: SortScenario[] = [thingOrInfo, mediaKind, commForms];

export const scenarioById = (id: string | null | undefined): SortScenario | undefined => SORT_SCENARIOS.find((s) => s.id === id);

/** 今の手順の番号（全部終わっていれば -1） */
export const currentStep = (done: boolean[]): number => done.findIndex((d) => !d);

/** カードの置き場所：カードID → 箱ID */
export type Placement = Record<string, string>;

export interface SortCheck {
  /** 全部のカードを箱に置いたか */
  allPlaced: boolean;
  /** まちがった箱に置いたカードID */
  wrong: string[];
  /** 全部正しいか */
  correct: boolean;
}

/** 仕分けを確かめる（置いていないカードは wrong に入れない） */
export function checkSort(step: SortStep, placement: Placement): SortCheck {
  const bins = new Set(step.bins.map((b) => b.id));
  const placed = step.cards.filter((c) => bins.has(placement[c.id]));
  const wrong = placed.filter((c) => !c.ok.includes(placement[c.id])).map((c) => c.id);
  const allPlaced = placed.length === step.cards.length;
  return { allPlaced, wrong, correct: allPlaced && wrong.length === 0 };
}

export interface AnswerResult {
  correct: boolean;
  message: string;
  /** sort のとき、まちがったカードID */
  wrong?: string[];
}

/** sort の手順に答える（答え合わせ） */
export function answerSort(sc: SortScenario, done: boolean[], stepIndex: number, placement: Placement): AnswerResult {
  const step = sc.steps[stepIndex];
  if (!step || step.kind !== 'sort' || currentStep(done) !== stepIndex) return { correct: false, message: '' };
  const r = checkSort(step, placement);
  if (!r.allPlaced) {
    const left = step.cards.length - step.cards.filter((c) => step.bins.some((b) => b.id === placement[c.id])).length;
    return { correct: false, message: `まだ箱に入れていないカードが${left}枚あります。全部入れてから答え合わせしましょう。`, wrong: [] };
  }
  if (r.wrong.length) {
    const first = step.cards.find((c) => c.id === r.wrong[0])!;
    return { correct: false, message: `${r.wrong.length}枚、ちがう箱に入っています（❌のカード）。${first.label}：${first.miss}`, wrong: r.wrong };
  }
  done[stepIndex] = true;
  return { correct: true, message: step.explain, wrong: [] };
}

/** quiz の手順に答える */
export function answerQuiz(sc: SortScenario, done: boolean[], stepIndex: number, choice: number): AnswerResult {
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

/** 正しく仕分けたときの置き場所（記録から再開したとき、クリアした手順の箱を見せる）。境目のカードは最初の箱 */
export function solvedPlacement(step: SortStep): Placement {
  return Object.fromEntries(step.cards.map((c) => [c.id, c.ok[0]]));
}
