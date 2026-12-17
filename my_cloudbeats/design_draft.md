# Dropbox Radio MP3 Player for iOS (my_cloudbeats)

*   **Author:** t-obara
*   **Status:** Approved
*   **Date:** 2026-10-30

--------------------------------------------------------------------------------

## Overview

`my_cloudbeats` は、Dropbox上の指定した単一フォルダに保存されている録音ラジオ番組（`YYYYMMDDHHMMSS` でファイル名が始まるMP3ファイル）を聴取するためのiPhone専用オーディオプレイヤーアプリです。

画面上部にファイル一覧（昇順・降順ソートおよびファイル削除機能）、画面下部に常駐再生コントローラ（再生/一時停止、6種類の秒数スキップ、4段階の倍速切り替え、シークバー、音量調整スライダー）を配置した1画面構成を採用します。また、ストリーミング再生を行いながらファイル単位でローカルキャッシュを保存し、Dropbox上のファイル削除や一覧同期、一括クリア操作と連動してキャッシュおよび再生位置データを消去することで、iPhoneのストレージ容量が圧迫されることを防ぎます。

## The Problem

既存の汎用クラウド音楽プレイヤー（CloudBeatsなど）を録音ラジオ番組の消化に利用する場合、以下の3つの課題があります。

1.  **画面遷移による操作の分断**: ラジオ番組を聴く際、トークパートは3倍速で聴き、CMや不要なコーナーは10秒・30秒・1分単位でスキップし、番組内で音楽が流れたときは1倍速に戻すという操作が頻繁に発生します。既存アプリでは秒数スキップ画面と倍速変更メニューが別階層に分かれており、再生中に何度もポップアップや別画面を行き来する必要があります。
2.  **倍速再生時の声の歪みと設定の手間**: 音楽向けのピッチ補正方式で3倍速再生を行うと、人間の声に金属的な反響音（フェーズ歪み）が生じて聴き取りづらくなります。また、音声向けの最適化を手動スイッチで毎回切り替えるのは負担になります。
3.  **不透明なキャッシュ蓄積と削除の手間**: 聴き終わったラジオ番組をDropbox上から削除したい場合や、別端末（PCなど）からDropbox上のファイルを削除した場合に、端末内に残ったストリーミングキャッシュをファイル単位で消去する手段がなく、長期利用に伴ってアプリのストレージ使用量が肥大化します。

本設計では、一覧操作と全再生コントロールを1画面の上下に統合し、倍速時の音声ピッチ補正を自動適用するとともに、「1つのMP3 ＝ 1つのローカルキャッシュファイル」としてDropboxのファイル状態と連動させることで、これらの課題を解決します。

## Goals

*   **Dropbox単一フォルダ連携と一覧ソート**: OAuth 2.0（PKCE）でDropboxと認証し、ユーザーが選択した単一フォルダ内の `.mp3` ファイル一覧を取得して、ファイル名（`YYYYMMDDHHMMSS` 始まり）の昇順・降順で並べ替えられること。
*   **1画面上下分割UIによる操作統合**: 画面遷移なしで、上部のファイル一覧操作と下部の再生コントローラ操作を1画面内で完結できること。
*   **ラジオ聴取に最適化した再生コントローラ**: 下部コントローラに「再生/一時停止トグル」「6つのスキップボタン（-1分、-30秒、-10秒、+10秒、+30秒、+1分）」「4段階の倍速ボタン（1x、1.5x、2x、3x）」「経過時間・残り時間付きシークバー」「音量調整スライダー」を常駐配置すること。
*   **倍速時の自動音声最適化**: 1倍速を超える再生時（1.5x、2x、3x）において、UI上の手動スイッチなしで時間領域の音声向けタイムストレッチ方式を自動適用し、声の反響歪みを抑えること。
*   **レジューム再生とバックグラウンド再生**: ファイルごとに再生位置を自動記憶して途中再開できること。また、画面ロック中や他アプリ使用中のバックグラウンド再生およびロック画面・コントロールセンターからの基本操作に対応すること。
*   **ハイブリッド再生とストレージ衛生管理**: 未キャッシュのファイルは即時ストリーミング再生を開始すると同時にバックグラウンドでファイル単位のローカルキャッシュ保存を行い、以下の3つの契機でローカルキャッシュ（一時ファイルを含む）とレジューム再生位置を消去すること：
    1.  アプリのファイル一覧からDropbox上のファイルを削除したとき（確認ダイアログ承認後）。
    2.  ファイル一覧を再読み込み（同期）した際に、Dropbox上に存在しない孤立キャッシュを検出したとき。
    3.  アプリ内の「全キャッシュ一括クリア」を実行したとき（およびアプリ本体をアンインストールしたとき）。

## Non-Goals

*   「次の曲」「前の曲」ボタン、および複数ファイルの自動連続再生（プレイリスト・キュー機能）。（※リモートの nextTrack / previousTrack コマンドは、AirPods の2回押し＝倍速 1x⇔3x 切り替え、3回押し＝10秒戻るに転用しており、ファイル移動には使わない）
*   音声最適化を手動でオン/オフするUIスイッチ、および周波数イコライザー設定画面。
*   再生画面における複数フォルダ階層の移動（対象フォルダの変更はフォルダ選択設定時のみ）。
*   Google Drive、OneDrive、iCloud DriveなどDropbox以外のクラウドストレージ対応。
*   音声ファイルの編集、ブックマークへのテキストメモ付与、Dropboxへのファイルアップロード機能。

## Open Questions

*   現時点で未解決の要件・設計上の質問はありません。

## Critical User Journeys (CUJs)

### CUJ 1: ラジオ番組のストリーミング再生・倍速切替・CMスキップ

*   **Given**: ユーザーがDropbox連携を完了し、対象フォルダ内のMP3ファイル一覧がファイル名順に表示されている。
*   **When**: 一覧からラジオ番組のMP3をタップして再生を開始し、「3x」倍速ボタンを押してトークを聴取中に「+30s」「+1m」ボタンでCMをスキップし、曲が始まったタイミングで「1x」ボタンを押す。
*   **Then**: タップ直後からストリーミング再生と並行キャッシュ保存が始まり、3倍速時は音声向けピッチ補正で明瞭な声で再生される。1画面のまま画面遷移なしで秒数スキップと1倍速への切り替えが即座に反映され、中断時や再起動後も前回の再生位置から再開できる。

### CUJ 2: 聴取済みファイルの削除とローカルキャッシュの連動消去

*   **Given**: ファイル一覧画面が表示されており、あるMP3ファイルが現在再生中（または聴取完了してローカルにキャッシュが存在する状態）である。
*   **When**: ユーザーがファイル一覧で該当ファイルの削除操作を行い、確認ダイアログ（「Dropboxとキャッシュから削除しますか？」）で削除を承認する。
*   **Then**: 対象ファイルが再生中またはキャッシュダウンロード中の場合は即座に停止してプレイヤーが未選択状態（初期状態）に戻り、Dropbox上の元ファイル、端末内の該当ローカルキャッシュファイル、および保存されていたレジューム再生位置がすべて削除され、一覧から消える。

### CUJ 3: 別端末削除時の孤立キャッシュ自動パージと全キャッシュ一括クリア

