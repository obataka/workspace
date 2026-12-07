# Quickstart（検証の手順）

## 自動（毎タスク・無人で可）

```sh
cd youtube-summary-ext && node .claude/verify.mjs
```

- 期待: 既存 52 件＋追加分がすべて pass、manifest が JSON として読める、exit 0
- 外部 API へは通信しない（`fetch` は模擬）

## 手動（ストーリー検収時・利用者が行う）

前提: `chrome://extensions` で `youtube-summary-ext/` を「パッケージ化されていない拡張機能」として読み込む。Q2〜Q4 は利用者自身の無料キー（Google AI Studio）を使う。**実際に Gemini API へ要求を送る**（無料枠の範囲で1〜数回）。

| # | 手順 | 期待 |
| :--- | :--- | :--- |
| S1-1 | Chrome の表示言語を英語にして読み込む | 管理画面の名前・説明・アイコンが英語版で出る |
| S1-2 | 表示言語を日本語にして再起動 | 日本語で出る |
| S1-3 | `store/`・`PRIVACY.md`・`icons/` を見る | 掲載に必要な提出物が揃っている（spec SC-007） |
| Q1 | 拡張機能の詳細画面で「サイトへのアクセス」を見る。あわせて「エラー」欄を見る | YouTube と generativelanguage.googleapis.com の2つだけ（SC-002）。エラー欄に `could not restrict storage access` が無い（無ければ storage.local の setAccessLevel が効いている） |
| Q0 | Q2〜Q4 を、キーを持っていない状態から時間を計って通す（AI Studio でのキー作成を含む） | 最初の要約の表示まで5分以内（spec SC-001） |
| Q2 | キー未設定で動画を右クリック → 要約 | 小窓に未設定の案内と「設定を開く」。押すと設定ページが開く |
| Q2b | 設定ページで、でたらめなキーを入れてテスト | 「キーが無効」（無効キーの実際のステータスをメモし、research R3 の未確認を閉じる） |
| Q2c | 設定ページの Google AI Studio へのリンクを押す | キーの作成画面が開く（リンク先 `https://aistudio.google.com/apikey` は実機で未確認） |
| Q3 | 正しいキーを保存してテスト | 「使用可能」（`gemini-4-hydrogen` が無料枠で使えなければ、R1 のとおり `gemini-3.5-flash-lite` へ差し替える） |
| Q4 | 英語・日本語それぞれで短い公開動画を要約 | 要点3行と「詳細」が出る（英語で区切りが守られず全文表示になったら R7 を見直す） |
| Q5 | 同じ動画をもう一度 | すぐに表示（再生成なし）。出力言語を切り替えると別に生成される |
| Q6 | 一覧・再生中の独自メニュー・Shift＋右クリックの3経路 | 個人版と同じに動く（R8 の `tabs` 削除の確認） |

ストアへの提出（開発者登録・スクリーンショットの撮影・審査）は範囲外。`store/screenshots.md` の手順で利用者が行う。
