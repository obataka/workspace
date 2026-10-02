import SwiftUI
import AVFoundation

struct ContentView: View {
    @State private var isPlaying: Bool = false
    @State private var isSilencedHint: Bool = false
    @State private var lastUpdated: Date = Date()
    @State private var timerActive: Bool = true

    // 0.5秒おきに状態をポーリング（手動テスト・動作確認用）
    let timer = Timer.publish(every: 0.5, on: .main, in: .common).autoconnect()

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 16) {
                        Image(systemName: isPlaying ? "speaker.wave.3.fill" : "speaker.slash.fill")
                            .font(.system(size: 40))
                            .foregroundStyle(isPlaying ? .green : .secondary)
                            .frame(width: 50)

                        VStack(alignment: .leading, spacing: 4) {
                            Text(isPlaying ? "他アプリで再生中" : "停止中 / 未再生")
                                .font(.title3.bold())
                                .foregroundStyle(isPlaying ? .green : .primary)

                            Text("isOtherAudioPlaying: \(isPlaying ? "true" : "false")")
                                .font(.caption.monospaced())
                                .foregroundStyle(.secondary)
                        }
                    }
                    .padding(.vertical, 8)

                    HStack {
                        Text("消音推奨ヒント (Hint)")
                        Spacer()
                        Text(isSilencedHint ? "true" : "false")
                            .font(.subheadline.monospaced())
                            .foregroundStyle(isSilencedHint ? .orange : .secondary)
                    }

                    HStack {
                        Text("最終更新")
                        Spacer()
                        Text(lastUpdated, style: .time)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    Button(action: updateStatus) {
                        Label("状態を今すぐ再取得", systemImage: "arrow.clockwise")
                    }
                } header: {
                    Text("現在のオーディオ再生状態")
                } footer: {
                    Text("CloudBeats などのサードパーティ製音楽プレイヤーで音楽を再生/停止すると、リアルタイムに状態が切り替わります。")
                }

                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("ショートカットでの使い方", systemImage: "bolt.fill")
                            .font(.headline)
                            .foregroundStyle(.blue)

                        Text("1. 「ショートカット」アプリを開き、新規作成。\n2. アクション追加で「オーディオ再生状態を取得」を検索・追加。\n3. 直後に「If（もし）」アクションを配置。\n4. 条件を「もし [オーディオ再生状態を取得] が true (真) なら」に設定。")
                            .font(.callout)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)
                } header: {
                    Text("ショートカット連携")
                }

                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        Label("無料アカウントの7日間制限について", systemImage: "info.circle")
                            .font(.subheadline.bold())

                        Text("無料のApple Developerアカウント（Personal Team）でインストールした場合、7日後に証明書の期限切れが発生します。継続利用には以下の方法が推奨されます：\n・SideStore / AltStore による自動再署名\n・有料Apple Developer Program（1年間有効）\n・定期的なXcodeからの再転送")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)
                } header: {
                    Text("運用メモ")
                }
            }
            .navigationTitle("オーディオ再生判定")
            .onAppear(perform: updateStatus)
            .onReceive(timer) { _ in
                if timerActive {
                    updateStatus()
                }
            }
        }
    }

    private func updateStatus() {
        isPlaying = AVAudioSession.sharedInstance().isOtherAudioPlaying
        isSilencedHint = AVAudioSession.sharedInstance().secondaryAudioShouldBeSilencedHint
        lastUpdated = Date()
    }
}

#Preview {
    ContentView()
}
