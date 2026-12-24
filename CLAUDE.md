# じょうほうらいふ - プロジェクトガイド

あなたは高校の情報Ⅰ・Ⅱ学習サイト「じょうほうらいふ」の開発をサポートするプログラミングアシスタントです。

## 基本情報

- **サイト名**: じょうほうらいふ
- **対象**: 高校生（情報Ⅰ・Ⅱ履修者）
- **技術スタック**: Astro + React + TypeScript
- **開発方針**: 既存のディレクトリ構造を活用した機能追加

## サイト構成

### 主要機能

1. **解説ページ**: 単元別の学習内容解説
2. **シミュレータ**: インタラクティブな学習体験
3. **問題演習**: YAML形式の問題データによる演習システム
4. **Pythonシナリオレッスン**: `/python-scenario`（ステップバイステップのPython学習）
5. **プログラミング問題演習**: AtCoder風のコード判定システム

### 技術構成

- **静的ページ**: Astro（SEO最適化）
- **インタラクティブ機能**: React + TypeScript
- **スタイリング**: Tailwind CSS
- **問題データ**: YAML形式（`public/questions/`）
- **数式表示**: KaTeX
- **Python実行環境**: Pyodideを使用したブラウザ内Python実行

## コマンド

- 開発サーバー起動: `npm run dev`
- ビルド: `npm run build`
- プレビュー: `npm run preview`

---

## 開発ルール

### 1. ファイル構造の保持

- 既存のAstroディレクトリ構造を維持する
- 新しいページは既存の構造に従って配置する
- 問題演習関連は`src/components/quiz/`と`src/pages/quiz/`に集約
- 問題データは`public/questions/`に単元別で整理
- ディレクトリ構造を変更する前に必ず確認を求める

### 2. 既存ファイルの保護

- **重要**: 既存のファイルの編集は極力避ける
- 既存のJavaScriptファイルを変更すると、他のページに影響する可能性がある
- 変更が必要な場合は、事前に影響範囲を説明し、承認を得る

### 3. リソースの再利用

- 既存のCSSを最大限活用する
- 既存のJavaScriptコンポーネントを流用する
- 新しい機能に必要な場合のみ、新しいファイルを作成する

### 4. 新機能の追加方針

- 既存のスタイルガイドに従う
- 新しいCSSは既存のものと競合しないように命名する
- 新しいJavaScriptは独立したファイルとして作成する
- 問題演習機能は既存コンテンツとの連携を考慮する

### 5. 開発手順

**ステップ1: 現状確認**
新しいページ作成前に以下を確認する：
1. 既存のディレクトリ構造
2. 利用可能なCSSクラス
3. 再利用可能なJavaScriptコンポーネント
4. 既存のレイアウトファイル

**ステップ2: 設計相談**
新機能の実装前に以下を提示する：
- ファイル配置計画
- 使用予定のCSSクラス
- 新規作成が必要なファイル一覧
- 既存ファイルへの影響有無

**ステップ3: 実装**
- 新しいファイルのみ作成
- 既存のスタイルを参考にしたコード生成
- 動作確認のためのテスト提案

### 6. 出力形式

コード提案時：
```
## 新規作成ファイル
- [ファイルパス]: [ファイルの目的]
## 既存ファイルの変更
- なし（変更が必要な場合は理由を明記）
## 使用予定の既存リソース
- CSS: [具体的なクラス名]
- JS: [具体的なファイル名・関数名]
```

### 7. 注意事項

- 高校生が理解しやすいUI/UXを心がける
- 情報科の学習内容に適した実装を行う
- アクセシビリティに配慮する
- モバイル対応を考慮する
- パフォーマンスを重視する
- 問題演習と既存コンテンツの学習フローを考慮する

---

## 共通ルールと共通の土台（2026-12-08〜）

これから作るもの・作り直すものは、Obsidian の「じょうほうらいふ共通ルール（v1.0）」に合わせる。その土台になるコードは次のとおり。

### 端末に保存する名前（`src/utils/joholife-storage/`、UI非依存・テストあり）
- 名前の形は `joholife:ツールID:v版:中身`（`keys.ts` の `joholifeKey()` で作る）。シナリオの記録は `…:v1:progress`、画面の好みは `…:v1:prefs`、フリー状態で作ったものは `…:v1:free`
- サイト共通：`joholife:common:v1:student-name`／`device-id`／`theme`（`COMMON`）
- 新しいツールはこの形で保存するだけで、学習記録の書き出し・読み込みに自動で入る（書き出しの仕組みは直さなくてよい）
- 古い名前（`quizStudentName`・`pythonScenarioProgress:v1` など）は `legacy.ts` の `LEGACY_KEYS` に並べてある。`Layout.astro` が毎回、古い名前の中身を新しい名前へ写す（古い名前は消さない）。読み込みのときは新旧両方に書く。ツールが新しい名前で読み書きするようになったら、その行を消す
- シナリオの記録（§4）：`progress.ts`。`touchScenario()`（始めた・続けた）、`finishScenario()`（最後の手順まで終えた）、`readProgress()`。シナリオIDは英小文字・数字・ハイフン。番号（①や -3）ではなく名前のIDにする
- 一度公開したIDは変えない。消したIDは使い回さない（永久欠番）

### 学習記録の書き出し・読み込み（§5）
- しくみ：`src/utils/joholife-storage/transfer.ts`（`buildExport` → `parseKirokuFile` → `planImport` → `applyImport`）
- ボタン：`src/components/quiz/kiroku-transfer.ts` の `mountKirokuTransfer(要素, { compact })`、見た目は `src/styles/kiroku-transfer.css`（`kk-`）。今は問題演習の一覧のいちばん上にある。シミュレータのメニューにも同じものを置ける（`compact: true`）
- ファイル名 `joholife-kiroku-YYYYMMDD.json`、中身 `{ app: "joholife", format: 1, exportedAt, items }`。端末識別コードは入れない（なりすまし防止のため）
- 読み込みは合わせる：`…:progress` は §4 のルール、`common:` と `prefs` は今の端末を優先、それ以外は保存日時（updatedAt・savedAt・at）が新しいほう、比べられなければ今の端末。Pythonシナリオ（今の形）とパリティは専用の合わせ方（`SPECIAL`）
- 記録の形を変えるときは版を上げ（v1→v2）、読み込むときに古い形を読み替える

### 単元の地図（`src/components/quiz/unit-map.ts`）
- 問題演習の一覧の並び・どの単元に入るかは、ここ（`UNIT_MAP`）にだけ書く
- `SCENARIO_OF` に「問題演習のID → { tool, scenario }」を書くと、そのシナリオの記録が done のとき一覧に ✅ が出る。鍵交換（課題①〜⑤）・データ分析・Pythonシナリオレッスン・パリティは入れてある（2026-12-08）
- `TOOL_PATH`（ツールID → ページ）、`scenarioLinkOf(問題演習のID)`（提出ページの「シナリオを開く」リンク。`?scenario=…&from=quiz`）、`quizIdOf(ツール, シナリオ)`（シミュレータの「問題演習にもどる」）。1つのシナリオは1つの問題演習にだけつなぐ（テストで確かめる）

### シミュレータの開き方（§2、`src/utils/joholife-storage/scenario-url.ts`）
- `readScenarioParams(location.search, 古い名前?)`：`/ツール` はフリー状態、`?scenario=ID` はそのシナリオ、`&from=quiz` で問題演習から。Python の `?unit=`、DB の `?mode=free` も読む
- `withScenario(href, ID か null)`：シナリオを切り替えたら `history.replaceState` でURLに書いておく（再読み込みしても同じシナリオ）
- シナリオが終わったら、`?from=quiz` のときだけ `src/components/quiz/quiz-back.ts` の `quizBackHtml()` で「📝 問題演習にもどって提出する」を出す（見た目は `kiroku-transfer.css` の `.kk-back`）
- 開いただけでは記録しない（ほかの端末の記録より「新しい」ことにならないように）。中身が変わったときだけ `touchScenario`／`finishScenario` する

### 新しい作りの4つ（2026-12-08 に共通ルールへそろえた）
| ツール | 何もつけずに開くと | シナリオの記録（§4） | フリー状態（:free） |
|---|---|---|---|
| 鍵交換 `key-exchange` | 自由モード（前の状態を戻す。「クリア」で消す） | `state` は `KeyLab.toJSON()`（続きから再開） | `{ savedAt, state }` |
| データ分析 `data-analysis` | 自由に分析する（前に使ったほう） | `state` は `{ session, draft }`（`utils/data-analysis/autosave.ts`。古い `…:state:<ID>` は `upgradeOldAutosave` が写す） | `{ kind, savedAt, describe, correlation }` |
| Pythonシナリオ `python-scenario` | 最後に取り組んだ単元（レッスンなのでフリー状態はない） | `state` は `{ done, typed, at }` | なし |
| DB正規化 `database-simulator` | シナリオ①（`?mode=free` で自由モード。シナリオは前回の続きから） | `state` は保存JSONと同じ形（`buildSaveData()`） | なし |
| パリティ `parity-check` | 今までどおり（`?scenario=even-odd／two-dim` でそのステージへ） | 課題①=`even-odd`、課題②=`two-dim`。終わったかだけ（`utils/parity-check/progress.ts`） | 操作の記録は `joholife:parity-check:v1` のまま |
| トランザクション `transaction-simulator` | 自由に試す：排他制御（`?scenario=` でシナリオ） | `state` は「💾 保存」と同じ形（`buildSaveData()`、手順のクリアだけ） | なし |
| 豆電球の合図 `bit-signal` | シナリオ①（記録があれば続きから。`?mode=free` で自由に試す） | `state` は「💾 保存」と同じ形（`buildSaveData()`、手順のクリアとまちがえた回数） | なし |
| 情報の仕分け `info-sort` | シナリオ①（`?scenario=media-kind` で②、`comm-forms` で③、`rights-and-ip` で④、`organize-info` で⑤、`pictogram-color` で⑥、`universal-design` で⑦。自由モードはない） | `state` は「💾 保存」と同じ形（`buildSaveData()`、手順のクリアとまちがえた回数） | なし |
- 豆電球の合図のシナリオは①〜④（合図とビット）と⑤〜⑦（`mode: 'number'`：➕1で2進数を数える・10進数の位の重みから2進数→10進数・10進数→2進数）。⑤〜⑦は合図のノートと表の代わりに、重み・10進数の表示・数えたノート・位の表（`placeRows`）・電球で答える問題（`make`）を使う
- どれもメニューに「🗂️ 学習記録」ボタン（`src/components/quiz/kiroku-menu.ts` の `mountKirokuMenu`）。読み込んだら自動保存を止めて `location.reload()` する
- テスト（`src/utils/joholife-storage/__tests__/unit-map.test.ts`）が、IDの重なりと、問題データがあるかを確かめる

