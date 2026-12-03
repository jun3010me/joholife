// sql-terminal.js
// SQLターミナルのUI管理

class SQLTerminal {
    constructor() {
        this.modal = null;
        this.output = null;
        this.input = null;
        this.history = [];
        this.historyIndex = -1;
        this.isComposing = false; // IME入力中かどうか
    }

    init() {
        this.modal = document.getElementById('sql-terminal-modal');
        this.output = document.getElementById('sql-terminal-output');
        this.input = document.getElementById('sql-terminal-input');

        // 閉じるボタン
        const closeBtn = document.getElementById('sql-terminal-close-btn');
        closeBtn.addEventListener('click', () => this.close());

        // モーダルの外側をクリックで閉じる
        this.modal.addEventListener('click', (e) => {
            if (e.target === this.modal) {
                this.close();
            }
        });

        // Enterキーでコマンド実行、Shift+Enterで改行
        this.input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                if (e.shiftKey) {
                    // Shift+Enterの場合は改行を許可（何もしない）
                    // textareaの高さを自動調整
                    setTimeout(() => this.autoResize(), 0);
                } else {
                    // Enterのみの場合はコマンド実行
                    e.preventDefault();
                    this.executeCommand();
                }
            } else if (e.key === 'Escape') {
                this.close();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                this.navigateHistory(-1);
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                this.navigateHistory(1);
            }
        });

        // IME入力の開始と終了を検出
        this.input.addEventListener('compositionstart', () => {
            this.isComposing = true;
        });

        this.input.addEventListener('compositionend', () => {
            this.isComposing = false;
        });

        // textareaの入力に応じて高さを自動調整とアルファベット大文字化
        this.input.addEventListener('input', () => {
            this.autoUpperCase();
            this.autoResize();
        });

        // 貼り付け時にも高さを自動調整と大文字化
        this.input.addEventListener('paste', () => {
            setTimeout(() => {
                this.autoUpperCase();
                this.autoResize();
            }, 0);
        });
    }

    open() {
        // シミュレータのテーブルをインポート（コピーを渡し、閉じるときに差分を反映する）
        if (window.simulator && window.sqlEngine) {
            const tables = Array.from(window.simulator.tables.values());
            window.sqlEngine.importTables(JSON.parse(JSON.stringify(tables)));
            this.snapshot = JSON.stringify(window.sqlEngine.tables);
        }

        this.modal.classList.add('active');
        this.input.focus();
    }

    close() {
        this.modal.classList.remove('active');

        const sim = window.simulator;
        const engine = window.sqlEngine;
        if (!sim || !engine) return;

        // SQLで何も変更していなければ、シミュレータには触らない
        if (this.snapshot === JSON.stringify(engine.tables)) return;

        // 既存のテーブル（名前で対応づけ）の位置・ID・列IDを引き継ぐ
        const existingByName = new Map();
        for (const table of sim.tables.values()) {
            existingByName.set(table.name, table);
        }

        const newTables = new Map();
        let newTableCount = 0;

        for (const [tableName, tableData] of Object.entries(engine.tables)) {
            const existing = existingByName.get(tableName);
            let tableId, x, y, zIndex;

            if (existing) {
                tableId = existing.id;
                x = existing.x;
                y = existing.y;
                zIndex = existing.zIndex;
            } else {
                tableId = sim.nextTableId++;
                x = 150 + (newTableCount * 80);
                y = 150 + (newTableCount * 80);
                zIndex = sim.nextZIndex++;
                newTableCount++;
            }

            const columns = tableData.columns.map(col => {
                const old = existing ? existing.columns.find(c => c.name === col.name) : null;
                const column = {
                    id: old ? old.id : sim.nextColumnId++,
                    name: col.name,
                    isPrimaryKey: col.isPrimaryKey,
                    dataType: col.dataType
                };
                if (col.foreignKey) column.foreignKey = col.foreignKey;
                return column;
            });

            newTables.set(tableId, {
                id: tableId,
                name: tableName,
                x: x,
                y: y,
                width: existing ? existing.width : 300,
                height: existing ? existing.height : 200,
                zIndex: zIndex,
                columns: columns,
                sampleData: tableData.rows
            });
        }

        // SQLエンジンの状態をシミュレータに反映（削除も含む）
        sim.tables = newTables;
        sim.selectedTable = null;
        sim.selectedColumns.clear();
        sim.detectRelations();
        sim.saveState();
        sim.render();
    }

    executeCommand() {
        const command = this.input.value.trim();

        if (!command) {
            return;
        }

        // コマンドを履歴に追加
        this.history.push(command);
        this.historyIndex = this.history.length;

        // コマンドを表示
        this.appendCommand(command);

        // コマンドを実行
        if (window.sqlEngine) {
            const result = window.sqlEngine.execute(command);
            this.displayResult(result);
        } else {
            this.appendError('SQLエンジンが初期化されていません');
        }

        // 入力欄をクリア
        this.input.value = '';

        // textareaの高さをリセット
        this.input.style.height = 'auto';
        this.input.style.overflowY = 'hidden';

        // 出力を最下部にスクロール
        this.output.scrollTop = this.output.scrollHeight;
    }

    appendCommand(command) {
        const div = document.createElement('div');
        div.className = 'terminal-command';
        div.textContent = `SQL> ${command}`;
        this.output.appendChild(div);
    }

    displayResult(result) {
        // 複数コマンドの結果の場合
        if (result.results && Array.isArray(result.results)) {
            for (const singleResult of result.results) {
                this.displaySingleResult(singleResult);
            }
        } else {
            // 単一コマンドの結果
            this.displaySingleResult(result);
        }
    }

    displaySingleResult(result) {
        if (result.success) {
            if (result.table) {
                // テーブル形式で表示
                this.appendTable(result.table);
            }

            if (result.message) {
                this.appendResult(result.message);
            }
        } else {
            this.appendError(result.error || '不明なエラー');
        }
    }

    appendResult(message) {
        const div = document.createElement('div');
        div.className = 'terminal-result';
        div.textContent = message;
        this.output.appendChild(div);
    }

    appendError(error) {
        const div = document.createElement('div');
        div.className = 'terminal-error';
        div.textContent = `エラー: ${error}`;
        this.output.appendChild(div);
    }

    appendTable(tableData) {
        const table = document.createElement('table');
        table.className = 'terminal-table';

        // ヘッダー
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');

        for (const column of tableData.columns) {
            const th = document.createElement('th');
            th.textContent = column;
            headerRow.appendChild(th);
        }

        thead.appendChild(headerRow);
        table.appendChild(thead);

        // ボディ
        const tbody = document.createElement('tbody');

        for (const row of tableData.rows) {
            const tr = document.createElement('tr');

            for (const cell of row) {
                const td = document.createElement('td');
                td.textContent = cell;
                tr.appendChild(td);
            }

            tbody.appendChild(tr);
        }

        table.appendChild(tbody);

        this.output.appendChild(table);
    }

    navigateHistory(direction) {
        if (this.history.length === 0) {
            return;
        }

        this.historyIndex += direction;

        if (this.historyIndex < 0) {
            this.historyIndex = 0;
        } else if (this.historyIndex >= this.history.length) {
            this.historyIndex = this.history.length;
            this.input.value = '';
            this.autoResize(); // 高さをリセット
            return;
        }

        this.input.value = this.history[this.historyIndex];
        this.autoResize(); // 複数行のコマンドに合わせて高さを調整
    }

    clear() {
        // ウェルカムメッセージ以外をクリア
        const welcome = this.output.querySelector('.terminal-welcome');
        this.output.innerHTML = '';
        if (welcome) {
            this.output.appendChild(welcome);
        }
    }

    // SQLのキーワードだけを自動的に大文字に変換する
    // （テーブル名・列名・'…' の中の値は変えない。英語の列名やデータでも検索できるように）
    autoUpperCase() {
        if (!this.input || this.isComposing) return;

        const keywords = SQLTerminal.KEYWORDS;
        const originalValue = this.input.value;
        let result = '';
        let quote = null;
        let i = 0;
        while (i < originalValue.length) {
            const ch = originalValue[i];
            if (quote) {
                result += ch;
                if (ch === quote) quote = null;
                i++;
            } else if (ch === "'" || ch === '"') {
                quote = ch;
                result += ch;
                i++;
            } else if (/[A-Za-z_]/.test(ch)) {
                let j = i;
                while (j < originalValue.length && /[A-Za-z0-9_]/.test(originalValue[j])) j++;
                const word = originalValue.slice(i, j);
                const prev = originalValue[i - 1];
                const next = originalValue[j];
                // 前後が区切り文字のとき（＝独立した単語を打ち終えたとき）だけ変換する
                // ※打っている途中（例: order_id の「or」）で大文字にしないよう、後ろに区切りが来るまで待つ
                const sep = /[\s(),;=<>!*]/;
                const standalone = (i === 0 || sep.test(prev)) && next !== undefined && sep.test(next);
                result += (standalone && keywords.has(word.toUpperCase())) ? word.toUpperCase() : word;
                i = j;
            } else {
                result += ch;
                i++;
            }
        }

        if (originalValue !== result) {
            const cursorPos = this.input.selectionStart;
            const cursorEnd = this.input.selectionEnd;
            this.input.value = result;
            this.input.setSelectionRange(cursorPos, cursorEnd);
        }
    }

    // textareaの高さを自動調整
    autoResize() {
        if (!this.input) return;

        // 一度高さをリセット
        this.input.style.height = 'auto';

        // コンテンツに合わせて高さを調整（最大10行程度）
        const maxHeight = 200; // 約10行分
        const scrollHeight = this.input.scrollHeight;

        if (scrollHeight > maxHeight) {
            this.input.style.height = maxHeight + 'px';
            this.input.style.overflowY = 'auto';
        } else {
            this.input.style.height = scrollHeight + 'px';
            this.input.style.overflowY = 'hidden';
        }
    }
}

SQLTerminal.KEYWORDS = new Set([
    'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
    'DELETE', 'CREATE', 'TABLE', 'DROP', 'SHOW', 'TABLES', 'DESC', 'DESCRIBE', 'JOIN', 'INNER',
    'LEFT', 'RIGHT', 'OUTER', 'ON', 'ORDER', 'GROUP', 'BY', 'ASC', 'LIMIT', 'LIKE', 'IN',
    'BETWEEN', 'IS', 'NULL', 'DISTINCT', 'AS', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'COUNT'
]);

// グローバルインスタンス
window.sqlTerminal = new SQLTerminal();

