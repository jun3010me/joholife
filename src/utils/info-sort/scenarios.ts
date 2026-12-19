// 情報の仕分けシミュレータ：シナリオ（UI非依存）
// 情報Ⅰ第1章（情報社会）の入口。カードを箱に仕分けながら、「モノと情報のちがい（情報の特性）」と
// 「メディアの3つの分類（表現・伝達・記録）」を考える。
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

export interface SortStep {
  kind: 'sort';
  text: string;
  question: string;
  hint: string;
  bins: SortBin[];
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

export const SORT_SCENARIOS: SortScenario[] = [thingOrInfo, mediaKind];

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
