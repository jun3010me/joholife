// データ分析：作業の状態・操作ログ・保存と読込（UI非依存）。
// 保存JSONには、読み込んだデータそのものは入れない（成績やアンケートなど個人情報を扱うことがあるため）。
// 形は鍵交換シミュレータの保存ファイルにそろえ（version・simulator・timestamp・mode・scenario・log）、
// 後で問題演習の提出・修了証につなげられるようにする。
//
// 2種類の調べ方がある：
//   describe    … 1つの項目の特徴（ヒストグラム・箱ひげ図・代表値・散布度）。項目は x に入る。
//                  group（クラスなどの文字の列）を選ぶと、グループごとの箱ひげ図で比べる
//   correlation … 2つの項目の関係（散布図・相関係数）。項目は x・y に入る
import { findText, findVariable, pairColumns, toNumber, isNumeric, type Dataset, type RowFilter } from './csv.ts';
import { boxSummary, compareMeanMedian, pearson, quantilePosition, type BoxSummary, type CenterComparison, type Correlation, type Direction, type QuartileMethod } from './stats.ts';
import { SAMPLES, SCENARIOS, canFinishSentence, type Kind, type LessonScenario, type QuizQuestion, type ResearchScenario, type Scenario } from './scenarios.ts';
import { MAX_RESULTS, clip, emptyResearch, loadResearch, researchStep, sameResult, type ResearchField, type ResearchMethod, type ResearchResult, type ResearchState } from './research.ts';

export type Mode = 'scenario' | 'free';
/** 相関の向き・平均値と中央値の比べ方・グループ名（どのグループがいちばんか） */
export type Prediction = Direction | CenterComparison | string;
export type Decision = 'exclude' | 'keep';

/** 調べた記録。correlation は2つの項目、describe は1つの項目 */
export type Explored =
  | { kind?: 'correlation'; x: string; y: string; n: number; r: number; p: number; prediction: Prediction | null }
  | { kind: 'describe'; x: string; group?: string | null; excluded?: number; n: number; mean: number; median: number; sd: number; outliers: string[]; prediction: Prediction | null };

export interface LogEntry {
  seq: number;
  time: string;
  action: 'start' | 'load-data' | 'axes' | 'group' | 'bin' | 'predict' | 'reveal' | 'outlier' | 'exclude' | 'decide' | 'quartile'
    | 'sort' | 'build' | 'quiz' | 'finish' | 'filter' | 'method' | 'add-result' | 'remove-result';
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
  /** それぞれの値が、データの何行目（0始まり）か */
  rows: number[];
  box: BoxSummary;
}

export interface GroupStat extends Describe {
  name: string;
}

