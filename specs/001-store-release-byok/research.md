# Research: Chrome ウェブストア無料版の公開準備と BYOK エンジン移行

確認日: 2026-12-07。出典は Gemini API の公式ドキュメント（`ai.google.dev` は `aistudio.google.com/docs/` へ転送される）。

## R1. 使うモデル

- **Decision**: `gemini-3.5-flash-lite` を定数で固定する（`gemini-api.js` の1か所）。2026-12-16 に `gemini-4-hydrogen` から差し替えた（下の「実測」）
- **Rationale**: モデル一覧で新規プロジェクト向けの推奨に名前が挙がり、動画理解の REST 例もこのモデル宛てで書かれている
- **Alternatives considered**: `gemini-3.5-flash-lite`（Stable の表示があり推奨にも並ぶ。Hydrogen が無料枠で使えなかった場合の差し替え先）／`gemini-flash-latest`（別名。向き先が変わると無料枠の有無も変わる）
- **未確認**: Gemini 4 系には Stable/Preview の表示が無い。無料枠で使えるか・上限（RPM・RPD）はモデル一覧に無い（AI Studio のレート制限画面にある）。quickstart Q3 で利用者のキーで実測し、使えなければ `gemini-3.5-flash-lite` へ定数を差し替える
- **実測（2026-12-16・ストア公開版 1.0.0）**: 同じキーで `gemini-4-hydrogen` は 503 `UNAVAILABLE`（"This model is currently experiencing high demand"）、`gemini-3.5-flash-lite` は 200。設定ページのテストが通らなかったため、1.0.1 で flash-lite に替えた

## R2. 動画の渡し方

- **Decision**: `POST /v1beta/models/{model}:generateContent`、ヘッダ `x-goog-api-key`、本文 `{"contents":[{"parts":[{"text": <指示文>}, {"file_data": {"file_uri": "https://www.youtube.com/watch?v=<id>"}}]}]}`
- **Rationale**: 公式の REST 例と同じ形。URL は検証済みの動画 ID から組み立て直す（利用者の入力 URL をそのまま送らない）
- **制約（公式記載）**: 公開動画のみ（非公開・限定公開は不可）／無料枠は1日あたり YouTube 動画 8 時間まで／YouTube 入力はプレビュー機能で「料金・上限は変わりうる」／既定の解像度で約 100 トークン/秒（1 時間で約 36 万トークン）
- **見送り**: メディア解像度を下げる設定。`generateContent` で全体にかける項目名がドキュメントで確認できなかった（項目ごとの `resolution` は Interactions API の例のみ）。未確認の項目を送ると全要求が 400 になりうるため使わない。長い動画が上限で失敗した場合は「利用上限超過」または「要約できない」として表示する

## R3. 失敗の分類

- **Decision**: HTTP ステータスを主に、本文の文言を従に分類する（`api-error.js`）

| 条件 | 分類コード | 小窓・設定ページの表示 |
| :--- | :--- | :--- |
| 401、または 400 で本文に `API key` / `API_KEY` を含む | `INVALID_KEY` | キーが無効 |
| 403 | `KEY_DENIED` | キーに権限が無い（無効化・漏えい報告・地域など） |
| 429 | `QUOTA` | 利用上限に達した。時間をおいて再試行 |
| その他の 400・404 | `VIDEO_UNSUPPORTED` | この動画は要約できない（非公開・長すぎる等） |
| 200 だが本文の候補が無い・テキストが空（安全フィルタ等） | `VIDEO_UNSUPPORTED` | 同上 |
| 500・502・503・504（モデルの混雑など） | `UNAVAILABLE` | 混雑している。時間をおいて再試行（2026-12-16 追加。それまでは `NETWORK` で「接続できない」と出ていた） |
| その他のステータス・`fetch` の例外（オフライン等） | `NETWORK` | 通信エラー |
| 中断（120 秒） | `TIMEOUT` | 時間切れ |

- **Rationale**: エラー本文の形はドキュメント間で一致しない（`api-errors` は Interactions API の `{"error":{"code":"authentication",...}}`、トラブルシューティングは `403 PERMISSION_DENIED` 等）。ステータスは両方で一貫しているため主にする。旧来の「無効なキー＝400」にも本文の文言で対応する
- **Alternatives considered**: 本文の `status`/`reason` 文字列だけで分類（形が API 系統で違うため不採用）
- **未確認**: `generateContent` で無効なキーを送ったときの実際のステータス（401 か 400 か）。quickstart Q2 で確かめ、どちらでも `INVALID_KEY` になることをテストで固定する
- 自動の再試行はしない（個人版 FR-017 を維持）

## R4. 「テスト」ボタンの問い合わせ

