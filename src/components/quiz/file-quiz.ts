// 「シミュレータの保存JSONを提出して判定する」問題演習の画面（氏名 → 提出 → 判定結果と解説 → 修了証）。
// データベース正規化課題①〜③で使う。前は各ページに同じコードのコピーがあったものを、ここ1か所にまとめた（2026-12-16）。
// 課題ごとにちがうのは、課題文・解説（FileQuizTask）と、判定のしかた（FileQuizOptions）だけ。
// ページで /scripts/certificate-download.js を先に読み込んでおくこと。
import { drawBasicCertificate } from './basic-certificate.ts';
import { fetchIpAddress } from './device-fingerprint.ts';

export interface FileQuizTask {
  /** 問題演習の単元ID（URLは /quiz/<id>） */
  id: string;
  title: string;
  /** 「課題①」のような短い呼び名 */
  shortTitle: string;
  description: string;
  icon: string;
  estimatedTime: number;
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
  questionTitle: string;
  /** 課題文・解説（Markdown風。リンクなどのHTMLも書ける） */
  body: string;
  explanation: string;
}

export interface FileQuizResult { valid: boolean; message: string }

export interface FileQuizOptions {
  /** 例：データベース正規化シミュレータ */
  simulatorName: string;
  /** 提出されたJSONを判定する（例外を投げたら「形式を確認してください」になる） */
  judgeFile: (data: unknown) => FileQuizResult;
  /** 判定中に例外が出たときのことば */
  judgeErrorMessage: string;
  /** 解説を、合格したときだけ出す（途中の判定で答えが分かってしまう課題） */
  explainAfterPass?: boolean;
  /** 「この端末の記録で判定」を出すとき */
  local?: {
    /** 記録の状態（なし・途中・完了） */
    status: () => 'none' | 'doing' | 'done';
    judge: () => FileQuizResult;
  };
}

