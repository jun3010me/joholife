// データ分析：この端末（ブラウザ）への自動保存（共通ルール §3・§4）。
// シナリオごとに、保存JSONと同じ形（AnalysisSession.toJSON()）と書きかけの一文をしまっておく。
// 読み込んだデータそのものは入れない（保存JSONと同じ決まり）。
// 「💾 保存」で作るJSONファイルの代わりではなく、うっかりシナリオを切り替えたり、
// ページを閉じたりしても、続きから再開できるようにするためのもの。
//
// しまう場所（2026-12 から）
//   joholife:data-analysis:v1:progress … シナリオの記録（§4）。state に { session, draft } を入れる
//   joholife:data-analysis:v1:free     … 自由に分析する（1つの項目・2つの項目）の状態と、最後に使ったほう
// それまでの場所（joholife:data-analysis:v1:state:<キー>・…:last）は、記録がまだないときだけ読む（消さずに残す）。
import { joholifeKey } from '../joholife-storage/keys.ts';
import { finishScenario, readProgress, touchScenario, type ProgressRecord } from '../joholife-storage/progress.ts';

/** localStorage と同じ使い方ができるもの（テストでは Map で代用する） */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AutosaveEntry {
  /** AnalysisSession.toJSON() の中身 */
  session: Record<string, unknown>;
  /** 「書けた」を押す前の、書きかけの一文 */
  draft: string;
  savedAt: string;
}

export const DA_TOOL = 'data-analysis';
const OLD_PREFIX = 'joholife:data-analysis:v1:';
const OLD_LAST = OLD_PREFIX + 'last';
const oldKey = (key: string) => OLD_PREFIX + 'state:' + key;
export const DA_PROGRESS_KEY = joholifeKey(DA_TOOL, 1, 'progress');
export const DA_FREE_KEY = joholifeKey(DA_TOOL, 1, 'free');

/** 自由に分析するときのキー（シナリオの選択肢の値）。シナリオIDとは重ならない */
export const FREE_KEYS = { describe: '__free_describe__', correlation: '__free_correlation__' } as const;
type FreeKind = keyof typeof FREE_KEYS;
const freeKindOf = (key: string): FreeKind | null =>
  key === FREE_KEYS.describe ? 'describe' : key === FREE_KEYS.correlation ? 'correlation' : null;

interface FreeRecord {
  /** 最後に使ったほう */
  kind?: FreeKind;
  savedAt?: string;
  describe?: AutosaveEntry;
  correlation?: AutosaveEntry;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 使えるときだけ localStorage を返す（プライベートモードなどでは null） */
export function getStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = OLD_PREFIX + 'probe';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/** しまった中身として正しい形か */
function toEntry(v: unknown, savedAt = ''): AutosaveEntry | null {
  if (!isObject(v) || !isObject(v.session)) return null;
  return { session: v.session, draft: typeof v.draft === 'string' ? v.draft : '', savedAt: String(v.savedAt ?? savedAt) };
}

/** 変わったかどうかを比べるための形（保存した時刻は比べない） */
const snapshotOf = (session: Record<string, unknown>, draft: string) => JSON.stringify({ ...session, timestamp: null, draft });

export class Autosave {
  private readonly store: StorageLike | null;
  /** キーごとに、最後にしまった（読んだ）中身。変わっていなければしまわない（開いただけで「新しい記録」にならないように） */
  private readonly last = new Map<string, string>();

  constructor(store: StorageLike | null) {
    this.store = store;
  }

  get available(): boolean {
    return !!this.store;
  }

  private progress(): ProgressRecord {
    // readProgress は getItem しか使わない
    return readProgress(this.store as never, DA_TOOL);
  }

  private readFree(): FreeRecord {
    try {
      const raw = this.store?.getItem(DA_FREE_KEY);
      const j = raw ? JSON.parse(raw) : null;
      return isObject(j) ? (j as FreeRecord) : {};
    } catch {
      return {};
    }
  }

