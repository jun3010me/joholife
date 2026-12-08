// 問題演習「Pythonシナリオレッスン」：レッスンの記録を判定し、合格したら修了証を発行する。
// 記録は「保存したJSONファイル」か「この端末に自動で保存されている記録」のどちらでも出せる。
// 判定では、記録にある打った行で全手順をもう一度 Python（Pyodide）で実行して確かめる。
// 画面の流れ・修了証のデザインはデータ分析の課題（data-analysis-submit.ts）と同じ。提出コードを赤で載せるのはプログラミング課題と同じ考え方。
import { TRACER_PY, type RunResult } from '../../utils/python-scenario/tracer.ts';
import { UNIT_BY_ID } from '../../utils/python-scenario/scenarios.ts';
import { buildSaveData, checkShape, validateSubmission } from '../../utils/python-scenario/submission.ts';
import { pythonLessonTask, type PythonLessonTask } from '../../utils/python-scenario/tasks.ts';
import { fetchIpAddress, trackingInfo } from './device-fingerprint.ts';
import { readUnitStates, upgradeOldPython } from '../../utils/python-scenario/progress.ts';
import { browserStorage } from '../../utils/joholife-storage/keys.ts';
import { scenarioLinkOf } from './unit-map.ts';

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.24.1/full/';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const shared = () => window as unknown as {
  downloadCertificateImage: (canvas: HTMLCanvasElement, fileName: string) => Promise<void>;
  loadPyodide?: (o: { indexURL: string }) => Promise<any>;
};

/** この端末に自動で保存されている、その単元の記録（保存JSONと同じ形にして返す）。無ければ null */
function localRecord(unitId: string): { data: unknown; done: number; total: number } | null {
  const unit = UNIT_BY_ID[unitId];
  try {
    // レッスン画面（lab-ui.ts）が §4 の記録（joholife:python-scenario:v1:progress）にしまっている。古い場所の記録は先に写す
    const store = browserStorage();
    upgradeOldPython(store);
    const p = readUnitStates(store)[unitId];
    if (!unit || !p) return null;
    const { done, typed } = p;
    if (!done.length && !Object.values(typed).some((t) => String(t).trim())) return null;
    return { data: buildSaveData(unit, done, typed), done: unit.steps.filter((s) => done.includes(s.id)).length, total: unit.steps.length };
  } catch {
    return null;
  }
}

let pyodidePromise: Promise<any> | null = null;
function loadPython(): Promise<any> {
  pyodidePromise ??= new Promise<void>((resolve, reject) => {
    if (shared().loadPyodide) { resolve(); return; }
    const s = document.createElement('script');
    s.src = `${PYODIDE}pyodide.js`;
    s.onload = () => resolve();
    s.onerror = reject;
    document.head.appendChild(s);
  }).then(async () => {
    const py = await shared().loadPyodide!({ indexURL: PYODIDE });
    py.runPython(TRACER_PY);
    return py;
  });
  pyodidePromise.catch(() => { pyodidePromise = null; });
  return pyodidePromise;
}

export function mountPythonLessonSubmit(): void {
  const root = document.getElementById('pl-submit-app');
  const task = pythonLessonTask(root?.dataset.task ?? '');
  if (!root || !task) return;
  new Session(root, task);
}

class Session {
  userName = '';
  data: unknown = null;
  fileName = '';
  ip = 'N/A';
  code = '';

  constructor(private root: HTMLElement, private task: PythonLessonTask) {
    fetchIpAddress().then((ip) => (this.ip = ip));
    this.renderName();
  }

  private card(inner: string, max = 720) {
    this.root.innerHTML = `<div style="max-width:${max}px;margin:0 auto;"><div class="card" style="padding:2rem;">${inner}</div></div>`;
  }

