# AudioPlayingDetector (オーディオ再生判定カスタムアクション)

iOS純正「ショートカット」アプリ向けに、CloudBeatsやSpotify、YouTubeなどのサードパーティ製プレイヤーを含めた**端末全体のオーディオ再生状態（再生中 / 停止中）を判定してBool値（true / false）を返す**最小構成のカスタムiOSアプリ（App Intent）です。

---

## 1. プロジェクト構成

```text
my_mediaplaying_shortcut/
├── project.yml                          # XcodeGen プロジェクト定義
├── AudioPlayingDetector.xcodeproj        # Xcodeプロジェクト
├── AudioPlayingDetector/
│   ├── App/
│   │   ├── AudioPlayingDetectorApp.swift # アプリのエントリポイント
│   │   └── ContentView.swift            # 動作検証・状態モニター用UI
│   ├── Intents/
│   │   ├── CheckAudioPlayingIntent.swift# ショートカット用 AppIntent
│   │   └── AudioStatusShortcuts.swift   # ショートカット登録用 Provider
│   ├── Services/
│   │   └── AudioPlaybackDetector.swift  # AVFoundation判定ロジック
│   └── Resources/
│       └── Assets.xcassets/             # アプリアイコン・カラーアセット
└── README.md                            # 本ドキュメント
```

---

## 2. コアロジック解説

### App Intent (`CheckAudioPlayingIntent.swift`)
```swift
import AppIntents
import AVFoundation

struct CheckAudioPlayingIntent: AppIntent {
    static let title: LocalizedStringResource = "オーディオ再生状態を取得"
    static let description = IntentDescription("他アプリを含め、端末で音声が再生中かどうかを判定します。")

    // アプリを前面に開かずバックグラウンドで高速実行
    static let openAppWhenRun: Bool = false

    // ショートカットの「If（もし）」アクションで直接使える Bool を返却
    func perform() async throws -> some ReturnsValue<Bool> {
        let isPlaying = AVAudioSession.sharedInstance().isOtherAudioPlaying
        return .result(value: isPlaying)
    }
}
```

- `AVAudioSession.sharedInstance().isOtherAudioPlaying`: 他のアプリが現在オーディオを再生している場合に `true`、停止・一時停止している場合に `false` を返します。
- `openAppWhenRun = false`: ショートカット実行時にアプリ画面に切り替わらず、バックグラウンドのままミリ秒単位で判定を完了します。

---

## 3. 実機へのインストール手順（Xcode経由）

1. **プロジェクトを開く**
   ```bash
   open AudioPlayingDetector.xcodeproj
   ```

2. **Apple ID（無料アカウント）の署名設定**
   1. Xcode上部メニューから `AudioPlayingDetector` ターゲットを選択。
   2. **Signing & Capabilities** タブを開く。
   3. **Automatically manage signing** にチェックが入っていることを確認。
   4. **Team**: ご自身の個人アカウント（`Personal Team`）を選択。
   5. **Bundle Identifier**: 必要に応じて `com.<あなたの名前>.AudioPlayingDetector` など一意のIDに変更。

3. **実機への転送**
   1. iPhoneをMacに接続（USBまたはWi-Fi）。
   2. ビルドターゲットに対象のiPhoneを選択。
   3. `Cmd + R`（Run）を押下してビルド＆インストール。
   4. 初回実行時、iPhone側の「設定 > 一般 > VPNとデバイス管理」からご自身のApple ID（デベロッパアプリ）を「信頼」してください。

---

## 4. ショートカットアプリでの利用例

アプリをインストールすると、「ショートカット」アプリのアクション一覧（「アプリ」カテゴリまたは検索）に **「オーディオ再生状態を取得」** が表示されます。

### レシピ例（音楽が再生中なら一時停止、停止中なら再生開始など）

```text
[アクション 1] オーディオ再生状態を取得 (AudioPlayingDetector)
[アクション 2] もし [オーディオ再生状態を取得] が true なら
    ├─ [アクション 3] （例）「再生/一時停止」（現在再生中の音楽を停止）
    └─ （例）通知を表示: "音楽を停止しました"
その他の場合
    ├─ [アクション 4] （例）「CloudBeatsで再生」または「ミュージックを再生」
    └─ （例）通知を表示: "再生を開始します"
[アクション 5] If文の終了
```

> **ポイント**: 戻り値が `Bool` のため、ショートカットの「If（もし）」条件にそのまま組み込め、複雑なテキストパースや数値比較が不要です。

---

## 5. 運用上の制約（7日間の壁）と回避策

無料のApple Developerアカウント（Personal Team）でサイドロードした場合、プロビジョニングプロファイルの有効期限が**7日間**で切れる仕様となっています。

| 方式 | コスト | 手間 | 概要 |
| :--- | :--- | :--- | :--- |
| **SideStore / AltStore** *(推奨)* | 無料 | 初回設定のみ（その後自動） | 同じWi-Fi（またはWireGuard VPN経由）で、iPhone端末単体またはバックグラウンドで自動再署名を行う。PCに縛られずに運用可能。 |
| **有料 Apple Developer Program** | 年間99ドル | なし | 署名有効期限が**1年間（365日）**になり、TestFlight経由での配布や更新も容易。 |
| **Mac/Xcodeによる手動再ビルド** | 無料 | 7日ごとに接続必要 | 7日経過するごとにMacにiPhoneを接続し、XcodeからRunを実行して上書き更新する。 |

### SideStore を使う場合のポイント
SideStoreを利用すると、PCがなくてもiOS端末内でWireGuardループバックVPNを使用して自己署名をローカル更新できます。本リポジトリでビルドした `.ipa` ファイルをSideStore経由でインストールすることで、7日ごとの自動リフレッシュが可能になります。
