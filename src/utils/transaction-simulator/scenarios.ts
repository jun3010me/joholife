// トランザクションシミュレーター：シナリオ（UI非依存）
// 手順は上から順番に進む。今の手順だけを判定し、一度クリアした手順は戻らない。
//   do:   操作の手順。check(ctx) が true になったらクリア。まちがえたら advise(ctx) の助言を出す
//   quiz: 選ぶ問題。正しい選択肢を選んだらクリア
import type { RoundSummary, ShopConfig } from './shop.ts';
import type { BankConfig, BankSummary, RecoveryAction } from './bank.ts';
import { DEFAULT_BANK } from './bank.ts';

export type TxMode = 'lock' | 'recovery';

/** 判定に渡すもの。shop は1回の買い物のまとめ、bank は障害回復の今の状態 */
export interface StepContext {
  shop?: RoundSummary;
  bank?: BankSummary;
  /** いま行った復旧（障害回復モード） */
  action?: RecoveryAction;
}

export interface DoStep {
  kind: 'do';
  text: string;
  hint: string;
  check: (ctx: StepContext) => boolean;
  advise?: (ctx: StepContext) => string | null;
}

export interface QuizChoice {
  text: string;
  correct?: boolean;
  /** まちがえたときの助言 */
  why?: string;
}

export interface QuizStep {
  kind: 'quiz';
  text: string;
  question: string;
  choices: QuizChoice[];
  /** 正解したあとに出す説明 */
  explain: string;
}

export type TxStep = DoStep | QuizStep;

export interface ShopSetup {
  /** シナリオでロックを使うか（free なら画面のスイッチで変えられる） */
  lock: boolean;
  stock: Record<string, number>;
  carts: ShopConfig['carts'];
  /** 「ロックの順番をそろえる」スイッチを出す（デッドロックのシナリオ） */
  orderSwitch?: boolean;
}

export interface TxScenario {
  id: string;
  mode: TxMode;
  /** 番号つきの題名 */
  title: string;
  desc: string;
  shop?: ShopSetup;
  bank?: BankConfig;
  steps: TxStep[];
  doneText: string;
}

const ITEM = '限定キーホルダー';
const KH = 'キーホルダー';
const ST = 'ステッカー';

/** ロックの順番をそろえたときの、Bさんのかご */
export const sameOrderCart = (setup: ShopSetup): string[] => [...setup.carts.A];

const both = (s?: RoundSummary) => !!s && s.buyers.length === 2;

// ---------- ① ロックなしで同時に買う ----------
const noLock: TxScenario = {
  id: 'no-lock',
  mode: 'lock',
  title: '① ロックなしで同時に買う',
  desc: `ネットショップの「${ITEM}」は、残り1個です。AさんとBさんがほぼ同時に「購入」を押すと、どうなるでしょう？ 処理はわざとゆっくり動かしています。下のタイムラインで、在庫の値の動きを追いかけましょう。`,
  shop: { lock: false, stock: { [ITEM]: 1 }, carts: { A: [ITEM], B: [ITEM] } },
  steps: [
    {
      kind: 'do',
      text: 'まずはAさんだけ「購入」を押して、ふつうに買えることを確かめる',
      hint: 'Aさんのスマホの「購入」を押します。「在庫を確かめる → 支払い処理 → 在庫を1減らす」の順に進み、在庫が0個になります。',
      check: ({ shop: s }) => !!s && s.ended && s.buyers.length === 1 && s.results.A === 'bought',
      advise: ({ shop: s }) => (s && s.ended ? 'まずはAさんだけで買ってみましょう。「🔄 もう一度」で在庫を1個に戻せます。' : null),
    },
    {
      kind: 'do',
      text: '「🔄 もう一度」で在庫を1個に戻し、2人ほぼ同時に「購入」を押す',
      hint: '片方の「支払い処理中…」の間に、もう片方も押します。タブレットなら2本の指で同時に、PCなら「⚡ 2人同時に押す」でもOKです。',
      check: ({ shop: s }) => both(s) && s!.ended && s!.boughtCount === 2 && s!.negative,
      advise: ({ shop: s }) => {
        if (!s || !s.ended) return null;
        if (s.buyers.length < 2) return '2人とも「購入」を押しましょう。「🔄 もう一度」で在庫を1個に戻せます。';
        return '後から押した人が、先の人の支払いが終わってから押したようです。先の人の「支払い処理中…」の間に押しましょう（「⚡ 2人同時に押す」でもOK）。「🔄 もう一度」でやり直せます。';
      },
    },
    {
      kind: 'quiz',
      text: 'タイムラインを見て、なぜ2人とも買えたのかを考える',
      question: '在庫は1個しかなかったのに、なぜ2人とも買えてしまったのでしょう？',
      choices: [
        { text: '1人目が在庫を減らす前に、2人目も在庫を確かめたから（2人とも「1個ある」と思った）', correct: true },
        { text: '在庫が本当は2個あったから', why: '最初の在庫は1個です。タイムラインの「在庫を確かめる → 1個」を見てみましょう。' },
        { text: '2人目のスマホのほうが通信が速かったから', why: '速さの問題ではありません。「確かめる」と「減らす」の間に、もう1人が割りこんだことが原因です。' },
        { text: '在庫を減らす処理が1回しか動かなかったから', why: 'タイムラインでは「在庫を1減らす」が2回動いて、在庫が −1個 になっています。' },
      ],
      explain: '2つの処理が同じデータを同時に読み書きすると、このようにつじつまが合わなくなります。これを防ぐしくみが「排他制御」です。次のシナリオでは、ロックを使ってみます。',
    },
  ],
  doneText: '🎉 シナリオ完了！「確かめる」と「減らす」の間に、もう1人が割りこむと、在庫が −1個 になりました。同時に動く処理どうしで、同じデータを守るしくみが必要です。',
};

