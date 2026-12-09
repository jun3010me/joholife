// 問題演習「トランザクション課題①〜⑤」の課題一覧。1つの課題が1つの提出ページ（/quiz/<id>）。
// トランザクションシミュレーターのシナリオを最後まで進め、「この端末の記録で判定」か保存JSONで提出すると修了証を発行する。
export interface TxTask {
  /** 問題演習の単元ID（URLは /quiz/<id>） */
  id: string;
  /** シミュレーターのシナリオID（scenarios.ts の id） */
  scenario: string;
  title: string;
  description: string;
  icon: string;
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedTime: number;
  /** 合格後に表示する短い解説 */
  explanation: string;
  /** 合格後にすすめる問題演習 */
  next?: { href: string; label: string };
}

export const TX_TASKS: TxTask[] = [
  {
    id: 'transaction-1', scenario: 'no-lock', title: 'トランザクション課題①ロックなしで同時に買う',
    description: '在庫1個の商品を2人で同時に買うと、何が起きるかを確かめる', icon: '🛒', difficulty: 'easy', estimatedTime: 10,
    explanation: '「確かめる」と「減らす」の間にほかの処理が割りこむと、データのつじつまが合わなくなります。これを防ぐのが排他制御です。',
  },
  {
    id: 'transaction-2', scenario: 'lock', title: 'トランザクション課題②ロックをかけて同時に買う',
    description: 'ロックで1人ずつ順番に処理し、在庫のつじつまを守る', icon: '🔒', difficulty: 'easy', estimatedTime: 10,
    explanation: 'ロックをかけている間、ほかの処理は待ちます。つじつまは守られますが、待ち時間が生まれます。',
  },
  {
    id: 'transaction-3', scenario: 'deadlock', title: 'トランザクション課題③デッドロック',
    description: 'お互いに待ち続けるデッドロックを起こし、解消して、防ぐ方法を試す', icon: '🔁', difficulty: 'medium', estimatedTime: 15,
    explanation: 'お互いに相手のロックを待ち続ける状態がデッドロックです。片方をロールバックして解消し、ロックの順番をそろえて防ぎます。',
  },
  {
    id: 'transaction-4', scenario: 'rollback', title: 'トランザクション課題④COMMITの前に障害（ロールバック）',
    description: '振込のとちゅうで止まったシステムを、ログの更新前の値で元に戻す', icon: '↩️', difficulty: 'medium', estimatedTime: 15,
    explanation: 'COMMIT していないトランザクションは、ログの「更新前の値」で取り消します（ロールバック）。',
  },
  {
    id: 'transaction-5', scenario: 'rollforward', title: 'トランザクション課題⑤COMMITの後に障害（ロールフォワード）',
    description: 'ディスク故障から、バックアップとログの更新後の値で復旧する', icon: '↪️', difficulty: 'medium', estimatedTime: 15,
    explanation: 'ディスクが壊れたら、バックアップを戻し、COMMIT したトランザクションをログの「更新後の値」でやり直します（ロールフォワード）。',
  },
];

export const txTaskById = (id: string): TxTask | undefined => TX_TASKS.find((t) => t.id === id);