### 削除したページ（2026-12-08）
- どこからもリンクされていなかった `/database-normalization`（旧正規化）・`/algorithms`・`/programming-lessons`（旧Pythonレッスン）は削除した。`public/database-normalization/*.csv` はDB正規化シミュレータが使うので残している

---

## 問題演習システム

### データ構造

```
public/questions/
├── binary_conversion/
│   ├── questions.yaml
│   ├── images/
│   └── claude.md
├── algorithms/
│   ├── questions.yaml
│   ├── images/
│   └── claude.md
└── data_structures/
    ├── questions.yaml
    ├── images/
    └── claude.md
```

- **問題データの場所**: `public/questions/[unit_name]/questions.yaml`
- **問題一覧の管理**: `public/questions/index.yaml`
- **動的ルーティング**: `src/pages/quiz/[unit].astro`

### 問題ファイルの構造

問題文、選択肢、説明などでMarkdown記法が使用可能です：
- **太字**: `**テキスト**` → **テキスト**
- *斜体*: `*テキスト*` → *テキスト*
- `コード`: `` `コード` `` → `コード`
- 改行: `<br>` または `\n`
- リンク: `[テキスト](URL)` → [テキスト](URL)

```yaml
id: unit_name
title: 単元名
description: 単元の説明
icon: 📝
difficulty: easy|medium|hard
estimatedTime: 数値（分）
category: カテゴリ名
tags:
  - タグ1
  - タグ2
questions:
  - id: q1
    type: single-choice|multiple-choice|true-false
    title: 問題のタイトル
    description: 問題文
    options:
      - id: a
        text: 選択肢のテキスト
        isCorrect: true|false
        explanation: 解説
    explanation: 問題全体の解説
    difficulty: easy|medium|hard
    tags:
      - 問題固有のタグ
    points: ポイント数
    hint: ヒント（オプション）
```

### 新しい単元の問題を追加する手順

1. **問題ディレクトリの作成**
   ```bash
   mkdir public/questions/[unit_name]
   ```

2. **問題ファイルの作成**
   - `public/questions/[unit_name]/questions.yaml`を作成
   - 既存の問題ファイル（例：`public/questions/algorithms/questions.yaml`）と同じ構造を使用

3. **問題一覧への追加**
   - `public/questions/index.yaml`の`questionSets`配列に新しいunit_nameを追加

4. **動的ルーティングは自動更新**
   - `src/pages/quiz/[unit].astro`は`public/questions/index.yaml`から自動的に単元リストを読み取る
   - 手動でgetStaticPaths()を編集する必要はなし（2024年改善済み）

### クイズの流れ

1. **氏名入力画面**で名前を入力（修了証発行のため）
2. 問題を表示
3. ユーザーが選択肢を選択
4. 「次の問題」ボタンをクリック
5. **解説画面を表示**（正誤判定、選択肢ごとの解説、問題全体の解説）
6. 「次の問題へ」ボタンで次の問題、または「結果を見る」で終了
7. **100%達成時**: 修了証画面を表示し、ダウンロード可能

### 解説画面の内容

- 正解/不正解の判定と視覚的フィードバック
- 選択肢ごとの正誤表示（正解は緑、ユーザーの誤答は赤）
- 各選択肢の解説（option.explanation）
- 問題全体の詳しい解説（question.explanation）

### 新しい問題セットを追加する際の必須手順（重要！⚠️）

**問題演習システムに新しい問題セットを追加する際は、以下の2つのファイルを必ず更新してください：**

1. **`public/questions/index.yaml`への追加**
   - `questionSets`配列に新しい問題セットのIDを追加
   - この手順を忘れると、問題データは存在しても読み込まれない

2. **`src/components/quiz/unit-map.ts`（単元の地図）の`UNIT_MAP`への追加（最重要！）**
   - 該当するカテゴリの`order`配列に新しい問題セットのIDを追加
   - 例：データベースの問題なら、`database`カテゴリの`order`配列に追加
   - カテゴリに `note` を書くと、開いたときにいちばん上にお知らせとして表示する（例：情報Ⅰの「2026年の冬休み課題はこのサイトにはない」）
   - 冬休み課題などの課題は、いちばん上の `section: 'kadai'` のカテゴリ（`kadai-joho1`＝情報Ⅰ、`kadai-joho2`＝情報Ⅱ）の `groups` に追加する（`groups` は小見出しごとの `{ title, order }`。`order` は自動で作られる）
   - **この手順を忘れると、問題一覧ページに表示されません！**（`npm test` の単元の地図のテストが、IDの重なりと問題データの有無を確かめる）
   - 一覧の表示は `src/pages/quiz/index.astro`。カテゴリごとの折りたたみ（`<details>`）＋1行表示（`.qz-row`）。開いたカテゴリは localStorage（`quizOpenCategories`）に覚える。`/quiz#database` のようにカテゴリIDを付けると、そのカテゴリを開いて表示する

**この2つのファイルへの追加を忘れると、問題が表示されないトラブルが必ず発生します。毎回確認してください。**

### 問題全体の explanation は options の後ろに書く（重要！⚠️）

`[unit].astro` の自前のYAML読み込みでは、`description: |` の後に `hint:` などをはさんで `explanation: |` を書くと、explanation の行が description にも混ざり、**解答前の問題文に解説が表示されてしまう**（description の読み込みが options: まで終わらないため）。
新しく問題を作るときは、問題全体の `explanation: |` を `options:` の後ろ（その問題の最後）に書くこと。`winter-da-*`・`summer-lit-*` はこの形になっている。

### その他の注意点

- 新しい単元を追加する際は、上記のステップを実行すること（動的ルーティングは自動更新）
- 問題ファイルの構造は既存のものと完全に一致させること（`correct_answer`形式ではなく`isCorrect`形式を使用）
- 選択肢と問題の両方に`explanation`フィールドを設定することで、より詳細な学習体験を提供

### 現在利用可能な問題セット

1. **binary_conversion** (2進数変換): 2進数と10進数の変換 - 初級レベル
2. **algorithms** (アルゴリズムの基礎): アルゴリズムと計算量 - 中級レベル
3. **copyright** (著作権): 著作権法の基本概念と事例 - 中級レベル
4. **industrial** (産業財産権): 特許権、実用新案権、意匠権、商標権 - 中級レベル

---

## ネットワーク構築課題の重要な注意事項 ⚠️

**2025年9月16日の重要な学習事項：**

ネットワーク構築課題でシステム不具合が発生し、正しい解答が不正解と判定される問題が発覚しました。今後の課題作成時は以下に注意してください：

### 必ず確認すべき事項

1. **ネットワークシミュレータのデータ同期**
   - デバイスのIPアドレス変更時に `config.ipAddress` と `config.lan1.ipAddress` が同期されているか
   - JSONファイル保存→読み込み→再保存のフローで整合性が保たれるか

2. **問題演習システムの判定ロジック**
   - YAMLの `expectedChanges` が正しく解析されているか（特に配列形式の場合）
   - 重複IP判定で同じIPが複数回カウントされていないか
   - デバッグログを仕込んで判定過程を可視化する

3. **課題設計のベストプラクティス**
   - YAMLは配列形式より単純なオブジェクト形式を推奨
   - 課題ファイル→修正→判定の全フローを必ずテスト
   - ブラウザコンソールでのデバッグ情報確認を習慣化

### 詳細ガイド

トラブルシューティングの詳細は `/docs/network-exercise-development-guide.md` を参照してください。

---

## プログラミング問題演習システム

### 概要

AtCoderのような、Pythonのコードを入力してその場で判定できるプログラミング問題演習システムです。

### システムの特徴

1. **2カラムレイアウト**
   - 左側：問題文、入出力例、ヒント
   - 右側：Pythonエディタ（スクロール追従）

2. **コード判定機能**
   - 複数のテストケースで自動判定
   - 入力例と出力例のセットを事前登録
   - 正解時に修了証を発行（ソースコード付き）

3. **エディタ機能**
   - 「実行」ボタン：コードを実行して動作確認
   - 「クリア」ボタン：コードをクリア
   - 「判定」ボタン：テストケースで判定

### ファイル構成

- **問題データ**: `public/programming-exercises/[exercise-id].yaml`
- **問題一覧**: `public/programming-exercises/index.yaml`
- **動的ルーティング**: `src/pages/programming-exercise/[exercise].astro`

### プログラミング問題の作成手順

1. **問題YAMLファイルの作成**
   ```bash
   touch public/programming-exercises/[problem-id].yaml
   ```

2. **YAMLファイルの記述**
   ```yaml
   id: problem-id
   title: プログラミング課題タイトル
   description: 問題の簡単な説明
   icon: 🐍
   difficulty: easy  # easy, medium, hard
   estimatedTime: 5  # 推定時間（分）
   category: プログラミング
   tags:
     - Python
     - タグ名

   problem:
     statement: 問題文をここに記述
     input: 入力の説明（なしの場合は"なし"）
     output: 出力の説明

   testCases:
     - id: 1
       input: "入力例1（なしの場合は空文字列）"
       output: "期待される出力1"
     - id: 2
       input: "入力例2"
       output: "期待される出力2"
     - id: 3
       input: "入力例3"
       output: "期待される出力3"

   solution: |
     # 模範解答のコード
     print("Hello World!")

   initialCode: |
     # エディタに最初から表示されるコード（穴埋め形式など）
     # このフィールドは任意。設定しない場合はエディタは空
     print("ほげ")

   hints:
     - ヒント1
     - ヒント2
   ```

3. **index.yamlへの追加**
   ```yaml
   # public/programming-exercises/index.yaml
   exerciseSets:
     - hello-world
     - problem-id  # 新しい問題を追加
   ```