// ---------- ② ロックをかけて同時に買う ----------
const lock: TxScenario = {
  id: 'lock',
  mode: 'lock',
  title: '② ロックをかけて同時に買う',
  desc: `今度は、在庫を確かめる前に「ロック🔒」をかけます。ロックをかけている間は、ほかの人はその在庫を読むことも書くこともできず、ロックが外れるまで待ちます。${ITEM}は、残り1個です。`,
  shop: { lock: true, stock: { [ITEM]: 1 }, carts: { A: [ITEM], B: [ITEM] } },
  steps: [
    {
      kind: 'do',
      text: '2人ほぼ同時に「購入」を押す',
      hint: '①と同じように、ほぼ同時に押します（「⚡ 2人同時に押す」でもOK）。後から押した人のスマホに「処理待ち」が出ます。',
      check: ({ shop: s }) => both(s) && s!.ended && s!.waited && s!.boughtCount === 1 && !s!.negative,
      advise: ({ shop: s }) => {
        if (!s || !s.ended) return null;
        if (s.buyers.length < 2) return '2人とも「購入」を押しましょう。「🔄 もう一度」で在庫を1個に戻せます。';
        if (!s.waited) return '後から押した人が、先の人が終わってから押したので、待ちが起きませんでした。もっと同時に押してみましょう（「🔄 もう一度」）。';
        return null;
      },
    },
    {
      kind: 'quiz',
      text: '後から押した人が「処理待ち」の間に、何が起きていたかを考える',
      question: '後から押した人のスマホが「処理待ち」になっていた間、何が起きていたでしょう？',
      choices: [
        { text: '先に押した人が在庫にロックをかけていて、外れるまで在庫を確かめられなかった', correct: true },
        { text: '後から押した人の通信が混んでいた', why: '通信ではなく、データベースの中で待たされていました。タイムラインの「ロックが外れるのを待つ」を見てみましょう。' },
        { text: '在庫を2人で分け合っていた', why: '在庫は1個なので分けられません。ロックで、1人ずつ順番に処理しています。' },
        { text: '後から押した人の支払いが、先に終わっていた', why: '後から押した人は、ロックが外れるまで在庫を確かめることもできていません。' },
      ],
      explain: 'ロックをかけた人の処理が終わってロックを外すまで、ほかの人は待ちます。待ち終わってから在庫を確かめるので、正しく「0個（売り切れ）」が見えます。',
    },
    {
      kind: 'quiz',
      text: 'ロックを使ったときの「よくない点」を考える',
      question: 'ロックを使うと、在庫のつじつまは合うようになりました。そのかわりに起きることは何でしょう？',
      choices: [
        { text: '後の人は、ロックが外れるまで待たされる', correct: true },
        { text: '在庫がマイナスになりやすくなる', why: 'ロックを使うと、在庫はマイナスになりません。' },
        { text: '2人とも買えなくなる', why: '先にロックをかけた人は、ふつうに買えています。' },
        { text: 'データベースのデータが消える', why: 'ロックはデータを消しません。読み書きの順番を決めるだけです。' },
      ],
      explain: 'ロックは安全ですが、待ち時間が生まれます。ロックのかけ方によっては、待ち合いが永遠に終わらなくなることもあります（次のシナリオ）。',
    },
  ],
  doneText: '🎉 シナリオ完了！ロックで1人ずつ順番に処理すると、在庫は正しく0個になり、後の人には「売り切れ」と表示されました。',
};

