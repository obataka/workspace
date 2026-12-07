# Implementation Plan: Chrome ウェブストア無料版の公開準備と BYOK エンジン移行

**Branch**: 未作成（ストーリー着手時に専用ブランチを切る） | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-store-release-byok/spec.md`

## Summary

個人版の youtube-summary-ext を、Chrome ウェブストアで世界公開できる無料版にする。ストーリー1で表示文言の2言語化（`_locales`、既定は英語）・アイコン・プライバシーポリシー・掲載文を揃え、ストーリー2で要約方式を「gemini.google.com の画面操作」から「利用者の API キーで Gemini API（`generateContent` に動画 URL を `file_data` で渡す）」へ置き換える。キュー・キャッシュ・小窓・右クリックの2経路は維持し、エンジンと設定ページだけを差し替える。

## Technical Context

**Language/Version**: JavaScript（ES2022）。Chrome Manifest V3（`minimum_chrome_version` 120 を維持）。ビルド工程なし

**言語別規約**: `~/.claude/languages/` に JavaScript 用は無い。近い `typescript.md` を読んだ。該当は §2 のみ ─ 要約中の service worker の延命（定期の軽い呼び出し）は利用者の操作と区別し、そのたびに小窓や設定ページを更新しない。§1（Python 境界）は該当しない

**Primary Dependencies**: なし（外部パッケージを使わない）。外部サービスは Gemini API（REST、`https://generativelanguage.googleapis.com/v1beta`）だけ

**Storage**: `chrome.storage.local`（API キー・出力言語・要約キャッシュ）。`sync` は使わない（FR-008）

**Testing**: `node --test`（Node 標準）。`node .claude/verify.mjs` が全テスト＋manifest の JSON を検証する。Gemini API は `fetch` を差し替えて模擬し、実通信しない。実 API の疎通は quickstart の手動確認（利用者のキー・無料枠）

**Target Platform**: Chrome（Windows・Mac）。ストア配布

**Project Type**: ブラウザ拡張機能（単一プロジェクト）

**Performance Goals**: 要約1件の上限 120 秒（個人版 FR-017 を維持）。設定ページの「テスト」は 15 秒で打ち切る

**Constraints**: アクセス先は YouTube と Gemini API の2つだけ（FR-016）。開発者のサーバーへの通信なし（SC-006）。API キーをログ・エラー文・キャッシュへ出さない（FR-019）。自動テストで外部 API を呼ばない

