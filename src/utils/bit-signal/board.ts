// 豆電球の合図シミュレータ：電球の並びと、見つけた合図（UI非依存）
// 電球は左がいちばん新しい（「＋」で左に1個足す）。2進数の桁と同じ向きにしておくと、
// 前の合図の全部に「新しい電球が消えている／ついている」の2通りがつくのが、そのまま見える。
//   key は光り方を 1（ついている）と 0（消えている）で書いた文字列。'101' なら左と右がついている。

export const MIN_BULBS = 1;
export const MAX_BULBS = 8;
/** 「全部の光り方を見る」で、小さい丸にして詰めて並べる電球の数（7個で128通り、8個で256通り） */
export const DENSE_FROM = 7;

/** 電球 n 個で送れる合図の数（2の n 乗） */
export const patternCount = (n: number): number => 2 ** n;

/** need 通りの合図を送るのに必要な、いちばん少ない電球の数 */
export function minBulbs(need: number): number {
  let n = MIN_BULBS;
  while (patternCount(n) < need) n++;
  return n;
}

export const keyOf = (bulbs: boolean[]): string => bulbs.map((b) => (b ? '1' : '0')).join('');

/** 電球 n 個の光り方を全部、2進数で数える順に並べる（000, 001, 010, …） */
export function allPatterns(n: number): string[] {
  return Array.from({ length: patternCount(n) }, (_, i) => i.toString(2).padStart(n, '0'));
}

export type RegisterResult = 'new' | 'dup';

export class Board {
  bulbs: boolean[];
  /** いまの電球の数で、合図に決めた光り方（決めた順） */
  found: string[] = [];
  /** 全部の合図を見つけた電球の数 */
  complete: number[] = [];
  /** 「全部の光り方を見る」で見た電球の数 */
  revealed: number[] = [];

  constructor(count = 1) {
    this.bulbs = Array.from({ length: clamp(count) }, () => false);
  }

  get count(): number {
    return this.bulbs.length;
  }

  get key(): string {
    return keyOf(this.bulbs);
  }

  get total(): number {
    return patternCount(this.count);
  }

  get foundAll(): boolean {
    return this.found.length === this.total;
  }

  /** 電球の数を変える。右側の電球の光り方は残し、見つけた合図は数え直す。変わったら true */
  setCount(n: number): boolean {
    const c = clamp(n);
    if (c === this.count) return false;
    if (c > this.count) this.bulbs = [...Array.from({ length: c - this.count }, () => false), ...this.bulbs];
    else this.bulbs = this.bulbs.slice(this.count - c);
    this.found = [];
    return true;
  }

  toggle(i: number): void {
    if (i >= 0 && i < this.count) this.bulbs[i] = !this.bulbs[i];
  }

  /** いまの光り方を合図に決める。もう使っている光り方なら 'dup' */
  register(): RegisterResult {
    const k = this.key;
    if (this.found.includes(k)) return 'dup';
    this.found.push(k);
    if (this.foundAll && !this.complete.includes(this.count)) this.complete.push(this.count);
    return 'new';
  }

  /** 見つけた合図を消す（電球の数はそのまま） */
  clearFound(): void {
    this.found = [];
  }

  /** まだ見つけていない光り方（2進数の順） */
  missing(): string[] {
    return allPatterns(this.count).filter((k) => !this.found.includes(k));
  }

  reveal(): void {
    if (!this.revealed.includes(this.count)) this.revealed.push(this.count);
  }

  /** 電球の数と合図の数の表に出してよい数（全部見つけたか、全部見たもの） */
  known(): number[] {
    return [...new Set([...this.complete, ...this.revealed])].sort((a, b) => a - b);
  }
}

function clamp(n: number): number {
  return Math.min(MAX_BULBS, Math.max(MIN_BULBS, Math.round(Number.isFinite(n) ? n : MIN_BULBS)));
}