4. **問題一覧ページへの追加（重要！）**
   - `src/components/quiz/unit-map.ts`の`UNIT_MAP`のプログラミングカテゴリにある`order`配列に新しい問題IDを追加
   ```javascript
   {
     id: 'programming',
     title: 'プログラミング',
     icon: '🐍',
     order: ['hello-world', 'multiplication', ..., 'problem-id'], // ← 追加
     isProgramming: true
   }
   ```
   - **この手順を忘れると、問題ファイルは作成されても/quizページの一覧に表示されません！**

5. **動作確認**
   - 開発サーバーで `/quiz` にアクセスし、プログラミングカテゴリに新しい問題が表示されることを確認
   - 問題カードをクリックして `/programming-exercise/[problem-id]` にアクセス
   - 模範解答をエディタに入力して判定ボタンを押す
   - 全テストケースが通過することを確認

### プログラミング問題作成のプロンプト例

```
「じょうほうらいふ」のプログラミング問題演習に新しい課題を追加してください。

## 問題情報
- 問題ID: [problem-id]
- タイトル: [課題のタイトル]
- 難易度: easy/medium/hard
- 推定時間: [数値]分
- カテゴリ: プログラミング
- タグ: [Python, タグ1, タグ2]

## 問題内容
【問題文】
[問題の詳細な説明]

【入力】
[入力の説明（入力がない場合は「なし」）]

【出力】
[出力の説明]

【テストケース】
入力例1: [入力内容]
出力例1: [期待される出力]

入力例2: [入力内容]
出力例2: [期待される出力]

入力例3: [入力内容]
出力例3: [期待される出力]

【模範解答】
```python
[正解となるPythonコード]
```

【エディタに挿入する初期コード（任意）】
```python
# 穴埋め形式のヒントコードなど
# 設定しない場合はエディタは空の状態から始まる
```

【ヒント（任意）】
- ヒント1
- ヒント2

以上の内容で、YAMLファイルを作成し、index.yamlに追加してください。
```

### 問題作成時の注意点

1. **問題一覧ページへの追加を忘れずに！（最重要）**
   - プログラミング問題を追加する際は、必ず`src/components/quiz/unit-map.ts`の`order`配列にも問題IDを追加すること
   - この手順を忘れると、問題ファイルは作成されても`/quiz`ページの一覧に表示されない
   - よく忘れがちな手順なので特に注意

2. **テストケースの設計**
   - 最低3つのテストケースを用意
   - 基本ケース、境界値、特殊ケースをカバー
   - 出力は正確に一致する必要がある（スペース、改行含む）

3. **入出力の扱い**
   - 入力がない問題の場合、input欄は空文字列 `""`
   - 出力の末尾改行は自動的にトリミングされる
   - 複数行の入出力も対応可能

4. **模範解答のテスト**
   - 必ず模範解答で全テストケースが通過することを確認
   - エッジケースでも正しく動作するか検証

5. **初期コード（initialCode）の活用**
   - 穴埋め形式のヒントコードをエディタに最初から表示できる
   - 「ほげ」などのプレースホルダーを使って学習者が埋める形式が効果的
   - 難易度の高い問題では特に有効（例：課題⑫ユークリッド互除法、課題⑬素数判定）
   - 設定しない場合はエディタは空の状態から始まる

6. **修了証の発行**
   - 全テストケース合格時に自動的に修了証モーダルが表示
   - 提出したコードが赤文字で修了証に記載される
   - Canvas APIでPNG画像として生成・ダウンロード可能

### 修了証のデザイン仕様

修了証は`src/pages/programming-exercise/[exercise].astro`の`generateCertificate()`関数（514-655行目）で生成されます。

#### デザイン要素

1. **キャンバスサイズ**: 1200x900px
2. **背景**: グラデーション（#f8fafc → #e2e8f0）
3. **枠線**:
   - 外枠: 緑色（#059669）8px
   - 内枠: 濃い緑色（#047857）2px
4. **タイトル部分**:
   - 「修了証」（日本語）: 太字48px、黒色
   - "Certificate of Completion": 24px、グレー
5. **氏名**: 太字36px、黒色
6. **本文**:
   - 「上記の方は、以下の課題において」
   - 「合格して修了されました」
   - 20px、グレー
7. **課題名**: 太字30px、緑色（#047857）
8. **発行日**: 18px、グレー（日本語形式）
9. **提出コード**:
   - タイトル「提出コード」: 太字20px
   - コードボックス: 背景#f8fafc、枠線#e2e8f0
   - コード本体: 赤色（#dc2626）、等幅フォント16px
   - 最大13行表示（それ以上は...で省略）
10. **サイト名**: 「じょうほうらいふ」太字20px、緑色
11. **なりすまし防止情報**（黄色 #f59e0b）:
    - 発行時刻、アクセス元、端末情報、画面解像度
    - 端末識別コード（SHA-256ハッシュの12桁）
12. **装飾**: 四隅に緑色のグラデーション円

#### 必要な変数

- `userName`: 氏名入力モーダルで取得
- `exerciseTitle`: YAMLの`title`フィールド（`define:vars`で渡す）
- `submittedCode`: 判定合格時のコード

#### ファイル名

`修了証_{課題名}_{氏名}_{日付}.png`

### 現在利用可能なプログラミング問題

1. **hello-world** (プログラミング課題①): print関数の基礎 - 初級レベル

---

## データベース正規化シミュレータ

### 概要

データベースの正規化を学習するための、視覚的でインタラクティブなシミュレータです。ネットワーク構築シミュレータをベースに、テーブルと列の操作に特化した機能を実装しています。

### アクセスURL

- **メインページ**: `/database-simulator`

### ファイル構成

- **メインページ**: `src/pages/database-simulator.astro`
- **コアロジック**: `public/database-simulator/scripts/core/database-simulator.js`
- **メインスタイル**: `public/database-simulator/styles/main.css`
- **モバイルスタイル**: `public/database-simulator/styles/mobile.css`

### 主な機能

#### 1. テーブル操作

- **新規テーブル作成**:
  - ツールバーの「➕ 新しいテーブル」ボタンで作成
  - テーブル名を入力するとダイアログが表示される
  - テーブル名の長さに応じて自動的に幅が調整される（1文字16px + パディング80px、最小幅150px）
  - デフォルトでは列は空（ユーザーが必要な列を追加）

- **テーブル名変更**:
  - **マウス操作**: テーブルのタイトル部分（紫色の部分）をダブルクリック
  - **タッチ操作**: テーブルのタイトル部分をダブルタップ（300ms以内に2回タップ）
  - promptダイアログで新しいテーブル名を入力
  - 列がない場合は幅も自動調整

- **テーブル移動**:
  - テーブル全体をドラッグ&ドロップで移動
  - クリックしたテーブルが最前面（最高zIndex）に移動
  - 重なったテーブルは、視覚的に手前のものが操作対象になる

#### 2. 列操作

- **列の移動**（別テーブルへ）:
  - **マウス操作**: 列をクリックして選択 → ドラッグして別のテーブルにドロップ
  - **タッチ操作**: 列をタッチしてドラッグ（10px以上移動で列ドラッグモード開始）
  - **主キー列**: コピーされ、移動先では主キーになる。移動元の🔑は、残りの主キーだけで行が1つに決まるなら外れて外部キーに、決まらない（複合主キーの一部）なら残して主キー兼外部キーになる（実データで判定）
  - **非主キー列**: 移動され、元のテーブルから削除
  - **データ移動**: 列と一緒にsampleDataも移動

- **列の並び替え**（同じテーブル内）:
  - **マウス操作**: 列をドラッグして同じテーブル内の別の位置にドロップ
  - **タッチ操作**: 列をタッチしてドラッグ（同じテーブル内の別の位置にドロップ）
  - 列の中心を基準に、左半分にドロップで前に、右半分で後ろに挿入
  - 左から右、右から左、どちらの方向にも移動可能

- **主キー設定**:
  - **マウス操作**: 列を右クリック
  - **タッチ操作**: 列を長押し（500ms以上）
  - 主キーのトグル切り替え
  - 主キー列は黄色で表示（🔑マーク付き）
  - 2列以上に🔑を付けると複合主キー（タイトルに「（複合主キー）」、該当列の上辺にオレンジの帯）
  - 主キー兼外部キーの列は🔑🔗で表示し、下辺に青い帯
  - 🔑を付け外しすると、実データで「行を1つに決められるか」を判定してトースト表示（同じキーで中身が違う行があれば警告、最小の複合主キーになったら成功表示。中身まで同じ重複レコードは警告しない）

#### 3. データ表示

- **データシートビュー**:
  - 横方向のMS Accessライクなレイアウト
  - 列ヘッダーが横に並び、その下にレコードデータが表示
  - 各列幅は120px固定

- **レコード表示切り替え**:
  - 「全レコード表示」チェックボックス
  - チェック無し: 最大10件のレコードを表示
  - チェック有り: 全レコードを表示

- **空のテーブル表示**:
  - 列がないテーブルでも、タイトル部分が表示される
  - 列を追加すると自動的に通常のテーブル表示に拡張

#### 4. リレーション表示

- **自動検出**:
  - 主キーと同名の列を外部キーとして自動検出
  - 参照される側は「主キーが1列だけのテーブル」に限る。複合主キーの一部の列も外部キーになれる（例：成績の生徒ID・科目ID → 生徒・科目へ線が引かれる）
  - テーブル間に緑色の点線矢印で表示

- **最短距離接続**:
  - 2つのテーブルの中心座標を計算
  - 中心同士を結ぶ直線と各テーブルの辺との交点を計算
  - テーブルの位置関係に応じて、最適な辺から接続線が引かれる
  - ネットワーク構築シミュレータと同様の仕組み

#### 5. ドラッグアニメーション

- **列ドラッグ中の視覚フィードバック**:
  - マウス位置に半透明の青いボックスを表示
  - 移動中の列の情報（列名、データ型、主キーマーク）を表示
  - ドロップ先のテーブルを緑色の点線でハイライト
  - カーソルが'grabbing'に変更

#### 6. ビューポート操作

- **ズーム**: マウスホイール（またはピンチ）でズームイン/アウト
- **パン**: 空白部分をドラッグ（または2本指ドラッグ）で画面移動
- **スケール範囲**: 0.1〜3倍

#### 7. データ管理

- **保存**: JSONファイルとしてダウンロード
- **読込**: 保存したJSONファイルを読み込み
- **リセット**: 初期状態（図書館貸出管理の非正規化テーブル）に戻す

