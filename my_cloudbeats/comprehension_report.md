**What this proposes**
本ドキュメントは、Dropbox上の指定した単一フォルダに保存されている録音ラジオ番組のMP3ファイル（`YYYYMMDDHHMMSS`始まりのファイル名）を聴取するためのiPhone専用オーディオプレイヤーアプリ `my_cloudbeats`（iOS 17.0以降対象、SwiftUI製）の新規設計・実装を提案しています。画面上部にファイル一覧（昇順・降順ソート、個別削除、全キャッシュクリア）、画面下部に常駐再生コントローラ（6種類の秒数スキップ、4段階の倍速ボタン、シークバー、システム音量スライダー）を配置した1画面上下分割UIを採用し、倍速再生時には音声向けのタイムストレッチ方式（`AVAudioTimePitchAlgorithm.timeDomain`）を自動適用して声の反響歪みを防ぎます。また、未キャッシュファイルの再生時には一時URLによる即時ストリーミング再生とバックグラウンドでのローカルキャッシュ保存（1 MP3 ＝ 1 ファイル、iCloudバックアップ除外）を並行して行い、ダウンロード完了時に再生位置と倍速を維持したままローカルファイルへホットスワップするとともに、ファイル削除・一覧同期時の孤立キャッシュ検出・全キャッシュクリアと連動してキャッシュおよびレジューム再生位置を完全消去する仕組みを構築します。

**How the existing system works, per this document**
本ワークスペース自体は既存コードを持たない新規（グリーンフィールド）プロジェクトですが、本ドキュメントでは比較対象となる既存の汎用クラウド音楽プレイヤー（CloudBeatsなど）の動作と課題が説明されています。既存アプリでは秒数スキップ画面と倍速変更メニューが別階層に分かれているため、トークの3倍速聴取・CMの秒数スキップ・音楽パートの1倍速復帰を繰り返す際に何度も画面遷移やポップアップ操作を行う必要があります。また、音楽向けのピッチ補正方式で3倍速再生を行うと人間の声に金属的なフェーズ歪みが生じ、音声向け最適化を手動スイッチで切り替えるのも手間となります。さらに、ストリーミングキャッシュが端末内のブラックボックス領域に蓄積され、Dropbox上からファイルを削除した際に端末内のキャッシュをファイル単位で連動消去する手段がないため、長期利用に伴ってアプリのストレージ使用量が肥大化する構造になっています。

---

### Comprehension Findings

#### Finding 1: 初回起動時（Dropbox未認証時）およびアカウント連携解除のUI/ViewModel接続が未定義
1. **Severity**: Major
2. **Affected Scope**: [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L51-L55) (`CUJ 1`), [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L300-L305) (`DropboxAPIClient`), [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L373-L408) (`PlayerViewModel`, `MainPlayerScreen`, `FileListSectionView`)
3. **Discrepancy Description & Rationale**:
   [`DropboxServicing`](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L300-L305) プロトコルには `isAuthenticated()`, `authenticate(presentationAnchor:)`, `unlinkAccount()` が定義されていますが、[`PlayerViewModel`](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L377-L385) の State Properties / Key Methods および [`MainPlayerScreen`](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L386-L393) / [`FileListSectionView`](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L394-L401) には、未認証状態の判定やログイン開始・連携解除を行うための状態プロパティ・メソッド・UI要素が記載されていません。新規実装者が読んだ際、初回起動時に画面上のどのUIからDropbox OAuth認証を開始し、認証完了後にどうやって [`FolderPickerSheetView`](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L402-L408) の初回フォルダ選択へ誘導するのかが分からないため、`PlayerViewModel` と View における認証フローの結線を明記する必要があります。

#### Finding 2: `ASWebAuthenticationSession` と `MyCloudBeatsApp` の `onOpenURL` の役割分担の曖昧さ
1. **Severity**: Major
2. **Affected Scope**: [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L121-L122) (`DropboxAPIClient` の責務), [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L256-L263) (`MyCloudBeatsApp.swift`), [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L296-L312) (`DropboxAPIClient.swift`)
3. **Discrepancy Description & Rationale**:
   [Line 122](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L122) では `ASWebAuthenticationSession` を用いて認証を行うと説明されていますが、[Line 262](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L262) (`MyCloudBeatsApp.swift`) では「`onOpenURL` で Dropbox OAuth リダイレクトURLを受け取り認証セッションへ引き渡す」と記述されています。一方、[`DropboxServicing`](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L300-L308) にはリダイレクトURLを受け取るメソッドが定義されていません。iOSの `ASWebAuthenticationSession` は指定した `callbackURLScheme` のリダイレクトをシステム側で直接捕捉して完了ハンドラへ返すため、`ASWebAuthenticationSession` 単独で完結するのか、それとも `onOpenURL` からの引き渡しメソッドが別途必要なのかが曖昧です。

#### Finding 3: Dropbox App Key (`DROPBOX_APP_KEY`) の設定場所と必要なDropbox APIスコープの前提条件
1. **Severity**: Nit
2. **Affected Scope**: [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L240-L255) (`project.yml`, `Info.plist`)
3. **Discrepancy Description & Rationale**:
   [Line 254](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L254) で `Info.plist` に `db-<APP_KEY>://oauth2redirect` および `DROPBOX_APP_KEY` 参照キーを設定すると記載されていますが、開発者がどこに `DROPBOX_APP_KEY` の実体（またはシミュレータビルド・テスト実行用のダミー初期値）を設定するのか（`project.yml` の build settings 等）、および Dropbox App Console 側で有効化すべき OAuth スコープ（`files.metadata.read`, `files.content.read`, `files.content.write`）の前提が記載されていません。

#### Finding 4: バックグラウンドキャッシュ取得元に関する記述の微細な不一致
1. **Severity**: Nit
2. **Affected Scope**: [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L123-L128) (`主要コンポーネントの責務`), [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L220) (`Alternative F`), [dropbox_radio_mp3_player.md](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L300-L308) (`DropboxServicing`)
3. **Discrepancy Description & Rationale**:
   [Line 123-126](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L123-L126) では使用するDropbox APIエンドポイントの1つとして `POST /2/files/download`（または一時URLからの直接GET）を挙げていますが、[Line 220](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L220) や [Line 307](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L307)、[Line 382](file:///Users/t-obara/workspace/my_cloudbeats/docs/designs/dropbox_radio_mp3_player.md#L382) の詳細設計では `/2/files/download` は使用せず、`get_temporary_link` で取得した一時URLをストリーミング再生と `AudioCacheManager.startCaching` の直接GETの両方に使用する設計になっています。読者の混乱を防ぐため、Line 126 の記述も「取得した一時URLからの直接GET」に統一するとより明確になります。