/** 箱ひげ図を組み立てる流れで見つける値 */
export type BuildPart = 'median' | 'q1' | 'q3' | 'min' | 'max';
export const BUILD_LABEL: Record<BuildPart, string> = { median: '中央値', q1: '第1四分位数', q3: '第3四分位数', min: '最小値', max: '最大値' };
export interface Built { sorted: boolean; median: boolean; q1: boolean; q3: boolean; min: boolean; max: boolean }
const NOTHING_BUILT: Built = { sorted: false, median: false, q1: false, q3: false, min: false, max: false };
export interface QuizAnswer { choice: number; correct: boolean; tries: number }
export interface TapResult { ok: boolean; part?: BuildPart; message: string }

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
  /** グループ分けに使う文字の列（describe のとき） */
  group: string | null = null;
  /** 計算から除いた行の呼び名（keyOf） */
  excluded: string[] = [];
  /** 外れ値を除くかどうかの判断（グループで比べるシナリオの手順） */
  decision: Decision | null = null;
  /** 四分位数の求め方（包括的＝QUARTILE.INC／排他的＝QUARTILE.EXC） */
  quartileMethod: QuartileMethod = 'inc';
  /** 箱ひげ図を組み立てる流れの進み具合 */
  built: Built = { ...NOTHING_BUILT };
  /** それぞれの値を、何番目のカードで見つけたか（1始まり） */
  builtAt: Partial<Record<BuildPart, number>> = {};
  /** 読み取り問題の答え */
  quiz: Record<string, QuizAnswer> = {};
  prediction: Prediction | null = null;
  revealed = false;
  /** 階級の幅を変えて確かめたか（describe の手順） */
  binChanged = false;
  /** 箱ひげ図でタップして見つけた外れ値の呼び名（describe の手順） */
  found: string[] = [];
  /** 読込直後（データ本体が無いとき）のための、保存時の外れ値の数 */
  private savedOutlierCount = 0;
  explored: Explored[] = [];
  /** 行の絞り込み（SSDSE-B の年度・都道府県など）。dataset はもう絞り込んだもの */
  rowFilter: RowFilter | null = null;
  /** ⑭自分で問いを立てて分析する：書いたこと・レポートに入れた結果 */
  research: ResearchState = emptyResearch();
  log: LogEntry[] = [];
  now: () => Date;
  private seq = 0;

  constructor(now: () => Date = () => new Date(), scenarioId = 'data-types') {
    this.now = now;
    this.start('scenario', scenarioId);
  }

  private push(action: LogEntry['action'], extra: Record<string, unknown> = {}): void {
    this.log.push({ seq: ++this.seq, time: this.now().toISOString(), action, ...extra });
  }

  get scenarioDef(): Scenario | null {
    return this.scenario ? SCENARIOS[this.scenario.id] ?? null : null;
  }

  /** 1つの項目／2つの項目のどちらの画面か（図と問題で学ぶシナリオは 'describe' 扱い。isLesson で見分ける） */
  get kind(): Kind {
    if (this.isResearch) return this.research.method === 'correlation' ? 'correlation' : 'describe';
    const k = this.scenarioDef?.kind;
    return k === 'correlation' || k === 'describe' ? k : this.freeKind;
  }

  /** 図と問題で学ぶシナリオ（量的・質的データ、標準偏差、偏差値） */
  get lessonDef(): LessonScenario | null {
    const s = this.scenarioDef;
    return s?.kind === 'lesson' ? s : null;
  }

  get isLesson(): boolean {
    return !!this.lessonDef;
  }

  /** ⑭自分で問いを立てて分析する */
  get researchDef(): ResearchScenario | null {
    const s = this.scenarioDef;
    return s?.kind === 'research' ? s : null;
  }

  get isResearch(): boolean {
    return !!this.researchDef;
  }

  /** 予想なしで、選んだらすぐ結果を見せる（自由モードと⑭） */
  get freeLike(): boolean {
    return this.mode === 'free' || this.isResearch;
  }

  /** 図と問題で学ぶシナリオで、いま取り組んでいる部分（0始まり）。データを読み込む前は -1 */
  lessonPart(): number {
    const l = this.lessonDef;
    if (!l) return -1;
    const cur = this.currentStep();
    if (cur <= 0) return -1;
    return Math.min(cur - 1, l.parts.length - 1);
  }

  private resetPair(): void {
    this.prediction = null;
    this.revealed = false;
    this.binChanged = false;
    this.found = [];
    this.decision = null;
  }

  /** シナリオ（または自由モード）を始める。データは読み込んだまま残す */
  start(mode: Mode, scenarioOrKind?: string): void {
    this.mode = mode;
    if (mode === 'free') this.freeKind = scenarioOrKind === 'correlation' ? 'correlation' : 'describe';
    this.scenario = mode === 'scenario' && scenarioOrKind && SCENARIOS[scenarioOrKind]
      ? { id: scenarioOrKind, prediction: null, sentence: '', completed: false, finishedAt: null }
      : null;
    if (this.kind === 'describe') this.y = null;
    else this.group = null;
    this.excluded = [];
    this.built = { ...NOTHING_BUILT };
    this.builtAt = {};
    this.quiz = {};
    this.research = emptyResearch();
    this.resetPair();
    this.push('start', { mode, scenario: this.scenario?.id ?? null, kind: this.kind });
  }

  setDataset(ds: Dataset): void {
    this.dataset = ds;
    this.dataName = ds.fileName;
    this.rowFilter = null;
    this.x = this.y = this.group = null;
    this.excluded = [];
    this.built = { ...NOTHING_BUILT };
    this.builtAt = {};
    this.quiz = {};
    this.resetPair();
    this.push('load-data', { file: ds.fileName, rows: ds.rows.length });
    // 組み立てる流れでは、調べる項目は決まっている（選ぶ手順はない）
    const s = this.scenarioDef;
    if (s?.kind === 'describe' && s.build && findVariable(ds, s.x)) this.x = s.x;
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

  /** グループ分けの列を選ぶ（null でグループ分けなし） */
  setGroup(g: string | null): void {
    if (this.kind !== 'describe') return;
    g = g || null;
    if (g === this.group) return;
    this.group = g;
    this.resetPair();
    this.push('group', { group: g });
  }

  get grouped(): boolean {
    return this.kind === 'describe' && !!this.group && !!this.dataset && !!findText(this.dataset, this.group);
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

  /** 計算に使う行（数値が入っていて、除いていない行）。includeExcluded なら除いた行も含める */
  private usableRows(includeExcluded = false): number[] {
    const ds = this.dataset, v = ds && findVariable(ds, this.x);
    if (!ds || !v) return [];
    return ds.rows.map((_, i) => i).filter((i) => isNumeric(ds.rows[i].cells[v.index]) && (includeExcluded || !this.excluded.includes(this.keyOf(i))));
  }

  private summarize(rows: number[]): Describe | null {
    const ds = this.dataset!, v = findVariable(ds, this.x)!;
    const values = rows.map((i) => toNumber(ds.rows[i].cells[v.index])), labels = rows.map((i) => ds.rows[i].label);
    try { return { values, labels, rows, box: boxSummary(values, this.quartileMethod) }; } catch { return null; }
  }

  /** 1つの項目の全体（除いた行は入れない。includeExcluded なら入れる） */
  describe(includeExcluded = false): Describe | null {
    if (this.kind !== 'describe' || !this.ready || !this.dataset) return null;
    return this.summarize(this.usableRows(includeExcluded));
  }

  /** グループごとの統計（グループ分けしていなければ null） */
  groups(includeExcluded = false): GroupStat[] | null {
    if (!this.grouped || !this.ready) return null;
    const ds = this.dataset!, t = findText(ds, this.group)!;
    const by = new Map<string, number[]>();
    for (const i of this.usableRows(includeExcluded)) {
      const g = (ds.rows[i].cells[t.index] ?? '').trim() || '（空欄）';
      by.set(g, [...(by.get(g) ?? []), i]);
    }
    return [...by.keys()].sort((a, b) => a.localeCompare(b, 'ja'))
      .map((name) => ({ name, ...this.summarize(by.get(name)!) } as GroupStat))
      .filter((g) => g.box);
  }

  /** グループ別のとき、平均値・中央値がいちばん高いグループ（includeExcluded なら、除く前のデータで） */
  topGroups(includeExcluded = false): { mean: string; median: string } | null {
    const gs = this.groups(includeExcluded);
    if (!gs?.length) return null;
    const top = (f: (g: GroupStat) => number) => gs.reduce((a, b) => (f(b) > f(a) ? b : a)).name;
    return { mean: top((g) => g.box.mean), median: top((g) => g.box.median) };
  }

  /** 読み込んでいるのがサンプル（公開データ）か。自分のデータの名前（生徒名など）は保存JSONに入れないために使う */
  get isSampleData(): boolean {
    return !!this.dataName && Object.values(SAMPLES).some((s) => s.fileName === this.dataName);
  }

  /** データの i 行目（0始まり）を記録するときの呼び名。サンプルなら市の名前・生徒番号、自分のデータなら「N行目」 */
  keyOf(row: number): string {
    const label = this.dataset?.rows[row]?.label;
    return this.isSampleData && label ? label : `${row + 1}行目`;
  }

  /** 外れ値の行（0始まり）。グループ別ならグループごとの箱ひげ図での外れ値。除いた行も含めて判定する */
  outlierRows(): number[] {
    const gs = this.groups(true);
    if (gs) return gs.flatMap((g) => g.box.outliers.map((i) => g.rows[i]));
    const d = this.describe(true);
    return d ? d.box.outliers.map((i) => d.rows[i]) : [];
  }

  /** 外れ値の呼び名（keyOf と同じ決まり） */
  outlierNames(): string[] {
    return this.outlierRows().map((r) => this.keyOf(r));
  }

  /** 階級の幅を変えた（describe の手順3） */
  changeBin(width: number): void {
    if (this.kind !== 'describe' || !this.ready) return;
    if (!this.binChanged) this.push('bin', { x: this.x, width });
    this.binChanged = true;
  }

  /** 四分位数の求め方を変える */
  setQuartileMethod(m: QuartileMethod): void {
    if (m === this.quartileMethod) return;
    this.quartileMethod = m;
    this.push('quartile', { method: m });
  }

  // ---- 箱ひげ図を組み立てる流れ ----

  get isBuild(): boolean {
    const s = this.scenarioDef;
    return s?.kind === 'describe' && !!s.build;
  }

  /** 小さい順に並べた行（同じ値はもとの順） */
  sortedRows(): number[] {
    const d = this.describe(true);
    if (!d) return [];
    return d.rows.map((r, i) => ({ r, v: d.values[i], i })).sort((a, b) => a.v - b.v || a.i - b.i).map((x) => x.r);
  }

  sortPoints(): void {
    if (!this.isBuild || !this.ready || this.built.sorted) return;
    this.built.sorted = true;
    this.push('sort', {});
  }

  /** その値は、小さい順に並べた何番目か（1始まり）。番目が小数なら前後の2つ */
  expectedRanks(part: BuildPart): number[] {
    const n = this.sortedRows().length;
    if (part === 'min') return [1];
    if (part === 'max') return [n];
    const q = part === 'q1' ? 0.25 : part === 'q3' ? 0.75 : 0.5;
    const pos = Math.min(n, Math.max(1, quantilePosition(n, q, this.quartileMethod)));
    return [...new Set([Math.floor(pos), Math.ceil(pos)])];
  }

  /** 今の手順で見つけるもの */
  awaitedParts(): BuildPart[] {
    const b = this.built;
    if (!b.sorted) return [];
    if (!b.median) return ['median'];
    if (!b.q1 || !b.q3) return (['q1', 'q3'] as BuildPart[]).filter((p) => !b[p]);
    if (!b.min || !b.max) return (['min', 'max'] as BuildPart[]).filter((p) => !b[p]);
    return [];
  }

  /** 小さい順の rank 番目（1始まり）をタップした */
  tapRank(rank: number): TapResult {
    const parts = this.awaitedParts();
    if (!parts.length) return { ok: false, message: this.built.sorted ? '' : 'まず小さい順に並べよう。' };
    const hit = parts.find((p) => this.expectedRanks(p).includes(rank));
    if (hit) {
      this.built[hit] = true;
      this.builtAt[hit] = rank;
      this.push('build', { part: hit, rank });
      return { ok: true, part: hit, message: `${BUILD_LABEL[hit]}は${rank}番目の人の点数です。` };
    }
    // ヒント：いちばん近い目標と比べて、左右どちらにあるか
    const n = this.sortedRows().length;
    const target = parts.map((p) => ({ p, r: this.expectedRanks(p)[0] })).sort((a, b) => Math.abs(a.r - rank) - Math.abs(b.r - rank))[0];
    const where = rank < target.r ? 'もっと右（点数が大きいほう）' : 'もっと左（点数が小さいほう）';
    const extra = target.p === 'median' ? `${n}人の真ん中は何番目かな。`
      : target.p === 'q1' ? '中央値より前の半分の、真ん中だよ。'
      : target.p === 'q3' ? '中央値より後ろの半分の、真ん中だよ。' : '';
    return { ok: false, message: `${BUILD_LABEL[target.p]}は${where}にあるよ。${extra}` };
  }

  get allBuilt(): boolean {
    const b = this.built;
    return b.sorted && b.median && b.q1 && b.q3 && b.min && b.max;
  }

  /** シナリオの問題を探す（箱ひげ図を組み立てる流れの読み取り問題、または図と問題で学ぶシナリオの問題） */
  private findQuestion(id: string): { q: QuizQuestion; part: number } | null {
    const s = this.scenarioDef;
    if (s?.kind === 'describe') {
      const q = s.build?.questions.find((x) => x.id === id);
      return q ? { q, part: 0 } : null;
    }
    if (s?.kind === 'lesson') {
      for (let i = 0; i < s.parts.length; i++) {
        const q = s.parts[i].questions.find((x) => x.id === id);
        if (q) return { q, part: i };
      }
    }
    return null;
  }

  /** 問題に答える。箱ひげ図の読み取り問題は全問正解でシナリオ完了（図と問題で学ぶシナリオは、最後に一文を書いて完了） */
  answerQuiz(id: string, choice: number): boolean {
    const s = this.scenarioDef, found = this.findQuestion(id);
    const open = this.isLesson ? found !== null && found.part <= this.lessonPart() : this.allBuilt;
    const q = found?.q;
    if (!q || !open || this.quiz[id]?.correct) return !!this.quiz[id]?.correct;
    const correct = choice === q.answer;
    this.quiz[id] = { choice, correct, tries: (this.quiz[id]?.tries ?? 0) + 1 };
    this.push('quiz', { id, choice, correct });
    const all = s!.kind === 'describe' && !!s!.build?.questions.every((x) => this.quiz[x.id]?.correct);
    if (all && this.scenario && !this.scenario.completed) {
      this.scenario.completed = true;
      this.scenario.finishedAt = this.now().toISOString();
      this.push('finish', { quiz: true });
    }
    return correct;
  }

  predict(p: Prediction): void {
    if (!this.ready || this.freeLike) return;
    const s = this.scenarioDef;
    if (s?.kind === 'describe' && !s.group && !this.binChanged && this.onScenarioTarget && !this.scenario?.completed) return;
    if (this.grouped && !this.groups()?.some((g) => g.name === p)) return;
    this.prediction = p;
    this.push('predict', { x: this.x, y: this.y, prediction: p });
  }

  /** シナリオで指定された項目（組み合わせ）を選んでいるか */
  get onScenarioTarget(): boolean {
    const s = this.scenarioDef;
    if (!s || s.kind === 'lesson' || s.kind === 'research') return false;
    return s.kind === 'describe' ? this.x === s.x && (this.group ?? undefined) === s.group : this.x === s.x && this.y === s.y;
  }

  /** 答えを確かめる（シナリオでは、予想を選んだ後だけ） */
  reveal(): Correlation | Describe | null {
    if (!this.freeLike && !this.prediction) return null;
    const res = this.kind === 'describe' ? this.describe() : this.correlation();
    if (!res) return null;
    this.revealed = true;
    if (this.scenario && !this.scenario.completed && this.onScenarioTarget) this.scenario.prediction = this.prediction;
    this.record();
    const top = this.topGroups();
    const extra = 'r' in res ? { r: round(res.r) } : top ? { group: this.group, topMean: top.mean, topMedian: top.median } : { mean: round(res.box.mean), median: round(res.box.median) };
    this.push('reveal', { x: this.x, y: this.y, prediction: this.prediction, ...extra });
    return res;
  }

  /** 箱ひげ図の外れ値をタップした（呼び名は keyOf で作る）。外れ値なら記録して true */
  markOutlier(name: string): boolean {
    if (this.kind !== 'describe' || !this.revealed && !this.freeLike) return false;
    if (!this.outlierNames().includes(name)) return false;
    if (!this.found.includes(name)) {
      this.found.push(name);
      this.push('outlier', { x: this.x, name });
    }
    return true;
  }

  /** 行を計算から除く／戻す（呼び名で指定） */
  setExcluded(name: string, on: boolean): void {
    if (this.kind !== 'describe') return;
    const has = this.excluded.includes(name);
    if (on === has) return;
    this.excluded = on ? [...this.excluded, name] : this.excluded.filter((n) => n !== name);
    this.push('exclude', { name, on });
  }

  /** 見つけた外れ値を、計算から除くか・入れたままにするかを決める */
  decide(d: Decision): void {
    if (this.kind !== 'describe' || !this.found.length) return;
    for (const n of this.found) this.setExcluded(n, d === 'exclude');
    this.decision = d;
    this.push('decide', { decision: d, names: [...this.found] });
  }

  /** 自由モードでは、選んだらすぐ記録する（UIから呼ぶ） */
  recordFree(): void {
    if (this.freeLike) this.record();
  }

  private record(): void {
    if (this.kind === 'describe') {
      const d = this.describe();
      if (!d || this.explored.some((e) => e.kind === 'describe' && e.x === this.x && (e.group ?? null) === this.group)) return;
      this.explored.push({
        kind: 'describe', x: this.x!, group: this.group, excluded: this.excluded.length, n: d.box.n, mean: round(d.box.mean), median: round(d.box.median), sd: round(d.box.sd),
        outliers: this.outlierNames(), prediction: this.freeLike ? null : this.prediction,
      });
    } else {
      const c = this.correlation();
      if (!c || this.explored.some((e) => e.kind !== 'describe' && e.x === this.x && e.y === this.y)) return;
      this.explored.push({ x: this.x!, y: this.y!, n: c.n, r: round(c.r), p: +c.p.toPrecision(3), prediction: this.freeLike ? null : this.prediction });
    }
  }

  /** 予想が当たっていたか */
  predictionCorrect(): boolean | null {
    if (!this.prediction || !this.revealed) return null;
    if (this.kind === 'describe') {
      if (this.grouped) return null;   // どのグループがいちばんかは、平均値と中央値で答えが分かれることがある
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
    if (s.kind === 'research') return researchStep(this.research, this.researchDataLoaded, this.scenario.completed, s.steps.length);
    if (this.scenario.completed) return s.steps.length;
    if (!this.dataName || this.dataName !== SAMPLES[s.sample]?.fileName) return 0;
    if (s.kind === 'lesson') {
      const i = s.parts.findIndex((p) => p.questions.some((q) => !this.quiz[q.id]?.correct));
      return i < 0 ? s.parts.length + 1 : i + 1;
    }
    if (!this.onScenarioTarget) return 1;
    const total = this.dataset ? this.outlierNames().length : this.savedOutlierCount;
    const found = this.dataset ? this.outlierNames().filter((n) => this.found.includes(n)).length : this.found.length;
    if (s.kind === 'describe' && s.build) {
      const b = this.built;
      if (!b.sorted) return 1;
      if (!b.median) return 2;
      if (!b.q1 || !b.q3) return 3;
      if (!b.min || !b.max) return 4;
      return 5;
    }
    if (s.kind === 'describe' && s.group) {
      if (!this.prediction || !this.revealed) return 2;
      if (!total || found < total) return 3;
      if (!this.decision) return 4;
      return 5;
    }
    if (s.kind === 'describe') {
      if (!this.binChanged) return 2;
      if (!this.prediction || !this.revealed) return 3;
      // 外れ値は全部見つける。データが無い（読込直後）ときは保存時の記録を信じる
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

  // ---- ⑭自分で問いを立てて分析する ----

  /** ⑭で使えるデータ（読み込みボタンを出すもの）を読み込んだか */
  get researchDataLoaded(): boolean {
    const r = this.researchDef;
    return !!r && !!this.dataName && r.samples.some((id) => SAMPLES[id]?.fileName === this.dataName);
  }

  /** テーマ・仮説などを書く（打っている途中も呼ぶので、ログには残さない） */
  setResearch(field: ResearchField, value: string): void {
    if (!this.isResearch) return;
    this.research[field] = clip(field, value);
  }

  /** 調べ方を選ぶ。選び直すと、項目の選択はやり直し（レポートに入れた結果は残す） */
  chooseMethod(m: ResearchMethod): void {
    if (!this.isResearch || this.research.method === m) return;
    this.research.method = m;
    this.x = this.y = this.group = null;
    this.excluded = [];
    this.resetPair();
    this.push('method', { method: m });
  }

  /** 行を絞り込む（ds は絞り込んだデータ）。項目の選択はそのまま、除いた行はやり直し */
  setFilter(f: RowFilter | null, ds: Dataset): void {
    this.rowFilter = f;
    this.dataset = ds;
    this.excluded = [];
    this.resetPair();
    this.push('filter', { filter: f, rows: ds.rows.length });
  }

  /** いまの分析の結果を、レポートに入れる。入れられないときは理由を返す */
  addResult(res: ResearchResult): string | null {
    if (!this.isResearch) return 'このシナリオでは使えません。';
    const list = this.research.results;
    if (list.some((x) => sameResult(x, res))) return 'この分析は、もうレポートに入っています。';
    if (list.length >= MAX_RESULTS) return `レポートに入れられる結果は${MAX_RESULTS}つまでです。入れ替えるときは、入っている結果を外してから入れよう。`;
    list.push(res);
    this.push('add-result', { kind: res.kind, x: res.x, y: res.kind === 'correlation' ? res.y : null, filter: res.filter });
    return null;
  }

  removeResult(i: number): void {
    if (!this.isResearch || !this.research.results[i]) return;
    const [r] = this.research.results.splice(i, 1);
    this.push('remove-result', { kind: r.kind, x: r.x });
  }

  /** 全部書けていれば完成にする */
  completeResearch(): boolean {
    const s = this.researchDef;
    if (!s || !this.scenario || this.scenario.completed) return false;
    if (this.currentStep() !== s.steps.length - 1) return false;
    this.scenario.completed = true;
    this.scenario.finishedAt = this.now().toISOString();
    this.push('finish', { research: true, results: this.research.results.length });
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
      quartileMethod: this.quartileMethod,
      scenario: this.scenario && s
        ? { ...this.scenario, title: s.title, kind: s.kind, step: Math.min(this.currentStep(), s.steps.length), total: s.steps.length }
        : null,
      data: { fileName: this.dataName },
      current: { built: { ...this.built }, builtAt: { ...this.builtAt }, quiz: JSON.parse(JSON.stringify(this.quiz)), x: this.x, y: this.y, group: this.group, excluded: [...this.excluded], decision: this.decision, prediction: this.prediction, revealed: this.revealed, binChanged: this.binChanged, found: [...this.found],
        outlierCount: this.dataset ? this.outlierNames().length : this.savedOutlierCount },
      explored: this.explored.map((e) => ({ ...e })),
      rowFilter: this.rowFilter ? { ...this.rowFilter } : null,
      ...(this.isResearch ? { research: JSON.parse(JSON.stringify(this.research)) } : {}),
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
    this.group = this.kind === 'describe' ? cur.group ?? null : null;
    this.excluded = Array.isArray(cur.excluded) ? cur.excluded.map(String) : [];
    this.decision = cur.decision === 'exclude' || cur.decision === 'keep' ? cur.decision : null;
    this.quartileMethod = data.quartileMethod === 'exc' ? 'exc' : 'inc';
    this.built = { ...NOTHING_BUILT, ...(cur.built ?? {}) };
    this.builtAt = cur.builtAt && typeof cur.builtAt === 'object' ? { ...cur.builtAt } : {};
    this.quiz = cur.quiz && typeof cur.quiz === 'object' ? JSON.parse(JSON.stringify(cur.quiz)) : {};
    this.prediction = cur.prediction ?? null;
    this.revealed = !!cur.revealed;
    this.binChanged = !!cur.binChanged;
    this.found = Array.isArray(cur.found) ? cur.found.map(String) : [];
    this.savedOutlierCount = Number(cur.outlierCount) || 0;
    this.explored = Array.isArray(data.explored) ? data.explored.map((e: Explored) => ({ ...e })) : [];
    const rf = data.rowFilter;
    this.rowFilter = rf && typeof rf.col === 'string' && typeof rf.value === 'string' ? { col: rf.col, value: rf.value } : null;
    this.research = this.isResearch ? loadResearch(data.research) : emptyResearch();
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