  renderName() {
    const saved = (localStorage.getItem('quizStudentName') || '').trim();
    const u = this.task.unit;
    this.card(`
      <div style="text-align:center;">
        <div style="font-size:3rem;margin-bottom:1rem;">${u.icon}</div>
        <h2 style="font-size:clamp(1.25rem,4vw,1.75rem);font-weight:700;color:var(--text-primary);margin-bottom:.5rem;">${esc(this.task.title)}</h2>
        <p style="color:var(--text-secondary);margin-bottom:1.5rem;">${esc(u.lead)}</p>
        <p style="color:var(--text-muted);font-size:.875rem;margin-bottom:1.5rem;">全${u.steps.length}手順 ・ レッスンの記録を提出</p>
        ${saved
          ? `<p style="margin-bottom:1rem;color:var(--text-primary);">${esc(saved)}さん、この課題を開始しますか？</p>
             <div style="display:flex;gap:1rem;justify-content:center;flex-wrap:wrap;">
               <button id="pl-start" class="btn btn-primary">開始する</button>
               <button id="pl-change" class="btn btn-secondary">名前を変更</button></div>`
          : `<label for="pl-name" style="display:block;font-weight:600;margin-bottom:.5rem;">氏名（修了証に表示されます）</label>
             <input id="pl-name" type="text" maxlength="40" autocomplete="name" placeholder="例：山田 太郎" style="width:100%;max-width:360px;padding:.75rem;border:1px solid var(--border);border-radius:var(--radius-md);margin-bottom:1rem;">
             <div><button id="pl-start" class="btn btn-primary" disabled style="opacity:.5;">開始する</button></div>`}
      </div>`, 600);
    const start = document.getElementById('pl-start') as HTMLButtonElement;
    if (saved) {
      start.onclick = () => { this.userName = saved; this.renderSubmit(); };
      (document.getElementById('pl-change') as HTMLElement).onclick = () => { localStorage.removeItem('quizStudentName'); this.renderName(); };
    } else {
      const input = document.getElementById('pl-name') as HTMLInputElement;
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
    const u = this.task.unit;
    const local = localRecord(u.id);
    this.card(`
      <h2 style="font-size:1.25rem;font-weight:700;margin-bottom:1rem;">${esc(this.task.title)}</h2>
      <div style="color:var(--text-secondary);line-height:1.7;margin-bottom:1.5rem;">
        <strong>課題</strong><br>Pythonシナリオレッスンの単元「<strong>${esc(u.title)}</strong>」の全${u.steps.length}手順をクリアしてください。<br>
        クリアしたら、下の<strong>どちらか</strong>で提出します。<br>
        ・レッスンで勉強した端末なら「この端末の記録で判定」<br>
        ・別の端末で勉強したときは、レッスンの「💾 修了証用に保存」で出したJSONファイル
      </div>
      <div style="text-align:center;margin-bottom:1.5rem;">
        <a href="${esc(scenarioLinkOf(this.task.id) ?? `/python-scenario?scenario=${u.id}`)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="display:inline-block;text-decoration:none;color:#fff !important;">🐍 レッスンを開く</a>
      </div>
      ${message ? `<div role="alert" style="background:#fef2f2;border:1px solid #ef4444;border-radius:var(--radius-md);padding:1rem 1.25rem;color:#991b1b;margin-bottom:1.5rem;line-height:1.6;"><strong>不合格です</strong><br>${esc(message)}</div>` : ''}
      <div style="border:1px solid var(--border);border-radius:var(--radius-md);padding:1.25rem;margin-bottom:1rem;text-align:center;">
        <p style="font-weight:600;margin-bottom:.25rem;">💻 この端末の記録</p>
        <p style="color:var(--text-muted);font-size:.875rem;margin-bottom:.75rem;">${local
          ? `この端末には「${esc(u.title)}」の記録があります（${local.done} / ${local.total} 手順クリア）`
          : 'この端末（このブラウザ）には、まだこの単元の記録がありません'}</p>
        <button id="pl-local" class="btn btn-primary" ${local ? '' : 'disabled'} style="opacity:${local ? 1 : 0.5};">この端末の記録で判定</button>
      </div>
      <div id="pl-drop" tabindex="0" role="button" aria-label="JSONファイルを選ぶ" style="border:2px dashed var(--border);border-radius:var(--radius-md);padding:1.5rem;text-align:center;background:var(--surface);cursor:pointer;">
        <p style="font-weight:500;margin-bottom:.5rem;">📂 保存したJSONファイルをドラッグ＆ドロップ、またはクリックして選ぶ</p>
        <p id="pl-file" style="color:var(--text-muted);font-size:.875rem;">${this.fileName ? '選択中：' + esc(this.fileName) : 'レッスンの「💾 修了証用に保存」で出力したファイル'}</p>
        <input id="pl-input" type="file" accept=".json,application/json" style="display:none;">
      </div>
      <div style="text-align:center;margin-top:1rem;">
        <button id="pl-submit" class="btn btn-primary" ${this.data ? '' : 'disabled'} style="opacity:${this.data ? 1 : 0.5};">ファイルで判定</button>
      </div>
      <p id="pl-status" role="status" style="text-align:center;color:var(--text-muted);margin-top:1rem;min-height:1.5em;"></p>`);
    const drop = document.getElementById('pl-drop') as HTMLElement;
    const input = document.getElementById('pl-input') as HTMLInputElement;
    const submit = document.getElementById('pl-submit') as HTMLButtonElement;
    const take = (f?: File) => {
      if (!f) return;
      if (!f.name.endsWith('.json') && f.type !== 'application/json') { alert('JSONファイルを選択してください。'); return; }
      const rd = new FileReader();
      rd.onload = () => {
        try { this.data = JSON.parse(String(rd.result)); } catch { this.data = null; alert('JSONファイルの形式が正しくありません。レッスンの「💾 修了証用に保存」で出力したファイルを使用してください。'); return; }
        this.fileName = f.name;
        (document.getElementById('pl-file') as HTMLElement).textContent = '選択中：' + f.name;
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
    submit.onclick = () => this.judge(this.data);
    (document.getElementById('pl-local') as HTMLButtonElement).onclick = () => {
      const rec = localRecord(u.id);
      if (rec) this.judge(rec.data);
    };
  }

  private async judge(data: unknown) {
    const shape = checkShape(data, this.task.unit.id);
    if (shape) { this.renderSubmit(shape.message); return; }
    const status = document.getElementById('pl-status');
    this.root.querySelectorAll('button').forEach((b) => { (b as HTMLButtonElement).disabled = true; });
    if (status) status.textContent = '⏳ Pythonを準備して、全部の手順を実行し直しています…（はじめは少し時間がかかります）';
    let py: any;
    try {
      py = await loadPython();
    } catch {
      this.renderSubmit('Pythonを読み込めませんでした。通信のよいところで、ページを読み込み直してください。');
      return;
    }
    const runner = (code: string, inputs: string[]): RunResult => {
      const args = py.toPy(inputs);
      try { return JSON.parse(py.globals.get('_ps_run')(code, args)); } finally { args.destroy?.(); }
    };
    const r = await validateSubmission(data, this.task.unit.id, runner);
    if (r.valid) { this.code = r.code ?? ''; this.renderCertificate(r.message); }
    else this.renderSubmit(r.message);
  }

  renderCertificate(message: string) {
    this.card(`
      <div style="text-align:center;">
        <div style="font-size:3rem;margin-bottom:1rem;">🎉</div>
        <h2 style="font-size:1.75rem;font-weight:700;margin-bottom:.5rem;">合格です！修了証が発行されました</h2>
        <p style="color:var(--text-secondary);margin-bottom:.5rem;">${esc(message)}</p>
        <p style="color:var(--text-muted);font-size:.9rem;margin-bottom:1.5rem;">${esc(this.task.unit.toSort)}</p>
        <canvas id="pl-cert" width="800" height="600" style="max-width:100%;height:auto;border:1px solid #e5e7eb;"></canvas>
        <div style="display:flex;flex-direction:column;gap:1rem;align-items:center;margin-top:1.5rem;">
          <button id="pl-dl" class="btn btn-primary" style="padding:.75rem 2rem;">修了証をダウンロード</button>
          <div style="display:flex;gap:1rem;flex-wrap:wrap;justify-content:center;">
            <button id="pl-retry" class="btn btn-secondary">もう一度提出する</button>
            <button id="pl-back" class="btn btn-secondary">メニューに戻る</button>
          </div>
        </div>
      </div>`, 860);
    const canvas = document.getElementById('pl-cert') as HTMLCanvasElement;
    this.drawCertificate(canvas);
    (document.getElementById('pl-dl') as HTMLElement).onclick = () => {
      const fileName = `修了証_${this.task.title}_${this.userName}_${new Date().toISOString().split('T')[0]}.png`;
      return shared().downloadCertificateImage(canvas, fileName);
    };
    (document.getElementById('pl-retry') as HTMLElement).onclick = () => { this.data = null; this.fileName = ''; this.renderSubmit(); };
    (document.getElementById('pl-back') as HTMLElement).onclick = () => { window.location.href = '/quiz'; };
  }

  /** 既存の修了証と同じデザイン（800x600）。単元の最後の手順のコードを赤で載せる */
  drawCertificate(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const W = canvas.width, H = canvas.height;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#f8fafc'); g.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#059669'; ctx.lineWidth = 8; ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = '#047857'; ctx.lineWidth = 2; ctx.strokeRect(40, 40, W - 80, H - 80);
    // 四隅の飾り（コードの欄に重なっても文字が隠れないよう、先に描く）
    for (const [x, yy, c] of [[150, 150, '#10b981'], [W - 150, 150, '#059669'], [150, H - 150, '#047857'], [W - 150, H - 150, '#065f46']] as [number, number, string][]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, yy, 20, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.textAlign = 'center';
    const title = `「${this.task.title}」`;
    ctx.fillStyle = '#1e293b'; ctx.font = 'bold 44px sans-serif'; ctx.fillText('修了証', W / 2, 102);
    ctx.font = '20px sans-serif'; ctx.fillStyle = '#475569'; ctx.fillText('Certificate of Completion', W / 2, 134);
    ctx.fillStyle = '#0f172a'; this.fit(ctx, this.userName, 'bold', 34, W - 160); ctx.fillText(this.userName, W / 2, 186);
    ctx.font = '18px sans-serif'; ctx.fillStyle = '#374151'; ctx.fillText('上記の方は、以下の課題において合格して修了されました', W / 2, 222);
    ctx.fillStyle = '#047857'; this.fit(ctx, title, 'bold', 26, W - 120); ctx.fillText(title, W / 2, 262);
    // 最後の手順のコード（最大8行。それより長ければ7行＋…）
    let lines = this.code.split('\n');
    if (lines.length > 8) lines = [...lines.slice(0, 7), '…'];
    const boxX = 90, boxY = 282, boxW = W - 180, boxH = 36 + lines.length * 19;
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1; ctx.strokeRect(boxX, boxY, boxW, boxH);
    ctx.textAlign = 'left'; ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = '#1e293b';
    ctx.fillText(`最後の手順「${this.task.unit.steps[this.task.unit.steps.length - 1].title}」のコード`, boxX + 20, boxY + 22);
    ctx.font = '15px monospace'; ctx.fillStyle = '#dc2626';
    lines.forEach((l, i) => {
      let t = l;
      while (t && ctx.measureText(t).width > boxW - 40) t = t.slice(0, -1);
      ctx.fillText(t === l ? l : t.slice(0, -1) + '…', boxX + 20, boxY + 44 + i * 19);
    });
    ctx.textAlign = 'center';
    const y0 = boxY + boxH + 16;
    ctx.font = '18px sans-serif'; ctx.fillStyle = '#6b7280';
    ctx.fillText(`発行日: ${new Date().toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' })}　全${this.task.unit.steps.length}手順クリア`, W / 2, y0 + 20);
    ctx.font = 'bold 20px sans-serif'; ctx.fillStyle = '#059669'; ctx.fillText('じょうほうらいふ', W / 2, y0 + 50);
    // なりすまし防止情報
    const tr = trackingInfo(this.ip);
    ctx.font = '10px monospace'; ctx.fillStyle = '#f59e0b';
    const y = H - 40;
    ctx.textAlign = 'left'; ctx.fillText(`発行時刻: ${tr.timestamp}`, 43, y - 20); ctx.fillText(`アクセス元: ${tr.ipAddress}`, 43, y - 5);
    ctx.textAlign = 'right'; ctx.fillText(`端末: ${tr.userAgent}`, W - 43, y - 20); ctx.fillText(`画面: ${tr.screenInfo}`, W - 43, y - 5);
    ctx.textAlign = 'center'; ctx.fillText(`端末識別: ${tr.deviceUserHash}`, W / 2, y + 12);
  }

  /** 長い文字列は、幅に収まるまで文字を小さくする */
  private fit(ctx: CanvasRenderingContext2D, text: string, weight: string, size: number, maxW: number) {
    let s = size;
    ctx.font = `${weight} ${s}px sans-serif`;
    while (s > 12 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px sans-serif`; }
  }
}