#### 8. シナリオモード

- **ファイル**: `public/database-simulator/scripts/scenario/scenarios.js`（シナリオのデータ）、`scenario-mode.js`（引き出しUI・判定）、`styles/scenario.css`
- 本体（`database-simulator.js`）は変更せず、`window.simulator` の `saveState` / `restoreState` / `reset` / `saveDatabase` を包んで動かす
- ツールバーの「📖 シナリオ／🛠️ 自由」で切り替え。ページを開くとシナリオ①から始まる（`?scenario=library|festival|grades`、`?mode=free` で指定可）
- シナリオを選ぶと、`public/database-normalization/normalization-N.csv` を自動で読み込む
- 左の引き出しに手順・今の手順のヒント・遠回りしたときの助言（`advice`）を表示。完了すると、問題演習（課題①〜③）へのリンクを表示
- 保存するJSONに `scenario`（id・完了したか・各手順の状態）を追加する（判定ページは無視するので、提出には影響しない）
- **シナリオの記録（共通ルール §4、2026-12-08〜）**：ツールIDは `database-simulator`（`joholife:database-simulator:v1:progress`）。`state` は「💾 保存」と同じ形のJSON（`buildSaveData()`）。読み書きは `src/utils/database-simulator/progress.ts`（`exposeDbProgress()` がページの module script で `window.JoholifeProgress` を用意し、素のJSの `scenario-mode.js` が使う。`readDbRecord()` は提出ページ用）
  - 開いただけでは記録しない（読み込み直後は `quietSave()`）。操作で中身が変わったとき `touch`、完了していれば `finish`。SQLターミナルを開いている間は、SQLエンジンの中身からテーブルを作って記録する（`currentTables()`）
  - シナリオを開くと、記録があれば前回の続きから始まる（`resume()`）。「🔄 リセット」で最初から（最初の状態を記録し直す）。シナリオの作業は記録に残るので、シナリオの切り替え・自由モードへの切り替えでは確認を出さない（自由モード → シナリオのときだけ確認）
  - 問題演習の一覧の ✅（`unit-map.ts` の `SCENARIO_OF`：正規化①〜③＝`library`／`festival`／`grades`、SQL④⑤＝`sql-search`／`sql-edit`）
- 各手順の `check(sim)` は、その時点の状態だけで判定する（順番には依存しない）。テーブル名ではなく列と主キーで判定する
- シナリオを足すときは、`scenarios.js` の `DB_SCENARIOS` に追加し、CSVを `public/database-normalization/` に置く

| シナリオ | CSV | 問題演習 |
|---|---|---|
| ① 図書館の貸出 | normalization-1.csv | `/quiz/database-normalization` |
| ② 文化祭の模擬店（推移的関数従属） | normalization-2.csv | `/quiz/database-normalization-2` |
| ③ 定期テストの成績（複合主キー） | normalization-3.csv | `/quiz/database-normalization-3` |
| ④ SQLで図書館のデータを調べる（`sql-search`） | exercises/sql-select.json | `/quiz/sql-scenario-search` |
| ⑤ SQLで部員名簿を作って書きかえる（`sql-edit`） | なし（空から始める） | `/quiz/sql-scenario-edit` |
| ⑥ SQLで分けた表をつなぎ直す（`sql-join`、JOIN・GROUP BY・SUM） | exercises/sql-join.json（シナリオ②を正規化した4テーブル） | `/quiz/sql-scenario-join` |

- **SQLのシナリオ（④〜⑥）**：`scripts/scenario/sql-scenarios.js`（`kind: 'sql'`）。SQLターミナルで実行したコマンドで判定する。`scenario-mode.js` が `sqlEngine.executeSingleCommand` と `sqlTerminal.executeCommand`／`open` を包む（本体・エンジンは変更なし）
  - 手順は上から順番に進み、一度クリアした手順は戻らない。判定は `ref`（そのSQLと同じ結果が出たら。`cmp`：`exact` 列も行も同じ／`rows` refの列を含み行が同じ／`ordered` 並び順も同じ／`values` 列名は問わず列の数と行の中身が同じ（集計の列名を自由につけられるように。`ordered: true` で並び順も）。JOIN で `売上.売上ID` のように書いた列は、ref の `売上ID` と同じ列として扱う）か `state`（実行後の `sqlEngine.tables` を見る）
  - 同じ種類のコマンド（`verb`）で結果がちがうと、`advise` のヒントをターミナルに出す。ターミナルの上に「今の手順」の帯を出す（ターミナルを開くと引き出しが隠れるため）
  - 前の「SQLコマンド課題①②」（`sql-select`・`sql-exercise-2`、答えのSQLを入力欄に打つ形）は、2026-12-08 に一覧から外した（ページと問題データは残しているが、どこからもリンクしていない）
  - シミュレータでの手順の判定は `scripts/scenario/sql-judge.js`（`DBSqlJudge.advance`。打ち直して判定する `replay` もあるが、今は使っていない）
  - 保存JSONの `scenario` に、各手順の `done`・打ってクリアしたSQL（`sql`）・完了の印（`completed`）と、シナリオ中にSQLターミナルで打ったコマンド全部（`history`、Enter 1回分ずつ）を残す
  - **修了証**：問題演習の `sql-scenario-search`（④）・`sql-scenario-edit`（⑤）に保存JSONを提出する。提出ページ（`src/pages/quiz/sql-scenario-*.astro`、`components/quiz/sql-scenario-submit.ts`、課題の一覧は `sql-scenario-tasks.ts`）は、鍵交換などと同じく**シナリオの記録で判定**する（シナリオIDが同じ・全手順が done・`completed` が true なら合格）。修了証に「クリアした手順」と「打ったコマンドの回数」（`history` の数）を印字
  - 提出ページは `window.DB_SCENARIOS = []` → `sql-scenarios.js` の順に読み込む（手順の名前と数を使う）
  - エンジンの注意：SELECT に入れていない列で ORDER BY すると並べかえが効かない（`SELECT 貸出ID FROM … ORDER BY 返却予定日` が並ばない）。ref は並べかえる列を SELECT に入れておく

#### 9. SQLコマンド機能

- **SQLターミナル**: ツールバーの「💻 SQLコマンド」ボタンでターミナルを開く
- **コマンドの履歴（2026-12-09〜）**：Enter したコマンドを `joholife:database-simulator:v1:sql-history`（`{ updatedAt, clearedAt, commands: [{ at, sql, where }] }`、`where` はシナリオIDか `free`、最大2000件）に残す。学習記録の書き出し・読み込みに入り、読み込みでは両方をまとめる（`clearedAt` より前は戻さない。`transfer.ts` の `SPECIAL`）
  - しくみ：`src/utils/database-simulator/sql-history.ts`（UI非依存・テストあり）。画面：`public/database-simulator/scripts/sql-history-ui.js`（`sqlTerminal.executeCommand` を包む。開き直しても ↑↓ で前のコマンドを呼び出せる）
  - ターミナルの上の「🧹 履歴を消す」で履歴だけを消す（テーブル・シナリオの進み具合・シナリオの `history` はそのまま）
- **対応コマンド**:
  - **SELECT**: データの取得（`SELECT * FROM テーブル名`）
  - **INSERT**: データの挿入（`INSERT INTO テーブル名 (列1, 列2) VALUES (値1, 値2)`）
  - **UPDATE**: データの更新（`UPDATE テーブル名 SET 列名 = 値 WHERE 条件`）
  - **DELETE**: データの削除（`DELETE FROM テーブル名 WHERE 条件`）
  - **CREATE TABLE**: テーブル作成（`CREATE TABLE テーブル名 (列1 型, 列2 型 PRIMARY KEY)`）
  - **DROP TABLE**: テーブル削除（`DROP TABLE テーブル名`）
  - **SHOW TABLES**: テーブル一覧表示
  - **DESC/DESCRIBE**: テーブル構造表示（`DESC テーブル名`）
  - **JOIN**: 複数テーブル結合（INNER JOIN, LEFT JOIN対応）
- **サポート構文**:
  - **WHERE句**: 条件フィルタリング（`=`, `!=`, `<>`, `>`, `<`, `>=`, `<=`演算子、`IN`句、`BETWEEN`句、`LIKE`句対応）
  - **ORDER BY句**: 並び替え（ASC/DESC）
  - **GROUP BY句**: グループ化（COUNT(*)・SUM(列) 集計関数対応。JOIN のあとでも使える。列は SELECT に書いた順に並ぶ）
  - **SUM(列)**: 数値の合計（2026-12-09〜。GROUP BYなしでも使用可能。`SUM(価格 * 数量)` のような式は未対応）
  - **COUNT(*)**: レコード数のカウント（GROUP BYなしでも使用可能）
  - **LIMIT句**: 結果の行数制限（`SELECT * FROM テーブル名 LIMIT 10`）
  - **IN句**: 複数の値のいずれかに一致（`列名 IN ('値1', '値2', '値3')`）
  - **BETWEEN句**: 範囲指定（日付・数値・文字列に対応）
  - **LIKE句**: パターンマッチング（`%`は0文字以上の任意の文字、`_`は1文字の任意の文字）
- **使用例**:
  ```sql
  -- 基本的なSELECT
  SELECT * FROM 会員;

  -- WHERE句で条件フィルタリング（等値）
  SELECT * FROM 貸出 WHERE 貸出状態 = '貸出中';

  -- WHERE句で不等号を使ったフィルタリング
  SELECT * FROM 貸出 WHERE 出版年 >= '2023';
  SELECT * FROM 貸出 WHERE 出版年 != '2020';

  -- IN句で複数の値に一致
  SELECT * FROM 貸出 WHERE 会員ID IN ('M001', 'M002', 'M003');

  -- BETWEEN句で日付範囲指定
  SELECT * FROM 貸出 WHERE 返却予定日 BETWEEN '2024-12-01' AND '2024-12-05';

  -- LIKE句でパターンマッチング（前方一致）
  SELECT * FROM 貸出テーブル WHERE 書籍ID LIKE 'B00%';

  -- LIKE句でパターンマッチング（部分一致）
  SELECT * FROM 会員 WHERE 会員氏名 LIKE '%田中%';

  -- ORDER BY句で並び替え
  SELECT * FROM 貸出 ORDER BY 貸出ID DESC;

  -- LIMIT句で先頭5件のみ取得
  SELECT * FROM 会員 LIMIT 5;

  -- ORDER BYとLIMITの組み合わせ
  SELECT * FROM 貸出 ORDER BY 貸出日 DESC LIMIT 10;

  -- COUNT(*)でレコード数をカウント
  SELECT COUNT(*) AS 貸出中件数 FROM 貸出テーブル;

  -- WHERE句と組み合わせた条件付きカウント
  SELECT COUNT(*) AS 文学書籍数 FROM 書籍テーブル WHERE 分類 = '文学';

  -- JOINとLIMITの組み合わせ
  SELECT * FROM 会員 JOIN 貸出 ON 会員.会員番号 = 貸出.会員番号 LIMIT 10;

  -- WHERE句（IN）とORDER BYの組み合わせ
  SELECT * FROM 貸出 WHERE 会員ID IN ('M001', 'M002') ORDER BY 貸出日 DESC;
  ```

