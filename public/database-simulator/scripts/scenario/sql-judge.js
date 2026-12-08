// データベース正規化シミュレータ：SQLのシナリオ（④⑤）の判定
// シミュレータ（scenario-mode.js）と、問題演習の提出ページ（修了証）の両方で使う。
// ・advance(): 1回のEnterで実行したコマンドの結果から、今の手順を判定して進める
// ・replay():  保存JSONに残した「打ったコマンドの記録」を、まっさらなSQLエンジンで打ち直して判定する
//   （提出ページは、保存JSONの「完了した」という印を信じず、これで確かめる）
// sql-engine.js（class SQLEngine）を先に読み込んでおくこと。
(function () {
    // 結果の表を {列名: 値} の行に直す
    const rowsOf = (table) => {
        if (!table) return [];
        return table.rows.map(r => {
            const o = {};
            table.columns.forEach((c, i) => { o[c] = String(r[i] ?? ''); });
            return o;
        });
    };

    // ref と同じ結果が出たか（exec は、記録を取らない素のコマンド実行）
    //   exact: 列も行も同じ（並び順は問わない）
    //   rows:  ref の列を含み、その列で見た行が同じ（並び順は問わない）
    //   ordered: rows と同じで、並び順も同じ
    const matchRef = (exec, step, result) => {
        if (!result || !result.success || !result.table) return false;
        let ref;
        try { ref = exec(step.ref); } catch (e) { return false; }
        if (!ref || !ref.success || !ref.table) return false;
        const want = ref.table.columns;
        const got = result.table.columns;
        if (!want.every(c => got.includes(c))) return false;
        if (step.cmp === 'exact' && got.length !== want.length) return false;
        const key = (o) => want.map(c => o[c]).join('\u0001');
        const a = rowsOf(result.table).map(key);
        const b = rowsOf(ref.table).map(key);
        if (a.length !== b.length) return false;
        if (step.cmp === 'ordered') return a.every((k, i) => k === b[i]);
        return a.slice().sort().join('\n') === b.slice().sort().join('\n');
    };

    const verbOf = (sql) => {
        const m = String(sql).trim().toUpperCase().match(/^(SHOW|DESCRIBE|DESC|SELECT|INSERT|UPDATE|DELETE|CREATE|DROP)/);
        return m ? (m[1] === 'DESCRIBE' ? 'DESC' : m[1]) : '';
    };

    // st = { steps: [bool], sql: [string|null] } を進める。画面に出すメッセージの配列を返す
    // entries = [{ sql, result, line }]（line は Enter 1回分の入力）
    const advance = (sc, st, entries, exec, tables) => {
        const msgs = [];
        for (const entry of entries) {
            if (!entry.result || !entry.result.success) continue;
            let i = st.steps.findIndex(d => !d);
            if (i < 0) break;
            let passed = false;
            // 1つのコマンドで、続けて次の手順（テーブルの状態で決まる手順）も満たすことがある
            while (i >= 0) {
                const step = sc.steps[i];
                let ok = false;
                try {
                    if (step.ref) ok = !passed && matchRef(exec, step, entry.result);
                    else if (step.state) ok = !!step.state(tables());
                } catch (e) { console.error(e); }
                if (!ok) break;
                passed = true;
                st.steps[i] = true;
                st.sql[i] = entry.line || entry.sql;
                msgs.push({ cls: 'ok', text: `✅ 手順${i + 1}「${step.text}」クリア！` });
                i = st.steps.findIndex(d => !d);
            }
            if (!passed && i >= 0) {
                const step = sc.steps[i];
                if (step.verb && step.verb === verbOf(entry.sql)) {
                    let tip = null;
                    try { tip = step.advise ? step.advise(entry, tables()) : null; } catch (e) { console.error(e); }
                    msgs.push({ cls: 'tip', text: '💡 ' + (tip || `手順${i + 1}「${step.text}」とは結果がちがうようです。`) });
                }
            }
        }
        return msgs;
    };

    // 打ったコマンドの記録を、まっさらなエンジンで打ち直して判定する
    // initialTables はシミュレータのテーブル（保存JSONの tables と同じ形）。lines は Enter 1回分ずつの入力
    const replay = (sc, initialTables, lines) => {
        /* global SQLEngine */
        const engine = new SQLEngine();
        engine.importTables(JSON.parse(JSON.stringify(initialTables || [])));
        const exec = engine.executeSingleCommand.bind(engine);
        let entries = null;
        engine.executeSingleCommand = (sql) => {
            const result = exec(sql);
            if (entries) entries.push({ sql: String(sql).trim(), result });
            return result;
        };
        const st = { steps: sc.steps.map(() => false), sql: sc.steps.map(() => null) };
        for (const line of lines) {
            entries = [];
            engine.execute(String(line));
            const got = entries;
            entries = null;
            got.forEach(e => { e.line = line; });
            advance(sc, st, got, exec, () => engine.tables);
        }
        return { steps: st.steps, sql: st.sql, completed: st.steps.every(Boolean) };
    };

    window.DBSqlJudge = { rowsOf, matchRef, verbOf, advance, replay };
})();
