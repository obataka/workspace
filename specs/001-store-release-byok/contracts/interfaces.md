# Contracts（拡張機能の内部の境界と、Gemini API との境界）

## C1. エンジン（`src/background/engines/engine.js`）

```text
summarize(videoUrl: string, options: {apiKey: string, language: "en"|"ja", timeoutMs: number, fetch?: typeof fetch}) => Promise<string>
testKey(apiKey: string, options?: {timeoutMs?: number, fetch?: typeof fetch}) => Promise<void>
```

- 成功: 応答の `candidates[0].content.parts[*].text` を連結した文字列（分割前）
- 失敗: `EngineError(code, message)`。`code` は C4 のいずれか。`message` は開発者向けの英文で、API キーを含めない
- `videoUrl` は呼び出し側（`summary-flow`）が検証済みの動画 ID から `https://www.youtube.com/watch?v=<id>` の形に組み立て直して渡す。`gemini-api` は受け取った値をそのまま `file_uri` に入れ、URL を解釈しない
- `fetch` は差し替え可能（テストで模擬する）。既定は `globalThis.fetch`
- `timeoutMs` 経過で `AbortController` により要求を中断し、`TIMEOUT` を投げる

## C2. Gemini API への要求（research R2）

```text
POST https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent
Header: content-type: application/json, x-goog-api-key: <apiKey>
Body:   {"contents":[{"parts":[{"text": buildPrompt(videoUrl, language)}, {"file_data":{"file_uri": <videoUrl>}}]}]}
```

- キーはヘッダで送り、URL のクエリに入れない（URL はログ・エラーに残りやすいため）
- `testKey` は `parts` が `[{"text":"Reply with OK."}]` だけの同じ要求

## C3. メッセージ

| 向き | 形 | 備考 |
| :--- | :--- | :--- |
| content → SW | `{type:"summarize", url}` | 既存（player-menu.js） |
| content → SW | `{type:"open-options"}` | 新規。送り手の検証は `summarize` と同じ（トップフレーム・youtube.com） |
| SW → content | `{type:"overlay-update", event}` | 既存。`event` に `error` の `code`・`action` を追加 |

`event` の `error`: `{type:"error", requestId, code, message, action}`。`message` は SW が `chrome.i18n.getMessage` で現在の表示言語に変換した文。

## C4. 失敗の分類コード

| code | 発生源 | 小窓のボタン |
| :--- | :--- | :--- |
| `NO_API_KEY` | SW（API を呼ぶ前） | 設定を開く |
| `INVALID_KEY` | api-error.js | 設定を開く |
| `KEY_DENIED` | api-error.js | 設定を開く |
| `QUOTA` | api-error.js | なし |
| `VIDEO_UNSUPPORTED` | api-error.js / gemini-api.js（空の応答） | なし |
| `NETWORK` | api-error.js | なし |
| `UNAVAILABLE` | api-error.js（500・502・503・504。モデルの混雑など） | なし |
| `TIMEOUT` | gemini-api.js（中断）／queue.js（130 秒） | なし |
| `NOT_VIDEO` | SW（動画 ID が取れない） | なし |

ステータスと条件の対応は research R3 の表を正とする。

設定ページの「テスト」の表示（spec FR-009 の5種）への対応:

| code | テストの表示 |
| :--- | :--- |
| （成功） | 使用可能 |
| `INVALID_KEY`・`KEY_DENIED` | キーが無効 |
| `QUOTA` | 利用上限超過 |
| `UNAVAILABLE` | 混雑（時間をおいて再試行） |
| `NETWORK`・`TIMEOUT`・`VIDEO_UNSUPPORTED` | 通信エラー（`testKey` は動画を送らないため、`VIDEO_UNSUPPORTED` は想定外の応答として扱う） |

## C5. 保存キー

data-model.md を正とする（`settings.apiKey`・`settings.summaryLanguage`・`summary.<lang>.<videoId>`）。

## C6. 表示文言のキー（最低限）

`extName`・`extDescription`・`menuSummarize`・`overlayTitle`・`overlayClose`・`overlayWaiting`・`overlayRunning`・`overlayShowDetail`・`overlayOpenOptions`・`errorNoApiKey`・`errorInvalidKey`・`errorKeyDenied`・`errorQuota`・`errorVideoUnsupported`・`errorNetwork`・`errorUnavailable`・`errorTimeout`・`errorNotVideo`・設定ページの文言（`options*`。テストの混雑は `optionsTestUnavailable`）

## C7. manifest の公開版の形（抜粋）

```json
{
  "name": "__MSG_extName__",
  "description": "__MSG_extDescription__",
  "default_locale": "en",
  "version": "1.0.1",
  "icons": {"16": "icons/icon16.png", "32": "icons/icon32.png", "48": "icons/icon48.png", "128": "icons/icon128.png"},
  "options_page": "src/options/options.html",
  "permissions": ["contextMenus", "storage"],
  "host_permissions": ["https://www.youtube.com/*", "https://generativelanguage.googleapis.com/*"]
}
```

- `content_scripts` は YouTube の1組だけ（`i18n.js` を先頭に追加。gemini.google.com の組は削除）
- ストーリー1で表示項目（name・description・default_locale・icons）、ストーリー2で権限・options_page・version を変える