  private readOld(key: string): AutosaveEntry | null {
    try {
      const raw = this.store?.getItem(oldKey(key));
      return raw ? toEntry(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  /** シナリオ（または自由モード）の状態をしまう。しまえなかったら false */
  save(key: string, session: Record<string, unknown>, draft: string, now = new Date()): boolean {
    if (!this.store) return false;
    const snap = snapshotOf(session, draft);
    if (this.last.get(key) === snap) return true;
    try {
      const kind = freeKindOf(key);
      if (kind) {
        const savedAt = now.toISOString();
        const f = this.readFree();
        this.store.setItem(DA_FREE_KEY, JSON.stringify({ ...f, kind, savedAt, [kind]: { session, draft, savedAt } }));
      } else {
        const sc = session.scenario as { completed?: boolean } | null | undefined;
        const ok = sc?.completed === true
          ? finishScenario(this.store as never, DA_TOOL, key, { session, draft }, now)
          : touchScenario(this.store as never, DA_TOOL, key, { session, draft }, now);
        if (!ok) return false;
      }
      this.last.set(key, snap);
      return true;
    } catch {
      return false;   // 容量いっぱいなど
    }
  }

  /** しまってある状態。無い・壊れているときは null */
  load(key: string): AutosaveEntry | null {
    if (!this.store) return null;
    let e: AutosaveEntry | null;
    const kind = freeKindOf(key);
    if (kind) {
      const f = this.readFree();
      e = kind in f ? toEntry(f[kind]) : this.readOld(key);
    } else {
      const r = this.progress()[key];
      // 記録があれば、そちらがほんもの（「最初から」で中身を消したときも、古い場所には戻らない）
      e = r ? toEntry(r.state, r.updatedAt) : this.readOld(key);
    }
    if (e) this.last.set(key, snapshotOf(e.session, e.draft));
    return e;
  }

  /** 最後に使った「自由に分析する」のキー（なければ null） */
  lastFreeKey(): string | null {
    const k = this.readFree().kind;
    if (k === 'describe' || k === 'correlation') return FREE_KEYS[k];
    try {
      const old = this.store?.getItem(OLD_LAST) ?? null;
      return old && freeKindOf(old) ? old : null;
    } catch {
      return null;
    }
  }

  /** 最初からやり直すときに消す（シナリオの「終わった」の印は残す） */
  remove(key: string): void {
    this.last.delete(key);
    if (!this.store) return;
    try {
      const kind = freeKindOf(key);
      if (kind) {
        const f = this.readFree();
        if (kind in f) {
          delete f[kind];
          this.store.setItem(DA_FREE_KEY, JSON.stringify(f));
        }
      } else {
        const p = this.progress();
        const r = p[key];
        if (r && 'state' in r) {
          delete r.state;
          this.store.setItem(DA_PROGRESS_KEY, JSON.stringify(p));
        }
      }
      this.store.removeItem(oldKey(key));
    } catch {
      /* 消せなくても困らない */
    }
  }
}

/**
 * それまでの場所（joholife:data-analysis:v1:state:<キー>）にしかない記録を、§4 の記録と …:free へ写す（古い場所は残す）。
 * 問題演習の一覧の ✅ が、データ分析を開き直さなくても出るように、一覧とデータ分析のページを開いたときに呼ぶ。
 * すでに新しい場所に記録があるシナリオには、何もしない。写した数を返す。
 */
export function upgradeOldAutosave(store: (StorageLike & { readonly length: number; key(i: number): string | null }) | null): number {
  if (!store) return 0;
  let n = 0;
  try {
    const olds: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && k.startsWith(OLD_PREFIX + 'state:')) olds.push(k.slice((OLD_PREFIX + 'state:').length));
    }
    if (!olds.length) return 0;
    const p = readProgress(store as never, DA_TOOL);
    let free: FreeRecord | null = null;
    for (const key of olds) {
      let e: AutosaveEntry | null = null;
      try { e = toEntry(JSON.parse(store.getItem(oldKey(key)) ?? 'null')); } catch { e = null; }
      if (!e) continue;
      const kind = freeKindOf(key);
      if (kind) {
        free ??= (() => { try { const j = JSON.parse(store.getItem(DA_FREE_KEY) ?? 'null'); return isObject(j) ? (j as FreeRecord) : {}; } catch { return {}; } })();
        if (kind in free) continue;
        free[kind] = e;
        if (store.getItem(OLD_LAST) === key || !free.kind) free.kind = kind;
        free.savedAt ??= e.savedAt;
        n++;
        continue;
      }
      if (p[key] || !/^[a-z0-9][a-z0-9-]*$/.test(key)) continue;
      const sc = e.session.scenario as { completed?: boolean; finishedAt?: string | null } | null | undefined;
      const at = e.savedAt || undefined;
      p[key] = {
        status: sc?.completed === true ? 'done' : 'doing',
        ...(at ? { startedAt: at, updatedAt: at } : {}),
        ...(sc?.completed === true && (sc.finishedAt || at) ? { finishedAt: String(sc.finishedAt || at) } : {}),
        state: { session: e.session, draft: e.draft },
      };
      n++;
    }
    if (n) {
      store.setItem(DA_PROGRESS_KEY, JSON.stringify(p));
      if (free) store.setItem(DA_FREE_KEY, JSON.stringify(free));
    }
  } catch {
    /* 容量いっぱいなど。写せなくても、古い場所から読める */
  }
  return n;
}
