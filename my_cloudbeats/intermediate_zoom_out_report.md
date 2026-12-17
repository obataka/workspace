# Goldfish Review Report: Stage 8 (Intermediate Zoom Out Review)

**Target:** `/Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md` (`1..479`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |

## Severity Breakdown

* 🔴 **Blocker**: 0
* 🟡 **Major**: 5
* 🟢 **Nit**: 1

---

## Prioritized Findings (Blockers -> Major -> Nits)

### 1. Stage 7 Critic で提案された「LRU自動パージ / Storage Quota 上限管理」に対する過剰設計（Bloat）の防止 - Severity: Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Lines 32-35`, `Lines 129-132`, `Lines 230-233`, `Lines 313-330` (`## Goals`, `### 2. 主要コンポーネントの責務 - 2. AudioCacheManager`, `## Non-Functional Requirements`, `#### 8. ./MyCloudBeats/Services/Cache/AudioCacheManager.swift`)
* **Discrepancy Description**:
  Stage 7（Critic Review）の Finding 2 において、ローカルキャッシュによる端末ストレージ枯渇を防ぐ緩和策として「古いキャッシュからLRU（Least Recently Used）方式で自動パージする上限設定（Storage Quota）を設ける」案が提示されています。しかし、本設計の Root Problem（`Lines 21-23`）および Goals（`Lines 32-35`）は、「ブラックボックスな自動キャッシュ制御をやめ、1つのMP3 ＝ 1つのローカルキャッシュファイルとしてDropbox上のファイル状態およびユーザーの明示的な削除・一覧同期・一括クリア操作と厳密に連動させること」にあります。ここにLRU自動エビクションや独自のQuota管理機構を導入すると、ファイルごとの最終アクセス日時追跡が必要になるだけでなく、「キャッシュ済みだったはずのファイルがユーザーの意図しないタイミングで勝手に消える」という不透明性を再導入することになり、アーキテクチャの単純性と一貫性を損ないます。
* **Rationale & Recommendation**:
  **Simplicity & Extensibility (YAGNI / Premature Optimization)** の原則に従い、LRU方式の自動キャッシュパージおよび独自のStorage Quota上限設定は**導入しない**でください。端末の空き容量不足に対する保護機構は、キャッシュ書き込み時のI/Oエラー（`NSFileWriteOutOfSpaceError` 等）発生時に進行中の `.part` 一時ファイルを即座に削除し、現在実行中のリモートURLストリーミング再生を中断せずそのまま継続するシンプルなフォールバック処理のみに限定してください。

### 2. Stage 7 Critic で提案された「ハイブリッド再生の帯域競合・ホットスワップ制御」における過剰な状態管理の回避 - Severity: Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Lines 133-137`, `Lines 155-170`, `Lines 331-355`, `Line 382` (`### 2. 主要コンポーネントの責務 - 3. PlaybackEngine`, `### 3. データフロー図`, `#### 9. ./MyCloudBeats/Services/Playback/PlaybackEngine.swift`, `#### 11. ./MyCloudBeats/ViewModels/PlayerViewModel.swift`)
* **Discrepancy Description**:
  Stage 7（Critic Review）の Finding 1 では、未キャッシュ再生時のストリーミングとバックグラウンドダウンロードの同時通信による帯域競合やホットスワップ時の位置ズレに対し、「`AVPlayer` の最初のバッファリング完了を確認してからバックグラウンドダウンロードを開始する制御」やシーク競合回避、ダウンロード失敗時のフォールバックが提案されています。ここで `AVPlayerItem` のバッファ状態（KVO）を監視して `AudioCacheManager` のダウンロード開始・一時停止を動的に制御する独自の帯域スケジューラを導入すると、`PlaybackEngine` と `AudioCacheManager` の間に双方向の複雑な状態結合が生じます。
* **Rationale & Recommendation**:
  **Premature Optimization & Minimalist Data Flow** の観点から、コンポーネント間の結合を増やすカスタムのダウンロード遅延キューや動的帯域制御は導入せず、以下の最小限の標準機構のみで緩和してください：
  1. **帯域競合の緩和**: `AudioCacheManager` が生成する `URLSessionDownloadTask` の `priority` に標準の `URLSessionTask.lowPriority` を設定するだけに留め、帯域配分はOSのネットワークスケジューラに委譲する。
  2. **ホットスワップ時の競合回避**: 複雑な排他ロックは設けず、ユーザーがシークバーをドラッグ操作中（スクラブ中）でないことを条件とし、差し替え用のローカル `AVPlayerItem` が最新 `currentTime` への `seek` を完了したコールバック内で `replaceCurrentItem(with:)` を実行する。
  3. **ダウンロード失敗時のフォールバック**: バックグラウンドダウンロードがエラーで失敗した場合は `.part` ファイルを破棄し、再生中のリモートURLストリーミングをそのまま継続する。

### 3. 未認証時の初回オンボーディング導線の最小化と、未使用API（`unlinkAccount`, `contentHash`, `/2/files/download`）の削除 - Severity: Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Lines 123-128`, `Line 220`, `Line 270`, `Lines 300-312`, `Lines 377-408` (`### 2. 主要コンポーネントの責務 - 1. DropboxAPIClient`, `#### 4. ./MyCloudBeats/Models/RadioFileItem.swift`, `#### 7. ./MyCloudBeats/Services/Dropbox/DropboxAPIClient.swift`, `#### 11. ./MyCloudBeats/ViewModels/PlayerViewModel.swift`, `#### 13. ./MyCloudBeats/Views/FileListSectionView.swift`)
* **Discrepancy Description**:
  Stage 5（Initial Zoom Out）の Finding 1 で指摘された未解決の YAGNI 項目と、Stage 6（Comprehension）の Finding 1 で指摘された認証UI結線の欠落が交差しています。
  1. Stage 6 Finding 1 の通り、初回起動時（Dropbox未認証時）にユーザーがどこから `authenticate(presentationAnchor:)` を呼び出し、認証完了後に初回フォルダ選択（`FolderPickerSheetView`）へ進むのかが `PlayerViewModel` と View に定義されていません。
  2. 一方で、`DropboxServicing.unlinkAccount()`（`Line 304`）および `RadioFileItem.contentHash`（`Line 270`）は Goals にも CUJs にも要件が存在しない Speculative な定義です。Stage 6 の指摘への対応としてアカウント連携解除UIやログアウト管理フローまで追加すると、不要な機能膨張（Bloat）を招きます。
  3. また、`Line 126` の `POST /2/files/download` は詳細設計（`Lines 300-308`, `320`, `382`）では一切使われておらず、`get_temporary_link` で取得した一時URLからの直接GETダウンロードと記述が重複・矛盾しています（Stage 5 Finding 1、Stage 6 Finding 4、Stage 7 Finding 4 共通）。
* **Rationale & Recommendation**:
  **YAGNI & Minimalist Data Flow** に従い、以下のように整理してください：
  1. **初回認証導線の最小結線**: `PlayerViewModel` に `isAuthenticated: Bool` と `func startAuthentication(anchor: ASPresentationAnchor) async` を追加し、未認証時は `FileListSectionView` の空状態ビューに「Dropboxと連携」ボタンを表示して認証後に `isShowingFolderPicker = true` へ遷移する最小限の導線のみを定義する。
  2. **不要なAPI・フィールドの削除**: スコープ外の `DropboxServicing.unlinkAccount()` と未使用の `RadioFileItem.contentHash` を削除する。
  3. **ダウンロード方式の記述統一**: `Line 126` から `POST /2/files/download` の記述を削除し、使用するDropbox APIエンドポイントを3種類（`list_folder` / `list_folder/continue`、`get_temporary_link`、`delete_v2`）＋一時URLに対する `URLSessionDownloadTask` 直接GETに統一する。

### 4. `MyCloudBeatsApp` における冗長な `onOpenURL` OAuthコールバック中継の削除 - Severity: Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Lines 121-122`, `Lines 248-263`, `Line 303` (`#### 2. ./MyCloudBeats/Info.plist`, `#### 3. ./MyCloudBeats/App/MyCloudBeatsApp.swift`, `#### 7. ./MyCloudBeats/Services/Dropbox/DropboxAPIClient.swift`)
* **Discrepancy Description**:
  Stage 5（Finding 2）および Stage 6（Finding 2）で指摘された通り、`DropboxAPIClient` は `ASWebAuthenticationSession` を用いて OAuth 2.0 PKCE 認証を行う設計（`Line 122`, `Line 303`）であるにもかかわらず、`MyCloudBeatsApp.swift`（`Line 262`）に「`onOpenURL` で Dropbox OAuth リダイレクトURLを受け取り認証セッションへ引き渡す」と記述されています。Stage 6 の指摘を解消するために `App` → `ViewModel` → `DropboxAPIClient` へURLを引き渡す中継メソッドを新設すると、完全に冗長なコードパスが増えます。
* **Rationale & Recommendation**:
  **Platform Standards & Minimalist Data Flow** の観点から、iOS の `ASWebAuthenticationSession` は指定された `callbackURLScheme` へのリダイレクトをシステムレベルで直接捕捉してセッションの完了ハンドラへ返すため、`App.onOpenURL` でのURL中継は不要です。プロトコルに中継メソッドを追加するのではなく、`MyCloudBeatsApp.swift`（`Line 262`）から `onOpenURL` の記述を削除し（あわせて `Info.plist` のURLスキーム記述も `ASWebAuthenticationSession` のコールバック用である旨に整理し）、認証フローを `DropboxAPIClient.authenticate(presentationAnchor:)` 内で完結させてください。

### 5. `AudioCacheManager` における複合キー `(fileId, fileName)` の排除と `fileId` 単一キーへの簡素化 - Severity: Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Line 131`, `Lines 318-329`, `Line 380`, `Lines 441-442` (`### 2. 主要コンポーネントの責務 - 2. AudioCacheManager`, `#### 8. ./MyCloudBeats/Services/Cache/AudioCacheManager.swift`, `#### 11. ./MyCloudBeats/ViewModels/PlayerViewModel.swift`, `#### 18. ./MyCloudBeatsTests/AudioCacheManagerTests.swift`)
* **Discrepancy Description**:
  Stage 5（Finding 3）および Stage 7（Finding 4）で指摘された通り、ローカルキャッシュの保存ファイル名を `<sanitized_id>_<filename>.mp3` と定義しているため、`AudioCacheManaging` の各メソッド（`cachedFileURL`, `startCaching`, `removeCache`, `purgeOrphanedCaches`）がすべて `fileId` と `fileName` の両方を引数に要求しています。一方でダウンロード中の一時ファイルは `<sanitizedFileId>.part` として `fileId` のみで管理されており、`PlaybackStateStoring` も `fileId` のみで管理されています。複合キーを引き回すことはデータフローを不必要に複雑化させるだけでなく、Dropbox上でファイル名が変更された際にキャッシュの不整合を引き起こします。
* **Rationale & Recommendation**:
  **Simplicity & Minimalist Data Flow** の観点から、確定後のローカルキャッシュファイル名も Dropbox の不変な `fileId` のみに基づく `<sanitizedFileId>.mp3`（ダウンロード中は `<sanitizedFileId>.part`）に統一してください。これにより、`AudioCacheManaging` の全メソッドから `fileName` 引数を削除し、`purgeOrphanedCaches(validFileIds: Set<String>)` として `PlaybackStateStoring.retainOnlyResumePositions(for validFileIds: Set<String>)` と完全に同一の型シグネチャに簡素化してください。

### 6. ハイレベル設計セクション（FeatureRange）からのコードレベル詳細（Weeds）の分離と `Risks & Mitigations` 追加時の抽象度維持 - Severity: Nit
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** `Lines 129-151`, `Lines 225-235` (`## Technical Plan (Architecture)`, `## Non-Functional Requirements`)
* **Discrepancy Description**:
  Stage 5（Finding 4）で指摘された通り、FeatureRange（`Lines 1-235`）内の `## Technical Plan (Architecture)` および `## Non-Functional Requirements` において、`seek(to: currentTime, toleranceBefore: .zero, toleranceAfter: .zero)`、`targetTime = clamp(currentTime + delta, min: 0, max: duration)`、`player.playImmediately(atRate: selectedRate)`、`kSecClassGenericPassword`、`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly` などの具体的なSwiftメソッド呼び出し式やフレームワーク定数名が直接記述されており、`## Detailed Implementation Plan`（`Lines 236-479`）と重複しています。また、Stage 7（Finding 3）で要求されている `Risks & Mitigations` セクションを FeatureRange に追加する際にも、低レベルなAPI詳細を書き込むと同様の Altitude 違反が発生する懸念があります。
* **Rationale & Recommendation**:
  **Anti-Weeds (Altitude Control)** の原則に従い、FeatureRange（`Technical Plan`、`Non-Functional Requirements`、および新設する `Risks & Mitigations`）ではアーキテクチャ境界・責務・データフロー・フォールバック方針の記述に集中し、具体的なメソッド呼び出しシグネチャや引数値、Keychain属性定数名、ビルド設定キー（Stage 6 Finding 3 の `DROPBOX_APP_KEY` の初期値設定を含む）はすべて `## Detailed Implementation Plan` 側に集約してください。
