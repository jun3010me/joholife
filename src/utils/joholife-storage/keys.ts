// じょうほうらいふ共通ルール §3「端末に保存する名前」（UI非依存）
//
//   joholife:ツールID:v版:中身
//     例）joholife:key-exchange:v1:progress   … シナリオの記録（§4 の形）
//         joholife:key-exchange:v1:prefs      … 文字サイズなど画面の好み
//         joholife:key-exchange:v1:free       … フリー状態で作ったもの
//
// 新しいツールは、この形の名前で保存するだけで、学習記録の書き出し・読み込みに自動で入る。

/** localStorage と同じ使い方ができるもの（テストでは Map で代用する） */
export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PREFIX = 'joholife:';

/** ツールID・中身の名前に使える文字（英小文字・数字・ハイフン） */
const ID_RE = /^[a-z0-9][a-z0-9-]*$/;

/** 保存名を作る。joholifeKey('key-exchange', 1, 'progress') → 'joholife:key-exchange:v1:progress' */
export function joholifeKey(toolId: string, version: number, part?: string): string {
  if (!ID_RE.test(toolId)) throw new Error(`ツールIDに使えない文字があります: ${toolId}`);
  if (!Number.isInteger(version) || version < 1) throw new Error(`版は1以上の整数にします: ${version}`);
  return `${PREFIX}${toolId}:v${version}` + (part ? `:${part}` : '');
}

export interface ParsedKey {
  toolId: string;
  version: number;
  /** v版 より後ろ（なければ空文字）。例：'progress'、'state:correlation' */
  part: string;
}

/** 保存名を分解する。じょうほうらいふの形でなければ null */
export function parseKey(key: string): ParsedKey | null {
  const m = /^joholife:([a-z0-9][a-z0-9-]*):v(\d+)(?::(.*))?$/.exec(key);
  if (!m) return null;
  return { toolId: m[1], version: Number(m[2]), part: m[3] ?? '' };
}

export const isJoholifeKey = (key: string): boolean => key.startsWith(PREFIX);

/** サイト共通のもの */
export const COMMON = {
  studentName: joholifeKey('common', 1, 'student-name'),
  deviceId: joholifeKey('common', 1, 'device-id'),
  theme: joholifeKey('common', 1, 'theme'),
} as const;

/**
 * 書き出しに入れないもの。
 * 端末識別コードは修了証のなりすまし防止に使うので、ほかの端末へ持ち運ばない。
 * probe はデータ分析が「保存できるか」を試すための一時的な名前。
 */
export function isExcludedFromExport(key: string): boolean {
  return key === COMMON.deviceId || key.endsWith(':probe');
}

/** 端末ごとの好み（読み込むときは今の端末を優先する）か */
export function isDevicePreferenceKey(key: string): boolean {
  if (key.startsWith(`${PREFIX}common:`)) return true;
  const p = parseKey(key);
  return !!p && (p.part === 'prefs' || p.part.startsWith('prefs:'));
}

/** 使えるときだけ localStorage を返す（プライベートモードなどでは null） */
export function browserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const s = window.localStorage;
    const probe = `${PREFIX}common:v1:probe`;
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/** いま端末にある、じょうほうらいふの保存名をすべて */
export function listJoholifeKeys(store: StorageLike): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && isJoholifeKey(k)) keys.push(k);
  }
  return keys.sort();
}