*   **Given**: 端末内に複数のMP3のローカルキャッシュとレジューム再生位置が保存されており、そのうち一部のファイルがPCからDropbox上で直接削除されている。
*   **When**: ユーザーがアプリでファイル一覧を再読み込み（同期）する。または、一覧画面の「全キャッシュ一括クリア」ボタンを実行する。
*   **Then**: 一覧の再読み込み時にはDropbox上に存在しなくなったファイルのローカルキャッシュとレジューム位置が自動的に検出・削除される。「全キャッシュ一括クリア」実行時には、再生が停止して初期状態に戻り、全ファイルのローカルキャッシュと全レジューム位置が一括で消去され、端末ストレージが解放される。

--------------------------------------------------------------------------------

## Technical Plan (Architecture)

### 1. システム構成とコンポーネント境界

iOS 17.0以降を対象とし、SwiftUI と Observation フレームワークを用いた単方向データフローで構成します。Dropbox連携（iPhoneにインストールされた公式Dropboxアプリ経由のOAuth 2.0 PKCE連携＋未インストール時のWeb認証フォールバック、Keychainトークン管理、ファイルAPI呼び出し）にはDropbox公式の `SwiftyDropbox` SDK を採用し、音声再生・キャッシュ管理はiOS標準フレームワーク（`Foundation`, `AVFoundation`, `MediaPlayer`）で実装します。

```text
+-------------------------------------------------------------------------+
|                         MainPlayerScreen (SwiftUI)                      |
|  +-------------------------------------------------------------------+  |
|  | Top Area: FileListSection (画面上部 55-60%)                        |  |
|  | - Toolbar: フォルダ選択 / 昇順・降順トグル / 全キャッシュクリア / 更新 |  |
|  | - List: MP3ファイル行 (キャッシュ状態表示・再生中表示・スワイプ削除)  |  |
|  +-------------------------------------------------------------------+  |
|  +-------------------------------------------------------------------+  |
|  | Bottom Area: PlayerControllerSection (画面下部 40-45% 常駐)        |  |
|  | - Row 1: 再生中ファイル名 + シークバー (経過時間 / 残り時間)         |  |
|  | - Row 2: スキップ6ボタン [-1m] [-30s] [-10s] [+10s] [+30s] [+1m]   |  |
|  | - Row 3: 再生/停止トグル + 倍速4ボタン [1x] [1.5x] [2x] [3x]        |  |
|  | - Row 4: 音量スライダー (SystemVolumeSlider)                       |  |
|  +-------------------------------------------------------------------+  |
+-------------------------------------------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                    PlayerViewModel (@Observable, @MainActor)            |
+-------------------------------------------------------------------------+
         |                           |                            |
         v                           v                            v
+------------------+       +--------------------+       +-----------------+
| DropboxAPIClient |       | AudioCacheManager  |       | PlaybackEngine  |
| - SwiftyDropbox  |       | - 1 MP3 = 1 File   |       | - AVPlayer      |
| - App/Web OAuth  |       | - BG DownloadTask  |       | - TimeDomain    |
| - listFolder     |       | - Exclude Backup   |       | - Hot-Swap Item |
| - getTempLink    |       | - Orphan GC Purge  |       | - AudioSession  |
| - deleteV2       |       | - Clear All Cache  |       | - RemoteCommand |
+------------------+       +--------------------+       +-----------------+
                                     |                            |
                                     +-------------+--------------+
                                                   v
                                     +----------------------------+
                                     |     PlaybackStateStore     |
                                     | - Resume Positions Map     |
                                     | - Target Dropbox Folder    |
                                     | - Sort Order & Speed Rate  |
                                     +----------------------------+
```

### 2. 主要コンポーネントの責務

1.  **`DropboxAPIClient` (`SwiftyDropbox` SDK 連携)**
    *   Dropbox公式の `SwiftyDropbox`（`DropboxClientsManager.authorizeFromControllerV2` および `handleRedirectURL`）を用い、iPhoneにDropbox公式アプリ（`dbapi-2` / `dbapi-8-emm`）がインストールされている場合はDropboxアプリを直接起動してワンタップでPKCE認証を行い、未インストール時はアプリ内ブラウザ認証へ自動フォールバックします。取得したトークンはSDKによってKeychainに保存・自動更新されます。
    *   使用するDropbox API v2エンドポイントは以下の3系統に限定します：
        *   `files.listFolder` および `files.listFolderContinue`：フォルダ一覧（フォルダ選択用）および対象フォルダ内の `.mp3` ファイル一覧取得（ページネーションが存在する場合は全件取得まで自動継続）。
        *   `files.getTemporaryLink`：即時ストリーミング再生およびバックグラウンドキャッシュ保存用の一時URL（4時間有効）の取得。ローカルキャッシュ保存用のダウンロードは、この一時URLに対する直接GETリクエストで実行します。
        *   `files.deleteV2`：指定ファイルのDropbox上からの削除。

2.  **`AudioCacheManager`（1 MP3 ＝ 1 ローカルキャッシュファイル管理）**
    *   **保存先とバックアップ除外**: アプリの `Application Support/AudioCache/` ディレクトリを使用します。OSによる一時領域（`Caches/`）の自動パージ対象から外しつつ、iCloudバックアップの対象から除外設定を行います。アプリ本体をアンインストールした際はOSによってディレクトリごと消去されます。
    *   **単一キーによるファイル命名規則**: Dropboxの不変なファイルID（`fileId`）の英数字以外をハイフンに置換した `<sanitizedFileId>` をキーとし、確定キャッシュファイルを `<sanitizedFileId>.mp3`、ダウンロード中の一時ファイルを `<sanitizedFileId>.part` として保存します。これにより、Dropbox上でファイル名が変更された場合でも1つのMP3ファイルが常に1つのローカルファイルに1対1対応し、ダウンロード完了時に `.part` から `.mp3` へアトミックに置換します。

3.  **`PlaybackEngine`（即時ストリーミング再生 ＋ ローカル切り替え ＆ 音声最適化）**
    *   **ハイブリッド再生・ローカルホットスワップ機構**:
        1.  ユーザーが一覧のMP3をタップした際、`AudioCacheManager` に完了済みのローカルキャッシュファイルが存在すれば、最初からローカルファイルURLで再生を開始します。
        2.  未キャッシュの場合は、`DropboxAPIClient` で一時URLを取得し、まずはリモートURLで即座にストリーミング再生を開始します。同時に `AudioCacheManager` で同じ一時URLからバックグラウンドダウンロードを開始します。
        3.  バックグラウンドダウンロードが完了してローカル `.mp3` ファイルが確定した時点で、ユーザーがシークバーをドラッグ操作中（スクラブ中）でないことを確認し、現在の再生位置・再生状態・選択中の倍速を維持したまま再生ソースをローカルファイルへ切り替えます。
    *   **倍速再生と自動音声ピッチ補正**:
        *   すべての再生アイテムに時間領域の音声向けピッチ補正方式を適用します。これにより、1.5倍・2倍・3倍速再生時に人間の声に金属的な位相歪みが発生せず、ラジオのトークを明瞭に聴取できます。1倍速時はタイムストレッチ処理自体がバイパスされるため、音楽パートもそのままの音質で再生されます。
        *   一時停止状態からの再開時やファイル切り替え時にも、現在選択されている倍速（1x / 1.5x / 2x / 3x）がリセットされずに維持される制御を行います。
    *   **6種スキップとシーク制御**:
        *   `-60秒`, `-30秒`, `-10秒`, `+10秒`, `+30秒`, `+60秒` の各ボタンタップ時は、再生位置を `0` 秒から総再生時間の範囲にクランプした上で、フレーム単位の正確なシークを実行します。
    *   **バックグラウンド再生・ロック画面・音量連携**:
        *   バックグラウンド再生を有効化し、電話着信等のオーディオ割り込みやイヤホン切断時は自動で一時停止して再生位置を保存します。
        *   ロック画面およびコントロールセンターにファイル名・現在位置・総時間・再生速度を反映し、ロック画面からの再生/一時停止およびスキップ操作を受け付けます。
        *   下部コントローラの音量調整スライダーは、iOSのシステム音量と直接連動するスライダービューを使用します。