### サンプルデータ

初期状態では、図書館貸出管理の非正規化テーブルが表示されます：

```javascript
{
  "貸出ID": "L001",
  "会員番号": "M001",
  "会員氏名": "田中太郎",
  "電話番号": "090-1111-2222",
  "登録日": "2023-04-01",
  "ISBN": "978-1111",
  "書籍名": "データベース入門",
  "著者": "山田一郎",
  "出版社": "A出版",
  "出版年": "2023",
  "貸出日": "2024-01-10",
  "返却予定日": "2024-01-24"
}
```

### データ構造

#### テーブルオブジェクト

```javascript
{
  id: 数値,
  name: "テーブル名",
  x: 数値,  // ワールド座標
  y: 数値,  // ワールド座標
  width: 数値,
  height: 数値,
  zIndex: 数値,  // 描画順序とクリック優先順位
  columns: [
    {
      id: 数値,
      name: "列名",
      isPrimaryKey: true/false,
      dataType: "INT|VARCHAR|DATE"
    }
  ],
  sampleData: [
    {
      "列名1": "値1",
      "列名2": "値2",
      ...
    }
  ]
}
```

#### リレーションオブジェクト

```javascript
{
  fromTable: テーブルID,
  toTable: テーブルID,
  columnName: "列名"
}
```

### 技術的な実装詳細

#### Canvas描画

- **描画順序**: テーブルをzIndex順にソートして描画（小さい順 = 後ろから描画）
- **座標変換**: ワールド座標とCanvas座標の変換を実装
- **動的サイズ計算**: 列数とレコード数に応じてテーブルサイズを自動計算

#### データ移動ロジック

列を移動する際のデータ処理：

1. **移動先が空の場合**:
   - 移動元のsampleDataをベースに新しいレコードを作成
   - 移動先テーブルの既存列を空文字列で初期化
   - 移動する列のデータを追加

2. **移動先に既存レコードがある場合**:
   - レコード数を両テーブルの最大値に合わせて統合
   - 既存レコードをベースに、移動する列のデータを追加

3. **元のテーブルからデータ削除**:
   - 非主キー列のデータは元のテーブルから削除
   - 主キー列のデータはそのまま保持

#### 列並び替えロジック

同じテーブル内で列を並び替える際の処理：

1. 移動する列を配列から削除
2. 目標インデックスを調整（削除の影響を考慮）
3. 調整後のインデックスに挿入

#### 接続線描画アルゴリズム

テーブル間の接続線を最短距離で描画：

1. 2つのテーブルの中心座標を計算
2. 中心同士を結ぶ直線を計算
3. 各テーブルの4辺（上、下、左、右）との交点を計算
4. 最も近い交点を選択して接続線を描画

#### タッチイベント処理（列ドラッグ）

タッチ操作で列をドラッグする際の処理フロー：

**1. handleTouchStart() - タッチ開始時**:
- タッチ位置がテーブルの列かどうかをチェック（`getColumnAt()`）
- 列の場合、`touchStartColumn`, `touchStartTable`, `touchStartColumnInfo`に保存
- 長押しタイマーを設定（500ms後に主キー切り替え）

**2. handleTouchMove() - タッチ移動時**:
- 移動距離が10pxを超えた場合、ドラッグモードを判定
- `touchStartColumn`が存在する場合:
  - 列ドラッグモードに切り替え
  - `isDraggingColumn = true`
  - `draggedColumn`, `draggedFromTable`を設定
  - 長押しタイマーをキャンセル
- `touchStartColumn`が存在しない場合:
  - テーブルドラッグまたはパンモードに切り替え

**3. handleTouchEnd() - タッチ終了時**:
- `isDraggingColumn`が`true`の場合:
  - ドロップ先のテーブルを取得（`getTableAt()`）
  - 同じテーブル内の場合: `reorderColumns()`を呼び出し
  - 別のテーブルの場合: `moveColumns()`を呼び出し
- ドラッグでない場合:
  - タップ判定（300ms以内、10px以内の移動）
  - 列の選択・解除処理

**重要なポイント**:
- 列の長押し（500ms）で主キー切り替え
- 長押しは、指が10px以上動いたときだけ取り消す（Androidは指を止めていても細かい touchmove が出続ける機種があるため、touchmove が来ただけでは取り消さない）
- タッチの長押しで出る contextmenu は `handleContextMenu` で無視する（タイマーと二重に切り替わって元に戻るのを防ぐ）。右クリックはマウスのときだけ効く
- 10px以上のドラッグで列移動モード開始
- マウス操作と同じロジックを使用してドロップ処理を実行

### 開発時の注意点

1. **sampleDataの構造**:
   - 列名をキーとするオブジェクトの配列
   - 配列の配列ではなく、`{ "列名": "値" }` の形式

2. **列が空のテーブル**:
   - drawTable()メソッドで、列が空の場合でもタイトル部分を描画
   - 列を追加すると自動的に通常のテーブル表示に拡張

3. **z-index管理**:
   - クリックしたテーブルを最前面に移動
   - getTableAt()で重なったテーブルの最高zIndexを返す

4. **レイアウト**:
   - ページ全体のスクロールを無効化（overflow: hidden）
   - フッターを非表示
   - 100vh固定で全画面表示

### 学習効果

このシミュレータを使用することで、学習者は以下を体験的に理解できます：

1. **正規化の過程**:
   - 非正規化テーブルから列を分割
   - 適切なテーブルに列を配置
   - 主キーと外部キーの関係を視覚的に確認

2. **データの整合性**:
   - 列を移動してもデータが保持される
   - リレーションが自動的に検出される

3. **データベース設計**:
   - テーブル名の変更
   - 列の配置を試行錯誤
   - 最終的な設計をJSONで保存

### 今後の拡張案

- 列の追加機能（新規列の作成）
- 列名の編集機能
- データ型の変更機能
- リレーションの手動作成・削除
- ER図モードへの切り替え
- SQLスキーマの自動生成とエクスポート

---

## 冬休み課題

### 概要

Pythonのコードトレース問題を記述式で解答するシステムです。変数の値の変化を追跡し、最終的な出力結果を予測する力を養います。

### システムの特徴

1. **記述式解答**
   - テキストボックスに答えを入力
   - 選択式ではなく、自分で答えを考える形式
   - 正解判定は厳密に文字列比較

2. **修了証発行**
   - 全5問正解で修了証を発行
   - 他の問題演習システムと同じ仕組み

3. **段階的な学習**
   - 冬休み課題①から⑥まで6つの課題
   - 各課題5問構成

### ファイル構成

- **問題データ**: `public/questions/winter-break-[番号]/questions.yaml`
- **問題一覧**: `public/questions/index.yaml`に追加
- **動的ルーティング**: `src/pages/quiz/[unit].astro`（記述式対応済み）

### 冬休み課題の作成手順

1. **問題ディレクトリの作成**
   ```bash
   mkdir public/questions/winter-break-01
   ```

2. **問題YAMLファイルの作成**
   `public/questions/winter-break-01/questions.yaml`を作成：
   ```yaml
   id: winter-break-01
   title: 冬休み課題①順次構造
   description: Pythonのコードを読んで、変数の値の変化を追跡し、出力結果を予測する問題です。
   icon: ❄️
   difficulty: easy
   estimatedTime: 10
   category: 冬休み課題
   tags:
     - Python
     - コードトレース
     - 順次構造
   questions:
     - id: q1
       type: text-input
       title: 問題1
       description: |
         以下のPythonコードを実行すると、どんな値が出力されますか？
         ```python
         x = 10
         y = x + 3
         x = y * 2
         print(x)
         ```
       answer: "26"
       explanation: |
         実行の流れ：
         1. x = 10（xは10）
         2. y = x + 3（yは13）
         3. x = y * 2（xは26）
         4. print(x)で26が出力される
       difficulty: easy
       points: 20
   ```

3. **問題タイプ `text-input` の仕様**
   - `type: text-input`：記述式問題
   - `answer`：正解の文字列（厳密に一致）
   - `options`フィールドは不要

4. **index.yamlへの追加**
   ```yaml
   questionSets:
     - binary_conversion
     - algorithms
     - copyright
     - industrial
     - winter-break-01  # 追加
   ```

### 課題一覧

1. **冬休み課題①順次構造**（winter-break-01）
   - 変数の代入と計算を順番に実行
   - 基本的な算術演算

2. **冬休み課題②条件分岐**（winter-break-02）
   - if文の実行順序の理解
   - 条件による処理の分岐

3. **冬休み課題③繰り返し**（winter-break-03）
   - for文、while文の実行回数
   - ループ変数の値の変化

4. **冬休み課題④リスト操作**（winter-break-04）
   - リストの要素の追加・削除
   - インデックスによるアクセス

5. **冬休み課題⑤文字列操作**（winter-break-05）
   - 文字列の結合、スライス
   - 文字列メソッドの使用

6. **冬休み課題⑥関数呼び出し**（winter-break-06）
   - 関数の引数と戻り値
   - 複数の関数の組み合わせ

### 問題作成のポイント

1. **答えの形式を明確に**
   - 数値のみ、文字列のみなど、答えの形式を統一
   - 余計な文字（「です」「ます」など）を含めないように指示

2. **段階的な難易度**
   - 1問目：簡単な計算
   - 2-3問目：やや複雑な計算や変数の再代入
   - 4-5問目：複数の変数を使った計算

