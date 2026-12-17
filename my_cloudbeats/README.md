# MyCloudBeats (iOS)

Dropbox 上の単一フォルダに保存された録音ラジオ番組（`YYYYMMDDHHMMSS` プレフィックス付きの `.mp3` ファイル）を、倍速再生・スキップ・ストリーミング＋自動キャッシュで快適に聴くための iOS アプリです。

**[SideStore](https://sidestore.io/) + LocalDevVPN** を使用して、iPhone 単体でアプリのインストールおよび 7 日間の証明書更新（リフレッシュ）を完結できる構成になっています。

---

## 主な機能

- **Dropbox 公式 SDK (`SwiftyDropbox`) 連携**: iPhone に Dropbox 公式アプリが入っていればワンタップで App-to-App 認証、入っていない場合は Safari 認証（PKCE）に自動フォールバック。
- **1画面完結の2分割UI**:
  - **上部（ファイル一覧）**: 対象フォルダの `.mp3` 一覧表示、ファイル名昇順/降順ソート、フォルダ変更、スワイプでの個別削除（Dropbox本体のゴミ箱移動＋ローカルキャッシュ削除）、一括キャッシュクリア。
  - **下部（プレイヤーコントローラー）**: シークバー、6種のスキップボタン（`-1m`, `-30s`, `-10s`, `+10s`, `+30s`, `+1m`）、再生/一時停止、4段階の倍速ボタン（`1x`, `1.5x`, `2x`, `3x`、`.timeDomain` ピッチ補正で話し声が自然）、システム音量スライダー。
- **ハイブリッド再生（ストリーミング＋バックグラウンドキャッシュ）**:
  - 未キャッシュ時は一時ストリーミング URL で即座に再生を開始しつつ、裏で `Application Support/AudioCache`（iCloud バックアップ対象外）へダウンロードし、完了次第シームレスにローカル再生へ切り替え。
- **レジューム機能**:
  - ファイルごとの再生位置、選択フォルダ、再生速度、ソート順を自動保存・復元。
- **スリープ防止**: アプリが前面にある間は画面の自動ロックを無効化。
- **AirPods（ステム押下）操作**:
  - 1回押し: 再生/一時停止
  - 2回押し: 倍速切り替え（`1x` → `3x`、それ以外 → `1x`）
  - 3回押し: 10秒戻る
- **Apple Watch 操作**（watchOS 標準の「再生中 / Now Playing」アプリ経由。専用 Watch アプリは不要）:
  - 再生/一時停止、10秒戻る、30秒進む、デジタルクラウンで音量
  - 画面端の「…」メニューから倍速切り替え（`1x` ⇔ `3x`）

---

## SideStore でのインストール手順

### 1. IPA ファイルの生成

> 前提: [XcodeGen](https://github.com/yonaskolb/XcodeGen) が必要です（`brew install xcodegen`）。`build_ipa.sh` が最初に `xcodegen generate` を実行します。

Mac のターミナルで `my_cloudbeats/` に移動し、ビルドスクリプトを実行します。

```bash
chmod +x build_ipa.sh
./build_ipa.sh
```

成功すると `build/MyCloudBeats.ipa` が生成されます。iCloud Drive の `Downloads` フォルダ（`~/Library/Mobile Documents/com~apple~CloudDocs/Downloads`）があれば、そこにも自動でコピーされます。

### 2. iPhone への転送とインストール

1. 生成された `build/MyCloudBeats.ipa` を **iCloud Drive** や **AirDrop** で iPhone に転送します。
2. iPhone で **LocalDevVPN（または StosVPN）** を ON にします。
3. **SideStore** アプリを開き、**「My Apps」タブの「＋」ボタン** から `MyCloudBeats.ipa` を選択してインストールします。

---

## 設定仕様（SideStore 互換）

SideStore で署名・リフレッシュ時のエラー（`The specified appIdName cannot be used` 等）を防ぐため、[`project.yml`](project.yml) で以下の設定を行っています。

- `PRODUCT_BUNDLE_IDENTIFIER`: `com.tobara.MyCloudBeats`
- `CFBundleName` / `CFBundleDisplayName`: `MyCloudBeats`（ASCII 文字のみ）
- `DROPBOX_APP_KEY`: Dropbox App Console の App Key（`db-<APP_KEY>` URL スキームに自動展開）