4.  **`PlaybackStateStore`（レジューム位置・設定の永続化）**
    *   Dropboxの `fileId` をキー、再生秒数を値とする辞書をローカルに保存します。
    *   保存タイミングは `(1)` 再生中の5秒周期タイマー、`(2)` 一時停止時、`(3)` 6種スキップまたはシークバー操作完了時、`(4)` 別ファイルへの切り替え直前、`(5)` アプリのバックグラウンド遷移時の5箇所とし、アプリ強制終了時でも再生位置の消失を最大5秒以内に抑える設計とします。

### 3. データフロー図（再生・並行キャッシュ・削除・一括クリア）

```text
[1. 未キャッシュファイルの再生開始とローカル切り替え]
User Tap MP3
  |--> (ローカルキャッシュあり) --> AVPlayer(file://) で即時再生 & レジューム位置へSeek
  |
  +--> (未キャッシュ)
         |--(A) get_temporary_link --> AVPlayer(https://) で即時ストリーミング再生開始
         |--(B) URLSessionDownloadTask (lowPriority)
                  --> AudioCache/<sanitizedFileId>.part へ並行ダウンロード
                                              |
                                       (ダウンロード完了)
                                              v
                                   AudioCache/<sanitizedFileId>.mp3 として確定
                                              |
                                              v
                                   現在位置(currentTime)と速度(rate)を引き継ぎ
                                   AVPlayer の再生アイテムを file:// へホットスワップ

[2. 個別ファイル削除 / 一覧同期(孤立キャッシュGC) / 全キャッシュ一括クリア]
- 個別削除 (確認ダイアログ承認後):
    対象が再生中・DL中なら即停止 & 初期状態化 --> Dropbox delete_v2
    --> ローカル .mp3/.part 削除 --> 該当ファイルのレジューム位置削除
- 一覧同期 (list_folder 完了時):
    ローカルキャッシュ一覧とリモート validFileIds を突合
    --> リモートに存在しないローカル .mp3/.part とレジューム位置を自動削除
- 全キャッシュ一括クリア:
    再生中・DL中なら即停止 & 初期状態化
    --> AudioCache/ 内の全ファイル削除 --> 全ファイルのレジューム位置辞書を空にリセット
```

--------------------------------------------------------------------------------

## Alternatives Considered

### Alternative A: `AVPlayer` に Dropbox の一時ストリーミングURLを渡し、OS標準キャッシュのみに任せる方式

*   **Pros**: アプリ側でダウンロード処理やローカルファイル管理を実装する必要がなく、コード量が最小になる。
*   **Cons**: キャッシュデータがiOS内部のブラックボックス領域に断片的に保持されるため、ファイル単位でキャッシュを消去する制御ができない。また、一時URLの有効期限（4時間）が切れた場合や、長尺ファイルで±10秒/30秒/1分スキップを繰り返した場合に毎回ネットワーク再通信が発生する。
*   **Reason for Rejection**: 「削除したファイルのキャッシュを消し、端末のストレージを圧迫しない」という必須要件と、秒数スキップの即応性を満たせないため却下。

### Alternative B: `AVAssetResourceLoaderDelegate` によるストリーム中継・チャンク順次書き込み方式

*   **Pros**: 再生用のストリーミング通信とローカルキャッシュ保存用の通信を1本のHTTP Rangeストリームに統合でき、初回再生時の通信量の重複が発生しない。
*   **Cons**: `AVPlayer` がMP3再生開始時に先頭と末尾（ID3メタデータ確認用）など不連続なバイト範囲を要求するため、取得済みバイト範囲のマップ管理と未取得領域へのRangeリクエスト制御を自前で実装する必要がある。可変ビットレート（VBR）のMP3で未取得領域へスキップを連打した際、Rangeリクエストの競合やフレーム境界のズレによりデコード停止を招くリスクが高い。
*   **Reason for Rejection**: 実装の複雑度とシーク連打時の再生停止リスクが高く、即時ストリーミング再生＋バックグラウンド並行ダウンロード方式（採用案）の方がiOS標準の安定した再生・ダウンロード機構を活かせるため却下。

### Alternative C: ファイル全体のダウンロード完了を待ってから再生を開始する方式（Download-then-Play）

*   **Pros**: 再生開始時点で常に完全なローカルMP3ファイルが存在するため、リモートからローカルへの再生アイテム差し替え処理が不要になる。
*   **Cons**: 1〜2時間の長尺ラジオ番組ファイルを初回タップした際、ファイル全体のダウンロードが完了するまで再生が始まらず、ユーザーに待ち時間を強いる。
*   **Reason for Rejection**: タップ直後から待たずに聴き始められるストリーミングの利便性を損なうため却下。

### Alternative D: 「次の曲・前の曲」ボタンおよび手動の「音声用に最適化」スイッチをUIに残す構成

*   **Pros**: 音楽アルバムの連続再生や、ユーザーが任意のタイミングでピッチ補正方式を手動変更する操作が可能になる。
*   **Cons**: 1画面の下部コントローラに6個のスキップボタンと4個の倍速ボタンが並ぶ中で「次の曲・前の曲」ボタンが存在すると、秒数スキップ中に誤タップして別ファイルへ切り替わり、聴取体験を損なう。また、「3倍速でトークを聴き、1倍速で曲を聴く」運用において、倍速ボタンとは別に音声最適化スイッチを手動で切り替えるのは二度手間になる。
*   **Reason for Rejection**: 主用途である単一ラジオ番組の聴取には不要であり、UIの過密化と誤操作を防ぐため却下（音声最適化は時間領域アルゴリズムの自動適用により裏側で処理する方式に統合）。

### Alternative E: ファイル一覧画面とプレイヤー画面を別画面（モーダルやプッシュ遷移）に分ける構成

*   **Pros**: 1画面あたりの情報密度が下がり、各画面のレイアウト余白を広く取れる。
*   **Cons**: ファイルの選択・並べ替え・聴取後の削除と、再生・スキップ・倍速変更の間で毎回画面を行き来する必要が生じる。
*   **Reason for Rejection**: 既存アプリ（CloudBeats）における「画面を行ったり来たりする煩わしさ」を解消するという本アプリの核心的な目的と矛盾するため却下。

### Alternative F: `SwiftyDropbox` を使わず `ASWebAuthenticationSession` と独自 URL スキーム処理で自前実装する方式

