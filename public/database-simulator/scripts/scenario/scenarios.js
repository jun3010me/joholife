// データベース正規化シミュレータ：シナリオのデータ
// シナリオを追加するときは、このファイルの DB_SCENARIOS に足すだけでよい。
// 各ステップの check(sim) は「今の画面の状態がその手順を満たしているか」を返す（順番には依存しない）。
(function () {
    // ---------- 判定用のヘルパー ----------
    const tablesOf = (sim) => Array.from(sim.tables.values());
    const colNames = (t) => t.columns.map(c => c.name);
    const pkNames = (t) => t.columns.filter(c => c.isPrimaryKey).map(c => c.name);
    const hasCols = (t, names) => names.every(n => colNames(t).includes(n));
    const lacksCols = (t, names) => names.every(n => !colNames(t).includes(n));
    const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

    // 指定した列を持つテーブル（取引テーブルを見つけるのに使う）
    const findWith = (sim, names) => tablesOf(sim).find(t => hasCols(t, names)) || null;

    // 「key を主キーにして、cols の列を持つ」テーブル（マスタテーブル）
    // key だけが主キーのテーブルを優先する。見つからなければ、key を含む主キーのテーブルを返す
    // （次の切り出しのために、別の列に一時的に🔑を付けている途中でも、済んだ手順の✓が外れないようにする）
    const findMaster = (sim, key, cols) =>
        tablesOf(sim).find(t => sameSet(pkNames(t), [key]) && hasCols(t, cols)) ||
        tablesOf(sim).find(t => pkNames(t).includes(key) && hasCols(t, cols)) || null;

    // key だけが主キーのマスタテーブル（重複削除の判定はこちらで行う）
    const findExactMaster = (sim, key, cols) =>
        tablesOf(sim).find(t => sameSet(pkNames(t), [key]) && hasCols(t, cols)) || null;

    // 中身まで全く同じ行が残っていないか
    const noDuplicateRows = (t) => {
        if (!t) return false;
        const names = colNames(t);
        const seen = new Set();
        for (const r of t.sampleData || []) {
            const k = names.map(n => String(r[n] ?? '')).join('\u0001');
            if (seen.has(k)) return false;
            seen.add(k);
        }
        return true;
    };

    // ---------- シナリオ ----------
    const library = {
        id: 'library',
        title: '① 図書館の貸出を正規化する',
        desc: '貸出の記録に、会員と書籍の情報が何度もくり返し書かれています。会員・書籍を別のテーブルに分けて、くり返しをなくしましょう。',
        csv: '/database-normalization/normalization-1.csv',
        tableName: '貸出',
        quiz: { href: '/quiz/database-normalization', label: 'データベース正規化課題①' },
        steps: [
            {
                text: '貸出IDを主キーにする',
                hint: '「貸出」テーブルの「貸出ID」を右クリック（タブレットは長押し）して🔑を付けます。貸出IDがわかれば、どの貸出の記録か1行に決まります。',
                check: (sim) => {
                    const t = findWith(sim, ['貸出ID', '貸出日']);
                    return !!t && pkNames(t).includes('貸出ID');
                }
            },
            {
                text: '会員の情報を「会員」テーブルに分ける',
                hint: '①「➕ 新しいテーブル」で「会員」を作る ②「会員ID」に🔑を付ける ③ 会員ID・会員名・会員電話番号・会員住所を選んで（Ctrl＋クリック／タップで複数選択）「会員」テーブルへドラッグ。🔑の列は貸出テーブルにも🔗として残ります。',
                check: (sim) => {
                    const tx = findWith(sim, ['貸出ID', '貸出日']);
                    return !!findMaster(sim, '会員ID', ['会員名', '会員電話番号', '会員住所']) &&
                        !!tx && hasCols(tx, ['会員ID']) && lacksCols(tx, ['会員名', '会員電話番号', '会員住所']);
                }
            },
            {
                text: '書籍の情報を「書籍」テーブルに分ける',
                hint: '会員と同じやり方です。「書籍ID」に🔑を付けてから、書籍ID・書籍名・著者名・出版社・ISBN・分類を「書籍」テーブルへ移します。',
                check: (sim) => {
                    const tx = findWith(sim, ['貸出ID', '貸出日']);
                    return !!findMaster(sim, '書籍ID', ['書籍名', '著者名', '出版社', 'ISBN', '分類']) &&
                        !!tx && hasCols(tx, ['書籍ID']) && lacksCols(tx, ['書籍名', '著者名', '出版社', 'ISBN', '分類']);
                }
            },
            {
                text: '重複レコードを削除する',
                hint: '会員・書籍のテーブルには、同じ行がいくつも入っています。ツールバーの「🧹 重複レコード削除」を押しましょう。',
                check: (sim) =>
                    noDuplicateRows(findExactMaster(sim, '会員ID', ['会員名'])) &&
                    noDuplicateRows(findExactMaster(sim, '書籍ID', ['書籍名']))
            }
        ],
        advice: () => null,
        doneText: '🎉 シナリオ完了！会員・書籍の情報は、それぞれ1か所に1回だけ書かれるようになりました。会員の電話番号が変わっても、直すのは1行だけです。'
    };

    const festival = {
        id: 'festival',
        title: '② 文化祭の模擬店の売上を正規化する',
        desc: '売上の記録に、商品・クラス・担任の情報がくり返し書かれています。「売上 → 商品 → クラス → 担任」と、つながりを1本ずつたどって分けていきましょう。',
        csv: '/database-normalization/normalization-2.csv',
        tableName: '売上',
        quiz: { href: '/quiz/database-normalization-2', label: 'データベース正規化課題②' },
        steps: [
            {
                text: '売上IDを主キーにする',
                hint: '「売上」テーブルの「売上ID」を右クリック（タブレットは長押し）して🔑を付けます。',
                check: (sim) => {
                    const t = findWith(sim, ['売上ID', '売上日時']);
                    return !!t && pkNames(t).includes('売上ID');
                }
            },
            {
                text: '商品の情報を「商品」テーブルに分ける（クラス・担任の列もいっしょに）',
                hint: '「商品」テーブルを作り、「商品ID」に🔑を付けてから、商品ID・商品名・価格と、クラスID〜担当教科までの列をまとめて「商品」へ移します。商品がわかれば、どのクラスの店かもわかるからです。売上テーブルには、売上ID・売上日時・商品ID・数量だけが残ります。',
                check: (sim) => {
                    const tx = findWith(sim, ['売上ID', '売上日時']);
                    return !!findMaster(sim, '商品ID', ['商品名', '価格']) && !!tx && hasCols(tx, ['商品ID', '数量']) &&
                        lacksCols(tx, ['商品名', '価格', 'クラスID', 'クラス名', '出店名', '担任ID', '担任名', '担当教科']);
                }
            },
            {
                text: '「商品」からクラスの情報を「クラス」テーブルに分ける',
                hint: '「クラス」テーブルを作り、「商品」テーブルの「クラスID」に🔑を付けてから、クラスID・クラス名・出店名・担任ID・担任名・担当教科を「クラス」へ移します。',
                check: (sim) => {
                    const item = findMaster(sim, '商品ID', ['商品名']);
                    return !!findMaster(sim, 'クラスID', ['クラス名', '出店名']) && !!item &&
                        hasCols(item, ['クラスID']) && lacksCols(item, ['クラス名', '出店名', '担任ID', '担任名', '担当教科']);
                }
            },
            {
                text: '「クラス」から担任の情報を「担任」テーブルに分ける',
                hint: '「担任」テーブルを作り、「クラス」テーブルの「担任ID」に🔑を付けてから、担任ID・担任名・担当教科を「担任」へ移します。',
                check: (sim) => {
                    const cls = findMaster(sim, 'クラスID', ['クラス名']);
                    return !!findMaster(sim, '担任ID', ['担任名', '担当教科']) && !!cls &&
                        hasCols(cls, ['担任ID']) && lacksCols(cls, ['担任名', '担当教科']);
                }
            },
            {
                text: '重複レコードを削除する',
                hint: 'ツールバーの「🧹 重複レコード削除」を押して、商品・クラス・担任のテーブルに何度も入っている同じ行を整理します。',
                check: (sim) =>
                    noDuplicateRows(findExactMaster(sim, '商品ID', ['商品名'])) &&
                    noDuplicateRows(findExactMaster(sim, 'クラスID', ['クラス名'])) &&
                    noDuplicateRows(findExactMaster(sim, '担任ID', ['担任名']))
            }
        ],
        // よくある遠回りに気づかせる
        advice: (sim) => {
            const tx = findWith(sim, ['売上ID', '売上日時']);
            const clsMaster = findExactMaster(sim, 'クラスID', ['クラス名']);
            if (tx && clsMaster && clsMaster !== tx && hasCols(tx, ['クラスID'])) {
                return '売上テーブルに「クラスID」が残っています。商品IDから商品テーブルを見れば、どのクラスの店かはわかるので、売上テーブルには要りません。「↶ 戻る」でやり直して、手順2のとおりクラスの列ごと「商品」へ移しましょう。';
            }
            const item = findExactMaster(sim, '商品ID', ['商品名']);
            const tMaster = findExactMaster(sim, '担任ID', ['担任名']);
            if (item && tMaster && tMaster !== item && hasCols(item, ['担任ID'])) {
                return '商品テーブルに「担任ID」が残っています。クラスがわかれば担任もわかるので、商品テーブルには要りません。「↶ 戻る」でやり直して、担任の列はクラスといっしょに「クラス」へ移しましょう。';
            }
            return null;
        },
        doneText: '🎉 シナリオ完了！売上 → 商品 → クラス → 担任と、つながりをたどれる4つのテーブルになりました。担任の先生が変わっても、直すのは「クラス」テーブルの1行だけです。'
    };

    const grades = {
        id: 'grades',
        title: '③ 定期テストの成績を正規化する（複合主キー）',
        desc: '成績の記録は「だれの」「どの科目の」点数かで1行が決まります。2つの列を組み合わせた主キー（複合主キー）を使って正規化しましょう。',
        csv: '/database-normalization/normalization-3.csv',
        tableName: '成績',
        quiz: { href: '/quiz/database-normalization-3', label: 'データベース正規化課題③' },
        steps: [
            {
                text: '生徒IDに🔑を付けてみる',
                hint: '「成績」テーブルの「生徒ID」を右クリック（長押し）して🔑を付けます。画面の下にどんなお知らせが出るか見てみましょう。',
                check: (sim) => {
                    const t = findWith(sim, ['生徒ID', '点数']);
                    return !!t && pkNames(t).includes('生徒ID');
                }
            },
            {
                text: '科目IDにも🔑を付けて、複合主キーにする',
                hint: '生徒IDだけでは、同じ生徒の行が4つあって1行に決まりません。「科目ID」にも🔑を付けると、2つの組み合わせで1行に決まります。',
                check: (sim) => {
                    const t = findWith(sim, ['生徒ID', '科目ID', '点数']);
                    return !!t && sameSet(pkNames(t), ['生徒ID', '科目ID']);
                }
            },
            {
                text: '生徒の情報を「生徒」テーブルに分ける',
                hint: '生徒名・クラスは、生徒IDだけで決まります（主キーの一部だけに従属）。「生徒」テーブルを作り、生徒ID・生徒名・クラスを移しましょう。成績テーブルの生徒IDは🔑🔗のまま残ります。',
                check: (sim) => {
                    const t = findWith(sim, ['生徒ID', '科目ID', '点数']);
                    return !!findMaster(sim, '生徒ID', ['生徒名', 'クラス']) && !!t &&
                        sameSet(pkNames(t), ['生徒ID', '科目ID']) && lacksCols(t, ['生徒名', 'クラス']);
                }
            },
            {
                text: '科目の情報を「科目」テーブルに分ける',
                hint: '科目名・担当教員は、科目IDだけで決まります。「科目」テーブルを作り、科目ID・科目名・担当教員を移しましょう。',
                check: (sim) => {
                    const t = findWith(sim, ['生徒ID', '科目ID', '点数']);
                    return !!findMaster(sim, '科目ID', ['科目名', '担当教員']) && !!t &&
                        sameSet(pkNames(t), ['生徒ID', '科目ID']) && lacksCols(t, ['科目名', '担当教員']);
                }
            },
            {
                text: '重複レコードを削除する',
                hint: 'ツールバーの「🧹 重複レコード削除」を押して、生徒・科目のテーブルに何度も入っている同じ行を整理します。',
                check: (sim) =>
                    noDuplicateRows(findExactMaster(sim, '生徒ID', ['生徒名'])) &&
                    noDuplicateRows(findExactMaster(sim, '科目ID', ['科目名']))
            }
        ],
        advice: (sim) => {
            const t = findWith(sim, ['点数']);
            if (t && hasCols(t, ['生徒ID', '科目ID']) && pkNames(t).length < 2 &&
                (findExactMaster(sim, '生徒ID', ['生徒名']) || findExactMaster(sim, '科目ID', ['科目名']))) {
                return '成績テーブルの主キーが1列だけになっています。生徒IDと科目IDの両方に🔑を付けて、複合主キーにしましょう。';
            }
            return null;
        },
        doneText: '🎉 シナリオ完了！成績テーブルは「生徒ID＋科目ID」の複合主キーで、それぞれが生徒・科目テーブルを指す外部キーにもなっています。'
    };

    window.DB_SCENARIOS = [library, festival, grades];
    window.DB_SCENARIO_HELPERS = { findWith, findMaster, findExactMaster, noDuplicateRows, pkNames, colNames };
})();
