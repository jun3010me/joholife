// データ分析：作業の状態・操作ログ・保存と読込（UI非依存）。
// 保存JSONには、読み込んだデータそのものは入れない（成績やアンケートなど個人情報を扱うことがあるため）。
// 形は鍵交換シミュレータの保存ファイルにそろえ（version・simulator・timestamp・mode・scenario・log）、
// 後で問題演習の提出・修了証につなげられるようにする。
import { findVariable, pairColumns, type Dataset } from './csv.ts';
import { pearson, type Correlation, type Direction } from './stats.ts';
import { SAMPLES, SCENARIOS, canFinishSentence, type Scenario } from './scenarios.ts';

export type Mode = 'scenario' | 'free';

export interface Explored {
  x: string;
  y: string;
  n: number;
  r: number;
  p: number;
  /** その組み合わせを確かめる前にした予想（自由モードでは null） */
  prediction: Direction | null;
}

export interface LogEntry {
  seq: number;
  time: string;
  action: 'start' | 'load-data' | 'axes' | 'predict' | 'reveal' | 'finish';
  [key: string]: unknown;
}

export interface ScenarioProgress {
  id: string;
  /** 主題の組み合わせでの予想 */
  prediction: Direction | null;
  sentence: string;
  completed: boolean;
  finishedAt: string | null;
}

export class AnalysisSession {
  mode: Mode = 'scenario';
  scenario: ScenarioProgress | null = null;
  /** 読み込んだデータのファイル名（データ本体は保存しない） */
  dataName: string | null = null;
  dataset: Dataset | null = null;
  x: string | null = null;
  y: string | null = null;
  prediction: Direction | null = null;
  revealed = false;
  explored: Explored[] = [];
  log: LogEntry[] = [];
  private seq = 0;

  now: () => Date;

  constructor(now: () => Date = () => new Date()) {
    this.now = now;
    this.start('scenario', 'corr-spending');
  }

  private push(action: LogEntry['action'], extra: Record<string, unknown> = {}): void {
    this.log.push({ seq: ++this.seq, time: this.now().toISOString(), action, ...extra });
  }

  get scenarioDef(): Scenario | null {
    return this.scenario ? SCENARIOS[this.scenario.id] ?? null : null;
  }

  /** シナリオ（または自由モード）を始める。データは読み込んだまま残す */
  start(mode: Mode, scenarioId?: string): void {
    this.mode = mode;
    this.scenario = mode === 'scenario' && scenarioId && SCENARIOS[scenarioId]
      ? { id: scenarioId, prediction: null, sentence: '', completed: false, finishedAt: null }
      : null;
    this.prediction = null;
    this.revealed = false;
    this.push('start', { mode, scenario: this.scenario?.id ?? null });
  }

  setDataset(ds: Dataset): void {
    this.dataset = ds;
    this.dataName = ds.fileName;
    this.x = this.y = null;
    this.prediction = null;
    this.revealed = false;
    this.push('load-data', { file: ds.fileName, rows: ds.rows.length });
  }

  /** 軸を選び直すと、その組み合わせの予想と答え合わせはやり直し（シナリオの完了は残る） */
  setAxes(x: string | null, y: string | null): void {
    if (x === this.x && y === this.y) return;
    this.x = x || null;
    this.y = y || null;
    this.prediction = null;
    this.revealed = false;
    this.push('axes', { x: this.x, y: this.y });
  }

  get ready(): boolean {
    return !!(this.dataset && this.x && this.y && this.x !== this.y && findVariable(this.dataset, this.x) && findVariable(this.dataset, this.y));
  }

  correlation(): Correlation | null {
    if (!this.ready || !this.dataset) return null;
    const vx = findVariable(this.dataset, this.x)!, vy = findVariable(this.dataset, this.y)!;
    const { xs, ys } = pairColumns(this.dataset, vx, vy);
    try { return pearson(xs, ys); } catch { return null; }
  }

  predict(d: Direction): void {
    if (!this.ready || this.mode === 'free') return;
    this.prediction = d;
    this.push('predict', { x: this.x, y: this.y, prediction: d });
  }