*   **Pros**: 外部 Swift Package への依存をゼロにできる。
*   **Cons**: iPhone に公式 Dropbox アプリがインストールされている場合の App-to-App 認証（`dbapi-2` / `dbapi-8-emm` スキームの呼び出し、コロン区切り `state` や `extra_query_params` の組み立て、レガシー互換を含む `db-<APP_KEY>://1/connect` コールバックの解析）および Keychain トークン管理・自動リフレッシュをすべて自前で維持する必要があり、Dropbox アプリ側の仕様変更に対して脆弱になる。
*   **Reason for Rejection**: 公式の `SwiftyDropbox` SDK（外部ライブラリ依存なし・単一パッケージ）を採用する方が、Dropbox アプリ経由のワンタップ認証＋未インストール時の Web 認証フォールバック・Keychain トークン管理を公式実装で安全かつ簡潔に扱えるため却下。

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Security & Privacy**:
    *   Dropbox OAuth 2.0 認証には Authorization Code Flow with PKCE を使用し、アプリバイナリ内に Client Secret を保持しない。
    *   取得したアクセストークンおよびリフレッシュトークンは `UserDefaults` ではなく iOS のシステム Keychain に暗号化保存する。
*   **Storage Hygiene & Performance**:
    *   ローカルキャッシュ保存先（`Application Support/AudioCache`）は iCloud バックアップ対象から除外する。
    *   個別ファイル削除時、一覧同期時の孤立キャッシュ検出時、および「全キャッシュ一括クリア」実行時には、確定済みの `.mp3` ファイルだけでなくダウンロード途中の `.part` 一時ファイルおよび対応するレジューム再生位置データも削除対象に含め、残存ファイルによるストレージ消費を防止する。

### Risks & Mitigations

*   **同時通信時のネットワーク帯域競合**:
    *   *Risk*: 低速なモバイル回線環境で未キャッシュファイルを再生した際、`AVPlayer` のストリーミング通信と `AudioCacheManager` のバックグラウンドダウンロード通信が帯域を奪い合い、再生開始遅延や音途切れが発生するリスク。
    *   *Mitigation*: バックグラウンドダウンロードのタスク優先度を低優先度（`URLSessionTask.lowPriority`）に設定し、OSのネットワークスケジューラにストリーミング再生側の通信を優先させる。
*   **ホットスワップ時のシーク競合と再生位置ズレ**:
    *   *Risk*: バックグラウンドダウンロード完了に伴うローカルファイルへの再生アイテム差し替え（ホットスワップ）の瞬間に、ユーザーがシークバーをドラッグ操作していると位置ズレが生じるリスク。
    *   *Mitigation*: ユーザーがシークバーを操作中（スクラブ中）でないことを条件とし、差し替え用のローカル再生アイテムが最新の再生位置へのシークを完了したコールバック内でアイテム置換を実行する。
*   **ダウンロード失敗・端末ストレージ容量不足時のフォールバック**:
    *   *Risk*: バックグラウンドダウンロード中のネットワーク切断や、端末の空き容量不足エラー（ディスクフル）によりキャッシュ書き込みが失敗するリスク。
    *   *Mitigation*: ダウンロード失敗やディスク書き込みエラー発生時は、書き込み途中の `.part` 一時ファイルを即座に削除し、現在実行中のリモートURLストリーミング再生を中断せずそのまま継続する（ユーザーの明示的な削除・同期・一括クリアと連動する原則を保つため、不透明なLRU自動削除等は導入しない）。

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Implementation Phases & Checkpoints

実装は以下の4つの論理フェーズに分割して段階的に進め、各フェーズ完了時点でビルドおよび単体テストの成功を確認します。

1.  **Phase 1: Project Skeleton, Domain Models & Persistence**
    *   **Target Files**: `./project.yml`, `./MyCloudBeats/Info.plist`, `./MyCloudBeats/Models/RadioFileItem.swift`, `./MyCloudBeats/Persistence/PlaybackStateStore.swift`
    *   **Checkpoint**: `xcodegen generate` 実行後、`SwiftyDropbox` パッケージ解決および基礎モデル・永続化層がコンパイルエラーなくビルドできること。
2.  **Phase 2: Dropbox API Client & Local Cache Manager**
    *   **Target Files**: `./MyCloudBeats/Services/Dropbox/DropboxAPIClient.swift`, `./MyCloudBeats/Services/Cache/AudioCacheManager.swift`, `./MyCloudBeatsTests/AudioCacheManagerTests.swift`
    *   **Checkpoint**: `xcodebuild test` を実行し、`AudioCacheManagerTests`（`<sanitizedFileId>.mp3` 単一キー保存、バックアップ除外設定、個別削除、孤立キャッシュパージ、全キャッシュ一括削除）がすべてパスすること。
3.  **Phase 3: Audio Playback Engine**
    *   **Target Files**: `./MyCloudBeats/Services/Playback/PlaybackEngine.swift`, `./MyCloudBeatsTests/PlaybackEngineTests.swift`
    *   **Checkpoint**: `xcodebuild test` を実行し、`PlaybackEngineTests`（`.timeDomain` 自動適用、倍速維持、6種スキップの境界クランプ計算、ローカルファイルへのホットスワップ）がすべてパスすること。
4.  **Phase 4: ViewModel Integration, SwiftUI Views & End-to-End Unit Tests**
    *   **Target Files**: `./MyCloudBeats/App/MyCloudBeatsApp.swift`, `./MyCloudBeats/ViewModels/PlayerViewModel.swift`, `./MyCloudBeats/Views/MainPlayerScreen.swift`, `./MyCloudBeats/Views/FileListSectionView.swift`, `./MyCloudBeats/Views/FolderPickerSheetView.swift`, `./MyCloudBeats/Views/PlayerControllerSectionView.swift`, `./MyCloudBeats/Views/SystemVolumeSlider.swift`, `./MyCloudBeatsTests/Mocks/MockServices.swift`, `./MyCloudBeatsTests/PlayerViewModelTests.swift`
    *   **Checkpoint**: `PlayerViewModelTests` を含む全単体テストスイートがパスし、iOSシミュレータ上でアプリ全体がビルド・起動できること。

### Target Files to Create/Modify

#### 1. `./project.yml` (Create)

*   **Type / Scope**: XcodeGen Build Configuration
*   **Rationale**: コマンドラインから再現可能な Xcode プロジェクト（`.xcodeproj`）を生成し、`SwiftyDropbox` パッケージ依存およびアプリケーションターゲット・単体テストターゲットのビルド設定を一元管理するために作成する。
*   **Proposed Changes**:
    *   Deployment Target を `iOS 17.0`、Swift バージョンを `5.10`（Strict Concurrency `-strict-concurrency=complete` 有効）に設定する。
    *   `packages` に `SwiftyDropbox`（`https://github.com/dropbox/SwiftyDropbox.git`, `from: "10.2.0"`）を定義し、`MyCloudBeats` ターゲットの `dependencies` に追加する。
    *   ビルド設定（`settings.base`）に `DROPBOX_APP_KEY`（初期値はプレースホルダ文字列 `"YOUR_DROPBOX_APP_KEY"`、環境変数またはローカル設定で上書き可能）を定義する。
    *   アプリターゲット `MyCloudBeats`（ソース：`./MyCloudBeats`）と単体テストターゲット `MyCloudBeatsTests`（ソース：`./MyCloudBeatsTests`）を定義する。

#### 2. `./MyCloudBeats/Info.plist` (Create)

