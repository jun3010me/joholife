// DB正規化シミュレータ：SQLコマンドの履歴を端末に残す（学習記録の書き出し・読み込みにも入る）
// ・SQLターミナルで Enter したコマンドを、joholife:database-simulator:v1:sql-history に足していく
//   （中身のしくみは src/utils/database-simulator/sql-history.ts。ページの module script が window.JoholifeSqlHistory を用意する）
// ・ページを開き直しても、↑↓キーで前に打ったコマンドを呼び出せる
// ・ターミナルの上の「🧹 履歴を消す」で、履歴だけを消す（テーブルやシナリオの進み具合はそのまま）
// 本体（sql-terminal.js）は変更せず、window.sqlTerminal のメソッドを包んで動かす。
(function () {
    const api = () => {
        const h = window.JoholifeSqlHistory;
        return h && typeof h.read === 'function' ? h : null;
    };

    // どこで打ったか（シナリオID、自由モードなら free）
    const whereNow = () => {
        const sm = window.scenarioMode;
        return sm && sm.mode === 'scenario' && sm.scenario ? sm.scenario.id : 'free';
    };

    function loadIntoTerminal(term) {
        const h = api();
        if (!h) return;
        try {
            term.history = h.read().commands.map(c => c.sql);
            term.historyIndex = term.history.length;
        } catch (e) { console.error(e); }
    }

    function note(text) {
        const out = document.getElementById('sql-terminal-output');
        if (!out) return;
        const div = document.createElement('div');
        div.className = 'terminal-result sqlh-note';
        div.textContent = text;
        out.appendChild(div);
        out.scrollTop = out.scrollHeight;
    }

    function init() {
        const term = window.sqlTerminal;
        if (!term) return;
        loadIntoTerminal(term);

        // Enter 1回ぶんを履歴に足す（空の入力は足さない）
        const origRun = term.executeCommand.bind(term);
        term.executeCommand = () => {
            const sql = term.input ? term.input.value.trim() : '';
            origRun();
            const h = api();
            if (sql && h) {
                try { h.append(sql, whereNow()); } catch (e) { console.error(e); }
            }
        };

        // 「🧹 履歴を消す」ボタン（×の左）
        const header = document.querySelector('.sql-terminal-header');
        const close = document.getElementById('sql-terminal-close-btn');
        if (header && close) {
            const wrap = document.createElement('div');
            wrap.className = 'sqlh-actions';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sqlh-clear-btn';
            btn.textContent = '🧹 履歴を消す';
            btn.title = 'これまでに打ったSQLコマンドの履歴を消します（テーブルやシナリオの進み具合はそのまま）';
            btn.addEventListener('click', () => {
                const h = api();
                const n = h ? h.read().commands.length : term.history.length;
                if (!confirm(`これまでに打ったSQLコマンドの履歴（${n}件）を消しますか？\nテーブルやシナリオの進み具合は消えません。`)) return;
                try { if (h) h.clear(); } catch (e) { console.error(e); }
                term.history = [];
                term.historyIndex = 0;
                note('🧹 コマンドの履歴を消しました（↑キーで呼び出せる履歴も空になりました）。');
                if (term.input) term.input.focus();
            });
            header.insertBefore(wrap, close);
            wrap.appendChild(btn);
            wrap.appendChild(close);
        }
    }

    // sql-terminal.js・scenario-mode.js より後で動く（どちらも DOMContentLoaded で準備する）
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0));
    else setTimeout(init, 0);
})();
