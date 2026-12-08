// 共通ルール §2「シミュレータの開き方（URL）」（UI非依存）
//
//   /ツール                              … フリー状態で始まる
//   /ツール?scenario=シナリオID            … そのシナリオで始まる（問題演習のリンクはこの形）
//   /ツール?scenario=シナリオID&from=quiz  … シナリオが終わったら「問題演習にもどる」ボタンを出す
//
// 今ある ?unit=（Python）と ?mode=free（DB）は、しばらく読み替えて受け付ける。
import { SCENARIO_ID_RE } from './progress.ts';

export interface ScenarioParams {
  /** 開くシナリオ（なければフリー状態） */
  scenario: string | null;
  /** 問題演習から開いた */
  fromQuiz: boolean;
}

/**
 * URLの ?以降 からシナリオの指定を読む。
 * legacyParam：古い名前（Python の 'unit' など）。scenario がないときだけ読む
 */
export function readScenarioParams(search: string, legacyParam?: string): ScenarioParams {
  const q = new URLSearchParams(search);
  let s = q.get('scenario');
  if (!s && legacyParam) s = q.get(legacyParam);
  if (q.get('mode') === 'free') s = null;
  return { scenario: s && SCENARIO_ID_RE.test(s) ? s : null, fromQuiz: q.get('from') === 'quiz' };
}

/** シナリオを開くリンク。問題演習から開くときは fromQuiz を true にする */
export function scenarioHref(path: string, scenario: string, fromQuiz = true): string {
  const q = new URLSearchParams({ scenario });
  if (fromQuiz) q.set('from', 'quiz');
  return `${path}?${q.toString()}`;
}

/**
 * いまのシナリオをURLに書いておく（再読み込みしても同じシナリオで開くように）。
 * scenario が null（フリー状態）なら scenario を消す。古い名前（legacyParam）は消す。ほかの指定（from など）は残す
 */
export function withScenario(href: string, scenario: string | null, legacyParam?: string): string {
  const u = new URL(href);
  if (legacyParam) u.searchParams.delete(legacyParam);
  u.searchParams.delete('mode');
  if (scenario) u.searchParams.set('scenario', scenario);
  else {
    u.searchParams.delete('scenario');
    u.searchParams.delete('from');
  }
  return u.toString();
}
