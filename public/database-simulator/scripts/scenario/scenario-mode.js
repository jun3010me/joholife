// データベース正規化シミュレータ：シナリオモード
// 本体（database-simulator.js）には手を入れず、window.simulator のメソッドを包んで動かす。
// ・saveState / restoreState のあとに進み具合を判定する（操作・戻る・進む・読込のすべてが通る）
// ・reset はシナリオモードでは「シナリオを最初から」にする
// ・saveDatabase は、保存するJSONにシナリオの進み具合を足す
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
                    if (confirm('シナリオを最初からやり直しますか？')) this.startScenario(this.scenario.id, false);
                } else {
                    origReset();
                }
            };

            sim.saveDatabase = () => this.saveDatabase();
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
            if (ask && this.hasWork() && !confirm('自由モードに切り替えると、今の作業は消えます。よろしいですか？')) return false;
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

        startScenario(id, ask) {
            const sc = window.DB_SCENARIOS.find(s => s.id === id);
            if (!sc || this.loading) return false;
            if (ask && this.hasWork() && !confirm('シナリオを始めると、今の作業は消えます。よろしいですか？')) return false;

            this.mode = 'scenario';
            this.scenario = sc;
            this.lastScenarioId = sc.id;
            this.state = { id: sc.id, steps: sc.steps.map(() => false), completed: false, completedAt: null };
            this.loading = true;
            this.clearSimulator();
            this.sim.render();
            this.renderAll();

            fetch(sc.csv)
                .then(r => {
                    if (!r.ok) throw new Error(`HTTP ${r.status}`);
                    return r.arrayBuffer();
                })
                .then(buf => {
                    if (this.scenario !== sc) return;   // 読み込み中に別のシナリオへ切り替えた
                    this.loadTableFromCSV(sc.tableName, this.sim.decodeCSVBuffer(buf));
                    if (this.drawerOpen && isWide()) this.sim.panX = DRAWER_WIDTH;
                    this.sim.history = [];
                    this.sim.historyIndex = -1;
                    this.loading = false;
                    this.sim.render();
                    this.sim.saveState();
                    this.sim.showToast(`📖 ${sc.title}：「📖 シナリオ」の手順どおりに進めましょう。`, 'info');
                })
                .catch(err => {
                    this.loading = false;
                    alert('シナリオのデータを読み込めませんでした: ' + err.message);
                });
            return true;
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
            if (this.mode === 'scenario' && this.scenario && this.state && !this.loading) {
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
            try { advice = st.completed ? null : sc.advice(this.sim); } catch (e) { console.error(e); }

            this.panel.innerHTML = `
                <h2>📖 シナリオ <span class="dbsc-count">${done}/${sc.steps.length}</span></h2>
                <select id="dbsc-select" aria-label="シナリオを選ぶ">${options}</select>
                <p class="dbsc-desc">${esc(sc.desc)}</p>
                ${this.loading ? '<p class="dbsc-desc">データを読み込んでいます…</p>' : `<ol class="dbsc-steps">${steps}</ol>`}
                ${advice ? `<div class="dbsc-result dbsc-advice">💡 ${esc(advice)}</div>` : ''}
                ${st.completed ? `<div class="dbsc-result dbsc-ok">完了しました！「💾 保存」でJSONを保存して、<a href="${esc(sc.quiz.href)}" target="_blank" rel="noopener">${esc(sc.quiz.label)}</a>に提出しましょう。</div>` : ''}
                <p class="dbsc-note">まちがえたら「↶ 戻る」、最初からなら「🔄 リセット」。</p>`;
        }

        // ---------- 保存 ----------
        saveDatabase() {
            const sim = this.sim;
            const data = {
                tables: Array.from(sim.tables.values()),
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
                    steps: this.scenario.steps.map((s, i) => ({ text: s.text, done: this.state.steps[i] }))
                };
            }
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
