// 問題演習「データ分析」の提出ファイルの判定（UI非依存）。
// 保存JSONの「完了」の印だけでなく、操作ログに手順の証拠が正しい順番で残っているかを確かめる。
// ブラウザ内で作られるJSONなので、手作業の改ざんまでは完全には防げない（鍵交換シミュレータの課題と同じ前提）。
import { SAMPLES, SCENARIOS, canFinishSentence, type Scenario } from './scenarios.ts';

export interface SubmissionResult {
  valid: boolean;
  message: string;
  /** 修了証に載せる、生徒が書いた一文（一文を書く手順がないシナリオは null） */
  sentence: string | null;
}

type Log = { seq?: number; action?: string; [k: string]: unknown };
const bad = (message: string): SubmissionResult => ({ valid: false, message, sentence: null });

/**
 * 手順の証拠を、順番どおりに探す。見つからなかった手順の説明を返す（全部あれば null）。
 * 同じ操作を何度やり直していてもよいように、「前の証拠より後ろにある最初の一致」を探す。
 */
function inOrder(log: Log[], steps: [string, (e: Log) => boolean][]): string | null {
  let from = 0;
  for (const [what, ok] of steps) {
    const i = log.findIndex((e, k) => k >= from && ok(e));
    if (i < 0) return what;
    from = i + 1;
  }
  return null;
}

const is = (action: string, f: (e: Log) => boolean = () => true) => (e: Log) => e.action === action && f(e);

/** シナリオごとの、操作ログにあるべき証拠（順番どおり） */
function evidence(s: Scenario, data: any): string | null {
  const log: Log[] = data.log;
  if (s.kind === 'lesson') {
    // 図と問題で学ぶシナリオ：すべての問題に正解した記録が、部分の順番どおりに残っていること
    const qs = s.parts.flatMap((p) => p.questions);
    if (qs.some((q) => data.current?.quiz?.[q.id]?.correct !== true)) return 'まだ正解していない問題があります。';
    const miss = inOrder(log, [
      ...s.parts.map((p, i): [string, (e: Log) => boolean] => [s.steps[i + 1].title, (e) => e.action === 'quiz' && e.correct === true && p.questions.some((q) => q.id === e.id)]),
      ['わかったことを一文で書く', is('finish')],
    ]);
    if (miss) return `「${miss}」の操作ログが見つかりません。`;
    for (const q of qs) {
      if (!log.some(is('quiz', (e) => e.id === q.id && e.correct === true))) return 'まだ正解していない問題があります。';
    }
    return null;
  }
  switch (s.id) {
    case 'box-basics': {
      const qs = s.kind === 'describe' ? s.build?.questions ?? [] : [];
      const built = data.current?.built ?? {};
      if (!['sorted', 'median', 'q1', 'q3', 'min', 'max'].every((k) => built[k] === true)) return '箱ひげ図がまだ完成していません。';
      const order = inOrder(log, [
        ['点数を小さい順に並べる', is('sort')],
        ['中央値を見つける', is('build', (e) => e.part === 'median')],
      ]);
      if (order) return `「${order}」の操作ログが見つかりません。`;
      for (const p of ['q1', 'q3', 'min', 'max']) {
        if (!log.some(is('build', (e) => e.part === p))) return '四分位数・最小値・最大値を見つけた操作ログが足りません。';
      }
      for (const q of qs) {
        if (data.current?.quiz?.[q.id]?.correct !== true || !log.some(is('quiz', (e) => e.id === q.id && e.correct === true))) {
          return '読み取り問題に、まだ正解していない問題があります。';
        }
      }
      return null;
    }
    case 'describe-gyoza': {
      const x = (e: Log) => e.x === 'ぎょうざ';
      const miss = inOrder(log, [
        ['調べる品目に「ぎょうざ」を選ぶ', is('axes', x)],
        ['階級の幅を変えて確かめる', is('bin', x)],
        ['平均値と中央値を予想する', is('predict', x)],
        ['平均値と中央値を確かめる', is('reveal', x)],
        ['外れ値（宮崎市）を見つける', is('outlier', (e) => x(e) && e.name === '宮崎市')],
        ['わかったことを一文で書く', is('finish')],
      ]);
      const miss2 = inOrder(log, [['平均値と中央値を確かめる', is('reveal', x)], ['外れ値（宇都宮市）を見つける', is('outlier', (e) => x(e) && e.name === '宇都宮市')]]);
      return miss ? `「${miss}」の操作ログが見つかりません。` : miss2 ? `「${miss2}」の操作ログが見つかりません。` : null;
    }
    case 'groups-test': {
      const x = (e: Log) => e.x === '点数';
      const miss = inOrder(log, [
        ['クラスごとの箱ひげ図を並べる', is('group', (e) => e.group === 'クラス')],
        ['いちばんよくできたクラスを予想する', is('predict', x)],
        ['平均値と中央値で確かめる', is('reveal', (e) => x(e) && e.group === 'クラス')],
        ['外れ値の生徒（B32）を見つける', is('outlier', (e) => x(e) && e.name === 'B32')],
        ['外れ値を除くかどうか決める', is('decide')],
        ['わかったことを一文で書く', is('finish')],
      ]);
      if (miss) return `「${miss}」の操作ログが見つかりません。`;
      if (data.current?.decision !== 'exclude' && data.current?.decision !== 'keep') return '外れ値を除くかどうかが決まっていません。';
      return null;
    }
    case 'corr-spending': {
      const pair = (e: Log) => e.x === 'カップ麺' && e.y === '炭酸飲料';
      const miss = inOrder(log, [
        ['横軸に「カップ麺」、縦軸に「炭酸飲料」を選ぶ', is('axes', pair)],
        ['関係を予想する', is('predict', pair)],
        ['相関係数を確かめる', is('reveal', (e) => pair(e) && typeof e.r === 'number' && Math.abs((e.r as number) - 0.7126) < 0.01)],
        ['わかったことを一文で書く', is('finish')],
      ]);
      return miss ? `「${miss}」の操作ログが見つかりません。` : null;
    }
    default:
      return '課題の設定が見つかりません。';
  }
}

