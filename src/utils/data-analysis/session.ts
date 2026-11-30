// データ分析：作業の状態・操作ログ・保存と読込（UI非依存）。
// 保存JSONには、読み込んだデータそのものは入れない（成績やアンケートなど個人情報を扱うことがあるため）。
// 形は鍵交換シミュレータの保存ファイルにそろえ（version・simulator・timestamp・mode・scenario・log）、
// 後で問題演習の提出・修了証につなげられるようにする。
//
// 2種類の調べ方がある：
//   describe    … 1つの項目の特徴（ヒストグラム・箱ひげ図・代表値・散布度）。項目は x に入る
//   correlation … 2つの項目の関係（散布図・相関係数）。項目は x・y に入る
import { findVariable, pairColumns, toNumber, isNumeric, type Dataset } from './csv.ts';
import { boxSummary, compareMeanMedian, pearson, type BoxSummary, type CenterComparison, type Correlation, type Direction } from './stats.ts';
import { SAMPLES, SCENARIOS, canFinishSentence, type Kind, type Scenario } from './scenarios.ts';

export type Mode = 'scenario' | 'free';
export type Prediction = Direction | CenterComparison;

/** 調べた記録。correlation は2つの項目、describe は1つの項目 */
export type Explored =
  | { kind?: 'correlation'; x: string; y: string; n: number; r: number; p: number; prediction: Prediction | null }
  | { kind: 'describe'; x: string; n: number; mean: number; median: number; sd: number; outliers: string[]; prediction: Prediction | null };

export interface LogEntry {
  seq: number;
  time: string;
  action: 'start' | 'load-data' | 'axes' | 'bin' | 'predict' | 'reveal' | 'outlier' | 'finish';
  [key: string]: unknown;
}

export interface ScenarioProgress {
  id: string;
  /** 主題の項目（組み合わせ）でした予想 */
  prediction: Prediction | null;
  sentence: string;
  completed: boolean;
  finishedAt: string | null;
}

export interface Describe {
  values: number[];
  labels: string[];
  box: BoxSummary;
}

export class AnalysisSession {
  mode: Mode = 'scenario';
  /** 自由モードでの調べ方 */
  freeKind: Kind = 'describe';
  scenario: ScenarioProgress | null = null;
  /** 読み込んだデータのファイル名（データ本体は保存しない） */
  dataName: string | null = null;
  dataset: Dataset | null = null;
  x: string | null = null;
  y: string | null = null;
  prediction: Prediction | null = null;
  revealed = false;
  /** 階級の幅を変えて確かめたか（describe の手順） */
  binChanged = false;
  /** 箱ひげ図でタップして見つけた外れ値の呼び名（describe の手順） */
  found: string[] = [];
  /** 読込直後（データ本体が無いとき）のための、保存時の外れ値の数 */
  private savedOutlierCount = 0;
  explored: Explored[] = [];
  log: LogEntry[] = [];
  now: () => Date;
  private seq = 0;

  constructor(now: () => Date = () => new Date(), scenarioId = 'describe-gyoza') {
    this.now = now;
    this.start('scenario', scenarioId);
  }

  private push(action: LogEntry['action'], extra: Record<string, unknown> = {}): void {
    this.log.push({ seq: ++this.seq, time: this.now().toISOString(), action, ...extra });
  }

  get scenarioDef(): Scenario | null {
    return this.scenario ? SCENARIOS[this.scenario.id] ?? null : null;
  }

  get kind(): Kind {
    return this.scenarioDef?.kind ?? this.freeKind;
  }

  private resetPair(): void {
    this.prediction = null;
    this.revealed = false;
    this.binChanged = false;
    this.found = [];
  }

  /** シナリオ（または自由モード）を始める。データは読み込んだまま残す */
  start(mode: Mode, scenarioOrKind?: string): void {
    this.mode = mode;
    if (mode === 'free') this.freeKind = scenarioOrKind === 'correlation' ? 'correlation' : 'describe';
    this.scenario = mode === 'scenario' && scenarioOrKind && SCENARIOS[scenarioOrKind]
      ? { id: scenarioOrKind, prediction: null, sentence: '', completed: false, finishedAt: null }
      : null;
    if (this.kind === 'describe') this.y = null;
    this.resetPair();
    this.push('start', { mode, scenario: this.scenario?.id ?? null, kind: this.kind });
  }

  setDataset(ds: Dataset): void {
    this.dataset = ds;
    this.dataName = ds.fileName;
    this.x = this.y = null;
    this.resetPair();
    this.push('load-data', { file: ds.fileName, rows: ds.rows.length });
  }

  /** 項目を選び直すと、その項目での予想と答え合わせはやり直し（シナリオの完了は残る） */
  setAxes(x: string | null, y: string | null = null): void {
    if (this.kind === 'describe') y = null;
    if (x === this.x && y === this.y) return;
    this.x = x || null;
    this.y = y || null;
    this.resetPair();
    this.push('axes', { x: this.x, y: this.y });
  }

