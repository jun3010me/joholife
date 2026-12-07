// データベースシミュレータクラス
class DatabaseSimulator {
    constructor() {
        this.canvas = document.getElementById('database-canvas');
        if (!this.canvas) {
            console.error('Canvas element not found');
            return;
        }

        this.ctx = this.canvas.getContext('2d');
        this.tables = new Map();
        this.relations = [];
        this.selectedTable = null;
        this.selectedColumn = null;
        this.selectedColumns = new Set();

        // ドラッグ&ドロップ関連
        this.isDraggingTable = false;
        this.isDraggingColumn = false;
        this.draggedTable = null;
        this.draggedColumn = null;
        this.draggedFromTable = null;
        this.dragOffset = { x: 0, y: 0 };

        // ビューポート関連
        this.scale = 1;
        this.panX = 0;
        this.panY = 0;
        this.isPanning = false;
        this.lastPanPoint = null;

        // タッチ操作関連
        this.touches = [];
        this.lastPinchDistance = null;
        this.touchStartTime = 0;
        this.touchStartPos = null;
        this.isLongPress = false;
        this.lastTapTime = 0;
        this.lastTapPos = null;

        // マウス位置
        this.currentMousePos = { x: 0, y: 0 };

        // ID管理
        this.nextTableId = 1;
        this.nextColumnId = 1;

        // z-index管理（描画順序とクリック優先順位）
        this.nextZIndex = 1;

        // 表示設定
        this.showAllRecords = false;

        // レンダリング最適化
        this.renderScheduled = false;

        // コンテキストメニュー
        this.contextMenuVisible = false;
        this.contextMenuPos = { x: 0, y: 0 };

        // 削除エリア
        this.deleteArea = null;

        // 履歴管理（Undo/Redo）
        this.history = [];
        this.historyIndex = -1;
        this.maxHistorySize = 50;

        this.init();
    }

    isTouchDevice() {
        const isMobileWidth = window.innerWidth <= 1024;
        const hasTouch = ('ontouchstart' in window || navigator.maxTouchPoints > 0);
        const isPrimaryTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
        return isMobileWidth && hasTouch && isPrimaryTouch;
    }

    init() {
        this.setupCanvas();
        this.setupEventListeners();
        this.loadSampleData();
        this.render();
        // 初期状態を履歴に保存
        this.saveState();
    }

    setupCanvas() {
        this.resizeCanvas = () => {
            const container = this.canvas.parentElement;
            const dpr = window.devicePixelRatio || 1;

            this.canvas.width = container.clientWidth * dpr;
            this.canvas.height = container.clientHeight * dpr;
            this.canvas.style.width = container.clientWidth + 'px';
            this.canvas.style.height = container.clientHeight + 'px';

            this.ctx.scale(dpr, dpr);
            this.render();
        };

        window.addEventListener('resize', this.resizeCanvas);
        window.addEventListener('orientationchange', () => {
            setTimeout(() => {
                this.resizeCanvas();
            }, 100);
        });

        this.resizeCanvas();
    }