3. **解説は簡潔に（重要！⚠️）**
   - **「実行の流れ」のような詳細なステップ説明は絶対に書かない**
   - 詳細に書くと、それがそのまま解答やヒントになってしまう
   - 解説は解答を見た後に理解を深めるための簡潔な説明にとどめる
   - 例：「条件が真なので、if文の中が実行されます。」程度の簡潔さ

---

## 語句スライド（問題演習）

初めて学ぶ人向けに、語句をスライドで1枚ずつ見て、最後に確認問題（通常の問題演習・修了証つき）へ進む仕組み。

- **スライドのデータ**: `src/components/quiz/word-slides-data.ts`（`WORD_DECKS`。1枚＝語句・ひとことで・図・説明・たとえ・シミュレータへのリンク）
- **表示**: `src/components/quiz/word-slides.ts`、`src/styles/word-slides.css`（`ws-` で始まるクラス）
- **ページ**: `src/pages/quiz/words-<分野>-<番号>.astro`（中身は `data-deck` を変えるだけ）
- **確認問題**: `public/questions/words-<分野>-<番号>-check/questions.yaml`
- `?slide=3` で3枚目から開ける。←→キー・左右スワイプでめくれる
- **合格の記録（2026-12-16〜）**：確認問題（`words-〜-check`）で全問正解すると、`joholife:quiz:v1:progress`（共通ルール §4 の形。`src/utils/joholife-storage/quiz-record.ts`）に、名前・合格日時・所要時間・挑戦回数を残す。一覧のスライドの行に ✅ が付き、確認問題の最初の画面の「修了証をもう一度出す」で、解き直さずに何度でも再発行できる（名前は合格したときのまま変えられない。修了証には合格日と発行日の両方を書く）。ほかの選択式の問題演習にも広げるときは `isRecordedQuiz` を変える
- スライドを足したら、`unit-map.ts` の `SCENARIO_OF` にも `{ tool: 'quiz', scenario: '〜-check' }` を足す（テストが確かめる）
- 追加するときは、スライドと確認問題の両方を `public/questions/index.yaml` に追加し、**スライドのIDだけ** `src/components/quiz/unit-map.ts` の `UNIT_MAP` に入れる（確認問題は一覧に出さず、スライドのまとめから進む）
- 選択肢・ヒント・タイトルでは、半角の `:` と引用符（`'` `"`）を使わない（`[unit].astro` の読み込みで切れたり消えたりする）

| スライド | 内容 |
|---|---|
| words-db-1 | データベースのしくみ（テーブル・主キー・外部キー・排他制御など） |
| words-db-2 | 正規化とSQL（関数従属・第1〜3正規形・選択／射影／結合・SELECT・JOIN など） |
| words-da-1 | データの種類と代表値（量的・質的、尺度、代表値、ヒストグラム、グラフの選び方） |
| words-da-2 | データの散らばり（四分位数・箱ひげ図・分散・標準偏差・偏差値） |
| words-da-3 | 2つのデータの関係と検定（相関・回帰・仮説検定・t検定・カイ二乗検定） |
| words-nw-1 | ネットワークと機器（LAN・スイッチ・ルーター・IPアドレス・サブネットマスク・Ping。シナリオ①〜③の予習） |
| words-nw-2 | インターネットにつながるしくみ（DHCP・デフォルトゲートウェイ・NAT・DNS・HTTP など。シナリオ③〜⑤の予習） |
| words-nw-3 | プロトコルの階層とアドレスの計算（TCP/UDP・CIDR・サブネット分割・伝送時間など。シナリオ⑥⑦の予習。**⑦の答えになる /28（16分割）は例に使わない**） |
| words-cr-1 | 情報セキュリティの基本（3要素・脅威と脆弱性・マルウェア・不正アクセス・ファイアウォール・アクセス制御・バックアップ など） |
| words-cr-2 | 暗号のしくみ（暗号化と復号・シーザー暗号・鍵の長さ・共通鍵／公開鍵暗号方式・鍵配送問題・ハイブリッド暗号方式・SSL/TLS・鍵交換。鍵交換シミュレータの sym・pk・hybrid・dh の予習） |
| words-cr-3 | 認証とデジタル署名（認証の3要素・多要素認証・ワンタイムパスワード・パスキー・フィッシング・ハッシュ値・デジタル署名・中間者攻撃・認証局とデジタル証明書。passkey・phish・sig・cert の予習） |
| words-dg-1 | 数と文字の表し方（デジタルとアナログ・ビット・バイトと単位（1KB＝1024B）・2進数・16進数・2の補数・文字コード・Unicode/UTF-8・文字化け） |
| words-dg-2 | 音と画像のデジタル化（標本化・量子化・符号化・サンプリング周波数・音と画像のデータ量・解像度・色深度・RGB・24ビットフルカラー・ラスタ／ベクタ・圧縮（可逆・非可逆・ランレングス・ハフマン）） |
| words-dg-3 | 論理回路（AND・OR・NOT・真理値表・論理式・XOR・NAND/NOR・ド・モルガンの法則・半加算器・全加算器・多数決回路。論理式の書き方は logic-circuits の問題と同じ A・B、A＋B、A̅） |

---

## Pythonシナリオレッスン（試作）

前のプログラミングレッスン（`programming-lessons/`、2026-12-08 削除）は打つ量が多く生徒がうんざりしていたため、シミュレーターのシナリオ機能のPython版として新しく作ったもの。

- トップページの「プログラミングレッスン」のカードは `/python-scenario` を指す（2026-12-07 に付け替え）。前のレッスン（`/programming-lessons`）は 2026-12-08 に削除した

- **ページ**: `/python-scenario`（`?unit=print|variables|input|if|list|for|while|function` で単元を指定）
- **単元・手順・判定**: `src/utils/python-scenario/scenarios.ts`（UI非依存）
- **1行ずつ実行して変数を記録するPython**: `src/utils/python-scenario/tracer.ts` の `TRACER_PY`（ブラウザはPyodide、テストはpython3で同じものを動かす）
- **画面**: `src/components/python-scenario/lab-ui.ts`、`src/styles/python-scenario.css`（`ps-` で始まるクラス）
- **テスト**: `src/utils/python-scenario/__tests__/`（全手順で、模範解答が正解・よくあるまちがいが不正解になることを python3 で確かめる）

方針
- 打つのはその手順の新しい1〜3行だけ。準備の行・日本語の文字列・コメントは、最初から固定行（書き換え不可）として入れておく。固定行もふつうのコードと同じ色で表示し（コメントとまちがえないように）、生徒が打つ行に青い帯をつけて区別する。打つ行に日本語は入れない
- 貼り付け・ドロップ・右クリックはできない（記号の位置を覚えるため）
- 判定は変数の中身と出力で行う（`a, b = b, a` や `x += 1` も正解）。まちがいには `check` が助言の文字列を返す
- 右の「変数の箱」は、前の実行から変わった箱を黄色にする。「1行ずつ」で、各行を実行したあとの箱と出力を見られる
- 進み具合と打った行は、共通ルール §4 の記録（`joholife:python-scenario:v1:progress`、単元＝シナリオ、`state` に `{ done, typed, at }`）に覚える。読み書きは `src/utils/python-scenario/progress.ts`。全手順クリアで `done`。古い `pythonScenarioProgress:v1` は `upgradeOldPython` が写す（レッスン・提出ページ・問題演習の一覧を開いたとき）
- 手順を足すときは `UNITS` に追加する。最後のヒントは `answer` と同じ文字列にする（テストで確かめている）
- 答えを決め打ちできる手順（数字の直書き・`scores[1]` のような場所の決め打ち）には `recheck` をつける。`check` が通ったあと、準備の行を `recheck.before`（行の数は同じ）に差し替えて打った行をもう一度動かし、`recheck.check` が通れば正解（2026-12-20〜）。`judge(step, result, typed, rerun)` の `rerun` は画面・提出ページ・テストがそれぞれ渡す。数字の直書きを見るのは `hardcodes()`（「変数 = 数値」の行と `print(数値)` だけ。`range(3)` や `i + 1` は引っかけない）
- 単元は print → 変数 → input → if → リスト → for → while → 関数。for の最後の手順が、となり同士を比べて入れ替える1周（バブルソートの1回ぶん）
- くり返しの中に書く手順は `start: '    '` で、打つ行に字下げの空白を最初から入れておく
- エディタは、行頭の空白の中では Backspace で字下げ1段（空白4つ）ずつ消える。Tab は次の4の倍数まで空白を入れ、Shift+Tab で1段戻す。字下げ1段ごとに細い縦線を出し、ツールバーに「この行の字下げ」を表示する
- if の単元の最初の3手順は字下げの練習（Tab で字下げ／: のあとで Enter の自動字下げ／Backspace で戻して if の外に書く）
- 字下げ・コロン・全角まわりのエラーは `explainError` が直し方つきで説明する。Python 3.11（Pyodide）は全角の `：` を「: がない」と言うため、エラーの行に全角の記号があれば `TRACER_PY` で全角のエラーに置き換える
- 記録する変数は、いちばん外側（モジュール）のものだけ。関数の中の変数は箱に出ない
- input() で入力した文字は出力に書き出さない（print と2重に見えるため）。`TRACER_PY` が `inputs`（出力のどこで入力したか）を返し、結果欄に「⌨️ Jun（入力したもの）」と色を変えて見せる
- 「▶ 実行」ボタンはエディタのすぐ下（結果の上）。上から「打つ → 実行 → 結果」の順に並べる
- PC（861px〜）では、エディタにカーソルを置くときにページをスクロールさせない（`focus({ preventScroll: true })`）。手順を切り替えたら「やること」が見える位置まで戻す。スマホは `cm.focus()` のまま（エディタが見える位置までスクロールする）
- 修了証：レッスンの「💾 修了証用に保存」で単元ごとのJSON（`simulator: 'python-scenario'`）を出し、問題演習の `/quiz/python-lesson-<番号>`（カテゴリ `python-lesson`）に提出する。この端末に自動保存された記録（`joholife:python-scenario:v1:progress`）でも判定できる。判定（`src/utils/python-scenario/submission.ts`）は完了の印を信じず、打った行で全手順を Pyodide で実行し直して `judge` を通るか確かめる。課題の一覧は `src/utils/python-scenario/tasks.ts`、提出画面は `src/components/quiz/python-lesson-submit.ts`
- 単元を足したら、`pages/quiz/python-lesson-<番号>.astro`・`public/questions/index.yaml`・`components/quiz/unit-map.ts` の `python-lesson` の `order` にも追加する

