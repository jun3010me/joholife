// 共通ルール §3「今の名前は、初めて開いたときに新しい名前へ写す。古い名前はしばらく残す」（UI非依存）
//
// まだ古い名前で読み書きしているページがあるので、しばらくは「古い名前がほんもの」として扱う。
//   - ページを開くたびに、古い名前の中身を新しい名前へ写す（mirrorLegacyKeys）
//   - 学習記録を読み込んだときは、新しい名前と古い名前の両方に書く（transfer.ts）
// 各ツールが新しい名前で読み書きするようになったら、その行をこの表から消す。
import { COMMON, joholifeKey, type StorageLike } from './keys.ts';

export interface LegacyKey {
  /** 今まで使っていた名前 */
  legacy: string;
  /** 共通ルールの名前 */
  key: string;
  /** 何の記録か（書き出し・読み込みの画面に出す） */
  label: string;
}

export const LEGACY_KEYS: readonly LegacyKey[] = [
  { legacy: 'quizStudentName', key: COMMON.studentName, label: '氏名' },
  { legacy: 'joholife_device_id', key: COMMON.deviceId, label: '端末識別コード' },
  { legacy: 'theme', key: COMMON.theme, label: '画面の色（2進数変換）' },
  // Pythonシナリオレッスン：2026-12 から §4 の記録（joholife:python-scenario:v1:progress）で読み書きする。
  // 古い名前の記録は、レッスン・提出ページ・問題演習の一覧を開いたときに utils/python-scenario/progress.ts の upgradeOldPython が §4 の記録へ写す。
  // まだレッスンを開いていない端末の古い記録も書き出しに入るよう、この行は残している（その端末で写し終えたら消してよい）
  { legacy: 'pythonScenarioProgress:v1', key: joholifeKey('python-scenario', 1, 'units'), label: 'Pythonシナリオレッスンの記録（古い形）' },
  { legacy: 'dataCompressionProgress', key: joholifeKey('data-compression', 1, 'legacy'), label: 'データ圧縮の記録' },
  { legacy: 'pythonPlaygroundCode', key: joholifeKey('python-playground', 1, 'free'), label: 'Python遊び場のコード' },
];

const byKey = new Map(LEGACY_KEYS.map((l) => [l.key, l]));

/** 新しい名前に対応する古い名前（なければ null） */
export const legacyOf = (key: string): string | null => byKey.get(key)?.legacy ?? null;

/** 古い名前の中身を、新しい名前へ写す。写した数を返す。古い名前は消さない */
export function mirrorLegacyKeys(store: StorageLike): number {
  let n = 0;
  for (const { legacy, key } of LEGACY_KEYS) {
    try {
      const v = store.getItem(legacy);
      if (v === null || v === '') continue;
      if (store.getItem(key) === v) continue;
      store.setItem(key, v);
      n++;
    } catch {
      /* 容量いっぱいなど。写せなくても続ける */
    }
  }
  return n;
}