- **Decision**: 本番と同じモデルへ、短い文（`"Reply with OK."`）の `generateContent` を1回送る。上限 15 秒
- **Rationale**: `GET /v1beta/models` はキーの存在しか確かめず、無料枠の可否・モデルの利用可否は確かめないとドキュメントに明記されている。本番と同じ経路を1回通すほうが、「テストは通ったのに要約が失敗する」を減らせる。消費は1要求（無料枠の範囲）
- **Alternatives considered**: `models.list`（上記の理由で不十分）

## R5. service worker の延命

- **Decision**: 要約中だけ 25 秒ごとに `chrome.runtime.getPlatformInfo()` を呼ぶ処理を `keep-alive.js` に置く（gemini-tab.js の既存実装を移す）
- **Rationale**: 個人版 ST2 で「停止は実測で起きなかったが念のため残す」と決めた処理。応答に最大 120 秒かかる `fetch` の間に service worker が止まると、結果の出し先が失われる。待機中の `fetch` だけで延命されるかは確かめていない
- **Alternatives considered**: 延命しない（未確認のまま外すと、長い動画でだけ再現する不具合になる）

## R6. 表示文言の多言語化

- **Decision**: `chrome.i18n`（`_locales/<lang>/messages.json`、`default_locale: "en"`）。manifest の名前・説明は `__MSG_extName__` / `__MSG_extDescription__`
- **Rationale**: Chrome の標準機構で、ストアの掲載ページも `_locales` の名前・説明を言語ごとに表示する。コンテンツスクリプト・service worker・拡張機能のページのどこからでも `chrome.i18n.getMessage` が使える
- **固定する性質**: en と ja のキー集合が一致する／ソースで使うキーがすべて en に在る／`src/` の文字列リテラルに日本語が残らない（コメントは除く）。いずれもテストで機械的に確かめる（SC-003）
- **要約の出力言語**: 設定の値（`en` / `ja`）。未設定時は `chrome.i18n.getUILanguage()` が `ja` で始まれば `ja`、それ以外は `en`（Q2 = B）

## R7. 出力形式の区切り

- **Decision**: 英語・日本語とも、区切りの行は「【詳細】」のまま（`parse-summary.js` を変えない）
- **Rationale**: 既存のパーサとテスト（個人版の実測に基づく）をそのまま使える。区切りは表示されない（分割で除かれる）
- **未確認**: 英語の指示で、モデルが「【詳細】」の行を守るか。守らない場合も全文表示（`raw`）になるだけで情報は欠けない。quickstart Q4 で確かめる

## R8. 権限

- **Decision**: `permissions` は `contextMenus`・`storage` だけにする（`tabs` を外す）。`host_permissions` は `https://www.youtube.com/*`・`https://generativelanguage.googleapis.com/*`
- **Rationale**: `tabs` は Gemini のタブを探して操作するために使っていた。`chrome.tabs.sendMessage` と `tab.id` の参照には `tabs` 権限は要らない（`tabs` が加えるのは url・title 等の参照）。審査で説明する権限を減らせる
- **確認方法**: ストーリー2の後、quickstart Q1 で右クリックの2経路と小窓が動くことを確かめる

## R9. アイコン

- **Decision**: `tools/make-icons.mjs`（Node 標準の `zlib` で PNG を書き出す）で、角丸の四角に「3本の横線（要約を表す）」の簡素な図案を 16/32/48/128 で生成し、生成物をコミットする
- **Rationale**: 外部の画像ツール・パッケージに依存せず、無人で再生成できる。商標（YouTube の再生ボタン・Gemini のロゴ）を含めない（FR-003）
- **Alternatives considered**: SVG から変換（変換ツールへの依存が増える）／手描き（無人で走らせられない）

## R10. 個人版のキャッシュ

- **Decision**: キャッシュのキーを `summary.<lang>.<videoId>` に変える。旧キー `summary.<videoId>` は読まず、移行もしない
- **Rationale**: 公開版の利用者には旧キャッシュが無い。個人版の利用者（1名）は再要約が1回走るだけ。移行処理は一度きりのコードになる
- **Alternatives considered**: 旧キーを ja として読む（使い捨てのコードとテストが増える）

## R11. プライバシーポリシーに書く Google 側のデータの扱い

- 「Gemini API 追加利用規約」（2026-03-23 施行）の Unpaid Services の節: 無料枠では、送った内容と応答が Google の製品・機械学習技術の改善に使われ、人の目で確認されることがある。機密・個人情報を送らないよう求めている。有料枠では改善に使わない
- PRIVACY.md では、この規約へのリンクを示し、「無料枠では入力（動画の URL と指示文）と要約が Google の改善に使われうる」と書く（FR-004）。拡張機能が送るのは公開動画の URL と固定の指示文だけで、利用者の個人情報は含めない