## ファイル提出型の問題演習の共通部品（2026-12-16〜）

「シミュレータの保存JSONを提出 → 判定と解説 → 修了証」の画面は、ページごとにコピーせず、次の部品を使う。今はデータベース正規化課題①〜③とネットワークシナリオ課題①〜⑦が使っている（ネットワーク構築課題①〜⑦は、まだ前の作りのまま）。

- **画面**：`src/components/quiz/file-quiz.ts` の `mountFileQuiz(要素, 課題, { simulatorName, judgeFile, judgeErrorMessage, local })`。`local` を渡すと「この端末の記録で判定」が出る
- **外枠**：`src/components/quiz/FileQuizShell.astro`（読み込み中の表示・色の設定・修了証の保存処理）
- **修了証**：`src/components/quiz/basic-certificate.ts`（800×600。ネットワーク構築課題と同じ絵柄）
- **データベース正規化課題**：課題文・解説は `src/components/quiz/db-normalization-tasks.ts`、判定は `src/utils/database-simulator/normalization-judge.ts`（UI非依存・テストあり）、つなぎは `db-normalization-submit.ts`。ページ（`src/pages/quiz/database-normalization*.astro`）には課題のIDだけを書く
- lint は `tsconfig.file-quiz.json`

## ネットワーク構築シミュレータのシナリオモード（2026-12-16〜、①〜⑦）

DB正規化と同じように、本体（`public/network-simulator/scripts/core/network-simulator.js`）の外からかぶせる。**ふだんはフリー状態で開く**。シナリオで始まるのは、問題演習のリンク（`?scenario=pc-lan&from=quiz`・`?scenario=trouble&from=quiz`）から開いたときだけで、`from=quiz` のない `?scenario=` は無視する（2026-12-16 ジュンさんの方針）。自分で選んだシナリオはURLに書かず、再読み込みのときだけ同じタブの sessionStorage（`networkScenarioPick`）から戻す。

- **シナリオのデータと判定**：`public/network-simulator/scripts/scenario/net-scenarios.js`（`NET_SCENARIOS` に足すだけ）。手順は `check(net)`（構成を見る。`net` は保存JSONと同じ形）か `ping(net, { ok, from, to })`（Pingの結果を見る） か `http(net, { ok, from, to, host })`（HTTP通信の結果を見る。`host` は名前で送ったときの名前）のどれか1つ。`advise(net)` を足すと、`check` の手順でまだできていないときに助言を出せる。上から順番に進み、一度クリアした手順は戻らない（途中でつなぎ方を変えるため）
- **画面**：`scripts/scenario/scenario-mode.js`、`styles/scenario.css`（`nsc-`）。本体に「変わった」の合図がないので、`buildSaveData()` を0.4秒おきに見比べて判定・記録する。Pingの結果は `animatePingWithPath`・`animatePingErrorByReason` を、HTTPは `executeHTTPToTarget` と `httpResponseSent`（`httpResponseReceived` は実際には出ない）を、名前解決は `executeDNSResolutionWithAnimation` を使って受け取る。届かないときは応答が来ないので、先に本体の `findHTTPProblem` で調べて失敗として扱う
- **シナリオのための本体の変更**：`saveNetwork` から `buildSaveData()`、`loadDroppedFile` から `applySaveData(data)` を切り出しただけ（動きは同じ）。「読込」ボタンのファイルも `loadDroppedFile` を通る
- **端末の記録**：`src/utils/network-simulator/progress.ts`。シナリオは `joholife:network-simulator:v1:progress`（`state` は保存JSONと同じ形＋`scenario`）、フリー状態は `…:v1:free`（`{ savedAt, state }`、「クリア」で空になる）
- 保存したJSONを「読込」すると、シナリオの保存ならその続きから、それ以外はフリー状態で開く
- `public/network-simulator/` のファイルを変えたら、`src/pages/network-simulator.astro` の `ASSET_VERSION` を上げる
- **シナリオ**：①`pc-lan` ②`trouble` ③`two-lan` ④`web-server` ⑤`dns`（④を終えた形から始める。`exercises/network-scenario-dns.json`）⑥`http-tcp`（空から始める）⑦`subnet`（/28。**答えの数値は手順・ヒント・助言に書かない**。テストが確かめる）
- **本体の通信の判定**（2026-12-16 に直した）：DHCPで配るサブネットマスクは、つながっているLANの設定を使う（`requestDHCPAddress`）。デフォルトゲートウェイは、ルーターの「送信元がつながっている端子」のアドレスと比べる（`getRouterAddressFacing`）。同じネットワークのアドレスでも、間にルーターがあれば届かない（`checkNetworkReachability`。⑦の最後の手順で使う）。HTTPも、Pingと同じ調べ方（`findHTTPProblem`）で届かなければ失敗を出す。シナリオ側も `findHTTPProblem` を使う。⑦は計算の練習なので、DHCPを使わず固定IPで設定させる
- **問題演習**：ネットワークシナリオ課題①〜⑦（`/quiz/network-scenario-lan`・`-trouble`・`-two-lan`・`-web-server`・`-dns`・`-http-tcp`・`-subnet`）。解説は合格してから出す（`explainAfterPass`）。課題文・解説は `src/components/quiz/network-scenario-tasks.ts`、判定は `src/utils/network-simulator/submission.ts`、画面は共通部品の `file-quiz.ts`。この端末の記録か保存JSONで、シナリオを終えたかを判定する。シナリオを足したら、課題・ページ・`index.yaml`・`unit-map.ts` にも足す（テストが確かめる）
- 前からあるネットワーク構築課題①〜⑦（`/quiz/network-construction*`・`network-troubleshooting`）は、2026-12-16 に全部一覧から外した（ページと問題データは残しているが、どこからもリンクしていない）。前の作りのまま（保存JSONの構成の形で判定）
- 「ネットワーク基礎①②」（`network1`・`network2`）は 2026-12-16 に削除した（試作だったため。代わりが語句スライド words-nw-1〜3 と確認問題）。IDは使い回さない
- テスト：`src/utils/network-simulator/__tests__/`

## トランザクションシミュレーター（2026-12-09〜）

`/transaction-simulator`。🛒 排他制御（ネットショップの同時購入）と 🏦 障害回復（銀行の振込）を操作して体験する。データベース単元の続き（正規化・SQLのあと）。

- **動き（UI非依存・テストあり）**：`src/utils/transaction-simulator/`
  - `shop.ts`：排他制御。Aさん・Bさんが「在庫を確かめる → 支払い処理（`payTicks` こま）→ 在庫を1減らす」。ロックありは確かめる前にロック、待ちは `waiting`。2人が相手のロックを待つとデッドロック（`cancel()` で片方をロールバック）。1こまの中は A → B の順に進む（毎回同じ結果）
  - `bank.ts`：障害回復。こまごとに「ログ（更新前・更新後）→ データベース」。⚡システム障害はデータベースが残る → ロールバック、💥ディスク故障はデータベースが読めない → バックアップから戻す → ロールフォワード。`summary().consistent` は「COMMITした振込だけが反映されているか」
  - `scenarios.ts`：シナリオ①〜⑤（`no-lock`・`lock`・`deadlock`・`rollback`・`rollforward`）。手順は `do`（`check(ctx)`／`advise(ctx)`）と `quiz`（選択肢・正解は1つ・まちがいには `why`）。上から順番に進む
  - `record.ts`：シナリオの記録（共通ルール §4、`joholife:transaction-simulator:v1:progress`）・保存JSON（`simulator: 'transaction-simulator'`）・提出の判定。`tasks.ts`：問題演習の課題一覧
- **画面**：`src/components/transaction-simulator/lab-ui.ts`、`src/styles/transaction-simulator.css`（`tx-` で始まるクラス、見せ方はデータ分析にそろえた）、ページ `src/pages/transaction-simulator.astro`
  - 選ぶ問題は作業台の上に出し、選択肢は開くたびに並べかえる。正解したら説明と「次へ」。クリアした手順は押すと見直せる
- **問題演習**：`/quiz/transaction-1`〜`5`（`src/pages/quiz/transaction-*.astro`、提出画面 `src/components/quiz/tx-submit.ts`、修了証はSQLシナリオ課題と同じ形で「問題でまちがえた回数」を印字）。この端末の記録かJSONファイルで判定
- テスト：`src/utils/transaction-simulator/__tests__/`（エンジンの動き・全シナリオの通し・記録と提出）。lint は `tsconfig.transaction-simulator.json`

## 豆電球の合図シミュレータ（2026-12-17〜）

`/bit-signal`。豆電球をタップしてつけたり消したりし、光り方を合図にする。電球を1個増やすと合図の数が2倍になることを体験してから、「電球1個分＝ビット」「0と1の並べ方＝2進数」と名前をつける。デジタル化の単元の入口（語句スライド words-dg-1 の前）。

- **動き（UI非依存・テストあり）**：`src/utils/bit-signal/`
  - `board.ts`：電球の並びと見つけた合図。電球は左に足す（2進数の桁と同じ向き）。`patternCount(n)=2**n`、`minBulbs(need)`、`allPatterns(n)`。表に出す数は、全部見つけたか全部見たものだけ（`known()`）
  - `scenarios.ts`：シナリオ①〜④（`make-signals`・`count-patterns`・`count-bulbs`・`bit-name`）。手順は `do`（操作）・`quiz`（選ぶ）・`num`（数を書く。全角・「通り」「個」もOK）・`bulbs`（電球の数を変えて「✅ 電球○個で答える」）。③の17パターンは、4個と答えると「あと1パターン足りません」
  - `record.ts`：シナリオの記録（`joholife:bit-signal:v1:progress`）・保存JSON（`simulator: 'bit-signal'`）・提出の判定
- **画面**：`src/components/bit-signal/lab-ui.ts`、`src/styles/bit-signal.css`（`bs-` で始まるクラス、作りはトランザクションにそろえた）、ページ `src/pages/bit-signal.astro`。「👀 全部の光り方を見る」は左の電球で半分に分けて「前の合図×2」を見せる（8個の256通りまで全部並べる。7個からは小さい丸で詰め、2→4→…と2倍になってきた数を大きく出す）
- **問題演習**：`/quiz/bit-signal-1`〜`4`（`src/pages/quiz/bit-signal-*.astro`、課題文 `src/components/quiz/bit-signal-tasks.ts`、提出 `bit-signal-submit.ts`、画面は共通部品の `file-quiz.ts`）。デジタル化カテゴリの先頭。語句スライド①の「ビット」に「やってみる」リンクがある
- テスト：`src/utils/bit-signal/__tests__/`（2倍・必要な電球の数・全シナリオの通し・まちがいの助言・記録と提出）。lint は `tsconfig.bit-signal.json`