  get onScenarioPair(): boolean {
    const s = this.scenarioDef;
    return !!s && this.x === s.x && this.y === s.y;
  }

  /** 相関係数を確かめる（シナリオでは、予想を選んだ後だけ） */
  reveal(): Correlation | null {
    if (this.mode === 'scenario' && !this.prediction) return null;
    const c = this.correlation();
    if (!c) return null;
    this.revealed = true;
    if (this.scenario && !this.scenario.completed && this.onScenarioPair) this.scenario.prediction = this.prediction;
    this.record(c);
    this.push('reveal', { x: this.x, y: this.y, r: round(c.r), prediction: this.prediction });
    return c;
  }

  /** 自由モードでは、選んだらすぐ記録する（UIから呼ぶ） */
  recordFree(): void {
    if (this.mode !== 'free') return;
    const c = this.correlation();
    if (c) this.record(c);
  }

  private record(c: Correlation): void {
    if (this.explored.some((e) => e.x === this.x && e.y === this.y)) return;
    this.explored.push({ x: this.x!, y: this.y!, n: c.n, r: round(c.r), p: +c.p.toPrecision(3), prediction: this.mode === 'free' ? null : this.prediction });
  }

  /** シナリオの今の手順（0始まり。全部終わったら steps.length、自由モードは -1） */
  currentStep(): number {
    const s = this.scenarioDef;
    if (!s || !this.scenario) return -1;
    if (this.scenario.completed) return s.steps.length;
    if (!this.dataName || this.dataName !== this.sampleFile()) return 0;
    if (!this.onScenarioPair) return 1;
    if (!this.prediction) return 2;
    if (!this.revealed) return 3;
    return 4;
  }

  private sampleFile(): string | null {
    const s = this.scenarioDef;
    return s ? SAMPLES[s.sample]?.fileName ?? null : null;
  }

  finish(sentence: string): boolean {
    if (!this.scenario || this.currentStep() !== 4 || !canFinishSentence(sentence)) return false;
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
      scenario: this.scenario && s
        ? { ...this.scenario, title: s.title, step: Math.min(this.currentStep(), s.steps.length), total: s.steps.length }
        : null,
      data: { fileName: this.dataName },
      current: { x: this.x, y: this.y, prediction: this.prediction, revealed: this.revealed },
      explored: this.explored.map((e) => ({ ...e })),
      seq: this.seq,
      log: this.log.map((e) => ({ ...e })),
    };
  }

  /** 保存データを読み込む。データ本体は入っていないので、同じファイルを読み込み直してから setDataset する */
  load(data: any): void {
    if (!data || typeof data !== 'object' || data.simulator !== 'data-analysis') throw new Error('データ分析の保存ファイルではありません。');
    if (!data.version || !Array.isArray(data.log)) throw new Error('保存ファイルの形が正しくありません。');
    this.mode = data.mode === 'free' ? 'free' : 'scenario';
    const sc = data.scenario;
    this.scenario = this.mode === 'scenario' && sc && SCENARIOS[sc.id]
      ? { id: sc.id, prediction: sc.prediction ?? null, sentence: String(sc.sentence ?? ''), completed: !!sc.completed, finishedAt: sc.finishedAt ?? null }
      : null;
    this.dataName = data.data?.fileName ?? null;
    this.dataset = null;
    this.x = data.current?.x ?? null;
    this.y = data.current?.y ?? null;
    this.prediction = data.current?.prediction ?? null;
    this.revealed = !!data.current?.revealed;
    this.explored = Array.isArray(data.explored) ? data.explored.map((e: Explored) => ({ ...e })) : [];
    this.log = data.log.map((e: LogEntry) => ({ ...e }));
    this.seq = Math.max(Number(data.seq) || 0, ...this.log.map((e) => e.seq || 0));
  }

  /** 読込の後、同じデータを読み込み直したときに使う（軸・予想は保存時のまま） */
  attachDataset(ds: Dataset): void {
    this.dataset = ds;
    this.dataName = ds.fileName;
  }
}

const round = (v: number) => Math.round(v * 10000) / 10000;
