// ネットワーク構築シミュレータの、この端末の記録（共通ルール §3・§4）
//   joholife:network-simulator:v1:progress … シナリオの記録。state は「💾 保存」のJSONと同じ形
//   joholife:network-simulator:v1:free     … フリー状態で作ったもの { savedAt, state }
// 書くのはシミュレータ（public/network-simulator/scripts/scenario/scenario-mode.js が window.NetworkProgress を使う）。
import { joholifeKey, type StorageLike } from '../joholife-storage/keys.ts';
import { finishScenario, readProgress, touchScenario } from '../joholife-storage/progress.ts';

export const NET_TOOL_ID = 'network-simulator';
export const NET_FREE_KEY = joholifeKey(NET_TOOL_ID, 1, 'free');

/** フリー状態の構成。無い・壊れているときは null */
export function readNetFree(store: StorageLike | null): Record<string, unknown> | null {
  try {
    const j = JSON.parse(store?.getItem(NET_FREE_KEY) ?? 'null');
    return j && typeof j === 'object' && Array.isArray(j.state?.devices) && Array.isArray(j.state?.connections) ? j.state : null;
  } catch {
    return null;
  }
}

export function writeNetFree(store: StorageLike | null, state: unknown, now = new Date()): boolean {
  try {
    if (!store) return false;
    store.setItem(NET_FREE_KEY, JSON.stringify({ savedAt: now.toISOString(), state }));
    return true;
  } catch {
    return false;
  }
}

const browserStore = (): Storage | null => {
  try { return window.localStorage; } catch { return null; }
};

/** シミュレータ（素のJS）から使えるようにする */
export function exposeNetworkProgress(): void {
  (window as unknown as { NetworkProgress: unknown }).NetworkProgress = {
    read: () => readProgress(browserStore(), NET_TOOL_ID),
    touch: (id: string, state: unknown) => touchScenario(browserStore(), NET_TOOL_ID, id, state),
    finish: (id: string, state: unknown) => finishScenario(browserStore(), NET_TOOL_ID, id, state),
    readFree: () => readNetFree(browserStore()),
    writeFree: (state: unknown) => writeNetFree(browserStore(), state),
  };
}
