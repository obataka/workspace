# AudioPlayingDetector (オーディオ再生判定カスタムアクション)

iOS 純正「ショートカット」アプリ向けに、CloudBeats や Spotify、YouTube などのサードパーティ製音楽・動画プレイヤーが**現在オーディオを再生中かどうかを判定し、Bool値（true / false）を返す**最小構成のカスタム iOS アプリ（App Intent）です。

無料の Apple Developer アカウントで発生する**「7日間のプロビジョニング有効期限（7日の壁）」を PC 不要で完全突破する自立運用手順**まで完全に整備しています。

---

## 目次
1. [システムアーキテクチャ](#1-システムアーキテクチャ)
2. [プロジェクト構成](#2-プロジェクト構成)
3. [【フェーズ1】Xcode からの実機転送と動作確認](#3-フェーズ1xcode-からの実機転送と動作確認)
4. [【フェーズ2】7日の壁を突破する環境構築 (iLoader + SideStore + LocalDevVPN)](#4-フェーズ27日の壁を突破する環境構築-iloader--sidestore--localdevvpn)
5. [【フェーズ3】アプリ (IPA) の書き出しと SideStore への導入](#5-フェーズ3アプリ-ipa-の書き出しと-sidestore-への導入)
6. [【フェーズ4】日常運用と7日ごとの更新手順](#6-フェーズ4日常運用と7日ごとの更新手順)
7. [【フェーズ5】アプリアイコンの変更・反映手順](#7-フェーズ5アプリアイコンの変更反映手順)
8. [ショートカットアプリでの活用レシピ](#8-ショートカットアプリでの活用レシピ)

---

## 1. システムアーキテクチャ

詳細なインタラクティブ図は [`docs/architecture.html`](docs/architecture.html) でブラウザ閲覧できます。

```text
┌───────────────────────────────── iOS Device Environment (iPhone) ──────────────────────────────────┐
│                                                                                                    │
│  【オーディオ判定フロー】                                                                          │
│  [Shortcuts App] ──perform() -> Bool──> [AudioDetector (AppIntent)] ──query──> [AVAudioSession]   │
│         │                                                                              ▲           │
│         └────────────── pause / resume (control) ────────────> [CloudBeats] ──audio───┘           │
│                                                                                                    │
│  ───────────────────────────────────────────────────────────────────────────────────────────────── │
│                                                                                                    │
│  【7日回避・自立再署名フロー】                                                                     │
│  [SideStore] ───localhost───> [LocalDevVPN (仮想Mac)] ──7-day re-sign API──> [Apple Developer API] │
│       │                                                                                            │
│       └───── refresh .ipa ─────> [AudioDetector]                                                   │
└────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. プロジェクト構成

```text
my_mediaplaying_shortcut/
├── project.yml                          # XcodeGen 設定（アプリ名・Bundle ID・ビルド設定）
├── AudioPlayingDetector.xcodeproj        # Xcodeプロジェクト
├── AudioPlayingDetector/
│   ├── App/
│   │   ├── AudioPlayingDetectorApp.swift # アプリのエントリポイント
│   │   └── ContentView.swift            # 動作検証・状態モニター用UI
│   ├── Intents/
│   │   ├── CheckAudioPlayingIntent.swift# ショートカット用カスタムアクション (AppIntent)
│   │   └── AudioStatusShortcuts.swift   # ショートカット自動登録プロバイダー
│   ├── Services/
│   │   └── AudioPlaybackDetector.swift  # AVFoundation (isOtherAudioPlaying) 判定ロジック
│   └── Resources/
│       └── Assets.xcassets/             # アプリアイコン (AppIcon)・アクセントカラー
├── build_ipa.sh                         # SideStore 用 IPA 自動生成スクリプト
├── docs/                                # 詳細ドキュメント・アーキテクチャ図
│   ├── architecture.html                # インタラクティブ・アーキテクチャ図
│   ├── architecture_spec.json           # アーキテクチャ図 仕様JSON
│   ├── DEPLOYMENT_GUIDE.md              # 本 README と同内容の旧版（README を正とする）
│   └── eli5_session_explainer.html      # 5歳でもわかるセッション解説シート
└── README.md                            # 本完全マニュアル
```

---

## 3. 【フェーズ1】Xcode からの実機転送と動作確認

まずは Xcode を使って実機に直接インストールし、CloudBeats 等の再生検知が正常に動くか確認します。

### ステップ 1-1: iPhone の「デベロッパモード」をオンにする（iOS 16+ 必須）
1. iPhone の **「設定」>「プライバシーとセキュリティ」** を開く。
2. 一番下までスクロールし、**「デベロッパモード」** をタップ。
3. スイッチを **ON** に切り替え、端末を **「再起動」**。
4. 再起動後、ロック解除時にダイアログが出るので **「オンにする」** をタップしてパスコードを入力。

### ステップ 1-2: Xcode に Apple ID を設定する
1. Mac で Xcode を起動し、メニューバーから **「Xcode」>「Settings...」**（`Cmd + ,`）を開く。
2. **「Accounts」** タブを開き、左下の **「＋」** から **「Apple Account」** を選択してサインイン。
3. サインイン完了後、アカウント一覧に **`お名前 (Personal Team)`** が表示されていることを確認。

### ステップ 1-3: プロジェクトを開き署名（Signing）を設定
1. プロジェクトを開く:
   ```bash
   open AudioPlayingDetector.xcodeproj
   ```
2. 左サイドバー最上部の青いプロジェクトアイコン（`AudioPlayingDetector`）をクリック。
3. 中央上部の **「Signing & Capabilities」** タブを開く。
4. 設定を確認・変更:
   - **Automatically manage signing**: チェックを入れる。
   - **Team**: 先ほど登録した `お名前 (Personal Team)` を選択。
   - **Bundle Identifier**: 一意のID（例: `com.tobara.AudioPlayingDetector`）になっていることを確認。赤文字エラーが出ない状態にする。

### ステップ 1-4: 実機へビルド＆転送 (Cmd + R)
1. iPhone を Mac にケーブル接続（「このコンピュータを信頼」が出たらパスコードを入力）。
2. Xcode 最上部の実行デバイスで、接続した **ご自身の iPhone** を選択。
3. **`Cmd + R`** を押下してビルド＆インストールを実行。

### ステップ 1-5: iPhone 側でアプリを信頼する（初回のみ）
1. iPhone の **「設定」>「一般」>「VPNとデバイス管理」** を開く。
2. 「デベロッパアプリ」欄にあるご自身の Apple ID をタップし、**「"〜" を信頼」** をタップ。
3. ホーム画面からアプリが正常に起動することを確認。

---

## 4. 【フェーズ2】7日の壁を突破する環境構築 (iLoader + SideStore + LocalDevVPN)

無料アカウントでインストールしたアプリは **7日後に起動不能** になります。  
これを **iPhone 単体で PC 不要で自動延命（自己再署名）** できるようにするため、SideStore 環境を構築します。

> **※注意（WireGuard について）**:  
> 以前の SideStore では「WireGuard」アプリに設定ファイルを読み込ませる方式が使われていましたが、現在は SideStore 公式が**設定不要の専用アプリ「LocalDevVPN」**を提供しています。WireGuard は使用しません（インストール済みなら削除して構いません）。

### ステップ 2-1: Mac に「iLoader」をインストール
1. [iLoader 公式サイト (iloader.app)](https://iloader.app/) または [GitHub](https://github.com/nab138/iloader) から macOS 版 iLoader をダウンロード。
2. `iLoader.dmg` を開いてアプリケーションフォルダにインストールし、起動。

### ステップ 2-2: iPhone に SideStore をインストール
1. iPhone をケーブルで Mac に接続。
2. iLoader 上で Apple ID にサインイン。
3. 接続された iPhone を選択し、**「Install SideStore (Stable)」** をクリック。
   - *※iLoader がペアリングファイル等の必要な設定を全自動で iPhone に流し込みます。*
4. iPhone のホーム画面に **「SideStore」** が追加されます。

### ステップ 2-3: iPhone 側で SideStore を信頼
1. iPhone の **「設定」>「一般」>「VPNとデバイス管理」** を開く。
2. デベロッパアプリから SideStore の証明書を **「信頼」**。

### ステップ 2-4: iPhone に「LocalDevVPN」をインストール
SideStore が iPhone 内部で自身と通信するための専用ローカルVPNです。
1. iPhone の App Store で **「LocalDevVPN」** を検索してインストール（完全無料）。
2. LocalDevVPN を開き、**スイッチを ON** にする（初回は VPN 構成追加の確認が出るので「許可」）。

### ステップ 2-5: SideStore を起動してサインイン
1. **LocalDevVPN が ON になっていることを確認**。
2. iPhone で **SideStore** アプリを開く。
3. 画面の指示に従い、Xcode で使ったものと同じ Apple ID でサインイン。

---

## 5. 【フェーズ3】アプリ (IPA) の書き出しと SideStore への導入

SideStore の管理下に本アプリを入れることで、7日ごとの自動再署名が可能になります。

### ステップ 5-1: Mac 側で IPA ファイルを生成
> 前提: [XcodeGen](https://github.com/yonaskolb/XcodeGen) が必要です（`brew install xcodegen`）。`build_ipa.sh` が最初に `xcodegen generate` を実行します。

ターミナルで `my_mediaplaying_shortcut/` に移動し、同梱のスクリプトを実行します。
```bash
./build_ipa.sh
```
→ `build/AudioPlayingDetector.ipa` が自動生成されます。

### ⚠️ 超重要ハマりポイントと回避策

#### ① Apple ID 名の英数字制約（`appIdName` エラー）
- **現象**: SideStore でインストール時、「`Bundle identifier unavailable: An invalid value 'オーディオ判定' was provided for the parameter 'appIdName'`」とエラーになる。
- **原因**: Apple Developer API は App ID の内部名に日本語（全角文字）を受け付けない仕様。
- **対策**: `project.yml` 内の `INFOPLIST_KEY_CFBundleName`（`AudioPlayingDetector`）と `INFOPLIST_KEY_CFBundleDisplayName`（`AudioDetector`）は、どちらも **半角英数字** に設定済みです。

#### ② AirDrop 送信時の iOS 自動インストール横取りエラー
- **現象**: Mac から `.ipa` を AirDrop すると、iOS が勝手に通常インストールを試みて「整合性を確認できなかったためインストールできません」と弾かれる。
- **対策**: 以下のいずれかで SideStore に渡してください。
  - **方法 A (推奨・一番簡単)**: Mac の `AudioPlayingDetector.ipa` を **「iCloud Drive」** に保存。iPhone の SideStore の「＋」から iCloud Drive を開いて選択。
  - **方法 B**: Mac 側で拡張子を一時的に変更した **`AudioPlayingDetector.ipa.zip`** を AirDrop 送信 → iPhone の「ファイル」アプリで受信後に名前変更で末尾の `.zip` を消して `.ipa` に戻す → SideStore で選択。

### ステップ 5-2: SideStore でインストール
1. **LocalDevVPN が ON になっていることを確認**。
2. iPhone で **SideStore** アプリを開く。
3. 「My Apps」タブを開き、左上の **「＋」** ボタンをタップ。
4. iCloud Drive（またはファイルアプリ内）の **`AudioPlayingDetector.ipa`** を選択。
5. 署名とインストールが自動で実行され、`Active` リストにアプリが登録されます！

> **※注意**: Xcode から直接入れていた既存アプリが残っている場合は、競合を避けるためホーム画面から一度削除（アンインストール）してから SideStore 経由で入れ直してください。

---

## 6. 【フェーズ4】日常運用と7日ごとの更新手順

### 通常運用（週1回の手動更新・数秒で完了）
有効期限が切れる前に、週に1回以下の操作を行うだけで、有効期限が再び **「7 DAYS」に巻き戻ります**。

1. iPhone で **「LocalDevVPN」を ON** にする。
2. **「SideStore」** アプリを開く。
3. 画面内の **「Refresh All」**（すべて更新）をタップ。
4. 有効期限が `7 DAYS` にリセットされたら完了！
5. **LocalDevVPN を OFF** に戻す。

> **Q. 普段 LocalDevVPN は切断していていいの？**  
> **A. はい、普段は OFF にしておくのが一般的です。**  
> オーディオ判定機能やショートカットの実行には VPN は一切不要です。SideStore で「Refresh All」を押すその数秒間だけ ON にすれば問題ありません。

> **Q. SideStore 自身も「Expires in 7 DAYS」に入っているけど大丈夫？**  
> **A. 正常な動作です。**  
> SideStore も自作アプリの1つなので7日の期限があります。そのため「Refresh All」を押すと、**オーディオ判定アプリと SideStore 自身の両方が同時に 7 日に巻き戻る設計**になっています。

---

### 完全自動化（ショートカットのオートメーション）
夜間充電中に自動で再署名を行わせることで、手動操作すらゼロにできます。

1. iPhone の **「ショートカット」アプリ >「オートメーション」タブ** を開く。
2. **「新規オートメーション」** を作成:
   - トリガー: **「充電器に接続されたとき」**（または「時刻: 毎日 午前3:00」）
   - 「すぐに実行」を選択。
3. アクションを設定:
   - `[アクション 1]` **LocalDevVPN**: VPN を ON にする
   - `[アクション 2]` **SideStore**: `Refresh All Apps`（すべてのアプリを更新）
   - `[アクション 3]` （待機 5秒）
   - `[アクション 4]` **LocalDevVPN**: VPN を OFF にする
4. これで、毎晩寝ている間に自動で有効期限が 7 日にリセットされ続けます。

---

### うっかり7日過ぎてアプリが起動しなくなった場合の復活手順
更新を忘れて7日経過するとアプリが開けなくなりますが、データやショートカットは消えません。

1. iPhone を Mac にケーブル接続。
2. Mac で **iLoader** を起動。
3. **「Install SideStore」** を再度クリック（SideStore が上書き再署名されて復活）。
4. iPhone で **LocalDevVPN を ON** にし、復活した SideStore を開いて **「Refresh All」** を押せば、全アプリが即座に元通りになります。

---

## 7. 【フェーズ5】アプリアイコンの変更・反映手順

本プロジェクトには、音波ネオンとスピーカー、判定チェックマークを融合した専用アプリアイコンが設定されています。

### アイコンを変更・再生成する場合の手順
1. 新しい正方形アイコン画像（1024×1024 PNG）を用意。
2. 以下のパスに `AppIcon.png` として上書き保存:
   `AudioPlayingDetector/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png`
3. 再ビルドを実行:
   ```bash
   ./build_ipa.sh
   ```
4. 生成された `build/AudioPlayingDetector.ipa` を iCloud Drive 経由で iPhone に転送。
5. iPhone の SideStore で「＋」から再度読み込むと、新しいアイコンで上書きインストールされます。

---

## 8. ショートカットアプリでの活用レシピ

本アプリのアクションは戻り値が `Bool` のため、ショートカットの「If（もし）」アクションと直結できます。

### レシピ例: トグル再生（再生中なら停止、停止中なら再生開始）
```text
1. [アクション] 「オーディオ再生状態を取得」 (AudioDetector)
2. [アクション] 「もし」
      条件: [オーディオ再生状態を取得] が 次の条件に一致: 1 (または true)
          ├─ [アクション 3] 「再生/一時停止」（音楽を停止）
          └─ 通知: "音楽を一時停止しました"
      その他の場合
          ├─ [アクション 4] 「CloudBeatsで再生」（またはプレイリスト再生）
          └─ 通知: "音楽の再生を開始します"
3. [アクション] 「If文の終了」
```
