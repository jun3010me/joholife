# SSDSE（教育用標準データセット）

このフォルダのCSVは、独立行政法人統計センターが公開している教育用標準データセット（SSDSE）を、**手を加えずにそのまま**置いたものです（文字コードもShift_JISのまま）。

- 出典：独立行政法人統計センター（https://www.nstac.go.jp/use/literacy/ssdse/）
  - SSDSE-家計消費（SSDSE-C-2026）
  - SSDSE-県別推移（SSDSE-B-2026）
  - SSDSE-基本素材（SSDSE-E-2026）
- 利用条件：統計センターのサイトポリシー（政府標準利用規約 第2.0版に準拠、CC BY 4.0 互換）に従います。じょうほうらいふ本体のライセンス（CC BY-NC-SA）とは別です。
- 単位や項目の定義は、上記ページの「SSDSEの解説」を参照してください。

データ分析ページ（/data-analysis）では、読み込み時に出典を表示しています。年版を更新するときは、ファイルを差し替えて `src/utils/data-analysis/scenarios.ts` の `SAMPLES` を書き換えてください。