*   **Type / Scope**: Application Configuration Property List
*   **Rationale**: バックグラウンド音声再生の権限宣言と、`SwiftyDropbox` が公式Dropboxアプリの有無を確認するURLスキームおよびOAuthコールバックを受け取るカスタムURLスキームを登録するために作成する。
*   **Proposed Changes**:
    *   `UIBackgroundModes` に `audio` を設定する。
    *   `LSApplicationQueriesSchemes` に `dbapi-2` と `dbapi-8-emm` を登録する（公式Dropboxアプリ経由のApp-to-App認証判定用）。
    *   `DROPBOX_APP_KEY` キーに `$(DROPBOX_APP_KEY)` を設定し、`CFBundleURLTypes` に `db-$(DROPBOX_APP_KEY)` スキームを登録する（実行時は `Bundle.main.object(forInfoDictionaryKey: "DROPBOX_APP_KEY") as? String` で取得し、未設定または `"YOUR_DROPBOX_APP_KEY"` の場合はUI上でApp Key設定案内エラーを表示する）。
    *   前提となるDropbox App Console側のOAuth 2.0 スコープは `files.metadata.read`, `files.content.read`, `files.content.write` の3つとする。

#### 3. `./MyCloudBeats/App/MyCloudBeatsApp.swift` (Create)

*   **Type / Scope**: SwiftUI App Entry Point
*   **Rationale**: アプリ全体の依存オブジェクト（Client, CacheManager, PlaybackEngine, StateStore, ViewModel）を組み立てて `MainPlayerScreen` に注入し、OAuthコールバックURLの中継とバックグラウンド移行時の再生位置保存を処理するために作成する。
*   **Proposed Changes**:
    *   `DropboxAPIClient`, `AudioCacheManager`, `PlaybackEngine`, `PlaybackStateStore`, `PlayerViewModel` を初期化して `MainPlayerScreen` に注入する。
    *   `.onOpenURL { url in viewModel.handleOpenURL(url) }` を設定し、DropboxアプリまたはWeb認証からのリダイレクトURL（`db-<APP_KEY>://...`）を `DropboxAPIClient`（`DropboxClientsManager.handleRedirectURL`）へ引き渡す。
    *   `@Environment(\.scenePhase)` を監視し、`.inactive` または `.background` へ遷移した際に `PlayerViewModel.persistCurrentPlaybackState()` を呼び出す。

#### 4. `./MyCloudBeats/Models/RadioFileItem.swift` (Create)

*   **Type / Scope**: Domain Models & Value Types
*   **Rationale**: Dropbox上のMP3ファイル情報、ローカルキャッシュ状態、ソート順、および倍速プリセットを型安全に表現し、`YYYYMMDDHHMMSS` ファイル名のソート規則をカプセル化するために作成する。
*   **Proposed Changes**:
    *   `struct RadioFileItem: Identifiable, Equatable, Sendable`:
        *   Fields: `id: String` (Dropbox file ID), `name: String`, `pathLower: String`, `pathDisplay: String`, `size: Int64`, `cacheStatus: CacheStatus`, `resumePosition: TimeInterval?`
    *   `enum CacheStatus: Equatable, Sendable`: `.notCached`, `.downloading(progress: Double)`, `.cached(localURL: URL)`
    *   `struct DropboxFolderItem: Identifiable, Equatable, Sendable`: `id: String`, `name: String`, `pathDisplay: String`, `pathLower: String`
    *   `enum SortOrder: String, Codable, CaseIterable, Sendable`: `.ascending`, `.descending`（ファイル名の標準辞書順比較 `localizedStandardCompare` または ASCII 比較で昇順・降順を判定するコンパレータ関数 `func sort(_ items: [RadioFileItem]) -> [RadioFileItem]` を提供）
    *   `enum PlaybackSpeed: Float, Codable, CaseIterable, Sendable`: `x1_0 = 1.0`, `x1_5 = 1.5`, `x2_0 = 2.0`, `x3_0 = 3.0`（表示ラベル `"1x"`, `"1.5x"`, `"2x"`, `"3x"` を提供）

#### 5. `./MyCloudBeats/Services/Dropbox/DropboxAPIClient.swift` (Create)

*   **Type / Scope**: Networking / Cloud Storage Service (`SwiftyDropbox` Wrapper)
*   **Rationale**: `SwiftyDropbox` SDK を用いたDropbox連携（Dropboxアプリ経由またはWebフォールバックによるPKCE認証、Keychainトークン管理・自動更新、フォルダ一覧取得、MP3一覧のページネーション取得、一時ストリーミングURL取得、ファイル削除）を抽象化・実装するために作成する。
*   **Proposed Changes**:
    *   `protocol DropboxServicing: Sendable`:
        *   `func isAuthenticated() async -> Bool`
        *   `@MainActor func authenticate(presentationAnchor: ASPresentationAnchor) async throws`
        *   `@MainActor @discardableResult func handleOpenURL(_ url: URL) -> Bool`
        *   `func listFolders(at path: String) async throws -> [DropboxFolderItem]`
        *   `func listMP3Files(in folderPath: String) async throws -> [RadioFileItem]`
        *   `func getTemporaryStreamingURL(for filePath: String) async throws -> URL`
        *   `func deleteFile(at filePath: String) async throws`
    *   `final class DropboxAPIClient: NSObject, DropboxServicing`:
        *   **`SwiftyDropbox` OAuth 2.0 PKCE 認証仕様**:
            *   初回実行時に `DropboxClientsManager.setupWithAppKey(appKey)` でSDKを初期化する。
            *   `authenticate(presentationAnchor:)` では `ScopeRequest(scopeType: .user, scopes: ["files.metadata.read", "files.content.read", "files.content.write"], includeGrantedScopes: false)` を指定して `DropboxClientsManager.authorizeFromControllerV2` を呼び出す。端末に公式DropboxアプリがインストールされていればDropboxアプリが直接起動し、未インストール時はSDK内の `SFSafariViewController` が表示される。
            *   コールバックURLは `handleOpenURL(_:)` 内の `DropboxClientsManager.handleRedirectURL(url, includeBackgroundClient: false)` で処理し、待機中の `CheckedContinuation` を再開する（ユーザーがDropboxアプリから何も操作せず直接スワイプで戻った場合も `UIApplication.didBecomeActiveNotification` 監視により安全にキャンセル解除する）。
        *   **Dropbox API v2 呼び出し仕様**:
            *   `listFolders` / `listMP3Files`：`client.files.listFolder(path: normalizedPath, recursive: false)` を呼び出す。ルートフォルダ（`""` または `"/"`）が指定された場合は `normalizedPath` を空文字列 `""` に正規化する。レスポンスの `entries` のうち `Files.FolderMetadata` を `DropboxFolderItem`、`Files.FileMetadata` かつ `RadioFileItem.isMP3FileName(file.name)` を満たすものを `RadioFileItem` として抽出し、`hasMore == true` の間は `client.files.listFolderContinue(cursor:)` をループ呼び出しして全件を結合する。
            *   `getTemporaryStreamingURL`：`client.files.getTemporaryLink(path: filePath)` を呼び出し、レスポンスの `link` を `URL` に変換して返す。
            *   `deleteFile`：`client.files.deleteV2(path: filePath)` を呼び出す。

#### 6. `./MyCloudBeats/Services/Cache/AudioCacheManager.swift` (Create)

