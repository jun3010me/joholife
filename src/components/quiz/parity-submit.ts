// 問題演習「パリティチェック」：保存したJSONを提出して判定し、合格したら修了証を発行する。（鍵交換の提出ページと同じ流れ・同じ見た目）
// 画面の流れは既存のネットワーク構築課題と同じ（氏名 → 提出 → 判定結果 → 修了証）。
import { validateParity1, validateParity2, type SubmissionResult } from '../../utils/parity-check/submission.ts';
import { buildSave, loadProblems } from '../../utils/parity-check/log.ts';
import { scenarioLinkOf } from './unit-map.ts';

/** この端末に保存されている操作の記録（保存JSONと同じ形）。無ければ null */
function localRecord(): { data: unknown; count: number } | null {
  const problems = loadProblems();
  return problems.length ? { data: JSON.parse(JSON.stringify(buildSave(problems))), count: problems.length } : null;
}
import { fetchIpAddress, trackingInfo } from './device-fingerprint.ts';
import { parityTaskById, type ParityTask } from './parity-tasks.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const md = (t: string) =>
  esc(t).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br>');
/** 共通のダウンロード処理（public/scripts/certificate-download.js を各ページで読み込む） */
const shared = () => window as unknown as {
  downloadCertificateImage: (canvas: HTMLCanvasElement, fileName: string) => Promise<void>;
  downloadFileShared: (blob: Blob, fileName: string) => Promise<void>;
};
const DIFF: Record<string, string> = { easy: '初級', medium: '中級', hard: '上級' };

export function mountParitySubmit(): void {
  const root = document.getElementById('pc-submit-app');
  const task = parityTaskById(root?.dataset.task ?? '');
  if (!root || !task) return;
  new Session(root, task);
}

class Session {
  userName = '';
  data: unknown = null;
  result: SubmissionResult | null = null;
  fileName = '';
  ip = 'N/A';
  startTime = new Date();

  constructor(private root: HTMLElement, private task: ParityTask) {
    fetchIpAddress().then((ip) => (this.ip = ip));
    this.renderName();
  }

  private card(inner: string, max = 720) {
    this.root.innerHTML = `<div style="max-width:${max}px;margin:0 auto;"><div class="card" style="padding:2rem;">${inner}</div></div>`;
  }

  renderName() {
    const saved = (localStorage.getItem('quizStudentName') || '').trim();
    const t = this.task;
    this.card(`
      <div style="text-align:center;">
        <div style="font-size:3rem;margin-bottom:1rem;">${t.icon}</div>
        <h2 style="font-size:clamp(1.25rem,4vw,1.75rem);font-weight:700;color:var(--text-primary);margin-bottom:.5rem;">${esc(t.title)}</h2>
        <p style="color:var(--text-secondary);margin-bottom:1.5rem;">${esc(t.description)}</p>
        <p style="color:var(--text-muted);font-size:.875rem;margin-bottom:1.5rem;">約${t.estimatedTime}分 ・ ${DIFF[t.difficulty]} ・ この端末の記録かJSONファイルで提出</p>
        ${saved
          ? `<p style="margin-bottom:1rem;color:var(--text-primary);">${esc(saved)}さん、この課題を開始しますか？</p>
             <div style="display:flex;gap:1rem;justify-content:center;flex-wrap:wrap;">
               <button id="pc-start" class="btn btn-primary">開始する</button>
               <button id="pc-change" class="btn btn-secondary">名前を変更</button></div>`
          : `<label for="pc-name" style="display:block;font-weight:600;margin-bottom:.5rem;">氏名（修了証に表示されます）</label>
             <input id="pc-name" type="text" maxlength="40" autocomplete="name" placeholder="例：山田 太郎" style="width:100%;max-width:360px;padding:.75rem;border:1px solid var(--border);border-radius:var(--radius-md);margin-bottom:1rem;">
             <div><button id="pc-start" class="btn btn-primary" disabled style="opacity:.5;">開始する</button></div>`}
      </div>`, 600);
    const start = document.getElementById('pc-start') as HTMLButtonElement;
    if (saved) {
      start.onclick = () => { this.userName = saved; this.renderSubmit(); };
      (document.getElementById('pc-change') as HTMLElement).onclick = () => { localStorage.removeItem('quizStudentName'); this.renderName(); };
    } else {
      const input = document.getElementById('pc-name') as HTMLInputElement;
      const go = () => {
        const n = input.value.trim();
        if (!n) return;
        this.userName = n; localStorage.setItem('quizStudentName', n); this.renderSubmit();
      };
      input.oninput = () => { const ok = input.value.trim().length > 0; start.disabled = !ok; start.style.opacity = ok ? '1' : '.5'; };
      input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
      start.onclick = go;
      input.focus();
    }
  }

