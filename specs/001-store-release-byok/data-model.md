# Data Model

すべて `chrome.storage.local`（端末内のみ。同期しない）。

## 利用者設定

| キー | 型 | 値 | 既定 |
| :--- | :--- | :--- | :--- |
| `settings.apiKey` | string | 前後の空白を除いた API キー。空文字は保存せず、キーごと削除する | 無し（未設定） |
| `settings.summaryLanguage` | `"en"` \| `"ja"` | 要約の出力言語 | 無し → 読み出し時に `getUILanguage()` から決める（`ja*` → `ja`、他は `en`）。既定値は保存しない |

- 検証: `apiKey` は空白を除いて1文字以上。形式（接頭辞・長さ）は検証しない（Google のキーの形式が変わりうるため、判定はテストボタンの応答に任せる）
- `summaryLanguage` に想定外の値が入っていたら既定値として扱う

## 要約キャッシュ

| キー | 値 |
| :--- | :--- |
| `summary.<lang>.<videoId>` | `parseSummary` の結果（`{kind:"split", summaryLines, detail}` または `{kind:"raw", text}`） |

- 成功だけを保存する（既存の `cache.js` のとおり）。失敗の分類コードは保存しない（FR-014）
- 旧キー `summary.<videoId>` は読まない（research R10）
- API キーを値に含めない（FR-019）

## 小窓の状態（`overlay-state.js`）

既存の `OverlayState` の `error` に2項目を足す:

| 項目 | 型 | 意味 |
| :--- | :--- | :--- |
| `code` | string \| null | 失敗の分類コード（contracts の一覧） |
| `action` | `"open-options"` \| null | 小窓に出すボタン。`NO_API_KEY`・`INVALID_KEY`・`KEY_DENIED` のときだけ `"open-options"` |

状態遷移は既存のまま（open → waiting/running → done/error、close は×だけ）。

## 表示文言の辞書（`_locales/{en,ja}/messages.json`）

- キーは `camelCase`（`extName`・`extDescription`・`menuSummarize`・`overlayTitle`・`errorInvalidKey` …）。一覧は contracts の「表示文言のキー」
- en と ja でキー集合が一致すること（テストで固定）