const NAME_KEY = 'quizStudentName';
const DIFF: Record<FileQuizTask['difficulty'], string> = { easy: '初級', medium: '中級', hard: '上級' };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function parseMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*(?!\*)([^*]+)\*(?!\*)/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code style="background: #f3f4f6; padding: 0.125rem 0.25rem; border-radius: 0.25rem; font-family: monospace;">$1</code>')
    .replace(/<br>/g, '<br>')
    .replace(/\n/g, '<br>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color: var(--primary-color); text-decoration: underline;">$1</a>');
}

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`;

export function mountFileQuiz(root: HTMLElement, task: FileQuizTask, options: FileQuizOptions): void {
  new FileQuizSession(root, task, options).renderName();
}

class FileQuizSession {
  private userName = '';
  private startTime = new Date();
  private data: unknown = null;
  private result: FileQuizResult | null = null;
  private ip = 'N/A';

  constructor(private root: HTMLElement, private task: FileQuizTask, private opt: FileQuizOptions) {
    fetchIpAddress().then((ip) => { this.ip = ip; });
  }

  private seconds() {
    return Math.floor((Date.now() - this.startTime.getTime()) / 1000);
  }

  /** 上の「進捗」の枠（提出画面と判定結果で同じもの） */
  private progressHtml(): string {
    const submitted = this.result ? 1 : 0;
    const passed = this.result?.valid ? 1 : 0;
    return `<div class="card" style="margin-bottom: 2rem;">
          <div style="margin-bottom: 1.5rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
              <span style="font-size: 0.875rem; font-weight: 500; color: var(--text-primary);">進捗</span>
              <span style="font-size: 0.875rem; color: var(--text-secondary);">
                1 / 1
              </span>
            </div>
            <div style="width: 100%; background: var(--border); border-radius: var(--radius-md); height: 8px;">
              <div
                style="background: linear-gradient(90deg, var(--primary-color), var(--secondary-color)); height: 8px; border-radius: var(--radius-md); transition: all 0.3s ease; width: 100%;"
              ></div>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 1rem; text-align: center;">
            <div style="background: var(--surface); border-radius: var(--radius-md); padding: 1rem;">
              <div style="font-size: 1.5rem; font-weight: 700; color: var(--primary-color);">${submitted}</div>
              <div style="font-size: 0.75rem; color: var(--primary-color); font-weight: 500;">提出済み</div>
            </div>
            <div style="background: var(--surface); border-radius: var(--radius-md); padding: 1rem;">
              <div style="font-size: 1.5rem; font-weight: 700; color: var(--secondary-color);">${passed}</div>
              <div style="font-size: 0.75rem; color: var(--secondary-color); font-weight: 500;">合格</div>
            </div>
            <div style="background: var(--surface); border-radius: var(--radius-md); padding: 1rem;">
              <div style="font-size: 1.5rem; font-weight: 700; color: var(--accent-color);">
                ${passed * 100}%
              </div>
              <div style="font-size: 0.75rem; color: var(--accent-color); font-weight: 500;">合格率</div>
            </div>
            <div style="background: var(--surface); border-radius: var(--radius-md); padding: 1rem;">
              <div style="font-size: 1.5rem; font-weight: 700; color: var(--primary-color);">
                ${clock(this.seconds())}
              </div>
              <div style="font-size: 0.75rem; color: var(--primary-color); font-weight: 500;">経過時間</div>
            </div>
          </div>
        </div>`;
  }

  private localHtml(): string {
    if (!this.opt.local) return '';
    const status = this.opt.local.status();
    const note = {
      done: 'この端末で、このシナリオを最後まで終えています',
      doing: 'この端末で、このシナリオに取り組んでいる途中です',
      none: 'この端末（このブラウザ）には、まだこのシナリオの記録がありません',
    }[status];
    const has = status !== 'none';
    return `<div style="border: 1px solid var(--border); border-radius: var(--radius-md); padding: 1.25rem; margin-top: 1rem; text-align: center;">
                  <p style="font-weight: 600; margin-bottom: 0.25rem;">💻 この端末の記録</p>
                  <p style="color: var(--text-muted); font-size: 0.875rem; margin-bottom: 0.75rem;">${note}<br>同じ端末でシナリオに取り組んだときは、ファイルを保存しなくてもこのボタンで提出できます</p>
                  <button id="local-record-button" class="btn btn-primary" ${has ? '' : 'disabled'} style="opacity: ${has ? 1 : 0.5};">この端末の記録で判定</button>
                </div>`;
  }

  // ---------- 氏名 ----------
  renderName(): void {
    const t = this.task;
    const savedName = (localStorage.getItem(NAME_KEY) ?? '').trim();
    this.root.innerHTML = `
      <div style="max-width: 600px; margin: 0 auto; text-align: center;">
        <div class="card" style="padding: 3rem;">
          <div style="margin-bottom: 2rem;">
            <div style="font-size: 3rem; margin-bottom: 1rem;">
              ${t.icon}
            </div>
            <h2 style="font-size: 1.75rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem; line-height: 1.2; hyphens: auto; word-break: break-word;">
              <span style="display: inline-block; max-width: 100%; font-size: clamp(1.25rem, 4vw, 1.75rem);">
                ${t.title}
              </span>
            </h2>
            <p style="color: var(--text-secondary); margin-bottom: 2rem;">
              ${t.description}
            </p>
            <div style="display: flex; justify-content: center; gap: 2rem; margin-bottom: 2rem; font-size: 0.875rem; color: var(--text-muted);">
              <div style="display: flex; align-items: center; gap: 0.5rem;">
                <svg style="width: 16px; height: 16px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                約${t.estimatedTime}分
              </div>
              <div style="display: flex; align-items: center; gap: 0.5rem;">
                <svg style="width: 16px; height: 16px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                全1課題
              </div>
            </div>
          </div>

          <div style="border-top: 1px solid var(--border); padding-top: 2rem;">
            ${savedName ? `
              <h3 style="font-size: 1.25rem; font-weight: 600; color: var(--text-primary); margin-bottom: 1rem;">
                🎯 ${t.title}開始！
              </h3>
              <p style="color: var(--text-secondary); margin-bottom: 2rem; font-size: 1rem;">
                ${esc(savedName)}さん、${t.shortTitle}を開始しますか？
              </p>

              <div style="display: flex; flex-direction: column; gap: 1rem; align-items: center;">
                <button
                  id="start-quiz-button"
                  class="btn btn-primary"
                  style="padding: 0.75rem 2rem; font-size: 1rem;"
                >
                  はい、開始する
                </button>

                <button
                  id="change-name-button"
                  class="btn btn-secondary"
                  style="font-size: 0.875rem;"
                >
                  別の名前で開始
                </button>

                <button
                  onclick="window.location.href='/quiz'"
                  class="btn btn-secondary"
                  style="font-size: 0.875rem;"
                >
                  メニューに戻る
                </button>
              </div>
            ` : `
              <h3 style="font-size: 1.25rem; font-weight: 600; color: var(--text-primary); margin-bottom: 1rem;">
                お名前を入力してください
              </h3>
              <p style="color: var(--text-secondary); margin-bottom: 2rem; font-size: 0.875rem;">
                100%の合格率で全課題をクリアすると、修了証が発行されます<br>
                ※入力された氏名は、修了証発行にのみ使用されます。
              </p>

              <div style="margin-bottom: 2rem;">
                <input
                  type="text"
                  id="user-name-input"
                  placeholder="山田太郎"
                  style="
                    width: 100%;
                    max-width: 300px;
                    padding: 0.75rem 1rem;
                    border: 2px solid var(--border);
                    border-radius: var(--radius-md);
                    font-size: 1rem;
                    text-align: center;
                    transition: border-color 0.2s ease;
                  "
                  maxlength="20"
                />
              </div>

              <div style="display: flex; flex-direction: column; gap: 1rem; align-items: center;">
                <button
                  id="start-quiz-button"
                  class="btn btn-primary"
                  style="padding: 0.75rem 2rem; font-size: 1rem;"
                  disabled
                >
                  課題を開始
                </button>

                <button
                  onclick="window.location.href='/quiz'"
                  class="btn btn-secondary"
                  style="font-size: 0.875rem;"
                >
                  メニューに戻る
                </button>
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    const start = el<HTMLButtonElement>('start-quiz-button')!;
    if (savedName) {
      start.onclick = () => this.start(savedName);
      el('change-name-button')!.onclick = () => {
        localStorage.removeItem(NAME_KEY);
        this.renderName();
      };
      return;
    }
    const input = el<HTMLInputElement>('user-name-input')!;
    const go = () => {
      const n = input.value.trim();
      if (!n) return;
      localStorage.setItem(NAME_KEY, n);
      this.start(n);
    };
    input.oninput = () => {
      start.disabled = !input.value.trim();
      start.style.opacity = start.disabled ? '0.5' : '1';
    };
    // keypress は日本語入力の変換を確定する Enter では出ないので、こちらを使う
    input.addEventListener('keypress', (e) => { if (e.key === 'Enter') go(); });
    start.onclick = go;
    input.focus();
  }

  private start(name: string) {
    this.userName = name;
    this.restart();
  }

  /** 開始・もう一度挑戦：時間と結果を最初に戻して、提出画面を出す */
  private restart() {
    this.startTime = new Date();
    this.result = null;
    this.data = null;
    this.renderSubmit();
  }

  // ---------- 提出 ----------
  private renderSubmit() {
    const t = this.task;
    this.root.innerHTML = `
      <div class="space-y-6">
        ${this.progressHtml()}

        <!-- Question Card -->
        <div class="card" style="overflow: hidden; margin-bottom: 2rem;">
          <!-- Header -->
          <div style="background: linear-gradient(135deg, var(--primary-color), var(--secondary-color)); padding: 2rem; color: white;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1rem;">
              <div style="display: flex; align-items: center; gap: 0.75rem;">
                <span style="font-size: 1.5rem; font-weight: 700;">課題 1</span>
                <span style="opacity: 0.8;">/ 1</span>
              </div>
              <div style="display: flex; align-items: center; gap: 0.5rem;">
                <span style="background: rgba(255,255,255,0.2); padding: 0.25rem 0.75rem; border-radius: var(--radius-md); font-size: 0.875rem; font-weight: 500;">
                  ${DIFF[t.difficulty]}
                </span>
                <span style="background: rgba(255,255,255,0.2); padding: 0.25rem 0.75rem; border-radius: var(--radius-md); font-size: 0.875rem; font-weight: 500;">
                  ${t.points}点
                </span>
              </div>
            </div>
          </div>

          <!-- Question Content -->
          <div style="padding: 2rem;">
            <h3 style="font-size: 1.25rem; font-weight: 600; color: var(--text-primary); margin-bottom: 1rem;">
              ${parseMarkdown(t.questionTitle)}
            </h3>

            <div style="color: var(--text-secondary); margin-bottom: 2rem; line-height: 1.6;">
              ${parseMarkdown(t.body)}
            </div>

            <!-- File Upload Area -->
            <div style="margin-bottom: 2rem;">
              <div
                id="file-drop-zone"
                style="
                  border: 2px dashed var(--border);
                  border-radius: var(--radius-md);
                  padding: 2rem;
                  text-align: center;
                  background: var(--surface);
                  transition: all 0.3s ease;
                  cursor: pointer;
                "
              >
                <div style="margin-bottom: 1rem;">
                  <svg style="width: 48px; height: 48px; margin: 0 auto; color: var(--text-muted);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                </div>
                <p style="color: var(--text-primary); font-weight: 500; margin-bottom: 0.5rem;">
                  JSONファイルをドラッグ＆ドロップまたはクリックしてアップロード
                </p>
                <p style="color: var(--text-muted); font-size: 0.875rem;">
                  ${esc(this.opt.simulatorName)}からエクスポートしたJSONファイルをアップロードしてください
                </p>
                <input
                  type="file"
                  id="file-input"
                  accept=".json"
                  style="display: none;"
                />
              </div>

              ${this.localHtml()}

              <!-- File Info Display -->
              <div id="file-info" style="display: none; margin-top: 1rem; padding: 1rem; background: #f0fdf4; border: 1px solid #22c55e; border-radius: var(--radius-md);">
                <div style="display: flex; align-items: center; gap: 0.5rem; color: #065f46;">
                  <svg style="width: 20px; height: 20px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span id="file-name" style="font-weight: 500;"></span>
                </div>
              </div>
            </div>

            <!-- Navigation -->
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div></div>
              <button
                id="submit-button"
                disabled
                class="btn btn-secondary"
                style="display: flex; align-items: center; opacity: 0.5; cursor: not-allowed;"
              >
                判定を実行
                <svg style="width: 20px; height: 20px; margin-left: 8px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const drop = el('file-drop-zone')!;
    const input = el<HTMLInputElement>('file-input')!;
    const lit = (on: boolean) => {
      drop.style.borderColor = on ? 'var(--primary-color)' : 'var(--border)';
      drop.style.background = on ? 'var(--primary-bg-light)' : 'var(--surface)';
    };
    drop.onclick = () => input.click();
    drop.ondragover = (e) => { e.preventDefault(); lit(true); };
    drop.ondragleave = () => lit(false);
    drop.ondrop = (e) => {
      e.preventDefault();
      lit(false);
      const f = e.dataTransfer?.files[0];
      if (!f) return;
      if (f.type === 'application/json' || f.name.endsWith('.json')) this.readFile(f);
      else alert('JSONファイルを選択してください。');
    };
    // input は枠の中にあるので、クリックが枠に戻って二重に開かないようにする
    input.onclick = (e) => e.stopPropagation();
    input.onchange = () => { if (input.files?.[0]) this.readFile(input.files[0]); };
    el('submit-button')!.onclick = () => this.judgeFile();
    const local = el('local-record-button');
    if (local) local.onclick = () => this.showResult(this.opt.local!.judge());
  }

  private readFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        this.data = JSON.parse(String(reader.result));
      } catch (error) {
        console.error('Error parsing JSON:', error);
        alert(`JSONファイルの形式が正しくありません。${this.opt.simulatorName}からエクスポートしたファイルを使用してください。`);
        return;
      }
      const submit = el<HTMLButtonElement>('submit-button');
      if (!submit) return;
      el('file-name')!.textContent = file.name;
      el('file-info')!.style.display = 'block';
      submit.disabled = false;
      submit.className = 'btn btn-primary';
      submit.style.opacity = '1';
      submit.style.cursor = 'pointer';
    };
    reader.readAsText(file);
  }

  private judgeFile() {
    if (!this.data) return;
    try {
      this.showResult(this.opt.judgeFile(this.data));
    } catch (error) {
      console.error('Error evaluating file:', error);
      this.showResult({ valid: false, message: this.opt.judgeErrorMessage });
    }
  }

  // ---------- 判定結果と解説 ----------
  private showResult(result: FileQuizResult) {
    const t = this.task;
    this.result = result;
    this.root.innerHTML = `
      <div class="space-y-6">
        ${this.progressHtml()}

        <!-- Result Card -->
        <div class="card" style="overflow: hidden; margin-bottom: 2rem;">
          <!-- Header -->
          <div style="background: linear-gradient(135deg, ${result.valid ? '#10b981, #059669' : '#ef4444, #dc2626'}); padding: 2rem; color: white;">
            <div style="text-align: center;">
              <div style="font-size: 3rem; margin-bottom: 1rem;">
                ${result.valid ? '🎉' : '❌'}
              </div>
              <h2 style="font-size: 1.5rem; font-weight: 700; margin-bottom: 0.5rem; color: white;">
                ${result.valid ? '合格です！' : '不合格です'}
              </h2>
              <p style="opacity: 0.9; color: white;">
                課題 1: ${parseMarkdown(t.questionTitle)}
              </p>
            </div>
          </div>

          <!-- Content -->
          <div style="padding: 2rem;">
            <div style="margin-bottom: 2rem;">
              <h3 style="font-size: 1.125rem; font-weight: 600; color: var(--text-primary); margin-bottom: 1rem;">判定結果</h3>
              <div style="
                background: ${result.valid ? '#f0fdf4' : '#fef2f2'};
                border: 1px solid ${result.valid ? '#22c55e' : '#ef4444'};
                border-radius: var(--radius-md);
                padding: 1.5rem;
                color: ${result.valid ? '#065f46' : '#991b1b'};
              ">
                <p style="margin: 0; line-height: 1.6;">
                  ${esc(result.message)}
                </p>
              </div>
            </div>

            <!-- Explanation -->
            ${t.explanation ? `
              <div style="margin-bottom: 2rem;">
                <h3 style="font-size: 1.125rem; font-weight: 600; color: var(--text-primary); margin-bottom: 1rem;">解説</h3>
                <div style="
                  background: var(--surface);
                  border-radius: var(--radius-md);
                  padding: 1.5rem;
                  border-left: 4px solid var(--primary-color);
                ">
                  <div style="color: var(--text-secondary); line-height: 1.6;">
                    ${this.opt.explainAfterPass && !result.valid ? '合格すると、ここで解説が読めます。' : parseMarkdown(t.explanation)}
                  </div>
                </div>
              </div>
            ` : ''}

            <!-- Navigation -->
            <div style="display: flex; justify-content: center; gap: 1rem;">
              <button
                id="continue-button"
                class="btn btn-primary"
                style="display: flex; align-items: center; padding: 0.75rem 2rem;"
              >
                結果を見る
                <svg style="width: 20px; height: 20px; margin-left: 8px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    el('continue-button')!.onclick = () => (result.valid ? this.renderCertificate() : this.renderFailed());
  }

  /** 不合格のときの結果画面（合格なら修了証へ進む） */
  private renderFailed() {
    this.root.innerHTML = `
      <div style="max-width: 800px; margin: 0 auto;">
        <div style="text-align: center; margin-bottom: 2rem;">
          <h2 style="font-size: 2rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">課題完了！</h2>
          <p style="color: var(--text-secondary);">お疲れ様でした。結果を確認してください。</p>
        </div>

        <div class="card" style="overflow: hidden; margin-bottom: 2rem;">
          <div style="background: linear-gradient(135deg, var(--primary-color), var(--secondary-color)); padding: 2rem; color: white;">
            <div style="text-align: center;">
              <div style="
                font-size: 3rem;
                font-weight: 700;
                margin-bottom: 0.5rem;
                background: rgba(255,255,255,0.2);
                border-radius: 50%;
                width: 96px;
                height: 96px;
                display: flex;
                align-items: center;
                justify-content: center;
                margin: 0 auto 1rem auto;
              ">
                <span style="color: white;">F</span>
              </div>
              <div style="font-size: 1.5rem; font-weight: 700; margin-bottom: 0.25rem;">0%</div>
              <div style="opacity: 0.9;">0 / 1 課題合格</div>
            </div>
          </div>

          <div style="padding: 2rem;">
            <div style="text-align: center; margin-bottom: 2rem;">
              <p style="font-size: 1.125rem; color: var(--text-primary);">復習が必要です。基礎からもう一度確認しましょう。</p>
            </div>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 1rem; margin-bottom: 2rem; text-align: center;">
              <div style="background: var(--surface); border-radius: var(--radius-md); padding: 1rem;">
                <div style="font-size: 1.5rem; font-weight: 700; color: var(--primary-color);">1</div>
                <div style="font-size: 0.875rem; color: var(--primary-color); font-weight: 500;">総課題数</div>
              </div>
              <div style="background: var(--surface); border-radius: var(--radius-md); padding: 1rem;">
                <div style="font-size: 1.5rem; font-weight: 700; color: var(--secondary-color);">0</div>
                <div style="font-size: 0.875rem; color: var(--secondary-color); font-weight: 500;">合格数</div>
              </div>
              <div style="background: var(--surface); border-radius: var(--radius-md); padding: 1rem;">
                <div style="font-size: 1.5rem; font-weight: 700; color: var(--accent-color);">1</div>
                <div style="font-size: 0.875rem; color: var(--accent-color); font-weight: 500;">不合格数</div>
              </div>
              <div style="background: var(--surface); border-radius: var(--radius-md); padding: 1rem;">
                <div style="font-size: 1.5rem; font-weight: 700; color: var(--primary-color);">
                  ${clock(this.seconds())}
                </div>
                <div style="font-size: 0.875rem; color: var(--primary-color); font-weight: 500;">所要時間</div>
              </div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 0.75rem; align-items: center;">
              <button
                id="retry-button"
                class="btn btn-primary"
                style="display: flex; align-items: center; margin-bottom: 0.5rem;"
              >
                <svg style="width: 20px; height: 20px; margin-right: 8px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                もう一度挑戦
              </button>
              <button
                onclick="window.location.href='/quiz'"
                class="btn btn-secondary"
                style="display: flex; align-items: center;"
              >
                <svg style="width: 20px; height: 20px; margin-right: 8px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                </svg>
                メニューに戻る
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    el('retry-button')!.onclick = () => this.restart();
  }

  // ---------- 修了証 ----------
  private renderCertificate() {
    this.root.innerHTML = `
      <div style="max-width: 800px; margin: 0 auto; text-align: center;">
        <div style="margin-bottom: 2rem;">
          <div style="font-size: 3rem; margin-bottom: 1rem;">🎉</div>
          <h2 style="font-size: 2rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">
            おめでとうございます！
          </h2>
          <p style="color: var(--text-secondary); font-size: 1.125rem;">
            全問正解で修了証が発行されました
          </p>
        </div>
        <!-- Certificate Preview -->
        <div class="card" style="margin-bottom: 2rem; padding: 0; overflow: hidden; background: #f8fafb;">
          <div style="padding: 1rem; background: var(--surface); border-bottom: 1px solid var(--border);">
            <h3 style="margin: 0; color: var(--text-primary); font-weight: 600;">修了証プレビュー</h3>
          </div>
          <div style="padding: 2rem; background: white;">
            <canvas
              id="certificate-canvas"
              width="800"
              height="600"
              style="max-width: 100%; height: auto; border: 1px solid #e5e7eb;"
            ></canvas>
          </div>
        </div>
        <!-- Download Button -->
        <div style="display: flex; flex-direction: column; gap: 1rem; align-items: center;">
          <button
            id="download-certificate-button"
            class="btn btn-primary"
            style="padding: 0.75rem 2rem; font-size: 1rem; display: flex; align-items: center; gap: 0.5rem;"
          >
            <svg style="width: 20px; height: 20px;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            修了証をダウンロード
          </button>

          <div style="display: flex; gap: 1rem;">
            <button
              id="certificate-retry-button"
              class="btn btn-secondary"
            >
              もう一度挑戦
            </button>
            <button
              onclick="window.location.href='/quiz'"
              class="btn btn-secondary"
            >
              メニューに戻る
            </button>
          </div>
        </div>
      </div>
    `;
    const canvas = el<HTMLCanvasElement>('certificate-canvas')!;
    drawBasicCertificate(canvas, { userName: this.userName, title: this.task.title, ip: this.ip });
    el('download-certificate-button')!.onclick = () => {
      const fileName = `修了証_${this.task.title}_${this.userName}_${new Date().toISOString().split('T')[0]}.png`;
      (window as unknown as { downloadCertificateImage: (c: HTMLCanvasElement, f: string) => void }).downloadCertificateImage(canvas, fileName);
    };
    el('certificate-retry-button')!.onclick = () => this.restart();
  }
}
