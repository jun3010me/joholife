// 鍵交換シミュレータ：この端末に残した記録（共通ルール §3・§4、UI非依存）
//   joholife:key-exchange:v1:progress … シナリオの記録（§4）。state は保存JSON（KeyLab.toJSON()）と同じ形
//   joholife:key-exchange:v1:free     … 自由モードの状態 { savedAt, state }（「クリア」で消える）
// state は保存JSONと同じ形なので、そのまま提出の判定（submission.ts・submission-free.ts）に渡せる。
import { joholifeKey, type StorageLike } from '../joholife-storage/keys.ts';
import { readProgress } from '../joholife-storage/progress.ts';

export const KX_TOOL = 'key-exchange';
export const KX_FREE_KEY = joholifeKey(KX_TOOL, 1, 'free');

type Store = Pick<StorageLike, 'getItem'> | null;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** そのシナリオの、この端末の記録（保存JSONと同じ形）。無ければ null */
export function readLocalScenario(store: Store, scenarioId: string): { data: Record<string, unknown>; completed: boolean } | null {
  const r = readProgress(store as StorageLike | null, KX_TOOL)[scenarioId];
  const st = r?.state;
  if (!isObject(st) || !isObject(st.scenario) || st.scenario.id !== scenarioId) return null;
  return { data: st, completed: st.scenario.completed === true };
}

/** 自由モードの、この端末の状態（保存JSONと同じ形）。無ければ null */
export function readLocalFree(store: Store): { data: Record<string, unknown>; savedAt: string } | null {
  try {
    const raw = store?.getItem(KX_FREE_KEY);
    if (!raw) return null;
    const j = JSON.parse(raw);
    if (!isObject(j) || !isObject(j.state) || j.state.simulator !== 'key-exchange') return null;
    return { data: j.state, savedAt: typeof j.savedAt === 'string' ? j.savedAt : '' };
  } catch {
    return null;
  }
}