// ---------- ③ デッドロック ----------
const deadlock: TxScenario = {
  id: 'deadlock',
  mode: 'lock',
  title: '③ デッドロック',
  desc: `「${KH}」と「${ST}」のセット販売です（どちらも残り1個）。Aさんは ${KH} → ${ST}、Bさんは ${ST} → ${KH} の順にロックをかけます。2人がほぼ同時に押すと…？`,
  shop: { lock: true, stock: { [KH]: 1, [ST]: 1 }, carts: { A: [KH, ST], B: [ST, KH] }, orderSwitch: true },
  steps: [
    {
      kind: 'do',
      text: '2人ほぼ同時に「購入」を押して、何が起きるかを見る',
      hint: '「⚡ 2人同時に押す」を使うと確実です。2人とも1つ目の商品にロックをかけたあと、2つ目の商品で待ち始めます。',
      check: ({ shop: s }) => !!s && s.deadlock,
      advise: ({ shop: s }) => (s && s.ended && !s.deadlock
        ? '1人目が2つともロックをかけ終わってから2人目が押したので、デッドロックになりませんでした。「🔄 もう一度」で、もっと同時に押しましょう（「⚡ 2人同時に押す」でもOK）。'
        : null),
    },
    {
      kind: 'quiz',
      text: 'なぜ2人とも止まってしまったのかを考える',
      question: '2人とも「処理待ち」のまま、いつまでも進みません。なぜでしょう？',
      choices: [
        { text: '2人とも、相手がロックしている商品のロックが外れるのを待ち続けているから', correct: true },
        { text: '在庫が0個になったから', why: 'まだ誰も在庫を減らしていません。どちらの在庫も1個のままです。' },
        { text: '支払い処理がいつまでも終わらないから', why: '2人とも、まだ支払い処理まで進んでいません。ロックの所で止まっています。' },
        { text: 'ロックをかけ忘れたから', why: 'ロックはかかっています。かかっているからこそ、お互いに待っています。' },
      ],
      explain: 'お互いに相手のロックが外れるのを待ち、どちらも進めなくなる状態を「デッドロック」といいます。',
    },
    {
      kind: 'do',
      text: 'どちらか1人の「取り消す（ロールバック）」を押して、デッドロックを解消する',
      hint: 'データベースは、デッドロックを見つけると、片方の処理を取り消して（ロールバックして）ロックを外します。取り消された人は、あとで買い直します。',
      check: ({ shop: s }) => !!s && s.deadlock && s.cancelled.length === 1 && s.ended && s.boughtCount === 1,
    },
    {
      kind: 'do',
      text: '「ロックの順番をそろえる」をオンにして、もう一度2人同時に押す',
      hint: '「🔄 もう一度」で在庫を戻し、「ロックの順番をそろえる」をオンにします。2人とも同じ順番（キーホルダー → ステッカー）でロックをかけるので、後の人は1つ目で待つだけになります。',
      check: ({ shop: s }) => both(s) && s!.ended && s!.sameOrder && !s!.deadlock && s!.boughtCount === 1,
      advise: ({ shop: s }) => {
        if (!s || !(s.ended || s.deadlock)) return null;
        if (!s.sameOrder) return '「ロックの順番をそろえる」をオンにしてから、「🔄 もう一度」で在庫を戻して押しましょう。';
        if (s.buyers.length < 2) return '2人とも「購入」を押しましょう。';
        return null;
      },
    },
  ],
  doneText: '🎉 シナリオ完了！ロックの順番がばらばらだと、お互いに待ち合ってデッドロックになります。データベースは片方を取り消して解消します。ロックをかける順番をそろえると、デッドロックを防げます。',
};

