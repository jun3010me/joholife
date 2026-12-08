// データベース正規化シミュレータ：SQLコマンドのシナリオ（④⑤）
// 正規化のシナリオ（scenarios.js）と違い、SQLターミナルで実行したコマンドで判定する。
// ・手順は上から順番に進む（今の手順だけを判定し、一度クリアした手順は戻らない）
// ・手順の判定は3種類（どれか1つを書く）
//     ref:   この SELECT などと同じ結果が出たらクリア（cmp で比べ方を選ぶ）
//     state: コマンドを実行したあとのテーブル（sqlEngine.tables）を見てクリアか決める
//   verb:   その手順で使うコマンド。同じコマンドで結果がちがうときに、ヒントを出す
// ・問題演習（SQLコマンド課題①②）の答えそのものにならないように、題材や条件は変えてある
(function () {
    if (!window.DB_SCENARIOS) return;

    const rowsOf = (tables, name) => (tables[name] ? tables[name].rows : null);
    const findRow = (rows, id) => rows && rows.find(r => String(r['部員ID']) === id);
    const same = (r, obj) => !!r && Object.entries(obj).every(([k, v]) => String(r[k] ?? '') === v);

    const BUIN = [
        { 部員ID: 'S001', 名前: '情報花子', 学年: '2', 部活: '情報処理部' },
        { 部員ID: 'S002', 名前: '工科一郎', 学年: '1', 部活: 'ロボット部' },
        { 部員ID: 'S003', 名前: '小牧さくら', 学年: '2', 部活: '情報処理部' }
    ];

    // ---------- ④ SELECT で調べる ----------
    const sqlSearch = {
        id: 'sql-search',
        kind: 'sql',
        title: '④ SQLで図書館のデータを調べる（SELECT）',
        desc: '図書館の「貸出」「会員」「書籍」の3つのテーブルが入っています。「💻 SQLコマンド」を開いて、SQLで質問しながらデータを取り出してみましょう。',
        json: '/database-simulator/exercises/sql-select.json',
        quiz: { href: '/quiz/sql-scenario-search', label: 'SQLシナリオ課題④' },
        next: { href: '/quiz/sql-select', label: 'SQLコマンド課題①' },
        steps: [
            {
                text: 'どんなテーブルがあるか一覧を見る',
                hint: 'SHOW TABLES と打って Enter。データベースに入っているテーブルの名前が並びます。',
                verb: 'SHOW',
                ref: 'SHOW TABLES', cmp: 'exact'
            },
            {
                text: '会員テーブルにどんな列があるか見る',
                hint: 'DESC 会員テーブル と打ちます（DESCRIBE でもOK）。列の名前・データ型と、主キー（PRI）がわかります。',
                verb: 'DESC',
                ref: 'DESC 会員テーブル', cmp: 'exact'
            },
            {
                text: '会員テーブルのデータを全部取り出す',
                hint: 'SELECT * FROM 会員テーブル と打ちます。* は「すべての列」という意味です。',
                verb: 'SELECT',
                ref: 'SELECT * FROM 会員テーブル', cmp: 'exact'
            },
            {
                text: '会員の「名前」と「電話番号」の列だけを取り出す（射影）',
                hint: '* のかわりに、ほしい列の名前をカンマで区切って書きます。SELECT 会員名, 会員電話番号 FROM 会員テーブル',
                verb: 'SELECT',
                ref: 'SELECT 会員名, 会員電話番号 FROM 会員テーブル', cmp: 'exact',
                advise: () => '列は「会員名」と「会員電話番号」の2つだけにしましょう。* だと全部の列が出てしまいます。'
            },
            {
                text: 'いま貸し出し中の記録だけを取り出す（選択）',
                hint: '行をしぼるときは WHERE を使います。文字はシングルクォートで囲みます。SELECT * FROM 貸出テーブル WHERE 貸出状態 = \'貸出中\'',
                verb: 'SELECT',
                ref: 'SELECT 貸出ID FROM 貸出テーブル WHERE 貸出状態 = \'貸出中\'', cmp: 'rows',
                advise: (e) => /WHERE/i.test(e.sql) ? null : 'WHERE がありません。WHERE 貸出状態 = \'貸出中\' のように、条件を書きましょう。'
            },
            {
                text: '夏目漱石の本だけを取り出す（「夏目」で始まる著者名）',
                hint: '「〜で始まる」は LIKE と % を使います。% は「何文字でもいい」という意味です。SELECT * FROM 書籍テーブル WHERE 著者名 LIKE \'夏目%\'',
                verb: 'SELECT',
                ref: 'SELECT 書籍ID FROM 書籍テーブル WHERE 著者名 LIKE \'夏目%\'', cmp: 'rows',
                advise: (e) => /LIKE/i.test(e.sql) ? '「夏目」のあとに % をつけましたか？ \'夏目%\' で「夏目で始まる」になります。' : '「〜で始まる」は LIKE を使います。WHERE 著者名 LIKE \'夏目%\''
            },
            {
                text: '返却予定日が遅い順に並べて、上から5件だけ取り出す',
                hint: '並べかえは ORDER BY 列名、遅い（大きい）順は DESC、件数をしぼるのは LIMIT です。SELECT * FROM 貸出テーブル ORDER BY 返却予定日 DESC LIMIT 5',
                verb: 'SELECT',
                // 並べかえに使う列を SELECT に入れておく（入れないと ORDER BY が効かないエンジンのため）
                ref: 'SELECT 貸出ID, 返却予定日 FROM 貸出テーブル ORDER BY 返却予定日 DESC LIMIT 5', cmp: 'ordered',
                advise: (e) => !/ORDER\s+BY/i.test(e.sql) ? 'ORDER BY 返却予定日 で並べかえましょう。'
                    : !/DESC\s*(LIMIT|;|$)/i.test(e.sql) ? 'ORDER BY だけだと早い順（ASC）です。遅い順は 返却予定日 のあとに DESC をつけます。'
                    : !/LIMIT/i.test(e.sql) ? '5件だけにするには、最後に LIMIT 5 をつけます。' : null
            }
        ],
        doneText: '🎉 シナリオ完了！SHOW TABLES・DESC で中身を確かめ、SELECT の列（射影）と WHERE の条件（選択）でほしいデータだけを取り出せました。',
        doneNote: '課題では、別のテーブル・別の条件で考えます。'
    };

    // ---------- ⑤ テーブルを作って書きかえる ----------
    const sqlEdit = {
        id: 'sql-edit',
        kind: 'sql',
        title: '⑤ SQLで部員名簿を作って書きかえる（CREATE・INSERT・UPDATE・DELETE）',
        desc: '何もないところから、部活の部員名簿テーブルをSQLだけで作ります。作る → 入れる → 見る → 直す → 消す、の順に進めましょう。',
        json: null,
        quiz: { href: '/quiz/sql-scenario-edit', label: 'SQLシナリオ課題⑤' },
        next: { href: '/quiz/sql-exercise-2', label: 'SQLコマンド課題②' },
        steps: [
            {
                text: '「部員テーブル」を作る（部員ID・名前・学年・部活）',
                hint: 'CREATE TABLE 部員テーブル (部員ID VARCHAR(10) PRIMARY KEY, 名前 VARCHAR(50), 学年 INT(1), 部活 VARCHAR(20))　VARCHAR は文字、INT は整数、( ) の数字は長さです。部員IDを主キーにします。',
                verb: 'CREATE',
                state: (t) => {
                    const tb = t['部員テーブル'];
                    if (!tb) return false;
                    const names = tb.columns.map(c => c.name);
                    const pk = tb.columns.filter(c => c.isPrimaryKey).map(c => c.name);
                    return ['部員ID', '名前', '学年', '部活'].every(n => names.includes(n)) && pk.length === 1 && pk[0] === '部員ID';
                },
                advise: (e, t) => {
                    const tb = t['部員テーブル'];
                    if (!tb) return 'テーブル名は「部員テーブル」にしましょう。';
                    if (!tb.columns.some(c => c.isPrimaryKey)) return '主キーがありません。部員ID VARCHAR(10) のあとに PRIMARY KEY をつけます。まちがえたテーブルは DROP TABLE 部員テーブル で消して、作り直せます。';
                    return '列は 部員ID・名前・学年・部活 の4つです。まちがえたテーブルは DROP TABLE 部員テーブル で消して、作り直せます。';
                }
            },
            {
                text: '作ったテーブルの列を確かめる',
                hint: 'DESC 部員テーブル と打ちます。部員IDのキーに PRI と出ていれば主キーになっています。',
                verb: 'DESC',
                ref: 'DESC 部員テーブル', cmp: 'exact'
            },
            {
                text: '1人目の部員を入れる（S001・情報花子・2年・情報処理部）',
                hint: 'INSERT INTO 部員テーブル (部員ID, 名前, 学年, 部活) VALUES (\'S001\', \'情報花子\', 2, \'情報処理部\')　文字は \' \' で囲み、数（学年）はそのまま書きます。',
                verb: 'INSERT',
                state: (t) => same(findRow(rowsOf(t, '部員テーブル'), 'S001'), BUIN[0]),
                advise: () => '入れた値が S001・情報花子・2・情報処理部 になっているか、SELECT * FROM 部員テーブル で確かめましょう。まちがえた行は DELETE FROM 部員テーブル WHERE 部員ID = \'S001\' で消せます。'
            },
            {
                text: 'あと2人入れる（S002・工科一郎・1年・ロボット部／S003・小牧さくら・2年・情報処理部）',
                hint: '1人ずつ INSERT してもいいし、; で区切って2つ続けて打ってもかまいません。',
                verb: 'INSERT',
                state: (t) => {
                    const rows = rowsOf(t, '部員テーブル');
                    return BUIN.every(b => same(findRow(rows, b['部員ID']), b));
                },
                advise: (e, t) => {
                    const rows = rowsOf(t, '部員テーブル') || [];
                    const ng = BUIN.find(b => findRow(rows, b['部員ID']) && !same(findRow(rows, b['部員ID']), b));
                    return ng ? `${ng['部員ID']} の中身がちがうようです。DELETE FROM 部員テーブル WHERE 部員ID = '${ng['部員ID']}' で消して、入れ直しましょう。` : null;
                }
            },
            {
                text: '部員テーブルを全部表示して、3人入っているか確かめる',
                hint: 'SELECT * FROM 部員テーブル',
                verb: 'SELECT',
                ref: 'SELECT * FROM 部員テーブル', cmp: 'exact'
            },
            {
                text: '小牧さくらさん（S003）が写真部に移ったので、部活を直す',
                hint: 'UPDATE 部員テーブル SET 部活 = \'写真部\' WHERE 部員ID = \'S003\'　WHERE で「どの行を直すか」を指定します。',
                verb: 'UPDATE',
                state: (t) => {
                    const rows = rowsOf(t, '部員テーブル');
                    return same(findRow(rows, 'S003'), { ...BUIN[2], 部活: '写真部' }) &&
                        same(findRow(rows, 'S001'), BUIN[0]) && same(findRow(rows, 'S002'), BUIN[1]);
                },
                advise: (e) => /WHERE/i.test(e.sql)
                    ? '直したい行は 部員ID = \'S003\' です。SELECT * FROM 部員テーブル で今の中身を確かめましょう。'
                    : '⚠️ WHERE がないので、全員の部活が書きかわりました！ 実際のデータベースでは大事故です。UPDATE 部員テーブル SET 部活 = \'情報処理部\' WHERE 部員ID = \'S001\' のように、1人ずつ元にもどしてから、やり直しましょう。'
            },
            {
                text: '工科一郎さん（S002）が退部したので、その行を消す',
                hint: 'DELETE FROM 部員テーブル WHERE 部員ID = \'S002\'　DELETE も、WHERE を忘れると全部の行が消えます。',
                verb: 'DELETE',
                state: (t) => {
                    const rows = rowsOf(t, '部員テーブル');
                    return !!rows && !findRow(rows, 'S002') && !!findRow(rows, 'S001') && !!findRow(rows, 'S003');
                },
                advise: (e) => /WHERE/i.test(e.sql)
                    ? '消すのは 部員ID = \'S002\' の行だけです。'
                    : '⚠️ WHERE がないので、全員消えてしまいました。INSERT で S001 と S003（写真部）を入れ直してから、やり直しましょう。'
            },
            {
                text: '最後に、部員テーブルそのものを消す',
                hint: 'DROP TABLE 部員テーブル　DELETE は「行」を消し、DROP TABLE は「テーブルまるごと」消します。消したテーブルは元にもどせません。',
                verb: 'DROP',
                state: (t) => !t['部員テーブル']
            }
        ],
        doneText: '🎉 シナリオ完了！CREATE TABLE で作り、INSERT で入れ、SELECT で見て、UPDATE で直し、DELETE・DROP TABLE で消す――データベースの基本操作をひととおり体験しました。',
        doneNote: '課題では、会員テーブルを作ります。'
    };

    window.DB_SCENARIOS.push(sqlSearch, sqlEdit);
})();
