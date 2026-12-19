// Pythonシナリオレッスン：修了証用の保存JSONを作る・判定する（UI非依存）。
// 判定は「完了」の印を信じるのではなく、保存された打った行で全手順をもう一度実行し、各手順の判定を通るかを確かめる。
// 実行のしかた（ブラウザは Pyodide、テストは python3）は呼ぶ側が runner として渡す。
import type { RunResult } from './tracer.ts';
import { UNIT_BY_ID, initialDoc, judge, recheckDoc, type Unit } from './scenarios.ts';

export const SIMULATOR_ID = 'python-scenario';

export interface SavedStep {
  id: string;
  title: string;
  done: boolean;
  /** 生徒が打った行（固定の行は含まない） */
  typed: string;
}

export interface SaveData {
  simulator: typeof SIMULATOR_ID;
  version: 1;
  unit: string;
  unitTitle: string;
  savedAt: string;
  steps: SavedStep[];
}

/** 単元の進み具合から、保存するJSONを作る */
export function buildSaveData(unit: Unit, done: string[], typed: Record<string, string>, now = new Date()): SaveData {
  return {
    simulator: SIMULATOR_ID,
    version: 1,
    unit: unit.id,
    unitTitle: unit.title,
    savedAt: now.toISOString(),
    steps: unit.steps.map((s) => ({ id: s.id, title: s.title, done: done.includes(s.id), typed: typed[s.id] ?? '' })),
  };
}

export type Runner = (code: string, inputs: string[]) => RunResult | Promise<RunResult>;

export interface SubmissionResult {
  valid: boolean;
  message: string;
  /** 修了証に載せるコード（単元の最後の手順の、動くコード全体） */
  code: string | null;
}

const bad = (message: string): SubmissionResult => ({ valid: false, message, code: null });

/** 保存JSONの形と単元を確かめる（Pythonを動かす前に分かるもの） */
export function checkShape(data: any, unitId: string): SubmissionResult | null {
  const unit = UNIT_BY_ID[unitId];
  if (!unit) return bad('課題の設定が見つかりません。');
  if (!data || typeof data !== 'object' || data.simulator !== SIMULATOR_ID || !Array.isArray(data.steps)) {
    return bad('Pythonシナリオレッスンの保存ファイルではありません。レッスンの「💾 修了証用に保存」で出力したJSONを提出してください。');
  }
  if (data.unit !== unit.id) {
    const other = UNIT_BY_ID[data.unit];
    return bad(other
      ? `これは「${other.title}」の単元のファイルです。「${unit.title}」の単元で保存したファイルを提出してください。`
      : '単元が分からないファイルです。レッスンで保存し直してください。');
  }
  return null;
}

/** 全手順を、保存された打った行でもう一度実行して判定する */
export async function validateSubmission(data: any, unitId: string, runner: Runner): Promise<SubmissionResult> {
  const shape = checkShape(data, unitId);
  if (shape) return shape;
  const unit = UNIT_BY_ID[unitId];
  const saved = new Map<string, any>(data.steps.map((s: any) => [s?.id, s]));
  let code = '';
  for (const [i, step] of unit.steps.entries()) {
    const label = `手順${i + 1}「${step.title}」`;
    const typed = typeof saved.get(step.id)?.typed === 'string' ? saved.get(step.id).typed as string : '';
    if (!typed.trim()) return bad(`${label}がまだできていません。レッスンに戻って、全部の手順をクリアしてから保存してください。`);
    const { doc } = initialDoc(step, typed);
    let r: RunResult;
    try {
      r = await runner(doc, step.sampleInputs ?? []);
    } catch {
      return bad(`${label}のコードを実行できませんでした。`);
    }
    if (!r.ok) return bad(`${label}のコードでエラーが出ます。レッスンで実行して、エラーが出ないことを確かめてから保存してください。`);
    // データを変えて確かめる手順は、先にそのコードも動かしておく
    const again = recheckDoc(step, typed);
    let againResult: RunResult | null = null;
    if (again) {
      try {
        againResult = await runner(again, step.recheck?.inputs ?? step.sampleInputs ?? []);
      } catch {
        againResult = null;
      }
    }
    const rerun = () => {
      if (!againResult) throw new Error('rerun failed');
      return againResult;
    };
    if (!judge(step, r, typed, rerun).ok) return bad(`${label}の判定が通りません。レッスンで「▶ 実行」して、「できた！」になることを確かめてから保存してください。`);
    code = doc;
  }
  return { valid: true, message: `「${unit.title}」の全${unit.steps.length}手順をクリアしています。`, code };
}