*   **Type / Scope**: Local Storage & Download Manager
*   **Rationale**: 「1 MP3 ＝ 1 ローカルキャッシュファイル」の原則に基づき、`fileId` 単一キーによるバックグラウンド並行ダウンロード、iCloudバックアップ除外設定、個別キャッシュ削除、一覧同期時の孤立キャッシュ自動パージ、および全キャッシュ一括クリアを管理するために作成する。
*   **Proposed Changes**:
    *   `protocol AudioCacheManaging: AnyObject, Sendable`:
        *   `func cachedFileURL(for fileId: String) -> URL?`
        *   `func startCaching(fileId: String, from remoteURL: URL, onProgress: @escaping @Sendable (Double) -> Void) async throws -> URL`
        *   `func cancelCaching(for fileId: String)`
        *   `func removeCache(for fileId: String) throws`
        *   `func purgeOrphanedCaches(validFileIds: Set<String>) throws`
        *   `func clearAllCaches() throws`
    *   `final class AudioCacheManager: NSObject, AudioCacheManaging, URLSessionDownloadDelegate`:
        *   **ディレクトリ初期化**: `Application Support/AudioCache`（テスト時は注入されたカスタムディレクトリ）を作成し、`URLResourceValues.isExcludedFromBackup = true` を設定する。
        *   **単一キー命名とサニタイズ規則**: `static func sanitizeFileId(_ fileId: String) -> String` により、`fileId` 内のASCII英数字（`a-z`, `A-Z`, `0-9`）以外の文字をすべてハイフン `-` に置換して `<sanitizedFileId>` を生成する。ダウンロード中の一時ファイルは `<sanitizedFileId>.part`、完了後の確定ファイルは `<sanitizedFileId>.mp3` として保存する。
        *   **低優先度ダウンロードとエラー時フォールバック**: `startCaching` で生成する `URLSessionDownloadTask` には `task.priority = URLSessionTask.lowPriority` を設定し、完了時に `<sanitizedFileId>.mp3` へアトミックに移動して `isExcludedFromBackup = true` を設定する。ネットワークエラーやディスク容量不足エラー（`NSFileWriteOutOfSpaceError` 等）が発生した場合は `<sanitizedFileId>.part` を即座に削除してエラーをスローする。
        *   **孤立キャッシュパージと一括クリア**: `purgeOrphanedCaches(validFileIds:)` は `validFileIds` をサニタイズした許可プレフィックス集合を生成し、`AudioCache` ディレクトリ内の全ファイル（`.mp3` および `.part`）のうち許可集合に含まれないものをすべて削除する。`clearAllCaches()` は進行中の全ダウンロードタスクをキャンセルし、ディレクトリ内の全ファイルを削除する。

#### 7. `./MyCloudBeats/Services/Playback/PlaybackEngine.swift` (Create)

*   **Type / Scope**: Audio Playback & Media Session Service
*   **Rationale**: `AVPlayer` を用いた即時ストリーミング再生、並行ダウンロード完了時のローカルファイルへのホットスワップ、`.timeDomain` による音声向け倍速ピッチ補正、6種スキップ、およびバックグラウンド再生・ロック画面連携を制御するために作成する。
*   **Proposed Changes**:
    *   `enum SkipInterval: TimeInterval, CaseIterable, Sendable`: `back60 = -60`, `back30 = -30`, `back10 = -10`, `forward10 = 10`, `forward30 = 30`, `forward60 = 60`
    *   `protocol PlaybackControlling: AnyObject, MainActor`:
        *   `var isPlaying: Bool { get }`
        *   `var currentFileId: String? { get }`
        *   `var currentTime: TimeInterval { get }`
        *   `var duration: TimeInterval { get }`
        *   `var playbackSpeed: PlaybackSpeed { get }`
        *   `var onPeriodicTimeUpdate: ((String, TimeInterval) -> Void)? { get set }`
        *   `var onStateChange: ((_ isPlaying: Bool, _ currentTime: TimeInterval, _ duration: TimeInterval) -> Void)? { get set }`
        *   `func loadAndPlay(fileId: String, title: String, sourceURL: URL, resumeTime: TimeInterval, speed: PlaybackSpeed)`
        *   `func switchToLocalFile(fileId: String, localURL: URL, isScrubbing: Bool)`
        *   `func togglePlayPause()`
        *   `func seek(to time: TimeInterval)`
        *   `func skip(_ interval: SkipInterval)`
        *   `func setSpeed(_ speed: PlaybackSpeed)`
        *   `func stopAndReset()`
    *   `@MainActor final class PlaybackEngine: PlaybackControlling`:
        *   `AVPlayerItem` 生成時に必ず `item.audioTimePitchAlgorithm = .timeDomain` を設定する。
        *   `switchToLocalFile(fileId:localURL:isScrubbing:)` は、`currentFileId == fileId` かつ `!isScrubbing` の場合に、現在の `currentTime`、`isPlaying`、`playbackSpeed` を取得して `localURL` から新規 `AVPlayerItem`（`.timeDomain` 設定済み）を生成し、`seek(to: currentTime, toleranceBefore: .zero, toleranceAfter: .zero)` の完了コールバック内で `player.replaceCurrentItem(with:)` を実行し、再生中であれば `player.playImmediately(atRate: playbackSpeed.rawValue)` を継続する。
        *   `skip(_ interval: SkipInterval)` は `static func clampedSeekTime(currentTime: TimeInterval, delta: TimeInterval, duration: TimeInterval) -> TimeInterval` により `0`〜`duration` の範囲にクランプした目標位置を算出し、`seek(to: targetTime)` を実行する。
        *   `stopAndReset()` は再生を停止し、`player.replaceCurrentItem(with: nil)` でファイルハンドルを即座に解放し、`currentFileId = nil`, `currentTime = 0`, `duration = 0` に戻して `MPNowPlayingInfoCenter` の表示をクリアし、`onStateChange` を通知する。

#### 8. `./MyCloudBeats/Persistence/PlaybackStateStore.swift` (Create)

*   **Type / Scope**: Local State Persistence
*   **Rationale**: ファイルごとのレジューム再生位置、選択中のDropbox対象フォルダパス、ファイル一覧のソート順、および選択中の倍速設定を永続化・削除するために作成する。
*   **Proposed Changes**:
    *   `protocol PlaybackStateStoring: Sendable`:
        *   `func resumePosition(for fileId: String) -> TimeInterval?`
        *   `func saveResumePosition(_ position: TimeInterval, for fileId: String)`
        *   `func removeResumePosition(for fileId: String)`
        *   `func retainOnlyResumePositions(for validFileIds: Set<String>)`
        *   `func clearAllResumePositions()`
        *   `var selectedFolderPath: String? { get set }`
        *   `var sortOrder: SortOrder { get set }`
        *   `var selectedSpeed: PlaybackSpeed { get set }`
    *   `final class PlaybackStateStore: PlaybackStateStoring`: `UserDefaults`（テスト時は専用Suite）を用いてレジューム位置辞書 `[String: TimeInterval]` および各設定値を保存・更新する。

#### 9. `./MyCloudBeats/ViewModels/PlayerViewModel.swift` (Create)