// ---------- ④ COMMITの前に障害（ロールバック） ----------
const rollback: TxScenario = {
  id: 'rollback',
  mode: 'recovery',
  title: '④ COMMITの前に障害（ロールバック）',
  desc: '銀行の振込を1こまずつ進めます。データベースを書き換える前に、ログ（更新前の値・更新後の値）を書いておきます。振込のとちゅうでシステムが止まったら、どう直せばよいでしょう？',
  bank: DEFAULT_BANK,
  steps: [
    {
      kind: 'do',
      text: 'T1（Aさん → Bさん 3,000円）がCOMMITされる前に「⚡ システム障害」を起こす',
      hint: '「⏭ 1こま進める」で、Aさんの口座から3,000円引いたところまで進めます（ログに T1 の更新が出ます）。COMMIT の前に「⚡ システム障害」を押しましょう。',
      check: ({ bank: b }) => !!b && b.failure === 'system' && b.inFlightAtFailure?.tx === 'T1' && b.inFlightAtFailure.updates >= 1,
      advise: ({ bank: b }) => {
        if (!b || !b.failure) return null;
        if (b.failure === 'disk') return 'このシナリオでは「⚡ システム障害」を起こします。「🔄 最初から」でやり直しましょう。';
        if (b.committedAtFailure.includes('T1')) return 'T1 がもう COMMIT されていました。COMMIT の前に止めましょう。「🔄 最初から」でやり直せます。';
        return 'まだ T1 の口座の書き換えが始まっていません。Aさんの口座から引いたあとで止めましょう。「🔄 最初から」でやり直せます。';
      },
    },
    {
      kind: 'quiz',
      text: 'このままだと何が困るかを考える',
      question: '今のデータベースのままだと、何が困るでしょう？',
      choices: [
        { text: '振込がとちゅうのまま残っている（「全部やる」か「全部やらない」かのどちらかになっていない）', correct: true },
        { text: 'ログが消えてしまった', why: 'ログは別のディスクにあるので、残っています。' },
        { text: 'T1 の振込は、もう確定している', why: 'T1 はまだ COMMIT していないので、確定していません。' },
        { text: '何も困らない', why: 'Aさんから引いたのに、振込が終わっていません。合計金額やBさんの口座を見てみましょう。' },
      ],
      explain: 'トランザクションは「全部やる」か「全部やらない」かのどちらかでなければいけません（原子性）。とちゅうで止まった振込は、なかったことにします。',
    },
    {
      kind: 'do',
      text: '正しい方法を選んで復旧する',
      hint: 'COMMIT していない振込は、ログの「更新前の値」を使って取り消します。これをロールバックといいます。',
      check: ({ bank: b, action }) => !!b && action === 'rollback' && b.consistent && !b.actions.includes('restore'),
      advise: ({ bank: b, action }) => {
        if (!b || !action) return null;
        if (action === 'rollforward') return 'ロールフォワードは、COMMIT した振込を「更新後の値」でやり直す方法です。T1 は COMMIT していないので、やり直しではなく取り消しが必要です。';
        if (action === 'restore') return 'ディスクは壊れていないので、バックアップに戻す必要はありません（戻すと時間がかかり、ほかの振込まで巻き戻ります）。「🔄 最初から」でやり直しましょう。';
        return null;
      },
    },
    {
      kind: 'quiz',
      text: '復旧したあとのAさんの残高を確かめる',
      question: '復旧したあと、Aさんの残高はいくらでしょう？',
      choices: [
        { text: '10,000円', correct: true },
        { text: '7,000円', why: 'それは、T1 がとちゅうで止まったときの残高です。ロールバックで取り消しました。' },
        { text: '13,000円', why: '取り消しで増えるのは、引いた3,000円を戻す分だけです。' },
        { text: '0円', why: 'データベースは消えていません。データベースの表を見てみましょう。' },
      ],
      explain: 'T1 は「なかったこと」になり、Aさんは振込前の10,000円に戻りました。振込は、システムが直ってからもう一度行います。',
    },
  ],
  doneText: '🎉 シナリオ完了！COMMIT 前に止まった振込は、ログの「更新前の値」で取り消しました（ロールバック）。データベースは振込前の、つじつまの合う状態に戻りました。',
};