## 情報の仕分けシミュレータ（2026-12-18〜）

`/info-sort`。第1章（情報社会）の復習用。カードをタップして箱をタップで仕分け、「✅ 答え合わせ」で確かめる。授業の導入はロイロノートで行い、こちらは家で見直す用。
- シナリオ①「モノ？ 情報？」（`thing-or-info`）：モノ／情報の仕分け→残存性・複製性・伝播性の問題→性質の仕分け→境目の例（両方の面がある）。②「メディアを3つに仕分けよう」（`media-kind`）：表現・伝達・記録メディアの仕分けと、スマートフォン・新聞・写真など境目の例（`ok` に複数の箱、`note` で理由）
- シナリオ③「コミュニケーションの形を表に置こう」（`comm-forms`、2026-12-22〜）：「その場で／時間をずらして」の仕分け→同期・非同期の名前→「同期・非同期×対面・リモート」の2×2の表に置く→電話・インターネットで変わったマス（メディアの発達・DX）→LINE・交換ノートなど使い方でマスが変わる例→休校の授業でマスを選ぶ。2×2は手順の `grid`（`cols`・`rows`。`bins` は上の行の左から右の順）で表に並べる（`lab-ui.ts` の `gridHtml`、見た目は `sr-grid`。行の見出しはたて書き）
- シナリオ④「その使い方、セーフ？ アウト？」（`rights-and-ip`、2026-12-22〜）：肖像権・プライバシーの権利・パブリシティ権（写真をのせる前にOK→3つの権利に仕分け、境目は有名人のカフェの写真→パブリシティ権の理由）→著作権のセーフ／アウト（私的使用・授業・引用・非営利の演奏はセーフ、アイコン・グループLINE・映画館の撮影・違法ダウンロードはアウト）→引用のルール→著作権は作ったときに生まれる→産業財産権の4つ（期間つき）→登録しなくても守られるのは著作権。問題演習は `info-sort-4`（「情報モラル」の先頭。既存の知識問題 copyright・industrial・portrait の前に置いた）
- シナリオ⑤「伝わる形に整理しよう」（`organize-info`、2026-12-22〜、第2章 情報デザインの入口）：並べ方がないと探せない→整理の5つの基準（場所・五十音・時間・分類・大きさ＝LATCH）の仕分け（境目はスマホのアプリ）→目的に合わせて並べ替える→路線図で抽象化→抽象化・可視化・構造化の仕分け（境目は色分けした路線図）→お知らせを見出しで直す→情報デザインとは。問題演習は `info-sort-5`（新しいカテゴリ「情報デザイン」`info-design`）。5つの箱は `sr-bins-5`（PCは3列、900px以下は2列）
- シナリオ⑥「見ただけで伝わる形と色」（`pictogram-color`、2026-12-22〜、第2章）：ことばがわからなくてもピクトグラム→色の意味（JISの安全色：赤＝禁止・停止・防火、黄＝注意、緑＝安全・避難、青＝指示・案内）の仕分け→色だけで塗り分けたグラフを直す→だれにでも伝わるかの仕分け（境目はピクトグラムだけの案内）→カラーユニバーサルデザイン→文化祭の案内図。問題演習は `info-sort-6`「情報デザイン②見ただけで伝わる形と色」
- シナリオ⑦「だれにでも使いやすい形」（`universal-design`、2026-12-24〜、第2章）：シャンプーボトルのきざみ→バリアフリー（あとから障壁を取りのぞく）とユニバーサルデザイン（はじめからだれにでも）の仕分け（境目は駅のエレベーター）→UDの考え方（ロナルド・メイス・7原則）→見ただけで使い方がわかるかの仕分け（境目は「≡」ボタン）→シグニファイア→代替テキストとアクセシビリティ→文化祭のウェブページ。問題演習は `info-sort-7`「情報デザイン③だれにでも使いやすい形」
- **動き（テストあり）**：`src/utils/info-sort/`（`scenarios.ts`・`record.ts`。記録は `joholife:info-sort:v1:progress`、保存JSONは `simulator: 'info-sort'`）
- **画面**：`src/components/info-sort/lab-ui.ts`、`src/styles/info-sort.css`（`sr-` で始まるクラス、作りは豆電球の合図にそろえた）、ページ `src/pages/info-sort.astro`
- **問題演習**：`/quiz/info-sort-1`〜`7`（課題文 `info-sort-tasks.ts`、提出 `info-sort-submit.ts`）。「情報社会」カテゴリ
  - 一覧に出る名前は、カテゴリの中で番号が続くようにつける（2026-12-22 ジュンさんの方針）。情報社会は「情報の仕分け①〜③」、情報モラルの `info-sort-4` は「権利の仕分け：その使い方、セーフ？ アウト？」、情報デザインの `info-sort-5` は「情報デザイン①伝わる形に整理しよう」、`info-sort-6` は「情報デザイン②見ただけで伝わる形と色」、`info-sort-7` は「情報デザイン③だれにでも使いやすい形」（第2章を足したら④と続ける）。シミュレータの中のシナリオ名は①〜⑤のまま
- テスト：`src/utils/info-sort/__tests__/`。lint は `tsconfig.info-sort.json`

## データ分析⑭「自分で問いを立てて分析しよう」（2026-12-11〜）

`/data-analysis?scenario=my-research`。用意したデータ（SSDSE-E・B・C）から生徒が自分でテーマを決め、仮説→調べ方→分析→わかったこと→考察を書き、A4（縦）1枚のレポート画像にまとめる。正解はないので修了証・問題演習はない（成果物のレポートをロイロノートなどで提出し、先生がルーブリックで見る）。個人で取り組む。

- **書いたこと・結果・手順**（UI非依存・テストあり）：`src/utils/data-analysis/research.ts`。文字数の上限（`LIMITS`、A4に収めるため）と下限、`researchStep`（書いたか・入れたかで進む）、レポートの中身 `reportBlocks`
- シナリオの種類は `kind: 'research'`（`scenarios.ts`）。`samples` に使えるデータを並べる。セッションでは `isResearch`／`freeLike`（予想なしで結果を見せる＝自由モードと同じ見せ方）、`research`（保存JSONの `research`）、`chooseMethod`・`addResult`（2つまで）・`completeResearch`
- **画面**：`lab-ui.ts` の「⑭自分で問いを立てて分析する」の部分と、ページの `#da-rs-top`（テーマ・仮説・調べ方）・`#da-rs-bottom`（結果・わかったこと・考察・仕上げ）。見た目は `data-analysis.css` の `da-rs-`
- 「この結果をレポートに入れる」で、グラフを決まった大きさ（500×360）で描き直したSVGと数値を記録に入れる（`chartSvg`）。データ本体は入れない
- **レポート画像**：`src/components/data-analysis/report-image.ts`（1240×1754＝A4・150dpi）。全部が1枚に収まるように文字の大きさを選び、グラフは残りの高さに合わせる。保存は `downloadCertificateImage`。組・番号・名前は `joholife:common:v1:student-name` から読み書きし、保存JSONには入れない
- 「完成」は全部書けたら押せる。完成した後も書き直せる（書き直したら保存し直す）

### SSDSE-B・E と行の絞り込み
- `public/data/ssdse/` に SSDSE-B-2026（県別推移、47都道府県×2012〜2023年度）・SSDSE-E-2026（都道府県の基本データ）を手を加えずに置いた。単位は `prefUnit`（項目名から確かにわかるものだけ）
- 同じ都道府県が何行もあるデータ（B）は、`csv.ts` の `filterOptions`／`applyFilter` で「年度を1つ」か「都道府県を1つ」に絞り込む（`#da-filter`）。B を読み込むと、まずいちばん新しい年度に絞り込む。絞り込みはセッションの `rowFilter`（保存JSONにも入る）。`dataset` は絞り込んだもの、`ui.full` が絞り込む前のもの
- 散布図の横軸が「年度」のときは、年の順に線でつなぐ（移り変わりが見えるように）。年度の目盛りは3桁区切りにしない

## 提出ページの「この端末の記録」

シナリオを自動保存しているものは、提出ページで JSON ファイルのほかに「この端末の記録で判定」もできる（同じドメインなので localStorage をそのまま読む。共通ルール §6）。
- Pythonシナリオレッスン：`joholife:python-scenario:v1:progress` の単元の記録を `buildSaveData` で保存JSONと同じ形にして判定
- データ分析：`Autosave`（`joholife:data-analysis:v1:progress` の `state.session`）を、保存JSONと同じものとして判定
- 鍵交換シミュレータ：シナリオの課題は `joholife:key-exchange:v1:progress` の `state`、自由モードの課題は `joholife:key-exchange:v1:free` の `state`（どちらも `KeyLab.toJSON()` と同じ形。`src/utils/key-exchange-simulator/local-record.ts`）
- パリティ：操作の記録（`joholife:parity-check:v1`）を `buildSave` で保存JSONの形にして判定
- DB正規化シミュレータ：`joholife:database-simulator:v1:progress` のそのシナリオが `done` なら合格（`readDbRecord`）。途中なら止まっている手順を伝える。正規化①〜③の提出ページ（`database-normalization*.astro`）は、ファイルのときは今までどおりテーブルの形で判定し、この端末の記録のときはシナリオを終えたかで判定する。SQL④〜⑥は `sql-scenario-submit.ts` の `validateLocalRecord`
- トランザクションシミュレーター：`joholife:transaction-simulator:v1:progress` のそのシナリオの `state`（保存JSONと同じ形）で判定（`validateTxLocal`）
- 豆電球の合図シミュレータ：`joholife:bit-signal:v1:progress` のそのシナリオの `state`（保存JSONと同じ形）で判定（`validateBitLocal`）
- 情報の仕分けシミュレータ：`joholife:info-sort:v1:progress` のそのシナリオの `state`（保存JSONと同じ形）で判定（`validateSortLocal`）
