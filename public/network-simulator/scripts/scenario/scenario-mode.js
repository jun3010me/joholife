// ネットワーク構築シミュレータ：シナリオモード
// 本体（network-simulator.js）の動きは変えず、window.simulator を外から見て動かす。
// ・構成が変わったかは、保存データ（buildSaveData）を少しおきに見比べて調べる（本体に「変わった」の合図がないため）
// ・Pingの結果は、animatePingWithPath（通った）と animatePingErrorByReason（失敗した）を包んで受け取る
// ・HTTP通信は executeHTTPToTarget（始まり）と httpResponseSent（サーバーが応えた）で見る。本体のHTTPは、届かない相手にも
//   パケットが進んで見えるので、届くかどうかは Ping と同じ調べ方（checkNetworkReachability）で確かめる
// ・名前で送ったかは、executeDNSResolutionWithAnimation（名前解決）を包んで見る
// ・シナリオの記録（共通ルール §4、joholife:network-simulator:v1:progress）に、保存JSONと同じ形の state を残す
// ・フリー状態で作ったものは joholife:network-simulator:v1:free に残し、次に開いたときに戻す（「クリア」で消える）
//   どちらも、ページの module script が用意する window.NetworkProgress を通して読み書きする。開いただけでは記録しない
(function () {
    const DRAWER_WIDTH = 300;
    const WATCH_MS = 400;
    const PICK_KEY = 'networkScenarioPick';
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isWide = () => window.innerWidth >= 760;
    const $ = (id) => document.getElementById(id);

    class ScenarioMode {
        constructor(sim) {
            this.sim = sim;
            this.scenario = null;       // 選んでいるシナリオ（null ならフリー）
            this.state = null;          // { steps: [bool], completed, completedAt }
            this.retry = null;          // うまくいっていないときの助言
            this.session = 0;           // 切り替えるたびに増やす（前のシナリオのPingを数えないため）
            this.loading = false;
            this.paused = false;        // 学習記録を読み込んだあと、上書きしないように止める
            this.seen = null;           // 最後に見た構成
            this.drawerOpen = false;

            this.drawer = $('nsc-drawer');
            this.panel = $('nsc-panel');
            this.tab = $('nsc-tab');
            this.toast = $('nsc-toast');

            this.wrapSimulator();
            this.bindUI();

            // シナリオで始めるのは、問題演習のリンク（?scenario=ID&from=quiz）から開いたときだけ。ふだんはフリー状態。
            // 自分で選んだシナリオはURLに残さない（履歴やブックマークから開いたときに、シナリオで始まらないように）。
            // ただし、選んでいる途中で再読み込みしたとき（iPadが裏で読み直したときも）は、同じシナリオに戻す
            const params = new URLSearchParams(location.search);
            this.quizScenario = params.get('from') === 'quiz' ? params.get('scenario') : null;
            const nav = performance.getEntriesByType('navigation')[0];
            const id = this.quizScenario || (nav && nav.type === 'reload' ? this.lastPicked() : null);
            const want = window.NET_SCENARIOS.find(s => s.id === id);
            if (want) this.startScenario(want.id);
            else this.startFree();
            setInterval(() => this.watch(), WATCH_MS);
            window.addEventListener('pagehide', () => this.watch());
            window.addEventListener('resize', () => setTimeout(() => this.renderAll(), 150));
        }

        // ---------- 本体とのつなぎ ----------
        wrapSimulator() {
            const sim = this.sim;
            const success = sim.animatePingWithPath.bind(sim);
            sim.animatePingWithPath = async (from, to, path) => {
                const s = this.session;
                await success(from, to, path);
                if (s === this.session) this.onSent({ ok: true, from: from.id, to: to.id });
            };
            const failure = sim.animatePingErrorByReason.bind(sim);
            sim.animatePingErrorByReason = async (reason, from, to) => {
                const s = this.session;
                await failure(reason, from, to);
                if (s === this.session) this.onSent({ ok: false, from: from.id, to: to.id });
            };
            this.wrapHTTP();
            // 保存するJSONに、シナリオの進み具合を足す
            const build = sim.buildSaveData.bind(sim);
            sim.buildSaveData = () => {
                const data = build();
                if (this.scenario && this.state) data.scenario = this.scenarioData();
                return data;
            };
            const drop = sim.loadDroppedFile.bind(sim);
            sim.loadDroppedFile = (file) => this.openFile(file, drop);
        }

        wrapHTTP() {
            const sim = this.sim;
            let resolved = null;    // 直前に名前解決できたもの（すぐあとの通信で使う）
            let waiting = null;     // 応答を待っているHTTP通信
            const resolve = sim.executeDNSResolutionWithAnimation.bind(sim);
            sim.executeDNSResolutionWithAnimation = async (from, host, ok, to) => {
                resolved = null;
                await resolve(from, host, ok, to);
                if (ok && to) resolved = { from, host, to };
            };
            const ping = sim.executePingToTarget.bind(sim);
            sim.executePingToTarget = (from, to) => { resolved = null; return ping(from, to); };
            const http = sim.executeHTTPToTarget.bind(sim);
            sim.executeHTTPToTarget = async (from, to) => {
                const host = resolved && resolved.from === from && resolved.to === to ? resolved.host : null;
                resolved = null;
                const sent = { http: true, ok: true, from: from.id, to: to.id, host };
                const reachable = from !== to && !sim.hasNetworkLoop() && sim.findPath(from, to).length > 0
                    && sim.checkNetworkReachability(from, to).isReachable;
                waiting = reachable ? { session: this.session, from, to, sent } : null;
                await http(from, to);
                if (!reachable) this.onSent({ ...sent, ok: false });
            };
            window.httpSimulator.addEventListener('httpResponseSent', ({ session }) => {
                const w = waiting, c = session.connection;
                if (!w || c.localDevice !== w.from || c.remoteDevice !== w.to) return;
                waiting = null;
                if (w.session === this.session) this.onSent(w.sent);
            });
        }

        bindUI() {
            this.tab.addEventListener('click', () => this.setDrawer(!this.drawerOpen));
            this.panel.addEventListener('click', (e) => {
                const b = e.target.closest('[data-nsc]');
                if (!b) return;
                if (b.dataset.nsc === 'start') this.startScenario(b.dataset.id);
                if (b.dataset.nsc === 'free') this.startFree();
                if (b.dataset.nsc === 'reset') this.restart();
            });
            this.panel.addEventListener('change', (e) => {
                if (e.target.id === 'nsc-select') this.startScenario(e.target.value);
            });
            // 「クリア」は、シナリオでは「最初からやり直す」にする
            $('control-panel-container').addEventListener('click', (e) => {
                if (this.scenario && e.target.closest('#clear-btn')) {
                    e.stopPropagation();
                    this.restart();
                }
            }, true);
            // 「読込」で選んだファイルも、ドロップと同じ入り口に通す
            document.addEventListener('change', (e) => {
                if (e.target.id !== 'file-input' || !e.target.files[0]) return;
                e.stopPropagation();
                const file = e.target.files[0];
                this.sim.loadDroppedFile(file);
                e.target.value = '';
            }, true);
        }

        // ファイルを開く。シナリオを保存したものならそのシナリオの続きから、それ以外はフリー状態で開く
        async openFile(file, openAsIs) {
            let data = null;
            try { data = JSON.parse(await file.text()); } catch (e) { /* 読めないときの表示は本体にまかせる */ }
            const ok = data && data.version && Array.isArray(data.devices) && Array.isArray(data.connections);
            const sc = ok && data.scenario && window.NET_SCENARIOS.find(s => s.id === data.scenario.id);
            if (sc) {
                this.begin(sc);
                this.restore(data, '保存したところから始めます');
                this.record();
                return;
            }
            if (ok && this.scenario) {
                this.begin(null);
                this.seen = '';     // 開いたファイルを、フリー状態の作品として記録する
            }
            openAsIs(file);
            this.renderAll();
        }

        // ---------- モードの開始 ----------
        // 今の作業を記録してから切り替える
        begin(sc) {
            if (!this.loading) this.watch();
            this.session++;
            this.scenario = sc;
            this.state = sc ? { steps: sc.steps.map(() => false), completed: false, completedAt: null } : null;
            this.retry = null;
            this.seen = null;
            if (this.sim.isPingMode) this.sim.exitPingMode();
            this.rememberPick(sc);
        }

        // 今のシナリオを、このタブの間だけ覚える。問題演習から開いたシナリオを離れたら、URLの指定も消す
        rememberPick(sc) {
            try {
                if (sc) sessionStorage.setItem(PICK_KEY, sc.id);
                else sessionStorage.removeItem(PICK_KEY);
            } catch (e) { /* 使えないときは覚えない */ }
            if (sc && sc.id === this.quizScenario) return;
            this.quizScenario = null;
            const u = new URL(location.href);
            u.searchParams.delete('scenario');
            u.searchParams.delete('from');
            if (u.href !== location.href) history.replaceState(null, '', u.href);
        }

        lastPicked() {
            try { return sessionStorage.getItem(PICK_KEY); } catch (e) { return null; }
        }

        startFree() {
            this.begin(null);
            const free = this.store() && this.store().readFree();
            if (free) this.show(free);
            else if (this.sim.devices.size) this.sim.clearAll();
            this.settle();
            this.renderAll();
        }

        startScenario(id) {
            const sc = window.NET_SCENARIOS.find(s => s.id === id);
            if (!sc) return;
            this.begin(sc);
            this.drawerOpen = true;
            const rec = this.store() && this.store().read()[sc.id];
            const data = rec && rec.state;
            if (data && Array.isArray(data.devices) && data.scenario && data.scenario.id === sc.id) {
                this.restore(data, '前回の続きから始めます');
                return;
            }
            this.loadInitial(sc, false);
        }

        restart() {
            if (!confirm('シナリオを最初からやり直しますか？')) return;
            const sc = this.scenario;
            this.begin(sc);
            this.loadInitial(sc, true);
        }

        // 最初の構成を読み込む。save: 最初の状態を記録する（やり直したとき、次に前の作業へ戻らないように）
        async loadInitial(sc, save) {
            const s = this.session;
            this.loading = true;
            this.renderAll();
            let data = { devices: [], connections: [], tcpDetailsVisible: false };
            try {
                if (sc.json) {
                    const r = await fetch(sc.json);
                    if (!r.ok) throw new Error(`HTTP ${r.status}`);
                    data = await r.json();
                }
            } catch (err) {
                if (s !== this.session) return;
                this.loading = false;
                alert('シナリオのデータを読み込めませんでした: ' + err.message);
                this.startFree();
                return;
            }
            if (s !== this.session) return;     // 読み込み中に別のシナリオへ切り替えた
            this.loading = false;
            this.show(data);
            this.sim.updateStatus('「📖 シナリオ」の手順どおりに進めましょう');
            this.settle();
            if (save) this.record();
            this.renderAll();
        }

        // 保存データから、構成と進み具合を戻す
        restore(data, message) {
            const steps = Array.isArray(data.scenario.steps) ? data.scenario.steps : [];
            this.loading = false;
            this.state.steps = this.scenario.steps.map((_, i) => !!(steps[i] && steps[i].done));
            this.state.completed = data.scenario.completed === true;
            this.state.completedAt = data.scenario.completedAt || null;
            this.drawerOpen = true;
            this.show(data);
            this.sim.updateStatus(message);
            this.settle();
            this.renderAll();
        }

        // 構成を出して、見えている範囲に収める
        show(data) {
            this.sim.applySaveData(data);
            this.fit();
        }

        fit() {
            const sim = this.sim, ds = Array.from(sim.devices.values());
            sim.scale = 1; sim.panX = 0; sim.panY = 0;
            if (ds.length) {
                const left = this.drawerOpen && isWide() ? DRAWER_WIDTH : 0;
                const W = sim.canvas.clientWidth - left, H = sim.canvas.clientHeight - this.covered(), pad = 45;
                const x1 = Math.min(...ds.map(d => d.x)), x2 = Math.max(...ds.map(d => d.x + d.width));
                const y1 = Math.min(...ds.map(d => d.y)), y2 = Math.max(...ds.map(d => d.y + d.height));
                sim.scale = Math.min(1, Math.max(0.4, Math.min((W - pad * 2) / (x2 - x1), (H - pad * 2) / (y2 - y1))));
                sim.panX = left + W / 2 - (x1 + x2) / 2 * sim.scale;
                sim.panY = H / 2 - (y1 + y2) / 2 * sim.scale;
            }
            sim.render();
        }

        // ---------- 変化を見つけて判定する ----------
        // 見比べるための文字列。保存日時と、端子の位置（描画のたびに動く）は見ない
        snapshot(net) {
            return JSON.stringify(net, (k, v) => (k === 'timestamp' || k === 'scenario' || k === 'ports' ? undefined : v));
        }

        net() { return this.sim.buildSaveData(); }

        // 読み込んだ直後の構成を「変わっていない」とみなす。
        // TCP詳細のチェックは本体が少し遅れて戻すので、そのあとに見る
        settle() {
            const s = this.session;
            this.seen = null;
            this.settling = true;
            setTimeout(() => {
                if (s !== this.session) return;
                this.settling = false;
                this.seen = this.snapshot(this.net());
            }, 250);
        }

        watch() {
            // seen が null の間は、まだ構成を読み込んでいない（ここで記録すると、前の作品を空で上書きしてしまう）
            if (this.paused || this.loading || this.settling || this.seen === null || this.sim.isDragging) return;
            const net = this.net();
            const now = this.snapshot(net);
            if (now === this.seen) return;
            this.seen = now;
            if (this.scenario) {
                this.judge(net, null);
            } else if (this.store()) {
                this.store().writeFree(net);
            }
        }

        // Ping・HTTP通信が終わった。p は { ok, from, to, http?, host? }（from・to は機器のID）
        onSent(p) {
            if (!this.scenario || this.loading || this.paused) return;
            this.watch();       // 直前の変更を先に判定しておく
            const net = this.net();
            const from = net.devices.find(d => d.id === p.from), to = net.devices.find(d => d.id === p.to);
            if (from && to) this.judge(net, { ...p, from, to });
        }

        judge(net, sent) {
            const sc = this.scenario, st = this.state;
            const r = window.NetScenarioJudge.advance(sc, st, net, sent);
            this.retry = r.retry;
            if (r.cleared.length) this.say(`✓ 手順${r.cleared[r.cleared.length - 1] + 1} クリア！`);
            if (!st.completed && st.steps.every(Boolean)) {
                st.completed = true;
                st.completedAt = new Date().toISOString();
                this.say(`🎉 ${sc.doneText}`);
                this.setDrawer(true);
            }
            this.record();
            this.renderAll();
        }

        // ---------- 端末の記録 ----------
        store() { return window.NetworkProgress || null; }

        record() {
            const p = this.store();
            if (!p || this.paused || !this.scenario) return;
            const data = this.net();
            if (this.state.completed) p.finish(this.scenario.id, data);
            else p.touch(this.scenario.id, data);
        }

        scenarioData() {
            const sc = this.scenario, st = this.state;
            return {
                id: sc.id, title: sc.title, completed: st.completed, completedAt: st.completedAt,
                steps: sc.steps.map((s, i) => ({ text: s.text, done: st.steps[i] }))
            };
        }

        // ---------- 描画 ----------
        // スマホでは下の操作ボタンが何段かになり、キャンバスに重なる。その高さ
        covered() {
            const panel = document.querySelector('.control-panel');
            return panel ? Math.max(0, this.sim.canvas.getBoundingClientRect().bottom - panel.getBoundingClientRect().top) : 0;
        }

        say(text) {
            this.toast.textContent = text;
            this.toast.classList.add('nsc-show');
            clearTimeout(this.toastTimer);
            this.toastTimer = setTimeout(() => this.toast.classList.remove('nsc-show'), 2600);
        }

        setDrawer(open) {
            if (open === this.drawerOpen) return;
            this.drawerOpen = open;
            // 広い画面では、引き出しの分だけ機器をずらして隠れないようにする
            if (isWide() && this.sim.devices.size) {
                this.sim.panX += open ? DRAWER_WIDTH : -DRAWER_WIDTH;
                this.sim.render();
            }
            this.renderAll();
        }

        renderAll() {
            const sc = this.scenario, st = this.state;
            this.drawer.classList.toggle('nsc-closed', !this.drawerOpen);
            this.drawer.parentElement.classList.toggle('nsc-open', this.drawerOpen);
            this.drawer.style.bottom = `${this.covered()}px`;
            this.tab.setAttribute('aria-expanded', String(this.drawerOpen));
            const now = sc ? st.steps.findIndex(d => !d) : -1;
            const done = sc ? st.steps.filter(Boolean).length : 0;

            if (this.drawerOpen) this.tab.textContent = '◀ 閉じる';
            else if (!sc) this.tab.textContent = '📖 シナリオ';
            else this.tab.innerHTML = `<span>📖 ${done}/${sc.steps.length}</span><span class="nsc-tab-step">${now < 0 ? '完了！' : esc(sc.steps[now].text)}</span>`;
            if (!this.drawerOpen) return;

            this.panel.innerHTML = sc ? this.scenarioHtml(now, done) : this.listHtml();

            // 今の手順（終わったら、次の案内）が見えるところまでスクロールする
            const focus = this.panel.querySelector('.nsc-ok') || this.panel.querySelector('.nsc-advice') || this.panel.querySelector('.nsc-now');
            if (focus) {
                const box = this.panel.getBoundingClientRect(), r = focus.getBoundingClientRect();
                this.panel.scrollTop = Math.max(0, r.bottom - box.top + 14 - box.height);
            }
        }

        listHtml() {
            const rec = this.store() ? this.store().read() : {};
            const items = window.NET_SCENARIOS.map(s => {
                const r = rec[s.id];
                const mark = !r ? '' : r.status === 'done' ? '✅ 完了' : '途中まで';
                return `<button type="button" class="nsc-card" data-nsc="start" data-id="${esc(s.id)}"><b>${esc(s.title)}</b>${mark ? `<em>${mark}</em>` : ''}<span>${esc(s.desc)}</span></button>`;
            }).join('');
            return `<h2>📖 シナリオ</h2>
                <p class="nsc-desc">手順どおりに操作しながら学べます。今作っているものは残るので、あとで続きができます。</p>${items}`;
        }

        scenarioHtml(now, done) {
            const sc = this.scenario, st = this.state;
            const options = window.NET_SCENARIOS
                .map(s => `<option value="${esc(s.id)}" ${s === sc ? 'selected' : ''}>${esc(s.title)}</option>`).join('');
            const steps = sc.steps.map((s, i) => {
                const cls = st.steps[i] ? 'nsc-done' : (i === now ? 'nsc-now' : '');
                return `<li class="${cls}"><span>${esc(s.text)}</span>${i === now ? `<span class="nsc-hint">${esc(s.hint)}</span>` : ''}</li>`;
            }).join('');
            const back = this.quizScenario === sc.id && this.store() ? `<br>${this.store().backHtml(sc.id)}` : '';
            const link = `<a href="${esc(sc.quiz.href)}" target="_blank" rel="noopener">${esc(sc.quiz.label)}</a>`;
            return `<h2>📖 シナリオ <span class="nsc-count">${done}/${sc.steps.length}</span></h2>
                <select id="nsc-select" aria-label="シナリオを選ぶ">${options}</select>
                <p class="nsc-desc">${esc(sc.desc)}</p>
                ${this.loading ? '<p class="nsc-desc">データを読み込んでいます…</p>' : `<ol class="nsc-steps">${steps}</ol>`}
                ${this.retry ? `<div class="nsc-result nsc-advice">💡 ${esc(this.retry)}</div>` : ''}
                ${st.completed ? `<div class="nsc-result nsc-ok">${esc(sc.doneText)}${esc(sc.quiz.text).replace('{link}', link)}${back}</div>` : ''}
                <div class="nsc-actions">
                    <button type="button" data-nsc="reset">🔄 最初から</button>
                    <button type="button" data-nsc="free">🛠️ 自由に使う</button>
                </div>`;
        }
    }

    function start() {
        if (window.netScenarioMode || !window.simulator || !window.NET_SCENARIOS) return;
        window.netScenarioMode = new ScenarioMode(window.simulator);
    }
    // 本体は、部品（パレットなど）を読み込んだあとに動き出す。それを待つ
    const timer = setInterval(() => {
        if (!window.componentsLoaded || !window.simulator || !window.NetworkProgress) return;
        clearInterval(timer);
        start();
    }, 50);
})();