// ---------- ⑤ COMMITの後に障害（ロールフォワード） ----------
const rollforward: TxScenario = {
  id: 'rollforward',
  mode: 'recovery',
  title: '⑤ COMMITの後に障害（ロールフォワード）',
  desc: '今度は、データベースのディスクそのものが壊れる「ディスク故障」です。データベースは読めなくなりますが、ログと、振込を始める前にとったバックアップは別の場所に残っています。',
  bank: DEFAULT_BANK,
  steps: [
    {
      kind: 'do',
      text: 'T1 が COMMIT されたあと、T2 のとちゅうで「💥 ディスク故障」を起こす',
      hint: '「⏭ 1こま進める」で、T1 の COMMIT のあと、T2（Bさん → Cさん 2,000円）が始まったところまで進めて「💥 ディスク故障」を押します。',
      check: ({ bank: b }) => !!b && b.failure === 'disk' && b.committedAtFailure.includes('T1') && b.inFlightAtFailure?.tx === 'T2',
      advise: ({ bank: b }) => {
        if (!b || !b.failure) return null;
        if (b.failure === 'system') return 'このシナリオでは「💥 ディスク故障」を起こします。「🔄 最初から」でやり直しましょう。';
        if (!b.committedAtFailure.includes('T1')) return 'まだ T1 が COMMIT されていません。T1 の COMMIT のあとまで進めましょう。「🔄 最初から」でやり直せます。';
        return 'T2 のとちゅう（T2 開始のあと、COMMIT の前）で起こしましょう。「🔄 最初から」でやり直せます。';
      },
    },
    {
      kind: 'do',
      text: '「📀 バックアップから戻す」を押す',
      hint: 'データベースが読めないので、まずバックアップ（振込を始める前の状態）を書き戻します。',
      check: ({ bank: b }) => !!b && b.actions[0] === 'restore',
    },
    {
      kind: 'quiz',
      text: 'バックアップから戻しただけで足りるかを考える',
      question: 'バックアップから戻しただけでは、何が困るでしょう？',
      choices: [
        { text: 'バックアップのあとに COMMIT した T1 の振込が、消えてしまっている', correct: true },
        { text: 'T2 の振込が、とちゅうのまま残っている', why: 'バックアップは振込を始める前の状態なので、T2 のとちゅうの書き換えも入っていません。' },
        { text: 'ログが消えてしまった', why: 'ログは別の場所にあるので、残っています。' },
        { text: '何も困らない', why: 'Aさん・Bさんの残高を見てみましょう。T1 は COMMIT した（確定した）振込です。' },
      ],
      explain: 'COMMIT した振込は、確定したものとして必ず残さなければいけません（持続性）。ログの「更新後の値」を使って、やり直します。',
    },
    {
      kind: 'do',
      text: 'ログを使って、正しい方法で復旧する',
      hint: 'COMMIT した振込を、ログの「更新後の値」でやり直します。これをロールフォワードといいます。',
      check: ({ bank: b, action }) => !!b && action === 'rollforward' && b.consistent,
      advise: ({ action }) => (action === 'rollback'
        ? 'ロールバックは、COMMIT していない振込を取り消す方法です。T1 は COMMIT 済みなので、「更新後の値」でやり直す必要があります。'
        : null),
    },
    {
      kind: 'quiz',
      text: '復旧したあとのBさんの残高を確かめる',
      question: '復旧したあと、Bさんの残高はいくらでしょう？',
      choices: [
        { text: '8,000円', correct: true },
        { text: '6,000円', why: 'T2（Bさん → Cさん 2,000円）は COMMIT していないので、やり直しません。' },
        { text: '5,000円', why: 'それはバックアップのときの残高です。COMMIT した T1 の3,000円をやり直しました。' },
        { text: '10,000円', why: 'Bさんが受け取ったのは T1 の3,000円だけです。' },
      ],
      explain: 'バックアップ（5,000円）に、COMMIT した T1 の振込（+3,000円）をやり直して8,000円です。とちゅうだった T2 は反映しません。',
    },
  ],
  doneText: '🎉 シナリオ完了！ディスク故障では、バックアップを戻し、ログの「更新後の値」で COMMIT 済みの振込をやり直しました（ロールフォワード）。',
};

export const TX_SCENARIOS: TxScenario[] = [noLock, lock, deadlock, rollback, rollforward];

export const scenarioById = (id: string | null | undefined): TxScenario | undefined => TX_SCENARIOS.find((s) => s.id === id);

/** 今の手順の番号（全部終わっていれば -1） */
export const currentStep = (done: boolean[]): number => done.findIndex((d) => !d);

/**
 * do の手順を判定する。今の手順がクリアしたら true を返し、done を書き換える。
 * まちがえたときは advise の文字列を返す
 */
export function judgeDo(sc: TxScenario, done: boolean[], ctx: StepContext): { cleared: number | null; advice: string | null } {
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

/** quiz の手順に答える。正解なら done を書き換える */
export function answerQuiz(sc: TxScenario, done: boolean[], stepIndex: number, choice: number): { correct: boolean; message: string } {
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