    setupEventListeners() {
        // マウスイベント
        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        // キャンバスの外（ツールバーなど）でボタンを離しても操作が終わるよう、移動・離すはwindowで受ける
        window.addEventListener('mousemove', this.handleMouseMove.bind(this));
        window.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('dblclick', this.handleDoubleClick.bind(this));
        this.canvas.addEventListener('wheel', this.handleWheel.bind(this));
        this.canvas.addEventListener('contextmenu', this.handleContextMenu.bind(this));

        // タッチイベント
        this.canvas.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
        this.canvas.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
        this.canvas.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: false });

        // ボタンイベント
        const addTableBtn = document.getElementById('add-table-btn');
        const undoBtn = document.getElementById('undo-btn');
        const redoBtn = document.getElementById('redo-btn');
        const resetBtn = document.getElementById('reset-btn');
        const saveBtn = document.getElementById('save-db-btn');
        const loadBtn = document.getElementById('load-db-btn');
        const importCsvBtn = document.getElementById('import-csv-btn');
        const removeDuplicatesBtn = document.getElementById('remove-duplicates-btn');
        const helpToggleBtn = document.getElementById('help-toggle-btn');
        const helpCloseBtn = document.getElementById('help-close-btn');
        const showAllRecordsCheckbox = document.getElementById('show-all-records-checkbox');

        if (addTableBtn) addTableBtn.addEventListener('click', () => this.addNewTable());
        if (undoBtn) undoBtn.addEventListener('click', () => this.undo());
        if (redoBtn) redoBtn.addEventListener('click', () => this.redo());
        if (resetBtn) resetBtn.addEventListener('click', () => this.reset());
        if (saveBtn) saveBtn.addEventListener('click', () => this.saveDatabase());
        if (loadBtn) loadBtn.addEventListener('click', () => this.loadDatabase());
        if (importCsvBtn) importCsvBtn.addEventListener('click', () => this.importCSV());
        if (removeDuplicatesBtn) removeDuplicatesBtn.addEventListener('click', () => this.removeAllDuplicates());
        if (helpToggleBtn) helpToggleBtn.addEventListener('click', () => this.toggleHelp());
        if (helpCloseBtn) helpCloseBtn.addEventListener('click', () => this.toggleHelp());
        if (showAllRecordsCheckbox) {
            showAllRecordsCheckbox.addEventListener('change', (e) => {
                this.showAllRecords = e.target.checked;
                this.render();
            });
        }

        // SQLターミナルボタン
        const sqlTerminalBtn = document.getElementById('sql-terminal-btn');
        if (sqlTerminalBtn) {
            sqlTerminalBtn.addEventListener('click', () => {
                if (window.sqlTerminal) {
                    window.sqlTerminal.open();
                }
            });
        }

        // SQLターミナルの初期化
        if (window.sqlTerminal) {
            window.sqlTerminal.init();
        }

        // キーボードショートカット（Undo/Redo）
        document.addEventListener('keydown', (e) => {
            // 入力欄で打っているときは、入力欄の「元に戻す」を優先する
            if (this.isTextInput(e.target)) return;

            // Ctrl+Z または Cmd+Z（Mac）で Undo
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                this.undo();
            }
            // Ctrl+Y または Cmd+Y（Mac）で Redo
            // Ctrl+Shift+Z または Cmd+Shift+Z（Mac）でも Redo
            else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
                e.preventDefault();
                this.redo();
            }
        });

        // 削除エリアの初期化
        this.deleteArea = document.getElementById('delete-area');

        // iPadなどで長押し・ダブルタップしたときに、画面全体の文字が選択されて
        // 操作できなくなるのを防ぐ（SQLの入力欄だけは選択できるようにする）
        const appContainer = document.querySelector('.app-container');
        if (appContainer) {
            appContainer.addEventListener('selectstart', (e) => {
                if (!this.isTextInput(e.target)) e.preventDefault();
            });
        }
    }

    // 入力欄（textarea / input）かどうか
    isTextInput(el) {
        if (!el || el.nodeType !== 1) el = el && el.parentElement;
        return !!(el && el.closest && el.closest('textarea, input, [contenteditable="true"]'));
    }

    // 選択されてしまった文字の範囲を解除する
    clearTextSelection() {
        const sel = window.getSelection && window.getSelection();
        if (sel && sel.rangeCount > 0 && !this.isTextInput(document.activeElement)) {
            sel.removeAllRanges();
        }
    }

    // ヘルプパネルの表示/非表示を切り替え
    toggleHelp() {
        const helpPanel = document.getElementById('help-panel');
        if (helpPanel) {
            helpPanel.classList.toggle('show');
        }
    }

    // 削除エリアの表示
    showDeleteArea() {
        if (this.deleteArea) {
            this.deleteArea.classList.add('show');
        }
    }

    // 削除エリアの非表示
    hideDeleteArea() {
        if (this.deleteArea) {
            this.deleteArea.classList.remove('show', 'hover');
        }
    }

    // マウス/タッチ位置が削除エリア上にあるかチェック
    isOverDeleteArea(clientX, clientY) {
        if (!this.deleteArea) return false;

        const rect = this.deleteArea.getBoundingClientRect();
        return (
            clientX >= rect.left &&
            clientX <= rect.right &&
            clientY >= rect.top &&
            clientY <= rect.bottom
        );
    }

    // サンプルデータを読み込み
    loadSampleData() {
        // 図書館貸出管理の非正規化テーブル
        const columns = [
            { id: this.nextColumnId++, name: '貸出ID', isPrimaryKey: true, dataType: 'INT' },
            { id: this.nextColumnId++, name: '会員番号', isPrimaryKey: false, dataType: 'INT' },
            { id: this.nextColumnId++, name: '会員氏名', isPrimaryKey: false, dataType: 'VARCHAR' },
            { id: this.nextColumnId++, name: '電話番号', isPrimaryKey: false, dataType: 'VARCHAR' },
            { id: this.nextColumnId++, name: '登録日', isPrimaryKey: false, dataType: 'DATE' },
            { id: this.nextColumnId++, name: 'ISBN', isPrimaryKey: false, dataType: 'VARCHAR' },
            { id: this.nextColumnId++, name: '書籍名', isPrimaryKey: false, dataType: 'VARCHAR' },
            { id: this.nextColumnId++, name: '著者', isPrimaryKey: false, dataType: 'VARCHAR' },
            { id: this.nextColumnId++, name: '出版社', isPrimaryKey: false, dataType: 'VARCHAR' },
            { id: this.nextColumnId++, name: '出版年', isPrimaryKey: false, dataType: 'INT' },
            { id: this.nextColumnId++, name: '貸出日', isPrimaryKey: false, dataType: 'DATE' },
            { id: this.nextColumnId++, name: '返却予定日', isPrimaryKey: false, dataType: 'DATE' }
        ];

        // 配列データを列名をキーとするオブジェクトに変換
        const rawData = [
            ['L001', 'M001', '田中太郎', '090-1111-2222', '2023-04-01', '978-1111', 'データベース入門', '山田一郎', 'A出版', '2023', '2024-01-10', '2024-01-24'],
            ['L002', 'M002', '鈴木花子', '090-3333-4444', '2023-05-15', '978-3333', 'Python入門', '高橋三郎', 'C出版', '2023', '2024-01-11', '2024-01-25']
        ];

        const sampleData = rawData.map(row => {
            const record = {};
            columns.forEach((col, index) => {
                record[col.name] = row[index];
            });
            return record;
        });

        const table1 = {
            id: this.nextTableId++,
            name: '貸出管理テーブル',
            x: 100,
            y: 100,
            width: 1440,  // 12列 * 120px
            height: 131,  // タイトル(40) + ヘッダー(35) + データ2行(28*2)
            zIndex: this.nextZIndex++,
            columns: columns,
            sampleData: sampleData
        };

        this.tables.set(table1.id, table1);
    }

    // 同じ名前のテーブルがあるか（exceptId のテーブルは除く）
    isTableNameTaken(name, exceptId = null) {
        for (const table of this.tables.values()) {
            if (table.id !== exceptId && table.name === name) return true;
        }
        return false;
    }

    // テーブル名を入力してもらう（空や同じ名前のときは聞き直す）。キャンセルしたら null
    promptTableName(message, defaultName, exceptId = null) {
        let name = defaultName;
        while (true) {
            name = prompt(message, name);
            if (name === null) return null;
            name = name.trim();
            if (!name) return null;
            if (!this.isTableNameTaken(name, exceptId)) return name;
            alert(`「${name}」という名前のテーブルはすでにあります。別の名前にしてください。`);
        }
    }

    // 新しいテーブルを追加
    addNewTable() {
        let defaultName = `新しいテーブル${this.nextTableId}`;
        for (let n = this.nextTableId + 1; this.isTableNameTaken(defaultName); n++) {
            defaultName = `新しいテーブル${n}`;
        }
        const name = this.promptTableName('テーブル名を入力してください:', defaultName);
        if (!name) return;

        // テーブル名の幅を計算（1文字あたり約16px + パディング）
        const nameWidth = (name.trim().length * 16) + 80; // 絵文字とパディング分を追加
        const minWidth = 150; // 最小幅
        const tableWidth = Math.max(minWidth, nameWidth);

        const newTable = {
            id: this.nextTableId++,
            name: name.trim(),
            x: 150 + (this.tables.size * 50),
            y: 150 + (this.tables.size * 50),
            width: tableWidth,
            height: 40,  // タイトルのみの高さ
            zIndex: this.nextZIndex++,
            columns: [],  // 空の列配列
            sampleData: []
        };

        this.tables.set(newTable.id, newTable);
        this.render();
        this.saveState();
    }

    // リセット
    reset() {
        if (!confirm('最初の状態に戻しますか？')) return;

        this.tables.clear();
        this.relations = [];
        this.selectedTable = null;
        this.selectedColumn = null;
        this.selectedColumns.clear();
        this.nextTableId = 1;
        this.nextColumnId = 1;
        this.nextZIndex = 1;
        this.scale = 1;
        this.panX = 0;
        this.panY = 0;

        // 履歴をクリア
        this.history = [];
        this.historyIndex = -1;

        this.loadSampleData();
        this.render();
        this.saveState();
    }

    // Canvas座標をワールド座標に変換
    canvasToWorld(x, y) {
        return {
            x: (x - this.panX) / this.scale,
            y: (y - this.panY) / this.scale
        };
    }

    // ワールド座標をCanvas座標に変換
    worldToCanvas(x, y) {
        return {
            x: x * this.scale + this.panX,
            y: y * this.scale + this.panY
        };
    }

    // 列の最適な幅を計算
    calculateColumnWidth(table, columnIndex) {
        const column = table.columns[columnIndex];
        const padding = 20;
        const minWidth = 80;
        const maxWidth = 300;

        // 列名の長さ
        let maxLength = column.name.length;

        // データの長さをチェック
        if (table.sampleData && table.sampleData.length > 0) {
            table.sampleData.forEach(row => {
                const value = row[column.name];
                if (value !== undefined && value !== null) {
                    maxLength = Math.max(maxLength, String(value).length);
                }
            });
        }

        // 主キーマーク分の余裕を追加（主キー兼外部キーは🔑🔗の2つ分）
        if (column.isPrimaryKey) {
            maxLength += this.isForeignKey(table, column) ? 4 : 2;
        }

        // 1文字あたり8pxとして計算 + パディング
        const calculatedWidth = maxLength * 8 + padding;

        return Math.max(minWidth, Math.min(maxWidth, calculatedWidth));
    }

    // テーブルを描画（横方向のデータシートビュー）
    drawTable(table) {
        const titleHeight = 40;
        const headerHeight = 35;
        const rowHeight = 28;
        const padding = 8;

        // 列が空の場合は、タイトルのみを描画
        if (table.columns.length === 0) {
            const pos = this.worldToCanvas(table.x, table.y);
            const scaledWidth = table.width * this.scale;
            const scaledHeight = titleHeight * this.scale;

            // テーブルのサイズを更新
            table.height = titleHeight;

            // テーブルの影
            this.ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
            this.ctx.shadowBlur = 10;
            this.ctx.shadowOffsetX = 2;
            this.ctx.shadowOffsetY = 2;

            // テーブルの背景
            this.ctx.fillStyle = '#ffffff';
            this.ctx.fillRect(pos.x, pos.y, scaledWidth, scaledHeight);

            // 影をリセット
            this.ctx.shadowColor = 'transparent';
            this.ctx.shadowBlur = 0;
            this.ctx.shadowOffsetX = 0;
            this.ctx.shadowOffsetY = 0;

            // テーブルのボーダー
            this.ctx.strokeStyle = this.selectedTable === table.id ? '#3b82f6' : '#cbd5e1';
            this.ctx.lineWidth = this.selectedTable === table.id ? 3 : 2;
            this.ctx.strokeRect(pos.x, pos.y, scaledWidth, scaledHeight);

            // タイトル行
            this.ctx.fillStyle = '#4f46e5';
            this.ctx.fillRect(pos.x, pos.y, scaledWidth, scaledHeight);

            // テーブル名
            this.ctx.fillStyle = '#ffffff';
            this.ctx.font = `bold ${16 * this.scale}px sans-serif`;
            this.ctx.textAlign = 'left';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText('📋 ' + table.name, pos.x + padding * this.scale, pos.y + (titleHeight / 2) * this.scale);

            return;
        }

        // 表示するレコード数を決定
        const maxRecords = this.showAllRecords ? (table.sampleData?.length || 0) : Math.min(10, table.sampleData?.length || 0);

        // 各列の幅を計算
        const columnWidths = table.columns.map((col, index) => this.calculateColumnWidth(table, index));
        const tableWidth = columnWidths.reduce((sum, width) => sum + width, 0);
        const tableHeight = titleHeight + headerHeight + (maxRecords * rowHeight);

        // テーブルのサイズを更新
        table.width = tableWidth;
        table.height = tableHeight;

        const pos = this.worldToCanvas(table.x, table.y);
        const scaledWidth = tableWidth * this.scale;
        const scaledHeight = tableHeight * this.scale;

        // テーブルの影
        this.ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
        this.ctx.shadowBlur = 10;
        this.ctx.shadowOffsetX = 2;
        this.ctx.shadowOffsetY = 2;

        // テーブルの背景
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(pos.x, pos.y, scaledWidth, scaledHeight);

        // 影をリセット
        this.ctx.shadowColor = 'transparent';
        this.ctx.shadowBlur = 0;
        this.ctx.shadowOffsetX = 0;
        this.ctx.shadowOffsetY = 0;

        // テーブルのボーダー
        this.ctx.strokeStyle = this.selectedTable === table.id ? '#3b82f6' : '#cbd5e1';
        this.ctx.lineWidth = this.selectedTable === table.id ? 3 : 2;
        this.ctx.strokeRect(pos.x, pos.y, scaledWidth, scaledHeight);

        // タイトル行
        this.ctx.fillStyle = '#4f46e5';
        this.ctx.fillRect(pos.x, pos.y, scaledWidth, titleHeight * this.scale);

        // テーブル名
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = `bold ${16 * this.scale}px sans-serif`;
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'middle';
        // 複合主キーのテーブルは、タイトルに「（複合主キー）」と添える
        const isComposite = this.hasCompositeKey(table);
        const titleText = '📋 ' + table.name + (isComposite ? '（複合主キー）' : '');
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(pos.x, pos.y, scaledWidth, titleHeight * this.scale);
        this.ctx.clip();
        this.ctx.fillText(titleText, pos.x + padding * this.scale, pos.y + (titleHeight / 2) * this.scale);
        this.ctx.restore();

        // 列ヘッダー行
        let currentX = pos.x;
        const headerY = pos.y + (titleHeight * this.scale);

        table.columns.forEach((column, colIndex) => {
            const colWidth = columnWidths[colIndex] * this.scale;

            // 外部キーかどうかを判定
            const isForeignKey = this.isForeignKey(table, column);

            // ヘッダーの背景
            const isSelected = this.selectedColumns.has(column.id);
            if (isSelected) {
                this.ctx.fillStyle = '#a5b4fc';  // 選択中: 紫
            } else if (column.isPrimaryKey) {
                this.ctx.fillStyle = '#fde68a';  // 主キー: 黄色
            } else if (isForeignKey) {
                this.ctx.fillStyle = '#dbeafe';  // 外部キー: 青色
            } else {
                this.ctx.fillStyle = '#e2e8f0';  // 通常の列: 灰色
            }
            this.ctx.fillRect(currentX, headerY, colWidth, headerHeight * this.scale);

            // ヘッダーのボーダー
            this.ctx.strokeStyle = '#94a3b8';
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(currentX, headerY, colWidth, headerHeight * this.scale);

            // 複合主キーの列は、上辺にオレンジの帯をかけて「セット」であることを示す
            if (isComposite && column.isPrimaryKey) {
                this.ctx.fillStyle = '#f59e0b';
                this.ctx.fillRect(currentX, headerY, colWidth, 4 * this.scale);
            }
            // 主キー兼外部キーの列は、下辺に青い帯をかける
            if (column.isPrimaryKey && isForeignKey) {
                this.ctx.fillStyle = '#3b82f6';
                this.ctx.fillRect(currentX, headerY + (headerHeight - 4) * this.scale, colWidth, 4 * this.scale);
            }

            // 列名
            this.ctx.fillStyle = '#1e293b';
            this.ctx.font = `bold ${12 * this.scale}px sans-serif`;
            this.ctx.textAlign = 'left';
            this.ctx.textBaseline = 'middle';
            const icon = column.isPrimaryKey
                ? (isForeignKey ? '🔑🔗 ' : '🔑 ')
                : (isForeignKey ? '🔗 ' : '');
            const text = icon + column.name;

            // テキストを切り詰め
            this.ctx.save();
            this.ctx.beginPath();
            this.ctx.rect(currentX, headerY, colWidth, headerHeight * this.scale);
            this.ctx.clip();
            this.ctx.fillText(text, currentX + padding * this.scale, headerY + (headerHeight / 2) * this.scale);
            this.ctx.restore();

            currentX += colWidth;
        });

        // データ行
        if (table.sampleData && table.sampleData.length > 0) {
            let currentY = headerY + (headerHeight * this.scale);

            for (let rowIndex = 0; rowIndex < maxRecords; rowIndex++) {
                const rowData = table.sampleData[rowIndex];
                if (!rowData) break;

                let currentX = pos.x;

                table.columns.forEach((column, colIndex) => {
                    const colWidth = columnWidths[colIndex] * this.scale;

                    // セルの背景
                    this.ctx.fillStyle = rowIndex % 2 === 0 ? '#ffffff' : '#f8fafc';
                    this.ctx.fillRect(currentX, currentY, colWidth, rowHeight * this.scale);

                    // セルのボーダー
                    this.ctx.strokeStyle = '#e2e8f0';
                    this.ctx.lineWidth = 1;
                    this.ctx.strokeRect(currentX, currentY, colWidth, rowHeight * this.scale);

                    // セルの値
                    const value = Array.isArray(rowData) ? rowData[colIndex] : rowData[column.name];
                    this.ctx.fillStyle = '#475569';
                    this.ctx.font = `${11 * this.scale}px sans-serif`;
                    this.ctx.textAlign = 'left';
                    this.ctx.textBaseline = 'middle';

                    if (value !== undefined && value !== null) {
                        // テキストを切り詰め
                        this.ctx.save();
                        this.ctx.beginPath();
                        this.ctx.rect(currentX, currentY, colWidth, rowHeight * this.scale);
                        this.ctx.clip();
                        this.ctx.fillText(String(value), currentX + padding * this.scale, currentY + (rowHeight / 2) * this.scale);
                        this.ctx.restore();
                    }

                    currentX += colWidth;
                });

                currentY += rowHeight * this.scale;
            }
        }
    }

    // リレーションを描画
    drawRelations() {
        this.relations.forEach(relation => {
            const fromTable = this.tables.get(relation.fromTable);
            const toTable = this.tables.get(relation.toTable);

            if (!fromTable || !toTable) return;

            // 2つのテーブルの中心座標を計算
            const fromCenter = {
                x: fromTable.x + fromTable.width / 2,
                y: fromTable.y + fromTable.height / 2
            };
            const toCenter = {
                x: toTable.x + toTable.width / 2,
                y: toTable.y + toTable.height / 2
            };

            // 各テーブルの辺との交点を計算
            const fromPoint = this.getRectangleEdgePoint(fromTable, toCenter);
            const toPoint = this.getRectangleEdgePoint(toTable, fromCenter);

            // Canvas座標に変換
            const fromPos = this.worldToCanvas(fromPoint.x, fromPoint.y);
            const toPos = this.worldToCanvas(toPoint.x, toPoint.y);

            // 矢印を描画
            this.ctx.strokeStyle = '#10b981';
            this.ctx.lineWidth = 2;
            this.ctx.setLineDash([5, 5]);
            this.ctx.beginPath();
            this.ctx.moveTo(fromPos.x, fromPos.y);
            this.ctx.lineTo(toPos.x, toPos.y);
            this.ctx.stroke();
            this.ctx.setLineDash([]);

            // 矢印の先端
            const angle = Math.atan2(toPos.y - fromPos.y, toPos.x - fromPos.x);
            const arrowSize = 10;
            this.ctx.fillStyle = '#10b981';
            this.ctx.beginPath();
            this.ctx.moveTo(toPos.x, toPos.y);
            this.ctx.lineTo(
                toPos.x - arrowSize * Math.cos(angle - Math.PI / 6),
                toPos.y - arrowSize * Math.sin(angle - Math.PI / 6)
            );
            this.ctx.lineTo(
                toPos.x - arrowSize * Math.cos(angle + Math.PI / 6),
                toPos.y - arrowSize * Math.sin(angle + Math.PI / 6)
            );
            this.ctx.closePath();
            this.ctx.fill();
        });
    }

    // 矩形の中心から指定点への直線と、矩形の辺との交点を計算
    getRectangleEdgePoint(rect, targetPoint) {
        const centerX = rect.x + rect.width / 2;
        const centerY = rect.y + rect.height / 2;

        // 中心から目標点への方向ベクトル
        const dx = targetPoint.x - centerX;
        const dy = targetPoint.y - centerY;

        // 矩形の半分のサイズ
        const halfWidth = rect.width / 2;
        const halfHeight = rect.height / 2;

        // 交点を計算（矩形の4辺との交点を調べる）
        let intersectX, intersectY;

        if (Math.abs(dx) < 0.001) {
            // 垂直線の場合
            intersectX = centerX;
            intersectY = dy > 0 ? rect.y + rect.height : rect.y;
        } else if (Math.abs(dy) < 0.001) {
            // 水平線の場合
            intersectX = dx > 0 ? rect.x + rect.width : rect.x;
            intersectY = centerY;
        } else {
            // 傾きを計算
            const slope = dy / dx;

            // 4辺との交点候補を計算
            const candidates = [];

            // 右辺との交点
            if (dx > 0) {
                const x = centerX + halfWidth;
                const y = centerY + slope * halfWidth;
                if (y >= rect.y && y <= rect.y + rect.height) {
                    candidates.push({ x, y });
                }
            }

            // 左辺との交点
            if (dx < 0) {
                const x = centerX - halfWidth;
                const y = centerY - slope * halfWidth;
                if (y >= rect.y && y <= rect.y + rect.height) {
                    candidates.push({ x, y });
                }
            }

            // 下辺との交点
            if (dy > 0) {
                const y = centerY + halfHeight;
                const x = centerX + halfHeight / slope;
                if (x >= rect.x && x <= rect.x + rect.width) {
                    candidates.push({ x, y });
                }
            }

            // 上辺との交点
            if (dy < 0) {
                const y = centerY - halfHeight;
                const x = centerX - halfHeight / slope;
                if (x >= rect.x && x <= rect.x + rect.width) {
                    candidates.push({ x, y });
                }
            }

            // 最も近い交点を選択
            if (candidates.length > 0) {
                const closest = candidates.reduce((min, point) => {
                    const dist = Math.sqrt(
                        Math.pow(point.x - targetPoint.x, 2) +
                        Math.pow(point.y - targetPoint.y, 2)
                    );
                    return dist < min.dist ? { point, dist } : min;
                }, { point: candidates[0], dist: Infinity });

                intersectX = closest.point.x;
                intersectY = closest.point.y;
            } else {
                // フォールバック：中心を返す
                intersectX = centerX;
                intersectY = centerY;
            }
        }

        return { x: intersectX, y: intersectY };
    }

    // レンダリング
    render() {
        if (this.renderScheduled) return;

        this.renderScheduled = true;
        requestAnimationFrame(() => {
            this.renderScheduled = false;

            // キャンバスをクリア
            const dpr = window.devicePixelRatio || 1;
            this.ctx.clearRect(0, 0, this.canvas.width / dpr, this.canvas.height / dpr);

            // 背景
            this.ctx.fillStyle = '#f1f5f9';
            this.ctx.fillRect(0, 0, this.canvas.width / dpr, this.canvas.height / dpr);

            // リレーションを描画
            this.drawRelations();

            // ドロップ先のハイライトを描画（列ドラッグ中の場合）
            if (this.isDraggingColumn) {
                const targetTable = this.getTableAt(this.currentMousePos.x, this.currentMousePos.y);
                if (targetTable && targetTable.id !== this.draggedFromTable) {
                    this.drawTableHighlight(targetTable);
                }
            }

            // テーブルをzIndex順にソートして描画（小さい順 = 後ろから描画）
            const sortedTables = Array.from(this.tables.values()).sort((a, b) => a.zIndex - b.zIndex);
            sortedTables.forEach(table => {
                this.drawTable(table);
            });

            // ドラッグ中の列を描画
            if (this.isDraggingColumn) {
                this.drawDraggingColumn();
            }
        });
    }

    // ドロップ先のテーブルをハイライト表示
    drawTableHighlight(table) {
        const pos = this.worldToCanvas(table.x, table.y);
        const scaledWidth = table.width * this.scale;
        const scaledHeight = table.height * this.scale;

        // ハイライトの枠線
        this.ctx.strokeStyle = '#10b981';
        this.ctx.lineWidth = 4;
        this.ctx.setLineDash([8, 4]);
        this.ctx.strokeRect(pos.x - 4, pos.y - 4, scaledWidth + 8, scaledHeight + 8);
        this.ctx.setLineDash([]);
    }

    // ドラッグ中の列を描画
    drawDraggingColumn() {
        if (!this.draggedFromTable || this.selectedColumns.size === 0) return;

        const sourceTable = this.tables.get(this.draggedFromTable);
        if (!sourceTable) return;

        const columns = sourceTable.columns.filter(c => this.selectedColumns.has(c.id));
        if (columns.length === 0) return;

        const boxWidth = 150;
        const boxHeight = 30 + (columns.length * 25);
        const x = this.currentMousePos.x - boxWidth / 2;
        const y = this.currentMousePos.y - 15;

        // 半透明の背景
        this.ctx.fillStyle = 'rgba(99, 102, 241, 0.9)';
        this.ctx.fillRect(x, y, boxWidth, boxHeight);

        // 枠線
        this.ctx.strokeStyle = '#4f46e5';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(x, y, boxWidth, boxHeight);

        // タイトル
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = 'bold 14px sans-serif';
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'top';
        this.ctx.fillText('移動中...', x + 10, y + 8);

        // 列の情報を表示
        columns.forEach((column, index) => {
            const colY = y + 30 + (index * 25);
            const isPK = column.isPrimaryKey ? '🔑' : '  ';
            this.ctx.fillStyle = '#ffffff';
            this.ctx.font = '12px sans-serif';
            this.ctx.fillText(`${isPK} ${column.name} (${column.dataType})`, x + 10, colY);
        });
    }

    // 指定座標のテーブルを取得（複数ヒット時は最前面のものを返す）
    getTableAt(x, y) {
        const worldPos = this.canvasToWorld(x, y);
        let foundTables = [];

        // 座標が範囲内のテーブルを全て収集
        for (const [id, table] of this.tables) {
            if (worldPos.x >= table.x && worldPos.x <= table.x + table.width &&
                worldPos.y >= table.y && worldPos.y <= table.y + table.height) {
                foundTables.push(table);
            }
        }

        // zIndexが最も大きい（最前面の）テーブルを返す
        if (foundTables.length === 0) return null;
        return foundTables.reduce((max, table) => table.zIndex > max.zIndex ? table : max);
    }

    // 指定座標の列を取得（横方向レイアウト対応）
    getColumnAt(table, x, y) {
        if (!table) return null;

        const worldPos = this.canvasToWorld(x, y);
        const titleHeight = 40;

        // タイトル行をクリックした場合はテーブル全体の移動
        const relativeY = worldPos.y - table.y;
        if (relativeY < titleHeight) return null;

        // テーブルの範囲内かチェック（タイトル行以外の全領域）
        if (relativeY > table.height) return null;

        // X座標から列を特定（動的な列幅に対応）
        const relativeX = worldPos.x - table.x;
        if (relativeX < 0 || relativeX > table.width) return null;

        // 各列の幅を計算して累積幅から列を特定
        let cumulativeX = 0;
        for (let i = 0; i < table.columns.length; i++) {
            const colWidth = this.calculateColumnWidth(table, i);
            if (relativeX >= cumulativeX && relativeX < cumulativeX + colWidth) {
                return { column: table.columns[i], index: i };
            }
            cumulativeX += colWidth;
        }

        return null;
    }

    // マウスダウン
    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (e.button !== 0) return; // 左ボタン以外（右クリックはコンテキストメニュー）

        this.clearTextSelection();
        this.mouseDownPos = { x, y };
        this.mouseDownWithModifier = e.ctrlKey || e.metaKey;

        const table = this.getTableAt(x, y);

        if (table) {
            // テーブルをクリックしたら最前面に移動
            table.zIndex = this.nextZIndex++;

            const columnInfo = this.getColumnAt(table, x, y);

            if (columnInfo) {
                // 列をクリック
                if (e.ctrlKey || e.metaKey) {
                    // 複数選択
                    if (this.selectedColumns.has(columnInfo.column.id)) {
                        this.selectedColumns.delete(columnInfo.column.id);
                    } else {
                        this.selectedColumns.add(columnInfo.column.id);
                    }
                } else if (!(this.selectedColumns.has(columnInfo.column.id) &&
                             this.selectedColumns.size > 1 &&
                             this.selectedTable === table.id)) {
                    // 複数選択中の列をつかんだときは、選択をそのままにしてまとめて動かす
                    this.selectedColumns.clear();
                    this.selectedColumns.add(columnInfo.column.id);
                }

                this.selectedTable = table.id;
                this.draggedColumn = columnInfo.column.id;
                this.draggedFromTable = table.id;
                this.isDraggingColumn = true;
            } else {
                // テーブルヘッダーをクリック
                this.selectedTable = table.id;
                this.isDraggingTable = true;
                this.draggedTable = table;

                const worldPos = this.canvasToWorld(x, y);
                this.dragOffset = {
                    x: worldPos.x - table.x,
                    y: worldPos.y - table.y
                };

                // 削除エリアを表示
                this.showDeleteArea();
            }
        } else {
            // 空白をクリック（パン開始）
            this.isPanning = true;
            this.lastPanPoint = { x, y };
            this.selectedTable = null;
            this.selectedColumns.clear();
        }

        this.render();
    }

    // マウスムーブ
    handleMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const isActive = this.isDraggingTable || this.isDraggingColumn || this.isPanning;
        if (!isActive && e.target !== this.canvas) return;

        this.currentMousePos = { x, y };

        if (this.isDraggingTable && this.draggedTable) {
            const worldPos = this.canvasToWorld(x, y);
            this.draggedTable.x = worldPos.x - this.dragOffset.x;
            this.draggedTable.y = worldPos.y - this.dragOffset.y;

            // 削除エリアの上にあるかチェック
            if (this.isOverDeleteArea(e.clientX, e.clientY)) {
                this.deleteArea.classList.add('hover');
            } else {
                this.deleteArea.classList.remove('hover');
            }

            this.render();
        } else if (this.isDraggingColumn) {
            // 列のドラッグ中は再描画してアニメーションを表示
            this.render();
        } else if (this.isPanning && this.lastPanPoint) {
            const dx = x - this.lastPanPoint.x;
            const dy = y - this.lastPanPoint.y;
            this.panX += dx;
            this.panY += dy;
            this.lastPanPoint = { x, y };
            this.render();
        }

        // カーソルの変更
        const table = this.getTableAt(x, y);
        if (this.isDraggingColumn) {
            this.canvas.style.cursor = 'grabbing';
        } else {
            this.canvas.style.cursor = table ? 'move' : 'default';
        }
    }

    // マウスアップ
    handleMouseUp(e) {
        if (!this.isDraggingTable && !this.isDraggingColumn && !this.isPanning) return;

        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // ほとんど動かさずに離した場合は「クリック」（列の選択だけ）として扱う
        const moved = this.mouseDownPos
            ? Math.hypot(x - this.mouseDownPos.x, y - this.mouseDownPos.y) > 5
            : true;

        let needsSave = false;

        if (this.isDraggingColumn) {
            // 列のドロップ先を確認（キャンバスの外で離したときは何もしない）
            const targetTable = (moved && e.target === this.canvas) ? this.getTableAt(x, y) : null;

            if (targetTable) {
                if (targetTable.id === this.draggedFromTable) {
                    // 同じテーブル内で列を並び替え
                    const columnInfo = this.getColumnAt(targetTable, x, y);
                    if (columnInfo) {
                        // ドロップ位置を計算（列の左半分か右半分か）
                        const worldPos = this.canvasToWorld(x, y);
                        const relativeX = worldPos.x - targetTable.x;

                        // ドロップ先の列の累積X位置を計算
                        let columnX = 0;
                        for (let i = 0; i < columnInfo.index; i++) {
                            columnX += this.calculateColumnWidth(targetTable, i);
                        }
                        const columnWidth = this.calculateColumnWidth(targetTable, columnInfo.index);
                        const columnCenterX = columnX + columnWidth / 2;

                        // 列の右半分にドロップした場合は次の位置に挿入
                        let targetIndex = columnInfo.index;
                        if (relativeX > columnCenterX) {
                            targetIndex++;
                        }

                        this.reorderColumns(targetTable.id, Array.from(this.selectedColumns), targetIndex);
                        // reorderColumns内でsaveState()が呼ばれるので、ここでは不要
                    }
                } else {
                    // 別のテーブルに列を移動
                    this.moveColumns(Array.from(this.selectedColumns), this.draggedFromTable, targetTable.id);
                    // moveColumns内でsaveState()が呼ばれるので、ここでは不要
                }
            }

            this.isDraggingColumn = false;
            this.draggedColumn = null;
            this.draggedFromTable = null;
        }

        // テーブルドラッグ終了時、削除エリアにドロップしたか確認
        if (this.isDraggingTable && this.draggedTable) {
            const table = this.draggedTable;

            // 削除エリアにドロップしたかチェック
            if (this.isOverDeleteArea(e.clientX, e.clientY)) {
                const confirmDelete = confirm(`テーブル「${table.name}」を削除しますか？`);
                if (confirmDelete) {
                    this.tables.delete(table.id);
                    // このテーブルに関連するリレーションも削除
                    this.relations = this.relations.filter(r =>
                        r.fromTable !== table.id && r.toTable !== table.id
                    );
                    needsSave = true;
                }
            } else if (moved) {
                // テーブルが移動した（削除されなかった）
                needsSave = true;
            }
        }

        // 削除エリアを非表示
        this.hideDeleteArea();

        this.isDraggingTable = false;
        this.draggedTable = null;
        this.isPanning = false;
        this.lastPanPoint = null;
        this.mouseDownPos = null;

        this.render();

        // テーブルが移動または削除された場合は履歴に保存
        if (needsSave) {
            this.saveState();
        }
    }

    // ホイールズーム
    handleWheel(e) {
        e.preventDefault();

        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const worldPosBefore = this.canvasToWorld(mouseX, mouseY);

        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        this.scale = Math.max(0.1, Math.min(3, this.scale * zoomFactor));

        const worldPosAfter = this.canvasToWorld(mouseX, mouseY);

        this.panX += (worldPosAfter.x - worldPosBefore.x) * this.scale;
        this.panY += (worldPosAfter.y - worldPosBefore.y) * this.scale;

        this.render();
    }

    // コンテキストメニュー
    handleContextMenu(e) {
        e.preventDefault();

        // タッチの長押しで出た contextmenu は無視する（タッチは長押しタイマーで切り替える）。
        // 両方で切り替えると、2回トグルされて元に戻ってしまう
        const fromTouch =
            e.pointerType === 'touch' ||
            (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) ||
            this.touches.length > 0 ||
            Date.now() - (this.lastTouchEndTime || 0) < 1000;
        if (fromTouch) return;

        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const table = this.getTableAt(x, y);
        if (!table) return;

        const columnInfo = this.getColumnAt(table, x, y);
        if (!columnInfo) return;

        // 主キーをトグル
        columnInfo.column.isPrimaryKey = !columnInfo.column.isPrimaryKey;

        // 自動的にリレーションを検出
        this.detectRelations();

        this.render();
        this.saveState();

        // 主キーで行を1つに決められるかを知らせる
        this.reportPrimaryKeyCheck(table);
    }

    // ダブルクリック
    handleDoubleClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const table = this.getTableAt(x, y);
        if (!table) return;

        // タイトル部分をダブルクリックしたかチェック
        if (this.isTableTitleClick(table, x, y)) {
            this.renameTable(table);
        }
    }

    // テーブルのタイトル部分をクリックしたか判定
    isTableTitleClick(table, x, y) {
        const worldPos = this.canvasToWorld(x, y);
        const titleHeight = 40;

        const relativeY = worldPos.y - table.y;
        return relativeY >= 0 && relativeY <= titleHeight;
    }

    // テーブル名を変更
    renameTable(table) {
        const newName = this.promptTableName('新しいテーブル名を入力してください:', table.name, table.id);
        if (newName && newName !== table.name) {
            table.name = newName;

            // テーブル名の長さに応じて幅を再計算（列がない場合のみ）
            if (table.columns.length === 0) {
                const nameWidth = (table.name.length * 16) + 80;
                const minWidth = 150;
                table.width = Math.max(minWidth, nameWidth);
            }

            this.render();
            this.saveState();
        }
    }

    // タッチスタート
    handleTouchStart(e) {
        e.preventDefault();
        this.clearTextSelection();
        this.touches = Array.from(e.touches);

        // 2本目の指が触れたら、長押し（主キー切り替え）は取り消す
        if (this.touches.length !== 1 && this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
        }

        if (this.touches.length === 1) {
            const touch = this.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;

            this.touchStartTime = Date.now();
            this.touchStartPos = { x, y };
            this.isLongPress = false;

            // タッチ開始位置がテーブルの列かどうかをチェック
            const table = this.getTableAt(x, y);
            if (table) {
                const columnInfo = this.getColumnAt(table, x, y);
                if (columnInfo) {
                    // 列をタッチした場合、列情報を保存
                    this.touchStartColumn = columnInfo.column;
                    this.touchStartTable = table;
                    this.touchStartColumnInfo = columnInfo;
                } else {
                    this.touchStartColumn = null;
                    this.touchStartTable = null;
                    this.touchStartColumnInfo = null;
                }
            } else {
                this.touchStartColumn = null;
                this.touchStartTable = null;
                this.touchStartColumnInfo = null;
            }

            // ロングプレス検出（主キー切り替え用）
            this.longPressTimer = setTimeout(() => {
                this.isLongPress = true;
                if (this.touchStartColumn && this.touchStartColumnInfo) {
                    this.touchStartColumnInfo.column.isPrimaryKey = !this.touchStartColumnInfo.column.isPrimaryKey;
                    this.detectRelations();
                    this.render();
                    this.saveState();
                    if (this.touchStartTable) {
                        this.reportPrimaryKeyCheck(this.touchStartTable);
                    }

                    // 触覚フィードバック
                    if (navigator.vibrate) {
                        navigator.vibrate(50);
                    }
                }
            }, 500);
        } else if (this.touches.length === 2) {
            // ピンチズーム開始
            this.lastPinchDistance = this.getPinchDistance();
            this.lastPinchCenter = this.getPinchCenter();
        }
    }

    // タッチムーブ
    handleTouchMove(e) {
        e.preventDefault();
        this.touches = Array.from(e.touches);

        // 長押し（主キー切り替え）は、指が10px以上動いたときだけ取り消す。
        // Androidでは指を止めていても、わずかなブレや押す強さの変化で
        // touchmove が出続ける機種があり、無条件で取り消すと長押しが成立しない
        if (this.longPressTimer) {
            let movedFar = true;
            if (this.touches.length === 1 && this.touchStartPos) {
                const t = this.touches[0];
                const r = this.canvas.getBoundingClientRect();
                const mdx = (t.clientX - r.left) - this.touchStartPos.x;
                const mdy = (t.clientY - r.top) - this.touchStartPos.y;
                movedFar = Math.abs(mdx) > 10 || Math.abs(mdy) > 10;
            }
            if (movedFar) {
                clearTimeout(this.longPressTimer);
                this.longPressTimer = null;
            }
        }

        if (this.touches.length === 1 && !this.isLongPress) {
            const touch = this.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;

            this.currentMousePos = { x, y };

            // 列のドラッグ中
            if (this.isDraggingColumn) {
                this.render();
            }
            // テーブルのドラッグ中
            else if (this.isDraggingTable && this.draggedTable) {
                const worldPos = this.canvasToWorld(x, y);
                this.draggedTable.x = worldPos.x - this.dragOffset.x;
                this.draggedTable.y = worldPos.y - this.dragOffset.y;

                // 削除エリアの上にあるかチェック
                if (this.isOverDeleteArea(touch.clientX, touch.clientY)) {
                    this.deleteArea.classList.add('hover');
                } else {
                    this.deleteArea.classList.remove('hover');
                }

                this.render();
            } else if (this.touchStartPos) {
                const dx = x - this.touchStartPos.x;
                const dy = y - this.touchStartPos.y;

                if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                    // 列をタッチしていた場合は列のドラッグを開始
                    if (this.touchStartColumn && this.touchStartTable) {
                        // テーブルを最前面に移動
                        this.touchStartTable.zIndex = this.nextZIndex++;

                        // 列を選択（タップで複数選んである列をつかんだときは、まとめて動かす）
                        if (!(this.selectedColumns.has(this.touchStartColumn.id) &&
                              this.selectedTable === this.touchStartTable.id)) {
                            this.selectedColumns.clear();
                            this.selectedColumns.add(this.touchStartColumn.id);
                        }
                        this.selectedTable = this.touchStartTable.id;

                        // 列ドラッグ開始
                        this.isDraggingColumn = true;
                        this.draggedColumn = this.touchStartColumn.id;
                        this.draggedFromTable = this.touchStartTable.id;

                        this.render();
                    }
                    // テーブルドラッグを開始
                    else if (!this.isDraggingTable) {
                        const table = this.getTableAt(this.touchStartPos.x, this.touchStartPos.y);
                        if (table) {
                            // テーブルを最前面に移動
                            table.zIndex = this.nextZIndex++;

                            this.isDraggingTable = true;
                            this.draggedTable = table;
                            const worldPos = this.canvasToWorld(this.touchStartPos.x, this.touchStartPos.y);
                            this.dragOffset = {
                                x: worldPos.x - table.x,
                                y: worldPos.y - table.y
                            };

                            // 削除エリアを表示
                            this.showDeleteArea();
                        } else {
                            // パン
                            this.panX += dx;
                            this.panY += dy;
                            this.touchStartPos = { x, y };
                            this.render();
                        }
                    }
                }
            }
        } else if (this.touches.length === 2) {
            // ピンチズーム
            const currentDistance = this.getPinchDistance();
            const currentCenter = this.getPinchCenter();

            if (this.lastPinchDistance && this.lastPinchCenter) {
                const zoomFactor = currentDistance / this.lastPinchDistance;
                const worldPosBefore = this.canvasToWorld(currentCenter.x, currentCenter.y);

                this.scale = Math.max(0.1, Math.min(3, this.scale * zoomFactor));

                const worldPosAfter = this.canvasToWorld(currentCenter.x, currentCenter.y);

                this.panX += (worldPosAfter.x - worldPosBefore.x) * this.scale;
                this.panY += (worldPosAfter.y - worldPosBefore.y) * this.scale;

                this.render();
            }

            this.lastPinchDistance = currentDistance;
            this.lastPinchCenter = currentCenter;
        }
    }

    // タッチエンド
    handleTouchEnd(e) {
        e.preventDefault();
        this.lastTouchEndTime = Date.now();

        if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
        }

        let needsSave = false;

        // 列のドラッグ終了処理
        if (this.isDraggingColumn && this.touches.length === 1) {
            const touch = this.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;

            // 列のドロップ先を確認
            const targetTable = this.getTableAt(x, y);

            if (targetTable) {
                if (targetTable.id === this.draggedFromTable) {
                    // 同じテーブル内で列を並び替え
                    const columnInfo = this.getColumnAt(targetTable, x, y);
                    if (columnInfo) {
                        // ドロップ位置を計算（列の左半分か右半分か）
                        const worldPos = this.canvasToWorld(x, y);
                        const relativeX = worldPos.x - targetTable.x;

                        // ドロップ先の列の累積X位置を計算
                        let columnX = 0;
                        for (let i = 0; i < columnInfo.index; i++) {
                            columnX += this.calculateColumnWidth(targetTable, i);
                        }
                        const columnWidth = this.calculateColumnWidth(targetTable, columnInfo.index);
                        const columnCenterX = columnX + columnWidth / 2;

                        // 列の右半分にドロップした場合は次の位置に挿入
                        let targetIndex = columnInfo.index;
                        if (relativeX > columnCenterX) {
                            targetIndex++;
                        }

                        this.reorderColumns(targetTable.id, Array.from(this.selectedColumns), targetIndex);
                        // reorderColumns内でsaveState()が呼ばれるので、ここでは不要
                    }
                } else {
                    // 別のテーブルに列を移動
                    this.moveColumns(Array.from(this.selectedColumns), this.draggedFromTable, targetTable.id);
                    // moveColumns内でsaveState()が呼ばれるので、ここでは不要
                }
            }

            this.isDraggingColumn = false;
            this.draggedColumn = null;
            this.draggedFromTable = null;
        }
        // タップ判定（列ドラッグでない場合）
        else if (this.touches.length === 1 && !this.isLongPress && this.touchStartPos && !this.isDraggingColumn) {
            const touch = this.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;

            const timeDiff = Date.now() - this.touchStartTime;
            const distance = Math.sqrt(
                Math.pow(x - this.touchStartPos.x, 2) +
                Math.pow(y - this.touchStartPos.y, 2)
            );

            // タップ判定
            if (timeDiff < 300 && distance < 10) {
                const currentTime = Date.now();
                const table = this.getTableAt(x, y);

                // ダブルタップ判定
                const isDoubleTap = this.lastTapTime > 0 &&
                                   (currentTime - this.lastTapTime) < 300 &&
                                   this.lastTapPos &&
                                   Math.sqrt(
                                       Math.pow(x - this.lastTapPos.x, 2) +
                                       Math.pow(y - this.lastTapPos.y, 2)
                                   ) < 30;

                if (isDoubleTap && table && this.isTableTitleClick(table, x, y)) {
                    // ダブルタップでテーブル名を編集
                    this.renameTable(table);
                    this.lastTapTime = 0;
                    this.lastTapPos = null;
                } else {
                    // シングルタップの処理
                    if (table) {
                        // テーブルを最前面に移動
                        table.zIndex = this.nextZIndex++;

                        // 別のテーブルをタップしたら、前のテーブルの列選択は解除する
                        if (this.selectedTable !== table.id) {
                            this.selectedColumns.clear();
                        }
                        this.selectedTable = table.id;
                        const columnInfo = this.getColumnAt(table, x, y);
                        if (columnInfo) {
                            if (this.selectedColumns.has(columnInfo.column.id)) {
                                this.selectedColumns.delete(columnInfo.column.id);
                            } else {
                                this.selectedColumns.add(columnInfo.column.id);
                            }
                        }
                    } else {
                        this.selectedTable = null;
                        this.selectedColumns.clear();
                    }

                    // 次のダブルタップ判定のために記録
                    this.lastTapTime = currentTime;
                    this.lastTapPos = { x, y };
                }
                this.render();
            }
        }

        // テーブルドラッグ終了時、削除エリアにドロップしたか確認
        if (this.isDraggingTable && this.draggedTable && this.touches.length === 1) {
            const table = this.draggedTable;
            const touch = this.touches[0];

            // 削除エリアにドロップしたかチェック
            if (this.isOverDeleteArea(touch.clientX, touch.clientY)) {
                const confirmDelete = confirm(`テーブル「${table.name}」を削除しますか？`);
                if (confirmDelete) {
                    this.tables.delete(table.id);
                    // このテーブルに関連するリレーションも削除
                    this.relations = this.relations.filter(r =>
                        r.fromTable !== table.id && r.toTable !== table.id
                    );
                    needsSave = true;
                }
            } else {
                // テーブルが移動した（削除されなかった）
                needsSave = true;
            }
        }

        // 削除エリアを非表示
        this.hideDeleteArea();

        this.touches = Array.from(e.touches);
        this.isDraggingTable = false;
        this.draggedTable = null;
        this.isDraggingColumn = false;
        this.draggedColumn = null;
        this.draggedFromTable = null;
        this.isLongPress = false;
        this.touchStartPos = null;
        this.touchStartColumn = null;
        this.touchStartTable = null;
        this.touchStartColumnInfo = null;

        if (this.touches.length === 0) {
            this.lastPinchDistance = null;
            this.lastPinchCenter = null;
        }

        // テーブルが移動または削除された場合は履歴に保存
        if (needsSave) {
            this.saveState();
        }
    }

    // ピンチ距離を取得
    getPinchDistance() {
        if (this.touches.length < 2) return 0;
        const dx = this.touches[0].clientX - this.touches[1].clientX;
        const dy = this.touches[0].clientY - this.touches[1].clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }

    // ピンチ中心を取得
    getPinchCenter() {
        if (this.touches.length < 2) return { x: 0, y: 0 };
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (this.touches[0].clientX + this.touches[1].clientX) / 2 - rect.left,
            y: (this.touches[0].clientY + this.touches[1].clientY) / 2 - rect.top
        };
    }

    // テーブルの重複レコードを削除（主キーでユニーク化）
    removeDuplicateRecords(table) {
        if (!table.sampleData || table.sampleData.length === 0) {
            return table.sampleData;
        }

        // 主キー列を取得
        const primaryKeyColumns = table.columns.filter(c => c.isPrimaryKey);

        // 主キーがない場合は重複削除しない
        if (primaryKeyColumns.length === 0) {
            return table.sampleData;
        }

        // 主キー列の名前を取得
        const primaryKeyNames = primaryKeyColumns.map(c => c.name);

        // 主キーの値を連結してユニークキーを作成
        const seen = new Map();
        const uniqueRecords = [];

        table.sampleData.forEach(record => {
            // 主キー列の値を連結してキーを作成
            const key = primaryKeyNames.map(name => String(record[name] || '')).join('|');

            // まだ見ていないキーの場合のみ追加
            if (!seen.has(key)) {
                seen.set(key, true);
                uniqueRecords.push(record);
            }
        });

        // 全てのフィールドが空（null, undefined, 空文字列）のレコードを削除
        const filteredRecords = uniqueRecords.filter(record => {
            // 全ての列の値をチェック
            for (const column of table.columns) {
                const value = record[column.name];
                // 1つでも空でない値があればtrue（レコードを保持）
                if (value !== null && value !== undefined && value !== '') {
                    return true;
                }
            }
            // 全てのフィールドが空の場合はfalse（レコードを削除）
            return false;
        });

        return filteredRecords;
    }

    // 全テーブルの重複レコードを削除
    removeAllDuplicates() {
        let totalRemoved = 0;
        let tablesProcessed = 0;

        this.tables.forEach(table => {
            // 主キーがあるテーブルのみ処理
            const primaryKeyColumns = table.columns.filter(c => c.isPrimaryKey);
            if (primaryKeyColumns.length > 0 && table.sampleData && table.sampleData.length > 0) {
                const originalCount = table.sampleData.length;
                table.sampleData = this.removeDuplicateRecords(table);
                const newCount = table.sampleData.length;
                const removed = originalCount - newCount;

                if (removed > 0) {
                    totalRemoved += removed;
                    tablesProcessed++;
                }
            }
        });

        // リレーションを再検出（テーブルサイズ変更後）
        this.detectRelations();

        this.render();

        // 結果を表示
        if (totalRemoved > 0) {
            alert(`${tablesProcessed}個のテーブルから合計${totalRemoved}件の不要なレコード（重複レコードおよび全フィールド空のレコード）を削除しました。`);
        } else {
            alert('削除対象のレコードは見つかりませんでした。');
        }

        // 履歴に保存
        this.saveState();
    }

    // === 履歴管理（Undo/Redo） ===

    // 現在の状態を履歴に保存
    saveState() {
        // 現在の状態をJSON化して保存
        const state = JSON.stringify({
            tables: Array.from(this.tables.values()),
            relations: this.relations,
            nextTableId: this.nextTableId,
            nextColumnId: this.nextColumnId,
            nextZIndex: this.nextZIndex
        });

        // historyIndexより後ろの履歴を削除（新しい操作を行った場合）
        this.history = this.history.slice(0, this.historyIndex + 1);

        // 新しい状態を追加
        this.history.push(state);

        // 履歴の最大数を制限
        if (this.history.length > this.maxHistorySize) {
            this.history.shift();
        } else {
            this.historyIndex++;
        }

        // ボタンの状態を更新
        this.updateUndoRedoButtons();
    }

    // 1つ前の状態に戻す
    undo() {
        if (this.historyIndex > 0) {
            this.historyIndex--;
            this.restoreState(this.history[this.historyIndex]);
        }
    }

    // 1つ後の状態に進む
    redo() {
        if (this.historyIndex < this.history.length - 1) {
            this.historyIndex++;
            this.restoreState(this.history[this.historyIndex]);
        }
    }

    // 状態を復元
    restoreState(stateJson) {
        const state = JSON.parse(stateJson);

        // tablesをMapに変換
        this.tables = new Map();
        state.tables.forEach(table => {
            this.tables.set(table.id, table);
        });

        this.relations = state.relations;
        this.nextTableId = state.nextTableId;
        this.nextColumnId = state.nextColumnId;
        this.nextZIndex = state.nextZIndex;

        // 選択状態をクリア
        this.selectedTable = null;
        this.selectedColumn = null;
        this.selectedColumns.clear();

        // 再描画
        this.render();

        // ボタンの状態を更新
        this.updateUndoRedoButtons();
    }

    // Undo/Redoボタンの有効/無効を更新
    updateUndoRedoButtons() {
        const undoBtn = document.getElementById('undo-btn');
        const redoBtn = document.getElementById('redo-btn');

        if (undoBtn) {
            undoBtn.disabled = this.historyIndex <= 0;
        }

        if (redoBtn) {
            redoBtn.disabled = this.historyIndex >= this.history.length - 1;
        }
    }

    // 列を移動
    moveColumns(columnIds, fromTableId, toTableId) {
        const fromTable = this.tables.get(fromTableId);
        const toTable = this.tables.get(toTableId);

        if (!fromTable || !toTable) return;

        let columnsToMove = fromTable.columns.filter(c => columnIds.includes(c.id));

        // 移動先にすでに同じ名前の列がある場合は、その列は移動しない
        const duplicated = columnsToMove.filter(c => toTable.columns.some(tc => tc.name === c.name));
        if (duplicated.length > 0) {
            alert(`「${toTable.name}」にはすでに次の列があります：${duplicated.map(c => c.name).join('、')}`);
            columnsToMove = columnsToMove.filter(c => !duplicated.includes(c));
            if (columnsToMove.length === 0) {
                this.selectedColumns.clear();
                this.render();
                return;
            }
        }

        // 主キーと非主キーを分離
        const primaryKeyColumns = columnsToMove.filter(c => c.isPrimaryKey);
        const nonPrimaryKeyColumns = columnsToMove.filter(c => !c.isPrimaryKey);

        // 主キー列はコピーして移動先で主キーとして設定
        const copiedPrimaryKeys = primaryKeyColumns.map(c => ({
            ...c,
            id: this.nextColumnId++,
            isPrimaryKey: true  // 移動先で主キーとして設定
        }));

        // 移動元の主キー列の🔑を外すかどうかを、実データで判定する
        // ・残りの主キーだけで行を1つに決められる → 🔑を外す（外部キーになる）…従来どおり
        // ・残りの主キーだけでは決められない → 複合主キーの一部なので🔑を残す（主キー兼外部キー）
        //   例：成績(🔑生徒ID, 🔑科目ID, 科目名, 点数) から「科目ID＋科目名」を移すと、
        //       生徒IDだけでは行が決まらないので、科目IDの🔑は成績テーブルに残す
        const remainingPkNames = fromTable.columns
            .filter(c => c.isPrimaryKey && !primaryKeyColumns.includes(c))
            .map(c => c.name);
        const keepPrimaryKeyInSource = primaryKeyColumns.length > 0 &&
            remainingPkNames.length > 0 &&
            this.checkKeyUniqueness(fromTable, remainingPkNames) === 'conflict';

        if (!keepPrimaryKeyInSource) {
            primaryKeyColumns.forEach(pkCol => {
                pkCol.isPrimaryKey = false;
            });
        }

        // 移動する列の名前を取得
        const columnsToMoveNames = columnsToMove.map(c => c.name);

        // データの移動処理
        if (fromTable.sampleData && fromTable.sampleData.length > 0) {
            // 移動先テーブルのデータを初期化（空の場合）
            if (!toTable.sampleData || toTable.sampleData.length === 0) {
                // 移動元のsampleDataをベースに、移動先の既存列と移動する列のデータを含むレコードを作成
                toTable.sampleData = fromTable.sampleData.map(record => {
                    const newRecord = {};

                    // 移動先テーブルの既存の列のデータを初期化（空値）
                    toTable.columns.forEach(col => {
                        newRecord[col.name] = '';
                    });

                    // 移動する列のデータを追加
                    columnsToMoveNames.forEach(colName => {
                        if (record[colName] !== undefined) {
                            newRecord[colName] = record[colName];
                        }
                    });

                    return newRecord;
                });
            } else {
                // 既存のレコードがある場合は統合
                // レコード数を合わせる（少ない方に合わせる）
                const recordCount = Math.max(toTable.sampleData.length, fromTable.sampleData.length);
                const newSampleData = [];

                for (let i = 0; i < recordCount; i++) {
                    const targetRecord = toTable.sampleData[i] || {};
                    const sourceRecord = fromTable.sampleData[i] || {};

                    const newRecord = { ...targetRecord };

                    // 移動する列のデータを追加
                    columnsToMoveNames.forEach(colName => {
                        if (sourceRecord[colName] !== undefined) {
                            newRecord[colName] = sourceRecord[colName];
                        }
                    });

                    newSampleData.push(newRecord);
                }

                toTable.sampleData = newSampleData;
            }

            // 移動先テーブルの重複レコードを削除（主キーでユニーク化）
            // ※ 自動削除は無効化（手動ボタンで削除するため）
            // toTable.sampleData = this.removeDuplicateRecords(toTable);

            // 非主キー列のデータは元のテーブルから削除
            const nonPrimaryKeyNames = nonPrimaryKeyColumns.map(c => c.name);
            fromTable.sampleData = fromTable.sampleData.map(record => {
                const newRecord = { ...record };
                nonPrimaryKeyNames.forEach(colName => {
                    delete newRecord[colName];
                });
                return newRecord;
            });
        }

        // 非主キー列は移動（元のテーブルから削除）
        fromTable.columns = fromTable.columns.filter(c => !nonPrimaryKeyColumns.some(nc => nc.id === c.id));

        // 移動先に追加
        toTable.columns = toTable.columns.concat(copiedPrimaryKeys, nonPrimaryKeyColumns);

        // リレーションを検出
        this.detectRelations();

        this.selectedColumns.clear();
        this.render();
        this.saveState();

        if (keepPrimaryKeyInSource) {
            const names = primaryKeyColumns.map(c => c.name).join('、');
            this.showToast(
                `🔑🔗 ${names} は「${fromTable.name}」の複合主キーの一部なので、主キーのまま残しました（外部キーも兼ねます）。`,
                'info'
            );
        }
    }

    // 同じテーブル内で列を並び替え
    reorderColumns(tableId, columnIds, targetIndex) {
        const table = this.tables.get(tableId);
        if (!table) return;

        // 移動する列を取得
        const columnsToMove = table.columns.filter(c => columnIds.includes(c.id));
        if (columnsToMove.length === 0) return;

        // 移動する列のインデックスを取得
        const sourceIndices = columnsToMove.map(col =>
            table.columns.findIndex(c => c.id === col.id)
        );

        // 最初の列のインデックスが目標インデックスと同じなら何もしない
        if (sourceIndices.includes(targetIndex)) {
            this.selectedColumns.clear();
            this.render();
            return;
        }

        // 移動する列を配列から削除
        table.columns = table.columns.filter(c => !columnIds.includes(c.id));

        // 目標インデックスを調整（削除した列の影響を考慮）
        let adjustedTargetIndex = targetIndex;
        for (const sourceIndex of sourceIndices) {
            if (sourceIndex < targetIndex) {
                adjustedTargetIndex--;
            }
        }

        // 目標インデックスに挿入
        table.columns.splice(adjustedTargetIndex, 0, ...columnsToMove);

        this.selectedColumns.clear();
        this.render();
        this.saveState();
    }

    // リレーションを自動検出
    detectRelations() {
        this.relations = [];

        // テーブル名からIDへのマッピングを作成
        const tableNameToId = new Map();
        this.tables.forEach((table, tableId) => {
            tableNameToId.set(table.name, tableId);
        });

        // 参照される側の主キーを収集（主キーが1列だけのテーブルに限る）
        // ※ 複合主キーのテーブル（例：成績）は、他のテーブルから参照される側にはしない
        const primaryKeys = this.getSingleKeyTableMap();

        // 外部キーを検出
        this.tables.forEach((table, tableId) => {
            table.columns.forEach(column => {
                // 1. 明示的に定義された外部キー（foreignKeyプロパティ）を優先
                if (column.foreignKey) {
                    const refTableId = tableNameToId.get(column.foreignKey.refTable);
                    if (refTableId && refTableId !== tableId) {
                        this.relations.push({
                            fromTable: refTableId,
                            toTable: tableId,
                            columnName: column.name
                        });
                    }
                }
                // 2. 暗黙的な外部キー検出（他のテーブルの主キーと同名の列）
                //    複合主キーの一部になっている列は、主キーであると同時に外部キーにもなれる
                else if (this.canBeForeignKey(table, column) && primaryKeys.has(column.name)) {
                    const fromTableId = primaryKeys.get(column.name);
                    if (fromTableId !== tableId) {
                        this.relations.push({
                            fromTable: fromTableId,
                            toTable: tableId,
                            columnName: column.name
                        });
                    }
                }
            });
        });
    }

    // 列が外部キーかどうかを判定
    isForeignKey(table, column) {
        // 1. 明示的に定義された外部キー（foreignKeyプロパティ）を優先
        if (column.foreignKey) {
            return true;
        }

        if (!this.canBeForeignKey(table, column)) return false;

        // 2. 暗黙的な外部キー判定（主キーが1列だけのテーブルの、その主キーと同名の列）
        const refTableId = this.getSingleKeyTableMap().get(column.name);
        return refTableId !== undefined && refTableId !== table.id;
    }

    // ===== 複合主キー関連のヘルパー =====

    // テーブルの主キー列を取得
    getPrimaryKeyColumns(table) {
        return table.columns.filter(c => c.isPrimaryKey);
    }

    // 主キーが2列以上（複合主キー）かどうか
    hasCompositeKey(table) {
        return this.getPrimaryKeyColumns(table).length >= 2;
    }

    // 外部キーになれる列かどうか
    // ・主キーでない列 → なれる
    // ・複合主キーの一部の列 → なれる（主キーであり外部キーでもある）
    // ・主キーが1列だけのテーブルの主キー列 → なれない（そのテーブル自身のキー）
    canBeForeignKey(table, column) {
        if (!column.isPrimaryKey) return true;
        return this.hasCompositeKey(table);
    }

    // 「列名 → その列だけを主キーにしているテーブルID」の対応表
    getSingleKeyTableMap() {
        const map = new Map();
        this.tables.forEach((table, tableId) => {
            const pkColumns = this.getPrimaryKeyColumns(table);
            if (pkColumns.length === 1) {
                map.set(pkColumns[0].name, tableId);
            }
        });
        return map;
    }

    // 指定した列の組み合わせで、行を1つに決められるかを実データで調べる
    // 戻り値: 'unique'（決められる） / 'conflict'（同じキーで中身が違う行がある） / 'unknown'（データなし）
    // ※ 中身まで全く同じ行（重複レコード）は、まだ重複削除をしていないだけなので conflict にしない
    checkKeyUniqueness(table, keyNames) {
        if (!keyNames || keyNames.length === 0) return 'unknown';
        const rows = table.sampleData || [];
        const allNames = table.columns.map(c => c.name);
        const seen = new Map();
        let hasData = false;

        for (const record of rows) {
            const isEmpty = allNames.every(n => record[n] === undefined || record[n] === null || record[n] === '');
            if (isEmpty) continue;
            hasData = true;

            const key = keyNames.map(n => String(record[n] ?? '')).join('\u0001');
            const whole = allNames.map(n => String(record[n] ?? '')).join('\u0001');
            if (seen.has(key)) {
                if (seen.get(key) !== whole) return 'conflict';
            } else {
                seen.set(key, whole);
            }
        }
        return hasData ? 'unique' : 'unknown';
    }

    // 主キーを付け外ししたときに、行を1つに決められるかを知らせる
    reportPrimaryKeyCheck(table) {
        const pkNames = this.getPrimaryKeyColumns(table).map(c => c.name);
        if (pkNames.length === 0) return;

        const label = pkNames.join('＋');
        const result = this.checkKeyUniqueness(table, pkNames);

        if (result === 'conflict') {
            this.showToast(
                `⚠️ 主キー（${label}）が同じなのに、中身が違う行があります。` +
                (pkNames.length === 1 ? 'この列だけでは、行を1つに決められません。' : 'この組み合わせでは、行を1つに決められません。'),
                'warning'
            );
        } else if (result === 'unique' && pkNames.length >= 2) {
            // 1列減らしても決められるなら、複合主キーにする必要はないので何も言わない
            const isMinimal = pkNames.every(name =>
                this.checkKeyUniqueness(table, pkNames.filter(n => n !== name)) === 'conflict'
            );
            if (isMinimal) {
                this.showToast(`✅ ${label} の組み合わせで、行を1つに決められます（複合主キー）。`, 'success');
            }
        }
    }

    // 画面下にお知らせを数秒表示する（alertと違って操作を止めない）
    showToast(message, type = 'info') {
        const colors = {
            info: { bg: '#eef2ff', border: '#6366f1', text: '#312e81' },
            success: { bg: '#ecfdf5', border: '#10b981', text: '#065f46' },
            warning: { bg: '#fffbeb', border: '#f59e0b', text: '#78350f' }
        };
        const c = colors[type] || colors.info;

        if (this.toastElement) {
            this.toastElement.remove();
            clearTimeout(this.toastTimer);
        }

        const el = document.createElement('div');
        el.setAttribute('role', 'status');
        el.textContent = message;
        el.style.cssText = [
            'position: fixed', 'left: 50%', 'bottom: 24px', 'transform: translateX(-50%)',
            'max-width: min(90vw, 560px)', 'padding: 12px 16px', 'border-radius: 10px',
            `background: ${c.bg}`, `border: 2px solid ${c.border}`, `color: ${c.text}`,
            'font-size: 14px', 'line-height: 1.6', 'box-shadow: 0 4px 12px rgba(0,0,0,0.15)',
            'z-index: 10000', 'pointer-events: none'
        ].join(';');
        document.body.appendChild(el);
        this.toastElement = el;

        this.toastTimer = setTimeout(() => {
            el.remove();
            if (this.toastElement === el) this.toastElement = null;
        }, 5000);
    }

    // データベースを保存
    saveDatabase() {
        const data = {
            tables: Array.from(this.tables.values()),
            relations: this.relations,
            nextTableId: this.nextTableId,
            nextColumnId: this.nextColumnId,
            nextZIndex: this.nextZIndex
        };

        const json = JSON.stringify(data, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `database_${Date.now()}.json`;
        a.click();

        URL.revokeObjectURL(url);
    }

    // データベースを読み込み
    loadDatabase() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';

        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const data = JSON.parse(event.target.result);
                    if (!data || !Array.isArray(data.tables)) {
                        throw new Error('このシミュレータで保存したファイルではないようです');
                    }

                    this.tables.clear();
                    this.selectedTable = null;
                    this.selectedColumns.clear();
                    data.tables.forEach((table, index) => {
                        // 古いファイルでzIndexがない場合は自動設定
                        if (table.zIndex === undefined) {
                            table.zIndex = index + 1;
                        }
                        this.tables.set(table.id, table);
                    });

                    this.relations = data.relations || [];
                    // IDが重ならないよう、ファイル内の最大値より大きい番号から使う
                    const tables = Array.from(this.tables.values());
                    const maxTableId = Math.max(0, ...tables.map(t => t.id));
                    const maxColumnId = Math.max(0, ...tables.flatMap(t => (t.columns || []).map(c => c.id)));
                    const maxZ = Math.max(0, ...tables.map(t => t.zIndex));
                    this.nextTableId = Math.max(data.nextTableId || 1, maxTableId + 1);
                    this.nextColumnId = Math.max(data.nextColumnId || 1, maxColumnId + 1);
                    this.nextZIndex = Math.max(data.nextZIndex || 1, maxZ + 1);

                    // 履歴をクリア
                    this.history = [];
                    this.historyIndex = -1;

                    this.render();
                    this.saveState();
                } catch (error) {
                    alert('ファイルの読み込みに失敗しました: ' + error.message);
                }
            };

            reader.readAsText(file);
        };

        input.click();
    }

    // CSVファイルを読み込んでテーブルとして追加
    importCSV() {
        const input = document.createElement('input');
        input.type = 'file';
        // Android版Chromeは accept='.csv' を text/comma-separated-values に変換するため、
        // text/csv などで登録されたダウンロード済みCSVが選択できなくなる。
        // スマホ・タブレット（タッチ端末）では accept を付けずに全ファイルを選べるようにし、選択後に拡張子で確認する。
        // ※「PC版サイト」表示ではUser-AgentからAndroidの文字が消えるため、タッチ対応かどうかでも判定する
        const isMobileLike = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 0;
        if (!isMobileLike) {
            input.accept = '.csv,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel';
        }

        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;

            if (!/\.(csv|txt)$/i.test(file.name) &&
                !confirm(`「${file.name}」はCSVファイルではないかもしれません。このまま読み込みますか？`)) {
                return;
            }

            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const csvText = this.decodeCSVBuffer(event.target.result);
                    const lines = csvText.split(/\r?\n/).filter(line => line.trim());

                    if (lines.length < 2) {
                        alert('CSVファイルにデータが含まれていません');
                        return;
                    }

                    // 1行目をヘッダー（列名）として取得
                    const headers = this.parseCSVLine(lines[0]);

                    // 2行目以降をデータとして取得
                    const rows = [];
                    for (let i = 1; i < lines.length; i++) {
                        const values = this.parseCSVLine(lines[i]);
                        if (values.length === headers.length) {
                            const row = {};
                            headers.forEach((header, index) => {
                                row[header] = values[index];
                            });
                            rows.push(row);
                        }
                    }

                    if (rows.length === 0) {
                        alert('CSVファイルにデータが含まれていません');
                        return;
                    }

                    // テーブル名を入力
                    const fileName = file.name.replace(/\.csv$/i, '');
                    const tableName = this.promptTableName('テーブル名を入力してください:', fileName);
                    if (!tableName) return;

                    // データ型を推測して列を作成
                    const columns = headers.map(header => ({
                        id: this.nextColumnId++,
                        name: header,
                        isPrimaryKey: false,
                        dataType: this.inferDataType(rows, header)
                    }));

                    // 新しいテーブルを作成
                    const tableId = this.nextTableId++;
                    const table = {
                        id: tableId,
                        name: tableName.trim(),
                        x: 50 + (this.tables.size * 50) % 400,
                        y: 50 + (this.tables.size * 50) % 300,
                        width: Math.max(300, columns.length * 120),
                        height: 200,
                        zIndex: this.nextZIndex++,
                        columns: columns,
                        sampleData: rows
                    };

                    this.tables.set(tableId, table);
                    this.render();
                    this.saveState();

                    alert(`テーブル「${tableName}」を追加しました\n列数: ${columns.length}\nレコード数: ${rows.length}`);
                } catch (error) {
                    alert('CSVファイルの読み込みに失敗しました: ' + error.message);
                }
            };

            reader.readAsArrayBuffer(file);
        };

        input.click();
    }

    // CSVのバイト列を文字列に変換（UTF-8を優先し、失敗したらShift_JISとして読む。BOMは除去）
    decodeCSVBuffer(buffer) {
        let text;
        try {
            text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
        } catch (e) {
            text = new TextDecoder('shift_jis').decode(buffer);
        }
        return text.replace(/^﻿/, '');
    }

    // CSV行をパース（カンマ区切り、ダブルクォート対応）
    parseCSVLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            const nextChar = line[i + 1];

            if (char === '"') {
                if (inQuotes && nextChar === '"') {
                    // エスケープされたダブルクォート
                    current += '"';
                    i++;
                } else {
                    // クォートの開始/終了
                    inQuotes = !inQuotes;
                }
            } else if (char === ',' && !inQuotes) {
                // フィールドの区切り
                result.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }

        // 最後のフィールドを追加
        result.push(current.trim());

        return result;
    }

    // データ型を推測
    inferDataType(rows, columnName) {
        if (rows.length === 0) return 'VARCHAR';

        // 最初の5行をサンプルとして調べる
        const samples = rows.slice(0, 5).map(row => row[columnName]);

        // すべて数値ならINT
        const allNumbers = samples.every(val => /^\d+$/.test(val));
        if (allNumbers) return 'INT';

        // 日付形式ならDATE
        const allDates = samples.every(val =>
            /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(val)
        );
        if (allDates) return 'DATE';

        // それ以外はVARCHAR
        return 'VARCHAR';
    }
}

// ページ読み込み後に初期化
document.addEventListener('DOMContentLoaded', () => {
    window.simulator = new DatabaseSimulator();
});