  renderSubmit(message?: string) {
    this.startTime = this.startTime ?? new Date();
    const t = this.task;
    const local = localRecord();
    this.card(`
      <h2 style="font-size:1.25rem;font-weight:700;margin-bottom:1rem;">${esc(t.title)}</h2>
      <div style="color:var(--text-secondary);line-height:1.7;margin-bottom:1.5rem;">${md(t.body)}</div>
      <div style="text-align:center;margin-bottom:1.5rem;">
        <a href="${esc(scenarioLinkOf(t.id) ?? '/parity-check')}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="display:inline-block;text-decoration:none;color:#fff !important;">🃏 パリティチェック体験を開く</a>
      </div>
      ${message ? `<div role="alert" style="background:#fef2f2;border:1px solid #ef4444;border-radius:var(--radius-md);padding:1rem 1.25rem;color:#991b1b;margin-bottom:1.5rem;line-height:1.6;"><strong>不合格です</strong><br>${esc(message)}</div>` : ''}
      <div style="border:1px solid var(--border);border-radius:var(--radius-md);padding:1.25rem;margin-bottom:1rem;text-align:center;">
        <p style="font-weight:600;margin-bottom:.25rem;">💻 この端末の記録</p>
        <p style="color:var(--text-muted);font-size:.875rem;margin-bottom:.75rem;">${local
          ? `この端末には、${local.count}問ぶんの操作の記録があります`
          : 'この端末（このブラウザ）には、まだ操作の記録がありません'}</p>
        <button id="pc-local" class="btn btn-primary" ${local ? '' : 'disabled'} style="opacity:${local ? 1 : 0.5};">この端末の記録で判定</button>
      </div>
      <div id="pc-drop" tabindex="0" role="button" aria-label="JSONファイルを選ぶ" style="border:2px dashed var(--border);border-radius:var(--radius-md);padding:2rem;text-align:center;background:var(--surface);cursor:pointer;">
        <p style="font-weight:500;margin-bottom:.5rem;">📂 保存したJSONファイルをドラッグ＆ドロップ、またはクリックして選ぶ</p>
        <p id="pc-file" style="color:var(--text-muted);font-size:.875rem;">${this.fileName ? '選択中：' + esc(this.fileName) : '「パリティチェック体験」の「💾 保存」で出力したファイル'}</p>
        <input id="pc-input" type="file" accept=".json,application/json" style="display:none;">
      </div>
      <div style="text-align:center;margin-top:1.5rem;">
        <button id="pc-submit" class="btn btn-primary" ${this.data ? '' : 'disabled'} style="opacity:${this.data ? 1 : 0.5};">ファイルで判定</button>
      </div>`);
    const drop = document.getElementById('pc-drop') as HTMLElement;
    const input = document.getElementById('pc-input') as HTMLInputElement;
    const submit = document.getElementById('pc-submit') as HTMLButtonElement;
    const take = (f?: File) => {
      if (!f) return;
      if (!f.name.endsWith('.json') && f.type !== 'application/json') { alert('JSONファイルを選択してください。'); return; }
      const rd = new FileReader();
      rd.onload = () => {
        try { this.data = JSON.parse(String(rd.result)); } catch { this.data = null; alert('JSONファイルの形式が正しくありません。ページの「💾 保存」で出力したファイルを使用してください。'); return; }
        this.fileName = f.name;
        (document.getElementById('pc-file') as HTMLElement).textContent = '選択中：' + f.name;
        submit.disabled = false; submit.style.opacity = '1';
      };
      rd.readAsText(f);
    };
    drop.onclick = () => input.click();
    drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
    drop.ondragover = (e) => { e.preventDefault(); drop.style.borderColor = 'var(--primary-color)'; };
    drop.ondragleave = () => { drop.style.borderColor = 'var(--border)'; };
    drop.ondrop = (e) => { e.preventDefault(); drop.style.borderColor = 'var(--border)'; take(e.dataTransfer?.files[0]); };
    input.onchange = () => take(input.files?.[0]);
    const judge = (data: unknown) => {
      const r = this.task.id === 'parity-2' ? validateParity2(data) : validateParity1(data);
      this.result = r;
      if (r.valid) this.renderCertificate(r.message);
      else this.renderSubmit(r.message);
    };
    submit.onclick = () => judge(this.data);
    (document.getElementById('pc-local') as HTMLButtonElement).onclick = () => {
      const rec = localRecord();
      if (rec) judge(rec.data);
    };
  }

