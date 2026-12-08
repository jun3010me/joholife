// データベース正規化シミュレータ：シナリオモード
// 本体（database-simulator.js）には手を入れず、window.simulator のメソッドを包んで動かす。
// ・saveState / restoreState のあとに進み具合を判定する（操作・戻る・進む・読込のすべてが通る）
// ・reset はシナリオモードでは「シナリオを最初から」にする
// ・saveDatabase は、保存するJSONにシナリオの進み具合を足す
// ・シナリオの記録（共通ルール §4、joholife:database-simulator:v1:progress）に、保存JSONと同じ形の state を残す
//   （ページの module script が window.JoholifeProgress を用意する。開いただけでは記録しない）
//   次にそのシナリオを開くと、前回の続きから始まる。「🔄 リセット」で最初から
(function () {
    const DRAWER_WIDTH = 300;
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isWide = () => window.innerWidth >= 760;

    class ScenarioMode {
        constructor(sim) {
            this.sim = sim;
            this.mode = 'scenario';
            this.scenario = null;   // 選んでいるシナリオの定義
            this.lastScenarioId = null; // 自由モードから戻ったときに、前のシナリオを選ぶ
            this.state = null;      // 進み具合 { id, steps: [bool], completed, completedAt }
            this.drawerOpen = isWide();
            this.loading = false;

            this.drawer = document.getElementById('dbsc-drawer');
            this.panel = document.getElementById('dbsc-panel');
            this.tab = document.getElementById('dbsc-tab');

            this.wrapSimulator();
            this.wrapSql();
            this.bindUI();

            const params = new URLSearchParams(location.search);
            if (params.get('mode') === 'free') {
                this.startFree(false);
            } else {
                const want = params.get('scenario');
                const found = window.DB_SCENARIOS.find(s => s.id === want);
                this.startScenario(found ? found.id : window.DB_SCENARIOS[0].id, false);
            }
        }

        // ---------- 本体のメソッドを包む ----------
        wrapSimulator() {
            const sim = this.sim;
            const origSaveState = sim.saveState.bind(sim);
            sim.saveState = () => { origSaveState(); this.onChange(); };

            const origRestoreState = sim.restoreState.bind(sim);
            sim.restoreState = (json) => { origRestoreState(json); this.onChange(); };

            const origReset = sim.reset.bind(sim);
            sim.reset = () => {
                if (this.mode === 'scenario' && this.scenario) {
                    if (confirm('シナリオを最初からやり直しますか？')) this.startScenario(this.scenario.id, false, true);
                } else {
                    origReset();
                }
            };

            sim.saveDatabase = () => this.saveDatabase();
        }

        // ---------- SQLターミナルを包む（SQLのシナリオ用） ----------
        // 1回のEnterで実行したコマンド（; 区切りなら複数）を集め、実行し終わったら今の手順を判定する
        wrapSql() {
            const engine = window.sqlEngine, term = window.sqlTerminal;
            if (!engine || !term) return;
            this.origExec = engine.executeSingleCommand.bind(engine);
            this.sqlEntries = null;
            engine.executeSingleCommand = (sql) => {
                const result = this.origExec(sql);
                if (this.sqlEntries) this.sqlEntries.push({ sql: String(sql).trim(), result });
                return result;
            };
            const origRun = term.executeCommand.bind(term);
            term.executeCommand = () => {
                this.sqlEntries = [];
                origRun();
                const entries = this.sqlEntries;
                this.sqlEntries = null;
                // 記録には、Enterで実行した1回分の入力をそのまま残す（; で区切った複数のコマンドもまとめて）
                const line = term.history[term.history.length - 1] || '';
                entries.forEach(e => { e.line = line; });
                if (this.isSqlScenario()) this.judgeSql(entries);
            };
            const origOpen = term.open.bind(term);
            term.open = () => { origOpen(); this.renderTermBar(); };

            // ターミナルの上に「今の手順」を出す帯（ターミナルを開くと引き出しが隠れるため）
            const container = document.querySelector('.sql-terminal-container');
            const output = document.getElementById('sql-terminal-output');
            if (container && output) {
                this.termBar = document.createElement('div');
                this.termBar.className = 'dbsc-termbar';
                this.termBar.hidden = true;
                container.insertBefore(this.termBar, output);
            }
        }

        isSqlScenario() {
            return this.mode === 'scenario' && this.scenario && this.scenario.kind === 'sql' && this.state && !this.loading;
        }

        // 判定は sql-judge.js（提出ページの判定と同じもの）
        judgeSql(entries) {
            const sc = this.scenario, st = this.state;
            const lines = [...new Set(entries.map(e => e.line))];
            st.history.push(...lines);
            const msgs = window.DBSqlJudge.advance(sc, st, entries, this.origExec, () => window.sqlEngine.tables);
            if (!st.completed && st.steps.every(Boolean)) {
                st.completed = true;
                st.completedAt = new Date().toISOString();
                msgs.push({ cls: 'ok', text: sc.doneText });
                msgs.push({ cls: 'ok', text: '💾 ターミナルを閉じて「保存」でJSONを保存し、問題演習に提出すると修了証がもらえます。' });
                this.sim.showToast(sc.doneText, 'success');
            }
            const out = document.getElementById('sql-terminal-output');
            if (out && msgs.length) {
                for (const m of msgs) {
                    const div = document.createElement('div');
                    div.className = `terminal-result dbsc-term-${m.cls}`;
                    div.textContent = m.text;
                    out.appendChild(div);
                }
                out.scrollTop = out.scrollHeight;
            }
            this.record();
            this.renderAll();
        }

        renderTermBar() {
            if (!this.termBar) return;
            if (!this.isSqlScenario()) {
                this.termBar.hidden = true;
                return;
            }
            const sc = this.scenario, st = this.state;
            const now = st.steps.findIndex(d => !d);
            const done = st.steps.filter(Boolean).length;
            this.termBar.hidden = false;
            if (now < 0) {
                this.termBar.innerHTML = `<div class="dbsc-termbar-head">📖 ${esc(sc.title)}　<b>完了！</b></div>
                    <div class="dbsc-termbar-text">ターミナルを閉じて、シナリオの引き出しから問題演習へ進みましょう。</div>`;
                return;
            }
            const step = sc.steps[now];
            this.termBar.innerHTML = `<div class="dbsc-termbar-head">📖 手順 ${now + 1}/${sc.steps.length}（${done}個クリア）</div>
                <div class="dbsc-termbar-text">${esc(step.text)}</div>
                <details class="dbsc-termbar-hint"><summary>ヒントを見る</summary>${esc(step.hint)}</details>`;
        }

        bindUI() {
            document.querySelectorAll('[data-dbsc-mode]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const m = btn.dataset.dbscMode;
                    if (m === this.mode) {
                        if (m === 'scenario') this.setDrawer(true);
                        return;
                    }
                    if (m === 'free') this.startFree(true);
                    else this.startScenario(this.lastScenarioId || window.DB_SCENARIOS[0].id, true);
                });
            });
            this.tab.addEventListener('click', () => this.setDrawer(!this.drawerOpen));
            this.panel.addEventListener('click', (e) => {
                if (e.target && e.target.closest && e.target.closest('[data-dbsc-open-sql]') && window.sqlTerminal) window.sqlTerminal.open();
            });
            this.panel.addEventListener('change', (e) => {
                if (e.target && e.target.id === 'dbsc-select') {
                    const ok = this.startScenario(e.target.value, true);
                    if (!ok) e.target.value = this.scenario.id;
                }
            });
        }

        // 何か操作していれば true（切り替えで作業が消える前に確認する）
        hasWork() {
            return this.sim.historyIndex > 0;
        }

        // 本体の状態をまっさらにする（reset() と同じ内容。確認ダイアログは出さない）
        clearSimulator() {
            const sim = this.sim;
            sim.tables.clear();
            sim.relations = [];
            sim.selectedTable = null;
            sim.selectedColumn = null;
            sim.selectedColumns.clear();
            sim.nextTableId = 1;
            sim.nextColumnId = 1;
            sim.nextZIndex = 1;
            sim.scale = 1;
            sim.panX = 0;
            sim.panY = 0;
            sim.history = [];
            sim.historyIndex = -1;
        }

        // ---------- モードの開始 ----------
        startFree(ask) {
            // シナリオの作業は端末に記録してあるので、確認しない（次に開けば続きから）
            if (ask && this.mode !== 'scenario' && this.hasWork() && !confirm('自由モードに切り替えると、今の作業は消えます。よろしいですか？')) return false;
            this.mode = 'free';
            this.scenario = null;
            this.state = null;
            this.clearSimulator();
            this.sim.loadSampleData();
            this.sim.render();
            this.sim.saveState();
            this.renderAll();
            return true;
        }

        // fresh: true なら記録を使わず最初から（リセット）
        startScenario(id, ask, fresh) {
            const sc = window.DB_SCENARIOS.find(s => s.id === id);
            if (!sc || this.loading) return false;
            // 自由モードの作業は残らないので確認する（シナリオの作業は端末に記録してある）
            if (ask && this.mode === 'free' && this.hasWork() && !confirm('シナリオを始めると、自由モードの作業は消えます。よろしいですか？')) return false;

            this.mode = 'scenario';
            this.scenario = sc;
            this.lastScenarioId = sc.id;
            this.state = { id: sc.id, steps: sc.steps.map(() => false), sql: sc.steps.map(() => null), history: [], completed: false, completedAt: null };
            this.loading = true;
            this.clearSimulator();
            this.sim.render();
            this.renderAll();

            // 前回の続き（この端末の記録）があれば、そこから始める
            if (!fresh && this.resume(sc)) return true;

            // 正規化のシナリオはCSV、SQLのシナリオは保存JSON（なければ空のまま）を読み込む
            const src = sc.csv || sc.json;
            (src ? fetch(src) : Promise.resolve(null))
                .then(r => {
                    if (r && !r.ok) throw new Error(`HTTP ${r.status}`);
                    return r ? (sc.csv ? r.arrayBuffer() : r.json()) : null;
                })
                .then(data => {
                    if (this.scenario !== sc) return;   // 読み込み中に別のシナリオへ切り替えた
                    if (sc.csv) this.loadTableFromCSV(sc.tableName, this.sim.decodeCSVBuffer(data));
                    else if (data) this.loadTablesFromJSON(data);
                    if (this.drawerOpen && isWide()) this.sim.panX = DRAWER_WIDTH;
                    this.sim.history = [];
                    this.sim.historyIndex = -1;
                    this.loading = false;
                    this.sim.render();
                    this.quietSave();
                    // リセットしたときは、最初の状態を記録しておく（次に開いたときに前の作業に戻らないように）
                    if (fresh) this.record();
                    this.sim.showToast(`📖 ${sc.title}：「📖 シナリオ」の手順どおりに進めましょう。`, 'info');
                })
                .catch(err => {
                    this.loading = false;
                    alert('シナリオのデータを読み込めませんでした: ' + err.message);
                });
            return true;
        }

        // 記録を残さずに履歴だけ積む（読み込んだ直後など）
        quietSave() {
            this.quiet = true;
            try { this.sim.saveState(); } finally { this.quiet = false; }
        }

        // ---------- 端末の記録（共通ルール §4） ----------
        progress() {
            const p = window.JoholifeProgress;
            return p && typeof p.read === 'function' ? p : null;
        }

        // 今の状態を記録する（シナリオの中身が変わったときだけ呼ぶ）
        record() {
            const p = this.progress();
            if (!p || this.quiet || this.loading || this.mode !== 'scenario' || !this.scenario || !this.state) return;
            const data = this.buildSaveData();
            try {
                if (this.state.completed) p.finish(this.scenario.id, data);
                else p.touch(this.scenario.id, data);
            } catch (e) { console.error(e); }
        }

        // 記録に途中の状態があれば、そこから始める。始めたら true
        resume(sc) {
            const p = this.progress();
            let rec = null;
            try { rec = p ? p.read()[sc.id] : null; } catch (e) { rec = null; }
            const data = rec && rec.state;
            if (!data || !Array.isArray(data.tables) || !data.scenario || data.scenario.id !== sc.id) return false;
            try {
                this.loadTablesFromJSON(data);
            } catch (e) {
                console.error(e);
                this.clearSimulator();
                return false;
            }
            const st = this.state;
            const steps = Array.isArray(data.scenario.steps) ? data.scenario.steps : [];
            st.steps = sc.steps.map((_, i) => !!(steps[i] && steps[i].done));
            st.sql = sc.steps.map((_, i) => (steps[i] && typeof steps[i].sql === 'string') ? steps[i].sql : null);
            st.history = Array.isArray(data.scenario.history) ? data.scenario.history.filter(l => typeof l === 'string') : [];
            st.completed = data.scenario.completed === true || rec.status === 'done';
            st.completedAt = data.scenario.completedAt || rec.finishedAt || null;
            if (this.drawerOpen && isWide()) this.sim.panX = DRAWER_WIDTH;
            this.sim.history = [];
            this.sim.historyIndex = -1;
            this.loading = false;
            this.sim.render();
            this.quietSave();
            this.sim.showToast(`📖 ${sc.title}：前回の続きから始めます（最初からやり直すときは「🔄 リセット」）。`, 'info');
            return true;
        }

        // 保存JSON（「💾 保存」と同じ形）のテーブルを読み込む
        loadTablesFromJSON(data) {
            const sim = this.sim;
            (data.tables || []).forEach((t, i) => {
                const table = JSON.parse(JSON.stringify(t));
                if (table.zIndex === undefined) table.zIndex = i + 1;
                sim.tables.set(table.id, table);
            });
            sim.relations = data.relations || [];
            const tables = Array.from(sim.tables.values());
            sim.nextTableId = Math.max(data.nextTableId || 1, 1 + Math.max(0, ...tables.map(t => t.id)));
            sim.nextColumnId = Math.max(data.nextColumnId || 1, 1 + Math.max(0, ...tables.flatMap(t => t.columns.map(c => c.id))));
            sim.nextZIndex = Math.max(data.nextZIndex || 1, 1 + Math.max(0, ...tables.map(t => t.zIndex)));
        }

        // CSVの文字列からテーブルを1つ作る（本体の「CSV読込」と同じ形のテーブル）
        loadTableFromCSV(name, csvText) {
            const sim = this.sim;
            const lines = csvText.split(/\r?\n/).filter(l => l.trim());
            const headers = sim.parseCSVLine(lines[0]);
            const rows = [];
            for (let i = 1; i < lines.length; i++) {
                const values = sim.parseCSVLine(lines[i]);
                if (values.length !== headers.length) continue;
                const row = {};
                headers.forEach((h, j) => { row[h] = values[j]; });
                rows.push(row);
            }
            const columns = headers.map(h => ({
                id: sim.nextColumnId++, name: h, isPrimaryKey: false, dataType: sim.inferDataType(rows, h)
            }));
            const table = {
                id: sim.nextTableId++, name, x: 40, y: 40,
                width: Math.max(300, columns.length * 120), height: 200,
                zIndex: sim.nextZIndex++, columns, sampleData: rows
            };
            sim.tables.set(table.id, table);
        }

        // ---------- 判定 ----------
        onChange() {
            if (this.mode === 'scenario' && this.scenario && this.state && !this.loading && this.scenario.kind !== 'sql') {
                const sc = this.scenario, st = this.state;
                st.steps = sc.steps.map(step => {
                    try { return !!step.check(this.sim); } catch (e) { console.error(e); return false; }
                });
                if (!st.completed && st.steps.every(Boolean)) {
                    st.completed = true;
                    st.completedAt = new Date().toISOString();
                    this.sim.showToast(sc.doneText, 'success');
                }
            }
            // SQLのシナリオも、ターミナルを閉じてテーブルが変わったときなどに記録する
            this.record();
            this.renderAll();
        }

        // ---------- 描画 ----------
        setDrawer(open) {
            if (open === this.drawerOpen) return;
            this.drawerOpen = open;
            // 広い画面では、引き出しの分だけテーブルをずらして隠れないようにする
            if (isWide() && this.mode === 'scenario') {
                this.sim.panX += open ? DRAWER_WIDTH : -DRAWER_WIDTH;
                this.sim.render();
            }
            this.renderAll();
        }

        renderAll() {
            this.renderTermBar();
            document.querySelectorAll('[data-dbsc-mode]').forEach(btn => {
                btn.setAttribute('aria-pressed', String(btn.dataset.dbscMode === this.mode));
            });
            if (this.mode !== 'scenario' || !this.scenario) {
                this.drawer.hidden = true;
                return;
            }
            const sc = this.scenario, st = this.state;
            const done = st.steps.filter(Boolean).length;
            const now = st.steps.findIndex(d => !d);

            this.drawer.hidden = false;
            this.drawer.classList.toggle('dbsc-closed', !this.drawerOpen);
            this.tab.setAttribute('aria-expanded', String(this.drawerOpen));
            this.tab.textContent = this.drawerOpen ? '◀ 閉じる' : `📖 シナリオ ${done}/${sc.steps.length} ▶`;

            if (!this.drawerOpen) return;

            const options = window.DB_SCENARIOS
                .map(s => `<option value="${s.id}" ${s.id === sc.id ? 'selected' : ''}>${esc(s.title)}</option>`).join('');
            const steps = sc.steps.map((s, i) => {
                const cls = st.steps[i] ? 'dbsc-done' : (i === now ? 'dbsc-now' : '');
                const hint = i === now ? `<span class="dbsc-hint">${esc(s.hint)}</span>` : '';
                return `<li class="${cls}"><span>${esc(s.text)}</span>${hint}</li>`;
            }).join('');

            let advice = null;
            try { advice = st.completed || !sc.advice ? null : sc.advice(this.sim); } catch (e) { console.error(e); }
            const isSql = sc.kind === 'sql';
            const doneMsg = isSql
                ? `完了しました！「💾 保存」でJSONを保存して、<a href="${esc(sc.quiz.href)}" target="_blank" rel="noopener">${esc(sc.quiz.label)}</a>に提出すると修了証がもらえます。${sc.next ? `そのあと、同じ考え方で<a href="${esc(sc.next.href)}" target="_blank" rel="noopener">${esc(sc.next.label)}</a>に挑戦しましょう。` : ''}${esc(sc.doneNote || '')}`
                : `完了しました！「💾 保存」でJSONを保存して、<a href="${esc(sc.quiz.href)}" target="_blank" rel="noopener">${esc(sc.quiz.label)}</a>に提出しましょう。`;

            this.panel.innerHTML = `
                <h2>📖 シナリオ <span class="dbsc-count">${done}/${sc.steps.length}</span></h2>
                <select id="dbsc-select" aria-label="シナリオを選ぶ">${options}</select>
                <p class="dbsc-desc">${esc(sc.desc)}</p>
                ${isSql && !this.loading ? '<button type="button" class="dbsc-open-sql" data-dbsc-open-sql>💻 SQLコマンドを開く</button>' : ''}
                ${this.loading ? '<p class="dbsc-desc">データを読み込んでいます…</p>' : `<ol class="dbsc-steps">${steps}</ol>`}
                ${advice ? `<div class="dbsc-result dbsc-advice">💡 ${esc(advice)}</div>` : ''}
                ${st.completed ? `<div class="dbsc-result dbsc-ok">${doneMsg}</div>` : ''}
                <p class="dbsc-note">${isSql ? 'コマンドはSQLターミナルで打ちます。手順はターミナルの上にも出ます。最初からなら「🔄 リセット」。' : 'まちがえたら「↶ 戻る」、最初からなら「🔄 リセット」。'}</p>`;
        }

        // ---------- 保存 ----------
        // 保存JSONの中身（「💾 保存」とこの端末の記録で同じものを使う）
        buildSaveData() {
            const sim = this.sim;
            const data = {
                tables: this.currentTables(),
                relations: sim.relations,
                nextTableId: sim.nextTableId,
                nextColumnId: sim.nextColumnId,
                nextZIndex: sim.nextZIndex
            };
            if (this.mode === 'scenario' && this.scenario && this.state) {
                data.scenario = {
                    id: this.scenario.id,
                    title: this.scenario.title,
                    completed: this.state.completed,
                    completedAt: this.state.completedAt,
                    steps: this.scenario.steps.map((s, i) => {
                        const o = { text: s.text, done: this.state.steps[i] };
                        if (this.state.sql && this.state.sql[i]) o.sql = this.state.sql[i];
                        return o;
                    })
                };
                // SQLのシナリオは、打ったコマンドをすべて残す（提出ページはこれを打ち直して判定する）
                if (this.scenario.kind === 'sql') data.scenario.history = this.state.history.slice();
            }
            return JSON.parse(JSON.stringify(data));
        }

        // 今のテーブル。SQLターミナルを開いている間は、まだシミュレータに写っていないので、SQLエンジンの中身から作る
        currentTables() {
            const sim = this.sim, engine = window.sqlEngine;
            const modal = document.getElementById('sql-terminal-modal');
            const simTables = Array.from(sim.tables.values());
            if (!engine || !engine.tables || !modal || !modal.classList.contains('active')) return simTables;
            let n = 0;
            const big = 100000;
            return Object.entries(engine.tables).map(([name, t]) => {
                const ex = simTables.find(x => x.name === name);
                n++;
                return {
                    id: ex ? ex.id : big + n,
                    name,
                    x: ex ? ex.x : 150 + n * 80,
                    y: ex ? ex.y : 150 + n * 80,
                    width: ex ? ex.width : 300,
                    height: ex ? ex.height : 200,
                    zIndex: ex ? ex.zIndex : big + n,
                    columns: t.columns.map((c, j) => {
                        const old = ex ? ex.columns.find(o => o.name === c.name) : null;
                        const col = { id: old ? old.id : big + n * 100 + j, name: c.name, isPrimaryKey: !!c.isPrimaryKey, dataType: c.dataType };
                        if (c.foreignKey) col.foreignKey = c.foreignKey;
                        return col;
                    }),
                    sampleData: t.rows
                };
            });
        }

        saveDatabase() {
            const data = this.buildSaveData();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = this.scenario && this.mode === 'scenario'
                ? `database_${this.scenario.id}_${Date.now()}.json`
                : `database_${Date.now()}.json`;
            a.click();
            URL.revokeObjectURL(url);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (!window.simulator || !window.DB_SCENARIOS) return;
        window.scenarioMode = new ScenarioMode(window.simulator);
    });
})();
