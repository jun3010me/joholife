// 学習記録の書き出し・読み込みのボタン（共通ルール §5）
// 問題演習の一覧のいちばん上に置く。各シミュレータのメニューにも、mountKirokuTransfer で同じものを置ける。
// 見た目は src/styles/kiroku-transfer.css（kk- で始まるクラス）
import { browserStorage } from '../../utils/joholife-storage/keys.ts';
import { applyImport, buildExport, exportFileName, parseKirokuFile, planImport, MAX_FILE_BYTES, type ImportPlan } from '../../utils/joholife-storage/transfer.ts';

/** 共通のダウンロード処理（public/scripts/certificate-download.js）。読み込んでいないページではリンクでダウンロードする */
async function download(blob: Blob, fileName: string): Promise<void> {
  const shared = (window as unknown as { downloadFileShared?: (b: Blob, f: string) => Promise<void> }).downloadFileShared;
  if (shared) return shared(blob, fileName);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export interface KirokuTransferOptions {
  /** 読み込んで記録が変わったあとに呼ぶ（一覧の印を描き直すなど） */
  onImported?: () => void;
  /** 狭い場所（シミュレータのメニュー）用に、説明文を短くする */
  compact?: boolean;
}

export function mountKirokuTransfer(root: HTMLElement, opts: KirokuTransferOptions = {}): void {
  const store = browserStorage();
  root.classList.add('kk-panel');
  if (opts.compact) root.classList.add('kk-compact');
  root.innerHTML = `
    <div class="kk-text">
      <strong class="kk-title">💾 学習記録</strong>
      <span class="kk-desc">${opts.compact
        ? 'この端末の記録をファイルにして、ほかの端末に引き継げます'
        : 'この端末に保存されている学習の記録を、1つのファイルにまとめて書き出せます。端末を変えるときや、記録が消えたときの控えに使ってください。読み込んでも、この端末の記録は消えません（合わせます）。'}</span>
    </div>
    <div class="kk-buttons">
      <button type="button" class="kk-btn" data-kk="export">📤 書き出す</button>
      <button type="button" class="kk-btn" data-kk="import">📥 読み込む</button>
      <input type="file" accept=".json,application/json" hidden data-kk="file">
    </div>
    <div class="kk-msg" role="status" aria-live="polite"></div>`;

  const msg = root.querySelector<HTMLElement>('.kk-msg')!;
  const fileInput = root.querySelector<HTMLInputElement>('[data-kk="file"]')!;
  const show = (html: string, kind: 'info' | 'ok' | 'error' = 'info') => {
    msg.className = `kk-msg kk-msg-${kind}`;
    msg.innerHTML = html;
  };

  if (!store) {
    root.querySelectorAll<HTMLButtonElement>('.kk-btn').forEach((b) => { b.disabled = true; });
    show('このブラウザでは、端末に記録を保存できない設定になっています（プライベートモードなど）。', 'error');
    return;
  }

  root.querySelector('[data-kk="export"]')!.addEventListener('click', async () => {
    const file = buildExport(store);
    const n = Object.keys(file.items).length;
    if (n === 0) {
      show('この端末には、まだ書き出す記録がありません。', 'info');
      return;
    }
    const name = exportFileName();
    await download(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }), name);
    show(`「${name}」に ${n} 件の記録を書き出しました。`, 'ok');
  });

  root.querySelector('[data-kk="import"]')!.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      show('ファイルが大きすぎます。じょうほうらいふで書き出したファイルを選んでください。', 'error');
      return;
    }
    const parsed = parseKirokuFile(await f.text());
    if (!parsed.ok) {
      show(`読み込めませんでした。${parsed.reason}`, 'error');
      return;
    }
    confirmPlan(planImport(store, parsed.file));
  });

  const confirmPlan = (plan: ImportPlan) => {
    const s = plan.summary;
    if (plan.writes.length === 0) {
      show('このファイルの記録は、この端末にもうそろっています。変わるものはありませんでした。', 'info');
      return;
    }
    const lines = [
      s.newlyDone ? `<li>新しく終わるシナリオ　<b>${s.newlyDone}</b> 件</li>` : '',
      s.added ? `<li>この端末になかった記録　<b>${s.added}</b> 件</li>` : '',
      s.updated ? `<li>合わせて新しくなる記録　<b>${s.updated}</b> 件</li>` : '',
      s.kept ? `<li>この端末のほうを残す記録　${s.kept} 件</li>` : '',
    ].join('');
    show(`
      <p>このファイルを読み込むと、次のようになります。</p>
      <ul class="kk-summary">${lines}</ul>
      <p class="kk-note">この端末の記録は消えません。終わった印は、どちらかで終わっていれば残ります。</p>
      <div class="kk-buttons">
        <button type="button" class="kk-btn kk-btn-primary" data-kk="apply">合わせる</button>
        <button type="button" class="kk-btn" data-kk="cancel">やめる</button>
      </div>`, 'info');
    msg.querySelector('[data-kk="cancel"]')!.addEventListener('click', () => show('読み込みをやめました。', 'info'));
    msg.querySelector('[data-kk="apply"]')!.addEventListener('click', () => {
      const failed = applyImport(store, plan);
      if (failed.length) {
        show(`${failed.length} 件の記録を保存できませんでした（端末の空きが足りないかもしれません）。ほかの記録は読み込みました。`, 'error');
      } else {
        show('読み込みました。開いているシミュレータがあれば、開き直すと反映されます。', 'ok');
      }
      opts.onImported?.();
    });
  };
}
