// シミュレータのメニューに置く「💾 学習記録」ボタン（共通ルール §5「書き出し・読み込みのボタンは、各シミュレータのメニューにも置く」）。
// 押すと、問題演習の一覧の上にあるのと同じ書き出し・読み込み（mountKirokuTransfer の compact）を小さな窓で開く。
// 見た目は src/styles/kiroku-transfer.css（kk- で始まるクラス）。ページで読み込んでおくこと。
import { mountKirokuTransfer } from './kiroku-transfer.ts';

export interface KirokuMenuOptions {
  /**
   * 読み込んで記録が変わったあとに呼ぶ。
   * シミュレータは、開いているシナリオの中身を読み直す必要があるので、ふつうはページを開き直す。
   * そのとき、自動保存が読み込んだ記録を上書きしないよう、先に止めておくこと。
   */
  onImported?: () => void;
}

/** button を「💾 学習記録」ボタンにする。窓はページの最後に1つだけ作る */
export function mountKirokuMenu(button: HTMLElement, opts: KirokuMenuOptions = {}): void {
  const pop = document.createElement('div');
  pop.className = 'kk-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', '学習記録の書き出し・読み込み');
  pop.innerHTML = '<div class="kk-pop-box"><button type="button" class="kk-pop-x" aria-label="閉じる">×</button><div class="kk-pop-body"></div></div>';
  document.body.appendChild(pop);

  let mounted = false;
  const close = () => { pop.hidden = true; button.setAttribute('aria-expanded', 'false'); button.focus(); };
  const open = () => {
    if (!mounted) {
      mountKirokuTransfer(pop.querySelector<HTMLElement>('.kk-pop-body')!, {
        compact: true,
        onImported: () => {
          const m = pop.querySelector('.kk-msg');
          if (m) m.innerHTML = '<p>読み込みました。この画面を開き直して、記録を反映します…</p>';
          setTimeout(() => opts.onImported?.(), 900);
        },
      });
      mounted = true;
    }
    pop.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    pop.querySelector<HTMLElement>('.kk-btn')?.focus();
  };

  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', (e) => { e.preventDefault(); if (pop.hidden) open(); else close(); });
  pop.querySelector('.kk-pop-x')!.addEventListener('click', close);
  pop.addEventListener('click', (e) => { if (e.target === pop) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) close(); });
}
