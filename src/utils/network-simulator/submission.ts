// ネットワークシナリオ課題の判定（UI非依存）。ほかのシナリオ課題と同じく、シナリオの記録で判定する：
// シナリオが同じで、すべての手順が「できた」、完了の印がついていれば合格。
import type { ScenarioRecord } from '../joholife-storage/progress.ts';

export interface NetSubmissionTask { scenario: string; steps: number; questionTitle: string }
export interface NetSubmissionResult { valid: boolean; message: string }

const bad = (message: string): NetSubmissionResult => ({ valid: false, message });
const ok = (task: NetSubmissionTask): NetSubmissionResult => ({ valid: true, message: `シナリオの${task.steps}手順をすべてクリアしました！` });

/** 「💾 保存」で出したJSON */
export function judgeNetFile(task: NetSubmissionTask, data: unknown): NetSubmissionResult {
  const d = data as { devices?: unknown; connections?: unknown; scenario?: { id?: unknown; completed?: unknown; steps?: unknown } } | null;
  if (!d || typeof d !== 'object' || !Array.isArray(d.devices) || !Array.isArray(d.connections)) {
    return bad('ネットワーク構築シミュレータの「💾 保存」で出したJSONファイルではないようです。');
  }
  if (d.scenario?.id !== task.scenario) {
    return bad(`このファイルは、シナリオ「${task.questionTitle}」を保存したものではありません。シミュレータでそのシナリオを開いてから保存してください。`);
  }
  const steps = (Array.isArray(d.scenario.steps) ? d.scenario.steps : []) as ({ text?: unknown; done?: unknown } | null)[];
  if (steps.length !== task.steps) return bad('シナリオの記録が読めませんでした。シミュレータで保存し直してください。');
  const i = steps.findIndex((s) => s?.done !== true);
  if (i >= 0) {
    const cleared = steps.filter((s) => s?.done === true).length;
    return bad(`手順${i + 1}「${String(steps[i]?.text ?? '')}」がまだクリアできていません（${cleared}/${task.steps}手順クリア）。シミュレータでシナリオを最後まで進めてください。`);
  }
  return d.scenario.completed === true ? ok(task) : bad('シナリオが完了になっていません。シミュレータで最後の手順まで進めてください。');
}

/** この端末の記録。一度でも最後まで終えていれば合格（そのあとやり直している途中でもよい） */
export function judgeNetRecord(task: NetSubmissionTask, rec: ScenarioRecord | null): NetSubmissionResult {
  if (!rec) return bad('この端末（このブラウザ）には、このシナリオの記録がありません。シミュレータでシナリオを進めてください。');
  return rec.status === 'done' ? ok(task) : judgeNetFile(task, rec.state);
}
