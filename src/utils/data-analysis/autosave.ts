// データ分析：この端末（ブラウザ）への自動保存。
// シナリオごとに、保存JSONと同じ形（AnalysisSession.toJSON()）と書きかけの一文をしまっておく。
// 読み込んだデータそのものは入れない（保存JSONと同じ決まり）。
// 「💾 保存」で作るJSONファイルの代わりではなく、うっかりシナリオを切り替えたり、
// ページを閉じたりしても、続きから再開できるようにするためのもの。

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

const PREFIX = 'joholife:data-analysis:v1:';
const LAST = PREFIX + 'last';
const entryKey = (key: string) => PREFIX + 'state:' + key;

/** 使えるときだけ localStorage を返す（プライベートモードなどでは null） */
export function getStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = PREFIX + 'probe';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export class Autosave {
  private readonly store: StorageLike | null;

  constructor(store: StorageLike | null) {
    this.store = store;
  }

  get available(): boolean {
    return !!this.store;
  }

  /** シナリオ（または自由モード）の状態をしまう。しまえなかったら false */
  save(key: string, session: Record<string, unknown>, draft: string, now = new Date()): boolean {
    if (!this.store) return false;
    const entry: AutosaveEntry = { session, draft, savedAt: now.toISOString() };
    try {
      this.store.setItem(entryKey(key), JSON.stringify(entry));
      this.store.setItem(LAST, key);
      return true;
    } catch {
      return false;   // 容量いっぱいなど
    }
  }

  /** しまってある状態。無い・壊れているときは null */
  load(key: string): AutosaveEntry | null {
    if (!this.store) return null;
    try {
      const raw = this.store.getItem(entryKey(key));
      if (!raw) return null;
      const e = JSON.parse(raw);
      if (!e || typeof e !== 'object' || !e.session || typeof e.session !== 'object') return null;
      return { session: e.session, draft: typeof e.draft === 'string' ? e.draft : '', savedAt: String(e.savedAt ?? '') };
    } catch {
      return null;
    }
  }

  /** 最後に取り組んでいたシナリオ（または自由モード）のキー */
  lastKey(): string | null {
    try {
      return this.store?.getItem(LAST) ?? null;
    } catch {
      return null;
    }
  }

  /** 最初からやり直すときに消す */
  remove(key: string): void {
    try {
      this.store?.removeItem(entryKey(key));
    } catch {
      /* 消せなくても困らない */
    }
  }
}