export function validateSubmission(data: any, scenarioId: string): SubmissionResult {
  const expected = SCENARIOS[scenarioId];
  if (!expected) return bad('課題の設定が見つかりません。');
  if (!data || typeof data !== 'object' || data.simulator !== 'data-analysis') {
    return bad('データ分析の保存ファイルではありません。データ分析ページの「💾 保存」で出力したJSONを提出してください。');
  }
  if (!Array.isArray(data.log)) return bad('保存ファイルの形が正しくありません。');
  if (data.mode !== 'scenario' || !data.scenario) {
    return bad('シナリオで保存したファイルではありません。自由に分析したときのファイルは提出できません。');
  }
  if (data.scenario.id !== scenarioId) {
    const other = SCENARIOS[data.scenario.id]?.title ?? String(data.scenario.id);
    return bad(`このファイルは「${other}」のシナリオです。この課題は「${expected.title}」のシナリオを提出してください。`);
  }
  const sample = SAMPLES[expected.sample];
  if (sample && data.data?.fileName !== sample.fileName) {
    return bad(`使っているデータが違います。「${sample.title}」を読み込んで取り組んだファイルを提出してください。`);
  }
  if (data.scenario.completed !== true) {
    const step = Number(data.scenario.step) || 0;
    const todo = expected.steps[Math.min(step, expected.steps.length - 1)];
    return bad(`まだ完了していません。次の手順は「${todo.title}」です。シナリオを最後まで進めてから保存してください。`);
  }
  const missing = evidence(expected, data);
  if (missing) return bad(missing);

  // 一文を書く手順があるシナリオ（最後の手順が「一文で書く」）は、その一文を修了証に載せる
  const writes = !(expected.kind === 'describe' && expected.build);
  let sentence: string | null = null;
  if (writes) {
    sentence = String(data.scenario.sentence ?? '').trim();
    if (!canFinishSentence(sentence)) return bad('わかったことの一文が書かれていないか、（　　）が埋まっていません。');
    const fin = [...data.log].reverse().find((e: Log) => e.action === 'finish');
    if (fin && typeof fin.sentence === 'string' && fin.sentence.trim() !== sentence) {
      return bad('保存ファイルの一文と、操作ログの一文が一致しません。シナリオで書いたまま保存したファイルを提出してください。');
    }
  }
  return { valid: true, message: `「${expected.title}」のすべての手順を達成しています。`, sentence };
}