*   **Type / Scope**: Presentation Logic / ViewModel
*   **Rationale**: 1画面上下分割UIの状態を一元管理し、「認証・フォルダ選択」「ファイル一覧の取得・ソート」「ハイブリッド再生＋並行キャッシュ」「削除確認と再生停止→Dropbox削除→キャッシュ削除の順序保証」「一覧同期時の孤立キャッシュGC」「全キャッシュ一括クリア」を統合制御するために作成する。
*   **Proposed Changes**:
    *   `@Observable @MainActor final class PlayerViewModel`:
        *   State Properties: `isAuthenticated: Bool`, `availableFolders: [DropboxFolderItem]`, `files: [RadioFileItem]`, `sortOrder: SortOrder`, `selectedFolderPath: String?`, `currentFile: RadioFileItem?`, `isPlaying: Bool`, `currentTime: TimeInterval`, `duration: TimeInterval`, `isScrubbing: Bool`, `selectedSpeed: PlaybackSpeed`, `filePendingDeletion: RadioFileItem?`, `isShowingClearCacheConfirmation: Bool`, `isShowingFolderPicker: Bool`, `isLoading: Bool`, `errorMessage: String?`
        *   Key Methods:
            *   `func checkAuthAndLoadInitialData() async`: `DropboxServicing.isAuthenticated()` を確認し、認証済みかつ `selectedFolderPath != nil` なら `refreshFileList()` を実行し、認証済みでフォルダ未選択なら `isShowingFolderPicker = true` に設定する。
            *   `func startDropboxAuth(anchor: ASPresentationAnchor) async` / `@discardableResult func handleOpenURL(_ url: URL) -> Bool`: `DropboxServicing.authenticate(presentationAnchor:)` と `handleOpenURL(_:)` を連携してDropboxアプリまたはWeb認証を完了させ、成功時に `isAuthenticated = true` に更新して `selectedFolderPath == nil` ならフォルダ一覧を読み込んで `isShowingFolderPicker = true` を開く。
            *   `func loadFolders(at path: String) async` / `func selectTargetFolder(_ path: String) async`: 選択された単一フォルダパスを `PlaybackStateStore.selectedFolderPath` に保存し、`refreshFileList()` を呼び出す。
            *   `func refreshFileList() async`: Dropboxから対象フォルダのMP3一覧を取得し、`validFileIds = Set(remoteFiles.map(\.id))` を用いて `AudioCacheManager.purgeOrphanedCaches(validFileIds:)` と `PlaybackStateStore.retainOnlyResumePositions(for:)` を実行して孤立キャッシュと孤立レジューム位置を自動削除した上で、各ファイルのキャッシュ状態とレジューム位置を反映し、`sortOrder.sort(_:)` でソートする。
            *   `func toggleSortOrder()`: `.ascending` と `.descending` を切り替え、`files` を即座に再ソートして `PlaybackStateStore` に保存する。
            *   `func selectAndPlay(_ file: RadioFileItem) async`: 前のファイルのレジューム位置を保存後、`AudioCacheManager.cachedFileURL(for: file.id)` が存在すればローカルURLで `PlaybackEngine.loadAndPlay` を呼ぶ。未キャッシュの場合は `getTemporaryStreamingURL` で一時URLを取得して `PlaybackEngine.loadAndPlay` で即時ストリーミング再生を開始しつつ、非同期タスクで `AudioCacheManager.startCaching(fileId:from:onProgress:)` を走らせ、完了時に `PlaybackEngine.switchToLocalFile(fileId:localURL:isScrubbing:)` を呼び出す（失敗時はエラーを握りつぶしてストリーミング再生をそのまま継続し、キャッシュ状態を `.notCached` に戻す）。
            *   `func togglePlayPause()`, `func seek(to time: TimeInterval)`, `func skip(_ interval: SkipInterval)`, `func setSpeed(_ speed: PlaybackSpeed)`, `func persistCurrentPlaybackState()`: `PlaybackEngine` の対応メソッドを呼び出し、現在位置や選択倍速を `PlaybackStateStore` に即座に保存する。
            *   `func requestDeleteFile(_ file: RadioFileItem)` / `func confirmDeleteFile() async`: 確認ダイアログ表示後、承認されたら `(1)` 対象ファイルが再生中または選択中の場合は `PlaybackEngine.stopAndReset()` を呼び、進行中のキャッシュタスクがあれば `cancelCaching(for: file.id)` を呼ぶ → `(2)` `DropboxServicing.deleteFile(at: file.pathLower)` を実行 → `(3)` `AudioCacheManager.removeCache(for: file.id)` と `PlaybackStateStore.removeResumePosition(for: file.id)` を実行 → `(4)` `files` 配列から除去する。
            *   `func clearAllCachesAndReset()`: `PlaybackEngine.stopAndReset()` を呼び、`AudioCacheManager.clearAllCaches()` と `PlaybackStateStore.clearAllResumePositions()` を実行し、全 `files` の `cacheStatus` を `.notCached`、`resumePosition` を `nil` に更新する。

#### 10. `./MyCloudBeats/Views/MainPlayerScreen.swift` (Create)

*   **Type / Scope**: SwiftUI Root View
*   **Rationale**: 上部のファイル一覧（`FileListSectionView`）と下部の常駐再生コントローラ（`PlayerControllerSectionView`）を1画面の上下分割で配置し、削除確認ダイアログやフォルダ選択シートを制御するために作成する。
*   **Proposed Changes**:
    *   `GeometryReader` と `VStack(spacing: 0)` を用い、上部55〜60%に `FileListSectionView`、下部40〜45%に `PlayerControllerSectionView` を常駐配置する。
    *   `.confirmationDialog`（または `.alert`）でファイル個別削除時の確認ダイアログ（「Dropboxとローカルキャッシュから『<ファイル名>』を削除しますか？」）および全キャッシュ一括クリア確認ダイアログを表示する。

#### 11. `./MyCloudBeats/Views/FileListSectionView.swift` (Create)

*   **Type / Scope**: SwiftUI Subview (Top File List Area)
*   **Rationale**: 未認証時のログインボタン表示、対象フォルダ内のMP3一覧表示、ファイル名昇順・降順ソート切り替え、フォルダ選択起動、全キャッシュ一括クリアボタン、およびファイル個別削除トリガーを提供するために作成する。
*   **Proposed Changes**:
    *   上部ツールバーに「フォルダ選択ボタン」「昇順/降順ソート切替ボタン」「全キャッシュクリアボタン」「再読み込みボタン」を配置する。
    *   `!viewModel.isAuthenticated` の場合はリスト領域の中央に「Dropboxと連携」ボタンを表示し、タップ時に `viewModel.startDropboxAuth(anchor:)` を呼び出す。
    *   認証済みの場合はリスト各行にファイル名、キャッシュ状態アイコン（未キャッシュ / ダウンロード進捗％ / キャッシュ済みチェックマーク）、保存済みレジューム位置バッジ、および削除ボタン（スワイプ削除およびゴミ箱ボタン）を表示する。

#### 12. `./MyCloudBeats/Views/FolderPickerSheetView.swift` (Create)

*   **Type / Scope**: SwiftUI Modal Sheet View
*   **Rationale**: Dropbox内のフォルダ階層を参照し、再生対象とする単一フォルダを選択・確定できるようにするために作成する。
*   **Proposed Changes**:
    *   `viewModel.loadFolders(at:)` を呼び出してフォルダ一覧を表示し、任意のフォルダ（またはルートフォルダ）を選択して「このフォルダを選択」ボタンで `viewModel.selectTargetFolder(_:)` に反映する。

#### 13. `./MyCloudBeats/Views/PlayerControllerSectionView.swift` (Create)

