Status: resolved

# Goldfish Annotated Review Report

**Target:** `/Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md` (`Lines 1-479` / `DetailedRange: 236-479`)

## Prioritized Findings & AI Suggestions

### [Issue 1] [`egm-implementation-readiness`] - Severity: Blocker (High)
*   **Affected Scope:** [Lines 236-474](./docs/designs/dropbox_radio_mp3_player.md#L236-L474) (`## Detailed Implementation Plan`)
*   **Discrepancy Description:** `implementation-readiness-standard.md` の **Phasing & Checkpoints** に対し、現在の実装計画は20個の対象ファイルをフラットに列挙しているのみで、どの順序・どのフェーズ単位で実装とビルド・テスト検証を進めるかが定義されていません。
*   **Rationale:** グリーンフィールドから20ファイルを一度に作成すると統合時の手戻りが大きくなります。各フェーズ終了時点でビルドまたはテストが通る段階的フェーズを明記する必要があります。
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** 指摘の通り、20ファイルを4つの論理フェーズ（Phase 1: プロジェクト骨格・モデル・永続化・認証基盤、Phase 2: Dropbox APIクライアント・ローカルキャッシュ管理と単体テスト、Phase 3: 音声再生エンジンと単体テスト、Phase 4: ViewModel統合・SwiftUIビュー群・結合テスト）に分割し、各フェーズの完了条件（Checkpoint）を `## Detailed Implementation Plan` の冒頭に追加します。
*   ***Proposed Edit:***
    *   Location: `## Detailed Implementation Plan` 直下（Line 237）
    *   Change: `### Implementation Phases & Checkpoints` セクションを新設し、Phase 1〜Phase 4 の対象ファイルと各フェーズのビルド・テスト検証コマンドを明記する。

---

### [Issue 2] [`egm-implementation-readiness` / `egm-codebase-details` / `egm-zoom-out`] - Severity: Blocker (High)
*   **Affected Scope:** [Lines 248-263](./docs/designs/dropbox_radio_mp3_player.md#L248-L263), [Lines 269-275](./docs/designs/dropbox_radio_mp3_player.md#L269-L275), [Lines 296-312](./docs/designs/dropbox_radio_mp3_player.md#L296-L312) (`Info.plist`, `MyCloudBeatsApp.swift`, `RadioFileItem.swift`, `DropboxAPIClient.swift`)
*   **Discrepancy Description:**
    1. `MyCloudBeatsApp.swift`（Line 262）では `onOpenURL` でリダイレクトURLを受け取ると記述されていますが、`ASWebAuthenticationSession` はOSが直接リダイレクトURLを捕捉するため不要であり、`DropboxServicing` とも不整合を起こしています。
    2. Dropbox OAuth 2.0 の認可・トークンエンドポイントURL、必要スコープ、および `DROPBOX_APP_KEY` の取得方法（未設定時のデフォルト挙動含む）が定義されていません。
    3. `DropboxServicing.unlinkAccount()` および `RadioFileItem.contentHash` は呼び出し元が存在しない未使用定義（YAGNI違反）です。
*   **Rationale:** 実装者が迷わずコードを記述できるよう（Zero-Decision Rule）、認証フローを `ASWebAuthenticationSession` に一本化し、エンドポイント仕様・App Key解決仕様を明記するとともに、未使用のメソッド・フィールドを削除する必要があります。
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** `MyCloudBeatsApp.swift` から `onOpenURL` の記述を削除し、`project.yml` と `Info.plist` に `DROPBOX_APP_KEY` の取得仕様（`Bundle.main.object(forInfoDictionaryKey: "DROPBOX_APP_KEY")`）および必要OAuthスコープ（`files.metadata.read`, `files.content.read`, `files.content.write`）を明記します。また、`DropboxAPIClient.swift` に認可URL・トークンURLを明記し、未使用の `unlinkAccount()` と `contentHash` を削除します。
*   ***Proposed Edit:***
    *   Location: `#### 1. ./project.yml`, `#### 2. ./MyCloudBeats/Info.plist`, `#### 3. ./MyCloudBeats/App/MyCloudBeatsApp.swift`, `#### 4. ./MyCloudBeats/Models/RadioFileItem.swift`, `#### 7. ./MyCloudBeats/Services/Dropbox/DropboxAPIClient.swift`
    *   Change: `onOpenURL`、`unlinkAccount()`、`contentHash` を削除し、OAuth 2.0 PKCE エンドポイントURL・スコープ・`DROPBOX_APP_KEY` 取得仕様を追記する。

---

### [Issue 3] [`egm-implementation-readiness` / `egm-codebase-details` / `egm-design`] - Severity: Major (Medium)
*   **Affected Scope:** [Lines 123-128](./docs/designs/dropbox_radio_mp3_player.md#L123-L128), [Lines 225-234](./docs/designs/dropbox_radio_mp3_player.md#L225-L234), [Lines 296-312](./docs/designs/dropbox_radio_mp3_player.md#L296-L312) (`Technical Plan`, `Non-Functional Requirements`, `DropboxAPIClient.swift`)
*   **Discrepancy Description:**
    1. Line 126 でキャッシュ保存用ダウンロードについて「`POST /2/files/download`（または一時URLからの直接GET）」と2つの選択肢が併記されたままになっています。
    2. Dropbox API v2 特有の仕様（ルートフォルダ指定時は `"/"` ではなく空文字列 `""` を渡す規約、`.tag` によるフォルダ/ファイル識別、`list_folder/continue` の `cursor` 指定）が明記されていません。
    3. Stage 7 / Stage 8 で指摘されたハイブリッド再生時のリスクと緩和策（`Risks & Mitigations`：バックグラウンドダウンロードへの `URLSessionTask.lowPriority` 適用、シークバー操作中のホットスワップ抑止、容量不足・通信失敗時の `.part` 破棄とストリーミング継続フォールバック）が未記載です。
*   **Rationale:** APIリクエスト仕様の曖昧さを排除し、障害時のフォールバック動作を過剰設計（LRU等）なしで定義する必要があります。
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Line 126 から `POST /2/files/download` を削除して「`get_temporary_link` で取得した一時URLからの直接GET」に統一し、`DropboxAPIClient.swift` にルートフォルダ `""` 変換規約と JSON 構造を追記します。さらに `## Non-Functional Requirements` 内に `### Risks & Mitigations` を追加し、最小限の標準機構による緩和策を明記します。
*   ***Proposed Edit:***
    *   Location: `### 2. 主要コンポーネントの責務` (Line 123-147), `## Non-Functional Requirements` (Line 225-234), `#### 7. ./MyCloudBeats/Services/Dropbox/DropboxAPIClient.swift` (Line 296-312)
    *   Change: 使用エンドポイントを3種類＋一時URL直接GETに統一し、`Risks & Mitigations` サブセクションおよび Dropbox API v2 ペイロード規約を追記する。

---

### [Issue 4] [`egm-implementation-readiness` / `egm-codebase-details` / `egm-zoom-out`] - Severity: Major (Medium)
*   **Affected Scope:** [Line 131](./docs/designs/dropbox_radio_mp3_player.md#L131), [Lines 313-330](./docs/designs/dropbox_radio_mp3_player.md#L313-L330), [Lines 434-444](./docs/designs/dropbox_radio_mp3_player.md#L434-L444) (`AudioCacheManager.swift`, `AudioCacheManagerTests.swift`)
*   **Discrepancy Description:** `AudioCacheManager` が `(fileId, fileName)` の複合キーを要求し、保存名を `<sanitizedFileId>_<fileName>` としているため、Dropbox の `fileId` 自体に含まれるアンダースコア `_` と衝突して逆引き・孤立キャッシュ突合で誤判定が生じるリスクがあります。
*   **Rationale:** Dropbox の `fileId` は一意かつ不変であるため、保存ファイル名を `<sanitizedFileId>.mp3`（ダウンロード中は `<sanitizedFileId>.part`）に統一することで、ファイル名変更への耐性とインターフェースの簡素化を同時に達成できます。
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** `sanitizedFileId` の生成規則（`fileId` 内の英数字以外をすべて `-` に置換）を明記し、確定キャッシュファイルを `<sanitizedFileId>.mp3`、一時ファイルを `<sanitizedFileId>.part` に統一します。あわせて `AudioCacheManaging` の全メソッドから `fileName` 引数を除去し、`purgeOrphanedCaches(validFileIds: Set<String>)` に簡素化します。
*   ***Proposed Edit:***
    *   Location: `Line 131`, `#### 8. ./MyCloudBeats/Services/Cache/AudioCacheManager.swift` (Lines 318-329), `#### 18. ./MyCloudBeatsTests/AudioCacheManagerTests.swift` (Lines 441-442)
    *   Change: `AudioCacheManaging` のシグネチャを `fileId: String` / `validFileIds: Set<String>` 単一キーに変更し、`<sanitizedFileId>.mp3` 命名規則に統一する。

---

### [Issue 5] [`egm-implementation-readiness` / `egm-codebase-details` / `egm-comprehension`] - Severity: Major (Medium)
*   **Affected Scope:** [Lines 331-355](./docs/designs/dropbox_radio_mp3_player.md#L331-L355), [Lines 372-408](./docs/designs/dropbox_radio_mp3_player.md#L372-L408) (`PlaybackEngine.swift`, `PlayerViewModel.swift`, `FileListSectionView.swift`)
*   **Discrepancy Description:**
    1. 初回起動時（Dropbox未認証時）のログイン開始導線（`isAuthenticated`, `startDropboxAuth`）、フォルダ一覧取得・選択（`availableFolders`, `loadFolders`, `selectTargetFolder`）、およびバックグラウンド移行時の `persistCurrentPlaybackState()` が `PlayerViewModel.swift` の仕様リストから漏れています。
    2. `PlaybackEngine` から `PlayerViewModel` へ再生状態（`isPlaying`, `currentTime`, `duration`）の変化を同期するコールバックが `onPeriodicTimeUpdate` 以外に定義されていません。
*   **Rationale:** View・ViewModel・Engine 間のすべての呼び出しメソッドと状態同期経路を漏れなく一致させる必要があります。
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** `PlaybackControlling` に `var onStateChange: ((Bool, TimeInterval, TimeInterval) -> Void)? { get set }` を追加し、`PlayerViewModel` に認証・フォルダ選択・再生操作・状態保存の全プロパティとメソッド、および未認証時の `FileListSectionView` 上の「Dropboxと連携」ボタン表示仕様を明記します。
*   ***Proposed Edit:***
    *   Location: `#### 9. ./MyCloudBeats/Services/Playback/PlaybackEngine.swift`, `#### 11. ./MyCloudBeats/ViewModels/PlayerViewModel.swift`, `#### 13. ./MyCloudBeats/Views/FileListSectionView.swift`
    *   Change: `onStateChange` コールバックと `PlayerViewModel` の全公開メソッド・未認証時UI導線を追記する。

---

### [Issue 6] [`egm-codebase-details`] - Severity: Major (Medium)
*   **Affected Scope:** [Lines 427-433](./docs/designs/dropbox_radio_mp3_player.md#L427-L433), [Line 461](./docs/designs/dropbox_radio_mp3_player.md#L461) (`MockServices.swift`, `PlayerViewModelTests.swift`)
*   **Discrepancy Description:** `PlayerViewModelTests.swift` で複数サービスをまたぐ削除処理の実行順序（`stopAndReset` → `deleteFile` → `removeCache` & `removeResumePosition`）を検証するにあたり、`MockServices.swift` にサービス横断の呼び出し順序を記録する共有スパイ型が定義されていません。
*   **Rationale:** 異なるモックオブジェクト間の呼び出し順序を決定論的にアサートするには、共有のイベントレコーダが必要です。
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** `MockServices.swift` に `final class SharedCallOrderRecorder`（`private(set) var events: [String] = []`, `func record(_ event: String)`）を定義し、各モックに共通インスタンスを注入して順序アサーションを行う仕様を明記します。
*   ***Proposed Edit:***
    *   Location: `#### 17. ./MyCloudBeatsTests/Mocks/MockServices.swift` (Lines 431-432)
    *   Change: `SharedCallOrderRecorder` クラスの定義と各モックへの注入仕様を追記する。

---

### [Issue 7] [`egm-style`] - Severity: Nit (Low)
*   **Affected Scope:** [Line 131](./docs/designs/dropbox_radio_mp3_player.md#L131), [Line 327](./docs/designs/dropbox_radio_mp3_player.md#L327), [Line 467](./docs/designs/dropbox_radio_mp3_player.md#L467)
*   **Discrepancy Description:** Verification Plan の `xcodegen generate（または Xcode プロジェクト構成）` という曖昧な括弧書きと、キャッシュファイル名のプレースホルダ表記の揺れがあります。
*   **Rationale:** 検証コマンドと命名表記を一意に統一することで実装時の迷いを防ぎます。
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Line 467 を `xcodegen generate` に統一し、キャッシュファイル名表記も `<sanitizedFileId>.mp3` に統一します。
*   ***Proposed Edit:***
    *   Location: `Line 131`, `Line 327`, `Line 467`
    *   Change: `xcodegen generate` および `<sanitizedFileId>.mp3` に表記を統一する。

---

### [Issue 8] [`egm-style` / `egm-structural` / `egm-zoom-out`] - Severity: Nit (Low)
*   **Affected Scope:** [Line 32](./docs/designs/dropbox_radio_mp3_player.md#L32), [Lines 129-151](./docs/designs/dropbox_radio_mp3_player.md#L129-L151), [Lines 227-232](./docs/designs/dropbox_radio_mp3_player.md#L227-L232)
*   **Discrepancy Description:**
    1. 「確実に完全消去」「勝手なファイルパージ」「アプリ強制終了時でも再生位置を失わない」「一切消費しないことを保証」「ストレージリークをゼロにする」といった誇張的・口語的表現が含まれています。
    2. Line 150 に環境依存の丸数字（①〜⑤）が使われています。
    3. FeatureRange（`Technical Plan`, `Non-Functional Requirements`）内に具体的なメソッド引数値やKeychain定数名が記述され、`Detailed Implementation Plan` と重複しています。
*   **Rationale:** 客観的・事実ベースの技術表現および標準的なMarkdown表記に統一し、ハイレベル設計と詳細実装計画の抽象度を分離します。
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** 誇張表現を客観的な記述（「再生位置の消失を最大5秒以内に抑える」「iCloudバックアップ対象から除外する」等）に改め、丸数字を `(1)`〜`(5)` に変更し、具体的なメソッドシグネチャ・定数名を `Detailed Implementation Plan` 側に集約します。
*   ***Proposed Edit:***
    *   Location: `Line 32`, `Lines 129-151`, `Lines 227-232`
    *   Change: 表現の客観化、丸数字の排除、および低レベル定数・引数記述の `Detailed Implementation Plan` への集約を行う。