  renderCertificate(message: string) {
    this.card(`
      <div style="text-align:center;">
        <div style="font-size:3rem;margin-bottom:1rem;">🎉</div>
        <h2 style="font-size:1.75rem;font-weight:700;margin-bottom:.5rem;">合格です！修了証が発行されました</h2>
        <p style="color:var(--text-secondary);margin-bottom:${this.task.explanation ? '.5rem' : '1.5rem'};">${esc(message)}</p>
        ${this.task.explanation ? `<p style="color:var(--text-muted);font-size:.9rem;margin-bottom:1.5rem;">${esc(this.task.explanation)}</p>` : ''}
        <canvas id="pc-cert" width="800" height="600" style="max-width:100%;height:auto;border:1px solid #e5e7eb;"></canvas>
        <div style="display:flex;flex-direction:column;gap:1rem;align-items:center;margin-top:1.5rem;">
          <button id="pc-dl" class="btn btn-primary" style="padding:.75rem 2rem;">修了証をダウンロード</button>
          <div style="display:flex;gap:1rem;flex-wrap:wrap;justify-content:center;">
            <button id="pc-retry" class="btn btn-secondary">別のファイルを提出する</button>
            <button id="pc-back" class="btn btn-secondary">メニューに戻る</button>
          </div>
        </div>
      </div>`, 860);
    const canvas = document.getElementById('pc-cert') as HTMLCanvasElement;
    this.drawCertificate(canvas);
    (document.getElementById('pc-dl') as HTMLElement).onclick = () => this.downloadCertificate(canvas);
    (document.getElementById('pc-retry') as HTMLElement).onclick = () => { this.data = null; this.fileName = ''; this.renderSubmit(); };
    (document.getElementById('pc-back') as HTMLElement).onclick = () => { window.location.href = '/quiz'; };
  }

  /** 修了証のダウンロード（iOSは共有シート、PC・Androidは従来どおり。共通処理） */
  private downloadCertificate(canvas: HTMLCanvasElement) {
    const fileName = `修了証_${this.task.title}_${this.userName}_${new Date().toISOString().split('T')[0]}.png`;
    return shared().downloadCertificateImage(canvas, fileName);
  }

  /** 既存の修了証と同じデザイン（800x600） */
  drawCertificate(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const W = canvas.width, H = canvas.height;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#f8fafc'); g.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#059669'; ctx.lineWidth = 8; ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = '#047857'; ctx.lineWidth = 2; ctx.strokeRect(40, 40, W - 80, H - 80);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1e293b'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('修了証', W / 2, 120);
    ctx.font = '24px sans-serif'; ctx.fillStyle = '#475569'; ctx.fillText('Certificate of Completion', W / 2, 160);
    ctx.fillStyle = '#0f172a'; this.fit(ctx, this.userName, 'bold', 36, W - 160); ctx.fillText(this.userName, W / 2, 240);
    ctx.font = '20px sans-serif'; ctx.fillStyle = '#374151';
    ctx.fillText('上記の方は、以下の課題において', W / 2, 290);
    ctx.fillText('合格して修了されました', W / 2, 320);
    ctx.fillStyle = '#047857'; const title = `「${this.task.title}」`; this.fit(ctx, title, 'bold', 28, W - 120); ctx.fillText(title, W / 2, 370);
    // 課題名の下に、クリアした問題数とヒントを使った問題数を印字する
    ctx.font = '18px sans-serif'; ctx.fillStyle = '#374151';
    ctx.fillText(`クリアした問題数：${this.result?.clearedCount ?? 0}問　ヒントを使った問題数：${this.result?.hintCount ?? 0}問`, W / 2, 415);
    ctx.font = '18px sans-serif'; ctx.fillStyle = '#6b7280';
    ctx.fillText(`発行日: ${new Date().toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' })}`, W / 2, 450);
    ctx.font = 'bold 20px sans-serif'; ctx.fillStyle = '#059669'; ctx.fillText('じょうほうらいふ', W / 2, 520);
    // なりすまし防止情報
    const tr = trackingInfo(this.ip);
    ctx.font = '10px monospace'; ctx.fillStyle = '#f59e0b';
    const y = H - 40;
    ctx.textAlign = 'left'; ctx.fillText(`発行時刻: ${tr.timestamp}`, 43, y - 20); ctx.fillText(`アクセス元: ${tr.ipAddress}`, 43, y - 5);
    ctx.textAlign = 'right'; ctx.fillText(`端末: ${tr.userAgent}`, W - 43, y - 20); ctx.fillText(`画面: ${tr.screenInfo}`, W - 43, y - 5);
    ctx.textAlign = 'center'; ctx.fillText(`端末識別: ${tr.deviceUserHash}`, W / 2, y + 12);
    for (const [x, yy, c] of [[150, 150, '#10b981'], [W - 150, 150, '#059669'], [150, H - 150, '#047857'], [W - 150, H - 150, '#065f46']] as [number, number, string][]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, yy, 20, 0, 2 * Math.PI); ctx.fill();
    }
  }

  /** 長い文字列は、幅に収まるまで文字を小さくする */
  private fit(ctx: CanvasRenderingContext2D, text: string, weight: string, size: number, maxW: number) {
    let s = size;
    ctx.font = `${weight} ${s}px sans-serif`;
    while (s > 12 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px sans-serif`; }
  }
}
