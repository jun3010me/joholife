// 問題演習「語句スライド」：語句を1枚ずつスライドで見て、最後に確認問題（通常の問題演習）へ進む。
// データは word-slides-data.ts。ほかの問題演習に影響しないよう、独立したファイルにしている。
import { browserStorage } from '../../utils/joholife-storage/keys.ts';
import { readQuizPass } from '../../utils/joholife-storage/quiz-record.ts';
import { deckById, type WordDeck } from './word-slides-data.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const md = (t: string) => esc(t).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

export function mountWordSlides(): void {
  const root = document.getElementById('ws-app');
  const deck = deckById(root?.dataset.deck ?? '');
  if (!root || !deck) return;
  new Viewer(root, deck);
}

class Viewer {
  /** -1 = はじめ、slides.length = まとめ */
  index = -1;
  private touchX: number | null = null;
  private touchY = 0;

  constructor(private root: HTMLElement, private deck: WordDeck) {
    const start = Number(new URLSearchParams(location.search).get('slide'));
    if (start >= 1 && start <= deck.slides.length) this.index = start - 1;
    this.render();
    document.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return;
      if (e.key === 'ArrowRight') this.go(this.index + 1);
      if (e.key === 'ArrowLeft') this.go(this.index - 1);
    });
    root.addEventListener('touchstart', (e) => { this.touchX = e.touches[0].clientX; this.touchY = e.touches[0].clientY; }, { passive: true });
    root.addEventListener('touchend', (e) => {
      if (this.touchX === null) return;
      const dx = e.changedTouches[0].clientX - this.touchX;
      const dy = e.changedTouches[0].clientY - this.touchY;
      this.touchX = null;
      // 図の横スクロールと区別するため、横に大きく動かしたときだけめくる
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && !(e.target as HTMLElement)?.closest('.ws-tblwrap, .ws-code')) {
        this.go(this.index + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
  }

  private go(i: number) {
    const n = Math.max(-1, Math.min(this.deck.slides.length, i));
    if (n === this.index) return;
    this.index = n;
    this.render();
    this.root.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  private render() {
    const d = this.deck;
    if (this.index < 0) this.renderStart();
    else if (this.index >= d.slides.length) this.renderSummary();
    else this.renderSlide();
    this.root.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => (b.onclick = () => this.go(Number(b.dataset.go))));
  }

  private renderStart() {
    const d = this.deck;
    this.root.innerHTML = `
      <div class="ws-card ws-start">
        <div class="ws-icon">${d.icon}</div>
        <h1 class="ws-title">${esc(d.title)}</h1>
        <p class="ws-lead">${esc(d.lead)}</p>
        <p class="ws-meta">スライド ${d.slides.length}枚 → 確認問題 ・ 約${d.estimatedTime}分</p>
        <div class="ws-chips" aria-label="このスライドで学ぶ語句">
          ${d.slides.map((s, i) => `<button class="ws-chip" data-go="${i}">${esc(s.term)}</button>`).join('')}
        </div>
        <button class="btn btn-primary ws-big" data-go="0">スライドを始める ▶</button>
        <p class="ws-skip"><a href="/quiz/${d.checkId}">${readQuizPass(browserStorage(), d.checkId) ? '✅ 合格しています。修了証をもう一度出す →' : 'もう覚えた人は、確認問題へ →'}</a></p>
      </div>`;
  }

  private renderSlide() {
    const d = this.deck;
    const i = this.index;
    const s = d.slides[i];
    const n = d.slides.length;
    this.root.innerHTML = `
      <div class="ws-top">
        <button class="ws-back" data-go="-1" aria-label="はじめのページへ">☰ 語句一覧</button>
        <span class="ws-count">${i + 1} / ${n}</span>
      </div>
      <div class="ws-bar" role="progressbar" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${i + 1}"><i style="width:${((i + 1) / n) * 100}%"></i></div>
      <article class="ws-card ws-slide" aria-live="polite">
        <h2 class="ws-term">${esc(s.term)}</h2>
        ${s.sub ? `<div class="ws-sub">${esc(s.sub)}</div>` : ''}
        <div class="ws-one"><span class="ws-tag">ひとことで</span>${md(s.one)}</div>
        ${s.fig ? `<div class="ws-fig">${s.fig}</div>` : ''}
        ${s.body ? `<p class="ws-body">${md(s.body)}</p>` : ''}
        ${s.tip ? `<div class="ws-tip"><span class="ws-tag ws-tag-tip">たとえば</span>${md(s.tip)}</div>` : ''}
        ${s.tryIt ? `<a class="ws-try" href="${s.tryIt.href}" target="_blank" rel="noopener noreferrer">🧪 ${esc(s.tryIt.label)} ↗</a>` : ''}
      </article>
      <nav class="ws-nav">
        <button class="btn btn-secondary" data-go="${i - 1}">◀ ${i === 0 ? 'はじめ' : '前へ'}</button>
        <button class="btn btn-primary" data-go="${i + 1}">${i === n - 1 ? 'まとめへ' : '次へ'} ▶</button>
      </nav>
      <p class="ws-hint">← → キーや、左右のスワイプでもめくれます</p>`;
  }

  private renderSummary() {
    const d = this.deck;
    this.root.innerHTML = `
      <div class="ws-card">
        <div class="ws-icon">✅</div>
        <h2 class="ws-title">まとめ</h2>
        <p class="ws-lead">全部で${d.slides.length}個の語句を見ました。気になる語句は、タップするとそのスライドにもどれます。</p>
        <ul class="ws-sum">
          ${d.slides.map((s, i) => `<li><button data-go="${i}"><b>${esc(s.term)}</b><span>${md(s.one)}</span></button></li>`).join('')}
        </ul>
        <div class="ws-end">
          <a class="btn btn-primary ws-big" href="/quiz/${d.checkId}" style="text-decoration:none;color:#fff !important;">確認問題に挑戦する ▶</a>
          <button class="btn btn-secondary" data-go="0">最初から見直す</button>
        </div>
      </div>`;
  }
}