  get ready(): boolean {
    const ds = this.dataset;
    if (!ds || !this.x || !findVariable(ds, this.x)) return false;
    if (this.kind === 'describe') return true;
    return !!(this.y && this.x !== this.y && findVariable(ds, this.y));
  }

  correlation(): Correlation | null {
    if (this.kind !== 'correlation' || !this.ready || !this.dataset) return null;
    const vx = findVariable(this.dataset, this.x)!, vy = findVariable(this.dataset, this.y)!;
    const { xs, ys } = pairColumns(this.dataset, vx, vy);
    try { return pearson(xs, ys); } catch { return null; }
  }

  describe(): Describe | null {
    if (this.kind !== 'describe' || !this.ready || !this.dataset) return null;
    const v = findVariable(this.dataset, this.x)!;
    const rows = this.dataset.rows.filter((r) => isNumeric(r.cells[v.index]));
    const values = rows.map((r) => toNumber(r.cells[v.index])), labels = rows.map((r) => r.label);
    try { return { values, labels, box: boxSummary(values) }; } catch { return null; }
  }

  /** 読み込んでいるのがサンプル（公開データ）か。自分のデータの名前（生徒名など）は保存JSONに入れないために使う */
  get isSampleData(): boolean {
    return !!this.dataName && Object.values(SAMPLES).some((s) => s.fileName === this.dataName);
  }

  /** データの i 番目を記録するときの呼び名。サンプルなら市の名前、自分のデータなら「N行目」 */
  keyOf(i: number, d = this.describe()): string {
    return this.isSampleData && d?.labels[i] ? d.labels[i] : `${i + 1}行目`;
  }

  /** 外れ値の呼び名（keyOf と同じ決まり） */
  outlierNames(d = this.describe()): string[] {
    return d ? d.box.outliers.map((i) => this.keyOf(i, d)) : [];
  }

  /** 階級の幅を変えた（describe の手順3） */
  changeBin(width: number): void {
    if (this.kind !== 'describe' || !this.ready) return;
    if (!this.binChanged) this.push('bin', { x: this.x, width });
    this.binChanged = true;
  }

  predict(p: Prediction): void {
    if (!this.ready || this.mode === 'free') return;
    if (this.kind === 'describe' && !this.binChanged && this.onScenarioTarget && !this.scenario?.completed) return;
    this.prediction = p;
    this.push('predict', { x: this.x, y: this.y, prediction: p });
  }

  /** シナリオで指定された項目（組み合わせ）を選んでいるか */
  get onScenarioTarget(): boolean {
    const s = this.scenarioDef;
    if (!s) return false;
    return s.kind === 'describe' ? this.x === s.x : this.x === s.x && this.y === s.y;
  }

  /** 答えを確かめる（シナリオでは、予想を選んだ後だけ） */
  reveal(): Correlation | Describe | null {
    if (this.mode === 'scenario' && !this.prediction) return null;
    const res = this.kind === 'describe' ? this.describe() : this.correlation();
    if (!res) return null;
    this.revealed = true;
    if (this.scenario && !this.scenario.completed && this.onScenarioTarget) this.scenario.prediction = this.prediction;
    this.record();
    const extra = 'r' in res ? { r: round(res.r) } : { mean: round(res.box.mean), median: round(res.box.median) };
    this.push('reveal', { x: this.x, y: this.y, prediction: this.prediction, ...extra });
    return res;
  }

  /** 箱ひげ図の外れ値をタップした（呼び名は keyOf で作る）。外れ値なら記録して true */
  markOutlier(name: string): boolean {
    if (this.kind !== 'describe' || !this.revealed && this.mode === 'scenario') return false;
    if (!this.outlierNames().includes(name)) return false;
    if (!this.found.includes(name)) {
      this.found.push(name);
      this.push('outlier', { x: this.x, name });
    }
    return true;
  }

  /** 自由モードでは、選んだらすぐ記録する（UIから呼ぶ） */
  recordFree(): void {
    if (this.mode === 'free') this.record();
  }

  private record(): void {
    if (this.kind === 'describe') {
      const d = this.describe();
      if (!d || this.explored.some((e) => e.kind === 'describe' && e.x === this.x)) return;
      this.explored.push({
        kind: 'describe', x: this.x!, n: d.box.n, mean: round(d.box.mean), median: round(d.box.median), sd: round(d.box.sd),
        outliers: this.outlierNames(d), prediction: this.mode === 'free' ? null : this.prediction,
      });
    } else {
      const c = this.correlation();
      if (!c || this.explored.some((e) => e.kind !== 'describe' && e.x === this.x && e.y === this.y)) return;
      this.explored.push({ x: this.x!, y: this.y!, n: c.n, r: round(c.r), p: +c.p.toPrecision(3), prediction: this.mode === 'free' ? null : this.prediction });
    }
  }

