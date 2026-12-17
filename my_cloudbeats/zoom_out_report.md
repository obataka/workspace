# Goldfish Review Report: Stage 5 (Initial Zoom Out Review)
**Target:** `/Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md` (`1..479`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### 1. Speculative & Unused API Surface (`unlinkAccount`, `contentHash`, `/2/files/download`) - Severity: Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Lines 123-127`, `Line 220`, `Line 270`, `Lines 300-312` (`## Technical Plan (Architecture)`, `#### 4. ./MyCloudBeats/Models/RadioFileItem.swift`, `#### 7. ./MyCloudBeats/Services/Dropbox/DropboxAPIClient.swift`)
* **Discrepancy Description**: 
  1. `DropboxServicing` (Line 304) に `func unlinkAccount() async throws` が定義されていますが、Goals / CUJs / `PlayerViewModel` / 各 View のどこにもアカウント連携解除（ログアウト）の呼び出し元やUIが存在しません。
  2. `RadioFileItem` (Line 270) に `contentHash: String?` フィールドが定義されていますが、キャッシュ判定や孤立キャッシュパージのどこでも使用されていません。
  3. Technical Plan (Line 126) では使用する Dropbox API エンドポイントとして `POST /2/files/download` を挙げていますが、Alternative F (Line 220) や Detailed Implementation Plan (Lines 300-308, 320, 382) では `get_temporary_link` で取得した一時URLをストリーミング再生とバックグラウンドキャッシュダウンロードの両方に使用しており、`/2/files/download` は使われていません。
* **Rationale & Recommendation**: **YAGNI (You Aren't Gonna Need It)** 原則に従い、呼び出し元のない `DropboxServicing.unlinkAccount()` と未使用の `RadioFileItem.contentHash` を削除してください（またはアカウント解除をスコープに含める場合はUI・ViewModelの結線を明記してください）。あわせて Line 126 のエンドポイント記述を実際の設計（一時URLからの直接GETダウンロード）と一致させ、不要な `/2/files/download` への言及を削除してください。

### 2. Redundant OAuth Callback Plumbing in `MyCloudBeatsApp` - Severity: Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Lines 121-122`, `Lines 248-263`, `Line 303` (`#### 2. ./MyCloudBeats/Info.plist`, `#### 3. ./MyCloudBeats/App/MyCloudBeatsApp.swift`, `#### 7. ./MyCloudBeats/Services/Dropbox/DropboxAPIClient.swift`)
* **Discrepancy Description**: `DropboxAPIClient.authenticate(presentationAnchor:)` (Line 122, Line 303) では `ASWebAuthenticationSession` を用いて OAuth 2.0 PKCE 認証を行う設計になっていますが、`MyCloudBeatsApp.swift` (Line 262) でも `onOpenURL` でリダイレクトURLを受け取り認証セッションへ引き渡すと記述されています（一方で `DropboxServicing` には外部からリダイレクトURLを受け取るメソッドは定義されていません）。
* **Rationale & Recommendation**: **Minimalist Data Flow & Platform Standards** の観点から、`ASWebAuthenticationSession` は指定された `callbackURLScheme`（`db-<APP_KEY>`）へのリダイレクトをOSレベルで直接インターセプトしてセッションの完了ハンドラに返すため、`MyCloudBeatsApp` の `.onOpenURL` でURLを受け取って中継する配線は不要です。`MyCloudBeatsApp.swift` から `onOpenURL` によるOAuthコールバック中継の記述を削除し、`ASWebAuthenticationSession` 内で認証フローを完結させてください。

### 3. Over-Complicated Composite Key `(fileId, fileName)` in `AudioCacheManager` - Severity: Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Line 131`, `Lines 318-329`, `Line 380` (`## Technical Plan (Architecture)`, `#### 8. ./MyCloudBeats/Services/Cache/AudioCacheManager.swift`, `#### 11. ./MyCloudBeats/ViewModels/PlayerViewModel.swift`)
* **Discrepancy Description**: `AudioCacheManaging` (Lines 319-324) の各メソッド（`cachedFileURL`, `startCaching`, `removeCache`, `purgeOrphanedCaches`）が `fileId` と `fileName` の両方を引数に要求しています。一方でダウンロード中の一時ファイルは `<sanitizedFileId>.part` として `fileId` のみで管理されており（Line 327）、`PlaybackStateStoring.retainOnlyResumePositions(for validFileIds: Set<String>)` (Line 365) も `fileId` のみで管理されています。
* **Rationale & Recommendation**: **Simplicity & Minimalist Data Flow** の観点から、Dropbox の `fileId` はファイルごとに一意かつ不変であるため、確定後のローカルキャッシュファイル名も `<sanitizedFileId>.mp3` に統一することで、キャッシュ管理層に `fileName` や複合タプル `[(fileId: String, fileName: String)]` を引き回す必要がなくなります。`AudioCacheManaging` のインターフェースを `fileId: String`（および `validFileIds: Set<String>`）単体で扱えるように簡素化してください。

### 4. Code-Level Implementation Details (Weeds) in High-Level Sections - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Lines 129-151`, `Lines 227-232` (`## Technical Plan (Architecture)`, `## Non-Functional Requirements`)
* **Discrepancy Description**: ハイレベル設計を扱う FeatureRange 内の `## Technical Plan (Architecture)` および `## Non-Functional Requirements` において、`seek(to: currentTime, toleranceBefore: .zero, toleranceAfter: .zero)`、`targetTime = clamp(currentTime + delta, min: 0, max: duration)`、`player.playImmediately(atRate: selectedRate)`、`kSecClassGenericPassword` などの具体的なメソッド呼び出し式やフレームワーク定数名が直接記述されており、`## Detailed Implementation Plan` (Lines 236-479) の記述と重複しています。
* **Rationale & Recommendation**: **Anti-Weeds (Altitude Control)** の原則に従い、ハイレベルセクション（`Technical Plan` および `Non-Functional Requirements`）ではコンポーネント境界・責務・データフローの記述に集中し、具体的なAPI呼び出しシグネチャや引数値、Keychain定数名は `Detailed Implementation Plan` 側に集約してください。