*   **Type / Scope**: SwiftUI Subview (Bottom Persistent Player Controller)
*   **Rationale**: 画面遷移なしで「シークバー」「6種スキップ（±10s/30s/1m）」「再生/停止トグル」「4種倍速（1x/1.5x/2x/3x）」「音量スライダー」を1箇所で操作できるようにするために作成する。
*   **Proposed Changes**:
    *   4段構成のレイアウト：
        1.  **Row 1 (Title & SeekBar)**: 現在選択中のファイル名、ドラッグ操作可能な `Slider`（`onEditingChanged` で `viewModel.isScrubbing` を更新し、完了時に `viewModel.seek(to:)` を呼ぶ）、経過時間（`MM:SS` または `HH:MM:SS`）と残り時間（`-MM:SS`）。
        2.  **Row 2 (6 Skip Buttons)**: 横一列等幅の6ボタン `[-1m] [-30s] [-10s] [+10s] [+30s] [+1m]`。
        3.  **Row 3 (Play Toggle & 4 Speed Buttons)**: 再生/一時停止トグルボタンと4つの倍速ボタン `[1x] [1.5x] [2x] [3x]`（現在選択中の倍速をハイライト表示）。
        4.  **Row 4 (Volume Slider)**: `SystemVolumeSlider` による音量調整スライダー。

#### 14. `./MyCloudBeats/Views/SystemVolumeSlider.swift` (Create)

*   **Type / Scope**: UIKit-to-SwiftUI Bridge (`UIViewRepresentable`)
*   **Rationale**: iOSのシステム音量と直接連動する音量スライダー（`MPVolumeView`）を SwiftUI の下部コントローラ内に埋め込むために作成する。
*   **Proposed Changes**:
    *   `MPVolumeView` をラップする `struct SystemVolumeSlider: UIViewRepresentable` を定義する。

#### 15. `./MyCloudBeatsTests/Mocks/MockServices.swift` (Create)

*   **Type / Scope**: Unit Test Doubles
*   **Rationale**: ネットワーク通信や実機のAVデバイスに依存せず、ViewModelおよび各コンポーネントの境界条件と呼び出し順序を高速・決定論的に検証するために作成する。
*   **Proposed Changes**:
    *   サービス横断の呼び出し順序を記録する `final class SharedCallOrderRecorder`（`private(set) var events: [String] = []`, `func record(_ event: String)`）を定義する。
    *   `DropboxServicing`, `AudioCacheManaging`, `PlaybackControlling`, `PlaybackStateStoring` のインメモリモック実装（`MockDropboxService`, `MockAudioCacheManager`, `MockPlaybackEngine`, `MockPlaybackStateStore`）を定義し、各モックに共通の `SharedCallOrderRecorder` インスタンスを注入できるようにする。

#### 16. `./MyCloudBeatsTests/AudioCacheManagerTests.swift` (Create)

*   **Type / Scope**: Unit Test Suite
*   **Rationale**: ローカルキャッシュの `<sanitizedFileId>.mp3` 単一キー管理、バックアップ除外フラグ、孤立キャッシュパージ、および全キャッシュ一括削除が仕様通り動作することを検証するために作成する。
*   **Proposed Changes**:
    *   一時ディレクトリを用いた `AudioCacheManager` のテスト：
        *   `sanitizeFileId` が記号（`:` や `_` や `/`）をハイフン `-` に変換し、保存された `<sanitizedFileId>.mp3` に `isExcludedFromBackup == true` が設定されていることの検証。
        *   `removeCache(for:)` が指定した `fileId` の `.mp3`（および `.part`）のみを削除し、他ファイルを残すことの検証。
        *   `purgeOrphanedCaches(validFileIds:)` が `validFileIds` に含まれないファイルIDのキャッシュのみを削除することの検証。
        *   `clearAllCaches()` がディレクトリ内の全キャッシュファイルを空にすることの検証。

#### 17. `./MyCloudBeatsTests/PlaybackEngineTests.swift` (Create)

*   **Type / Scope**: Unit Test Suite
*   **Rationale**: 音声向けピッチ補正アルゴリズム（`.timeDomain`）の自動適用、倍速維持、6種スキップの境界クランプ計算、およびローカルファイルへのホットスワップを検証するために作成する。
*   **Proposed Changes**:
    *   生成された `AVPlayerItem` の `audioTimePitchAlgorithm` が常に `.timeDomain` であることの検証。
    *   `-60s`, `-30s`, `-10s`, `+10s`, `+30s`, `+60s` のスキップ計算（`clampedSeekTime`）において、`0` 秒未満が `0` に、`duration` 超過が `duration` にクランプされることの検証。
    *   一時停止→再開後および `switchToLocalFile(fileId:localURL:isScrubbing: false)` 実行後に、選択していた倍速（`1.5x`, `2.0x`, `3.0x`）と再生位置がリセットされず維持されること（および `isScrubbing: true` の場合は差し替えがスキップされること）の検証。

#### 18. `./MyCloudBeatsTests/PlayerViewModelTests.swift` (Create)

*   **Type / Scope**: Unit Test Suite
*   **Rationale**: ソート順、一覧同期時の孤立データ掃除、再生中ファイル削除時の安全な停止・削除順序、全キャッシュクリア時のレジューム位置一括リセット、およびOAuthコールバックURLの中継を検証するために作成する。
*   **Proposed Changes**:
    *   `YYYYMMDDHHMMSS` プレフィックス付きファイル名の昇順・降順ソート切替の検証。
    *   `refreshFileList()` 実行時に、Dropboxから消えたファイルのローカルキャッシュ（`purgeOrphanedCaches`）とレジューム再生位置（`retainOnlyResumePositions`）の両方が削除されることの検証。
    *   再生中のファイルを `confirmDeleteFile()` で削除した際、`SharedCallOrderRecorder.events` により `["playback.stopAndReset", "dropbox.deleteFile", "cache.removeCache", "state.removeResumePosition"]` の順序で実行されることの検証。
    *   `clearAllCachesAndReset()` 実行時に、再生停止・全キャッシュ削除・全レジューム位置リセットがすべて実行されることの検証。
    *   `handleOpenURL(_:)` が `DropboxServicing.handleOpenURL(_:)` に委譲されること、およびパス正規化・App Key検証のテスト。

### Verification Plan

*   **Project Generation & Compilation**:
    *   `xcodegen generate` を実行して Xcode プロジェクトを生成し、`xcodebuild -scheme MyCloudBeats -destination 'platform=iOS Simulator,name=iPhone 17' build` がエラーおよび警告ゼロで成功することを確認する。
*   **Unit Tests**:
    *   `xcodebuild test -scheme MyCloudBeats -destination 'platform=iOS Simulator,name=iPhone 17'` を実行し、`AudioCacheManagerTests`、`PlaybackEngineTests`、`PlayerViewModelTests` の全テストスイートがパスすることを確認する。
*   **Static Analysis & Concurrency Check**:
    *   Swift Strict Concurrency Checking（`-strict-concurrency=complete`）を有効にした状態でデータ競合警告が出ないことを確認する。
*   **Test Coverage Requirement**:
    *   コアロジック（`PlayerViewModel`, `AudioCacheManager`, `PlaybackStateStore`, モデルソート・スキップ計算）において 85% 以上のコードカバレッジを達成する。

--------------------------------------------------------------------------------

<!-- Provenance: Indicates initial structural drafting via EGM. -->

*Drafted with EGM*