  /** 予想が当たっていたか */
  predictionCorrect(): boolean | null {
    if (!this.prediction || !this.revealed) return null;
    if (this.kind === 'describe') {
      const d = this.describe();
      return d ? compareMeanMedian(d.box) === this.prediction : null;
    }
    const c = this.correlation();
    return c ? (c.r >= 0.2 ? 'pos' : c.r <= -0.2 ? 'neg' : 'none') === this.prediction : null;
  }

  /** シナリオの今の手順（0始まり。全部終わったら steps.length、自由モードは -1） */
  currentStep(): number {
    const s = this.scenarioDef;
    if (!s || !this.scenario) return -1;
    if (this.scenario.completed) return s.steps.length;
    if (!this.dataName || this.dataName !== SAMPLES[s.sample]?.fileName) return 0;
    if (!this.onScenarioTarget) return 1;
    if (s.kind === 'describe') {
      if (!this.binChanged) return 2;
      if (!this.prediction || !this.revealed) return 3;
      // 外れ値は全部見つける。データが無い（読込直後）ときは保存時の記録を信じる
      const total = this.dataset ? this.outlierNames().length : this.savedOutlierCount;
      const found = this.dataset ? this.outlierNames().filter((n) => this.found.includes(n)).length : this.found.length;
      if (!total || found < total) return 4;
      return 5;
    }
    if (!this.prediction) return 2;
    if (!this.revealed) return 3;
    return 4;
  }

  finish(sentence: string): boolean {
    const s = this.scenarioDef;
    if (!this.scenario || !s || this.currentStep() !== s.steps.length - 1 || !canFinishSentence(sentence)) return false;
    this.scenario.sentence = sentence.trim();
    this.scenario.completed = true;
    this.scenario.finishedAt = this.now().toISOString();
    this.push('finish', { sentence: this.scenario.sentence });
    return true;
  }

  toJSON(): Record<string, unknown> {
    const s = this.scenarioDef;
    return {
      version: '1.0',
      simulator: 'data-analysis',
      timestamp: this.now().toISOString(),
      mode: this.mode,
      kind: this.kind,
      scenario: this.scenario && s
        ? { ...this.scenario, title: s.title, kind: s.kind, step: Math.min(this.currentStep(), s.steps.length), total: s.steps.length }
        : null,
      data: { fileName: this.dataName },
      current: { x: this.x, y: this.y, prediction: this.prediction, revealed: this.revealed, binChanged: this.binChanged, found: [...this.found],
        outlierCount: this.dataset ? this.outlierNames().length : this.savedOutlierCount },
      explored: this.explored.map((e) => ({ ...e })),
      seq: this.seq,
      log: this.log.map((e) => ({ ...e })),
    };
  }

  /** 保存データを読み込む。データ本体は入っていないので、同じファイルを読み込み直してから attachDataset する */
  load(data: any): void {
    if (!data || typeof data !== 'object' || data.simulator !== 'data-analysis') throw new Error('データ分析の保存ファイルではありません。');
    if (!data.version || !Array.isArray(data.log)) throw new Error('保存ファイルの形が正しくありません。');
    this.mode = data.mode === 'free' ? 'free' : 'scenario';
    // 古い保存ファイル（相関だけだった版）には kind が無い。そのときは相関として扱う
    this.freeKind = data.kind === 'describe' ? 'describe' : 'correlation';
    const sc = data.scenario;
    this.scenario = this.mode === 'scenario' && sc && SCENARIOS[sc.id]
      ? { id: sc.id, prediction: sc.prediction ?? null, sentence: String(sc.sentence ?? ''), completed: !!sc.completed, finishedAt: sc.finishedAt ?? null }
      : null;
    this.dataName = data.data?.fileName ?? null;
    this.dataset = null;
    const cur = data.current ?? {};
    this.x = cur.x ?? null;
    this.y = this.kind === 'describe' ? null : cur.y ?? null;
    this.prediction = cur.prediction ?? null;
    this.revealed = !!cur.revealed;
    this.binChanged = !!cur.binChanged;
    this.found = Array.isArray(cur.found) ? cur.found.map(String) : [];
    this.savedOutlierCount = Number(cur.outlierCount) || 0;
    this.explored = Array.isArray(data.explored) ? data.explored.map((e: Explored) => ({ ...e })) : [];
    this.log = data.log.map((e: LogEntry) => ({ ...e }));
    this.seq = Math.max(Number(data.seq) || 0, ...this.log.map((e) => e.seq || 0));
  }

  /** 読込の後、同じデータを読み込み直したときに使う（項目・予想は保存したときのまま） */
  attachDataset(ds: Dataset): void {
    this.dataset = ds;
    this.dataName = ds.fileName;
  }
}

const round = (v: number) => Math.round(v * 10000) / 10000;