**Scale/Scope**: 利用者ごとの端末で完結（サーバー無し）。表示言語2つ。ストーリー2つ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` は存在しない（このリポジトリの `.specify/memory/` は `review-profile`＝Solo だけ）。評価対象の原則は無い。代わりに `~/.claude/rules/` に照らした結果:

| 規則 | 判定 |
| :--- | :--- |
| `coding.md` §4 有料 API | 実装・テストで実 API を呼ばない。実通信は quickstart で利用者が自分のキー（無料枠）で行う。費用 0 円の想定だが、確認は利用者の操作として明示する |
| `coding.md` §13 秘密 | API キーは利用者が設定ページで入力し、`chrome.storage.local` に置く。リポジトリ・`.env`・テストに実キーを置かない（テストは `"test-key"` 等の偽値） |
| `coding.md` §5 依存の実在 | 外部パッケージを導入しない。Gemini API の項目名・モデル ID は research.md R1〜R3 で公式ドキュメントから確認した |
| `coding.md` §1 再利用 | queue.js・cache.js・parse-summary.js・overlay-state.js・prompt.js を再利用する。延命処理は gemini-tab.js から移して1か所に置く |
| `workflow.md` §3-1 verify | `.claude/verify.mjs`（＋ `.sh`/`.ps1`）が既にある |

ゲート: **通過**（違反なし）。Phase 1 後の再評価も同じ（設計で外部依存・サーバーを増やしていない）。

## Project Structure

### Documentation (this feature)

```text
specs/001-store-release-byok/
├── spec.md
├── plan.md              # 本ファイル
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   └── interfaces.md    # Phase 1（メッセージ・保存キー・エンジン・Gemini API の要求と応答の分類）
└── tasks.md             # /speckit-tasks で作る
```

### Source Code (`youtube-summary-ext/`)

```text
youtube-summary-ext/
├── manifest.json                 # 変更: __MSG_*__、default_locale "en"、icons、options_page、権限の削減
├── _locales/
│   ├── en/messages.json          # 新規: 英語の表示文言（既定）
│   └── ja/messages.json          # 新規: 日本語の表示文言
├── icons/
│   └── icon16|32|48|128.png      # 新規: tools/make-icons.mjs の出力
├── tools/
│   └── make-icons.mjs            # 新規: アイコン PNG を生成する（Node 標準の zlib だけ。拡張機能には読み込まれない）
├── PRIVACY.md                    # 新規: プライバシーポリシー（英語・日本語）
├── store/
│   ├── listing.en.md             # 新規: 掲載テキスト（英語）
│   ├── listing.ja.md             # 新規: 掲載テキスト（日本語）
│   └── screenshots.md            # 新規: スクリーンショットの撮り方
├── src/
│   ├── background/
│   │   ├── service-worker.js     # 変更: メニュー登録とメッセージの振り分けだけを残す（要約の流れは summary-flow.js へ）
│   │   ├── summary-flow.js       # 新規: 要約1件の流れ（動画ID検証→キー確認→キャッシュ→キュー→エンジン→小窓）。依存を引数で受け、テストで差し替える
│   │   ├── error-display.js      # 新規: 失敗コード → 表示文言キーとボタン（action）の対応表
│   │   ├── queue.js              # 変更なし
│   │   ├── cache.js              # 変更なし（キーの組み立ては呼び出し側）
│   │   ├── keep-alive.js         # 新規: 要約中の service worker の延命（gemini-tab.js から移す）
│   │   └── engines/
│   │       ├── engine.js         # 変更: 契約に apiKey・language・signal を追加
│   │       ├── gemini-api.js     # 新規: Gemini API への要求と応答本文の取り出し
│   │       ├── api-error.js      # 新規: HTTP 応答・通信失敗 → EngineError の分類（純粋関数）
│   │       └── gemini-tab.js     # 削除（Q1 = A）
│   ├── content/
│   │   ├── i18n.js               # 新規: 表示文言の取得 t(key)（クラシック。chrome.i18n を包む）
│   │   ├── overlay.js            # 変更: 文言を t() に、キー未設定時の「設定を開く」ボタン
│   │   ├── youtube.js            # 変更: 「設定を開く」の依頼を service worker へ送る
│   │   ├── player-menu.js        # 変更: 項目名を t() に
│   │   └── gemini-driver.js      # 削除（Q1 = A）
│   ├── options/
│   │   ├── options.html          # 新規: 設定ページの骨組み
│   │   └── options.js            # 新規: キーの保存・削除・テスト、出力言語の選択
│   └── shared/
│       ├── settings.js           # 新規: 設定（キー・出力言語）の読み書きと既定値
│       ├── overlay-state.js      # 変更: error に code と action を持たせる
│       ├── prompt.js             # 変更: 出力言語を引数に追加（既定 "ja" で既存テストを保つ）
│       ├── parse-summary.js      # 変更なし（区切りは両言語とも「【詳細】」）
│       ├── position.js / video-id.js  # 変更なし
└── test/                         # 既存 52 件を維持し、BYOK・i18n のテストを追加
```

**Structure Decision**: 既存の `background / content / shared` の分け方を維持し、設定ページだけ `src/options/` を新設する。DOM に触れない判断（分類・設定の既定値・状態遷移・プロンプト）を `shared/` と `engines/api-error.js` に寄せ、`node --test` で固定する。

**ファイルの役割**: 上の構成図の右のコメントのとおり（1ファイル1役割）。`gemini-api.js` は「要求を組み立てて送り、本文を取り出す」だけで、失敗の分類は `api-error.js` に分けた。`settings.js` は保存先（`chrome.storage.local`）を引数で受け、options ページと service worker の両方から使う。

### ストーリーの分け方（tasks.md への申し送り）

| ストーリー | 範囲 | FR |
| :--- | :--- | :--- |
| ストーリー1 掲載準備 | `_locales`・`i18n.js`・既存文言の置き換え・アイコン・manifest の表示項目・PRIVACY.md・`store/` | FR-001〜007 |
| ストーリー2 BYOK 移行 | 設定ページ・settings.js・gemini-api.js・api-error.js・keep-alive.js・旧エンジン削除・manifest の権限・キャッシュの言語区別 | FR-008〜020 |

- ストーリー2で増える表示文言（設定ページ・新しいエラー文）は、ストーリー1の `_locales` に追記する（ストーリー1が先に走る前提）。
- PRIVACY.md と掲載文は、ストーリー2完了後の動作（BYOK）を書く（spec の Assumptions）。ストーリー1の時点では manifest にまだ gemini.google.com が残るが、掲載作業はストーリー2の後なので問題にならない。

## 主な処理の流れ

1. **要約**: 右クリック → `startSummary`（既存）→ 小窓を開く → 動画 ID を検証 → `settings` からキーと出力言語を読む → キーが無ければ `{type:"error", code:"NO_API_KEY", action:"open-options"}` を送って終わる（API を呼ばない。FR-013）→ キャッシュ（キー `summary.<lang>.<videoId>`）→ キュー（ジョブキー `<lang>:<videoId>`）→ `gemini-api.summarize` → `parseSummary` → 小窓
2. **時間切れ**: エンジンが `AbortController` で 120 秒で実際に打ち切る（個人版で持ち越していた「上限超過後も裏で動き続ける」を解消）。キューの上限 130 秒は維持
3. **設定ページを開く**: 小窓のボタン → `youtube.js` 経由で `{type:"open-options"}` → service worker が `chrome.runtime.openOptionsPage()`（コンテンツスクリプトからは直接呼べないため）
4. **テスト**: 設定ページが `gemini-api.testKey` を直接呼ぶ（拡張機能のページは host_permissions を持つ）。短い文の `generateContent` を1回送り、結果を4種に分けて表示する（R4）
5. **表示文言**: コンテンツスクリプト・service worker・設定ページは `chrome.i18n.getMessage` を使う。設定ページは `data-i18n` 属性の要素へ読み込み時に流し込む

## Complexity Tracking

違反なし（記入不要）。
