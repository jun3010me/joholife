// 問題演習「データ分析」：保存したJSONを提出して判定し、合格したら修了証を発行する。
// 画面の流れ・修了証のデザインは鍵交換シミュレータの課題（key-exchange-submit.ts）と同じ。
// 違いは、生徒が書いた「わかったことの一文」を修了証に載せること（プログラミング課題の提出コードと同じ考え方）。
// 他の課題に影響しないよう、鍵交換のファイルは共有せずに別ファイルにしている。
import { validateSubmission } from '../../utils/data-analysis/submission.ts';
import { fetchIpAddress, trackingInfo } from './device-fingerprint.ts';
import { taskById, type DataAnalysisTask } from './data-analysis-tasks.ts';
import { Autosave, getStorage } from '../../utils/data-analysis/autosave.ts';
import { scenarioLinkOf } from './unit-map.ts';

/** この端末に自動で保存されている、そのシナリオの記録（保存JSONと同じ形）。無ければ null */
function localRecord(scenarioId: string): { data: Record<string, unknown>; completed: boolean } | null {
  const e = new Autosave(getStorage()).load(scenarioId);
  if (!e) return null;
  const sc = e.session.scenario as { id?: string; completed?: boolean } | null | undefined;
  if (!sc || sc.id !== scenarioId) return null;
  return { data: e.session, completed: sc.completed === true };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const md = (t: string) =>
  esc(t).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br>');
/** 共通のダウンロード処理（public/scripts/certificate-download.js を各ページで読み込む） */
const shared = () => window as unknown as {
  downloadCertificateImage: (canvas: HTMLCanvasElement, fileName: string) => Promise<void>;
};
const DIFF: Record<string, string> = { easy: '初級', medium: '中級', hard: '上級' };

export function mountDataAnalysisSubmit(): void {
  const root = document.getElementById('da-submit-app');
  const task = taskById(root?.dataset.task ?? '');
  if (!root || !task) return;
  new Session(root, task);
}

class Session {
  userName = '';
  data: unknown = null;
  fileName = '';
  ip = 'N/A';
  startTime = new Date();
  /** 修了証に載せる一文（③箱ひげ図は null） */
  sentence: string | null = null;

  constructor(private root: HTMLElement, private task: DataAnalysisTask) {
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
               <button id="da-start" class="btn btn-primary">開始する</button>
               <button id="da-change" class="btn btn-secondary">名前を変更</button></div>`
          : `<label for="da-name" style="display:block;font-weight:600;margin-bottom:.5rem;">氏名（修了証に表示されます）</label>
             <input id="da-name" type="text" maxlength="40" autocomplete="name" placeholder="例：山田 太郎" style="width:100%;max-width:360px;padding:.75rem;border:1px solid var(--border);border-radius:var(--radius-md);margin-bottom:1rem;">
             <div><button id="da-start" class="btn btn-primary" disabled style="opacity:.5;">開始する</button></div>`}
      </div>`, 600);
    const start = document.getElementById('da-start') as HTMLButtonElement;
    if (saved) {
      start.onclick = () => { this.userName = saved; this.renderSubmit(); };
      (document.getElementById('da-change') as HTMLElement).onclick = () => { localStorage.removeItem('quizStudentName'); this.renderName(); };
    } else {
      const input = document.getElementById('da-name') as HTMLInputElement;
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
    const local = localRecord(t.scenarioId);
    this.card(`
      <h2 style="font-size:1.25rem;font-weight:700;margin-bottom:1rem;">${esc(t.title)}</h2>
      <div style="color:var(--text-secondary);line-height:1.7;margin-bottom:1.5rem;">${md(t.body)}</div>
      <div style="text-align:center;margin-bottom:1.5rem;">
        <a href="${esc(scenarioLinkOf(t.id) ?? '/data-analysis')}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="display:inline-block;text-decoration:none;color:#fff !important;">📊 このシナリオを開く</a>
      </div>
      ${message ? `<div role="alert" style="background:#fef2f2;border:1px solid #ef4444;border-radius:var(--radius-md);padding:1rem 1.25rem;color:#991b1b;margin-bottom:1.5rem;line-height:1.6;"><strong>不合格です</strong><br>${esc(message)}</div>` : ''}
      <div style="border:1px solid var(--border);border-radius:var(--radius-md);padding:1.25rem;margin-bottom:1rem;text-align:center;">
        <p style="font-weight:600;margin-bottom:.25rem;">💻 この端末の記録</p>
        <p style="color:var(--text-muted);font-size:.875rem;margin-bottom:.75rem;">${local
          ? `この端末には、このシナリオの記録があります（${local.completed ? '完了' : 'まだ途中'}）`
          : 'この端末（このブラウザ）には、まだこのシナリオの記録がありません'}</p>
        <button id="da-local" class="btn btn-primary" ${local ? '' : 'disabled'} style="opacity:${local ? 1 : 0.5};">この端末の記録で判定</button>
      </div>
      <div id="da-drop" tabindex="0" role="button" aria-label="JSONファイルを選ぶ" style="border:2px dashed var(--border);border-radius:var(--radius-md);padding:1.5rem;text-align:center;background:var(--surface);cursor:pointer;">
        <p style="font-weight:500;margin-bottom:.5rem;">📂 保存したJSONファイルをドラッグ＆ドロップ、またはクリックして選ぶ</p>
        <p id="da-file" style="color:var(--text-muted);font-size:.875rem;">${this.fileName ? '選択中：' + esc(this.fileName) : 'データ分析ページの「💾 保存」で出力したファイル'}</p>
        <input id="da-input" type="file" accept=".json,application/json" style="display:none;">
      </div>
      <div style="text-align:center;margin-top:1.5rem;">
        <button id="da-submit" class="btn btn-primary" ${this.data ? '' : 'disabled'} style="opacity:${this.data ? 1 : 0.5};">ファイルで判定</button>
      </div>`);
    const drop = document.getElementById('da-drop') as HTMLElement;
    const input = document.getElementById('da-input') as HTMLInputElement;
    const submit = document.getElementById('da-submit') as HTMLButtonElement;
    const take = (f?: File) => {
      if (!f) return;
      if (!f.name.endsWith('.json') && f.type !== 'application/json') { alert('JSONファイルを選択してください。'); return; }
      const rd = new FileReader();
      rd.onload = () => {
        try { this.data = JSON.parse(String(rd.result)); } catch { this.data = null; alert('JSONファイルの形式が正しくありません。データ分析ページの「保存」で出力したファイルを使用してください。'); return; }
        this.fileName = f.name;
        (document.getElementById('da-file') as HTMLElement).textContent = '選択中：' + f.name;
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
      const r = validateSubmission(data, this.task.scenarioId);
      this.sentence = r.sentence;
      if (r.valid) this.renderCertificate(r.message);
      else this.renderSubmit(r.message);
    };
    submit.onclick = () => judge(this.data);
    (document.getElementById('da-local') as HTMLButtonElement).onclick = () => {
      const rec = localRecord(this.task.scenarioId);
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
        <canvas id="da-cert" width="800" height="600" style="max-width:100%;height:auto;border:1px solid #e5e7eb;"></canvas>
        <div style="display:flex;flex-direction:column;gap:1rem;align-items:center;margin-top:1.5rem;">
          <button id="da-dl" class="btn btn-primary" style="padding:.75rem 2rem;">修了証をダウンロード</button>
          <div style="display:flex;gap:1rem;flex-wrap:wrap;justify-content:center;">
            <button id="da-retry" class="btn btn-secondary">もう一度提出する</button>
            <button id="da-back" class="btn btn-secondary">メニューに戻る</button>
          </div>
        </div>
      </div>`, 860);
    const canvas = document.getElementById('da-cert') as HTMLCanvasElement;
    this.drawCertificate(canvas);
    (document.getElementById('da-dl') as HTMLElement).onclick = () => this.downloadCertificate(canvas);
    (document.getElementById('da-retry') as HTMLElement).onclick = () => { this.data = null; this.fileName = ''; this.renderSubmit(); };
    (document.getElementById('da-back') as HTMLElement).onclick = () => { window.location.href = '/quiz'; };
  }

  /** 修了証のダウンロード（iOSは共有シート、PC・Androidは従来どおり。共通処理） */
  private downloadCertificate(canvas: HTMLCanvasElement) {
    const fileName = `修了証_${this.task.title}_${this.userName}_${new Date().toISOString().split('T')[0]}.png`;
    return shared().downloadCertificateImage(canvas, fileName);
  }

  /**
   * 既存の修了証と同じデザイン。大きさはどの課題も 800x600（4:3）で固定する
   * （ロイロノートで集約したときに見やすい比率。一文を載せるときも、縦に伸ばさずに中の配置を詰める）
   */
  drawCertificate(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const W = canvas.width, H = canvas.height;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#f8fafc'); g.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#059669'; ctx.lineWidth = 8; ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = '#047857'; ctx.lineWidth = 2; ctx.strokeRect(40, 40, W - 80, H - 80);
    ctx.textAlign = 'center';
    const title = `「${this.task.title}」`;
    let y0: number;
    if (this.sentence) {
      // 生徒が書いた一文を載せる課題：上を少し詰めて、一文の欄を入れる
      ctx.fillStyle = '#1e293b'; ctx.font = 'bold 44px sans-serif'; ctx.fillText('修了証', W / 2, 102);
      ctx.font = '20px sans-serif'; ctx.fillStyle = '#475569'; ctx.fillText('Certificate of Completion', W / 2, 134);
      ctx.fillStyle = '#0f172a'; this.fit(ctx, this.userName, 'bold', 34, W - 160); ctx.fillText(this.userName, W / 2, 186);
      ctx.font = '18px sans-serif'; ctx.fillStyle = '#374151'; ctx.fillText('上記の方は、以下の課題において合格して修了されました', W / 2, 222);
      ctx.fillStyle = '#047857'; this.fit(ctx, title, 'bold', 26, W - 120); ctx.fillText(title, W / 2, 262);
      const boxX = 90, boxY = 284, boxW = W - 180, lines = this.wrap(ctx, this.sentence, '16px sans-serif', boxW - 40, 4);
      const boxH = 40 + lines.length * 22;
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1; ctx.strokeRect(boxX, boxY, boxW, boxH);
      ctx.textAlign = 'left'; ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = '#1e293b'; ctx.fillText('わかったこと', boxX + 20, boxY + 22);
      ctx.font = '16px sans-serif'; ctx.fillStyle = '#dc2626';
      lines.forEach((l, i) => ctx.fillText(l, boxX + 20, boxY + 46 + i * 22));
      ctx.textAlign = 'center';
      y0 = boxY + boxH + 16;   // 一文は最大4行なので、4行でも下のなりすまし防止情報と重ならない
    } else {
      // 一文のない課題（③箱ひげ図）：これまでの修了証と同じ配置
      ctx.fillStyle = '#1e293b'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('修了証', W / 2, 120);
      ctx.font = '24px sans-serif'; ctx.fillStyle = '#475569'; ctx.fillText('Certificate of Completion', W / 2, 160);
      ctx.fillStyle = '#0f172a'; this.fit(ctx, this.userName, 'bold', 36, W - 160); ctx.fillText(this.userName, W / 2, 240);
      ctx.font = '20px sans-serif'; ctx.fillStyle = '#374151';
      ctx.fillText('上記の方は、以下の課題において', W / 2, 290);
      ctx.fillText('合格して修了されました', W / 2, 320);
      ctx.fillStyle = '#047857'; this.fit(ctx, title, 'bold', 28, W - 120); ctx.fillText(title, W / 2, 370);
      ctx.font = '18px sans-serif'; ctx.fillStyle = '#dc2626'; ctx.fillText('読み取り問題 3問すべて正解', W / 2, 410);
      y0 = 430;
    }
    ctx.font = '18px sans-serif'; ctx.fillStyle = '#6b7280';
    ctx.fillText(`発行日: ${new Date().toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' })}`, W / 2, y0 + 20);
    ctx.font = 'bold 20px sans-serif'; ctx.fillStyle = '#059669'; ctx.fillText('じょうほうらいふ', W / 2, y0 + (this.sentence ? 54 : 70));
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

  /** 長い一文を、幅に収まるように行に分ける（最大 maxLines 行。あふれたら…で省略） */
  private wrap(ctx: CanvasRenderingContext2D, text: string, font: string, maxW: number, maxLines: number): string[] {
    ctx.font = font;
    const lines: string[] = [];
    let line = '';
    for (const ch of [...text.replace(/\s+/g, ' ')]) {
      if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch;
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      const keep = lines.slice(0, maxLines);
      let last = keep[maxLines - 1];
      while (last && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      keep[maxLines - 1] = last + '…';
      return keep;
    }
    return lines;
  }

  /** 長い文字列は、幅に収まるまで文字を小さくする */
  private fit(ctx: CanvasRenderingContext2D, text: string, weight: string, size: number, maxW: number) {
    let s = size;
    ctx.font = `${weight} ${s}px sans-serif`;
    while (s > 12 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px sans-serif`; }
  }
}
