import AppIntents

/// ショートカットアプリやSiriにアクションを自動公開するプロバイダー
struct AudioStatusShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: CheckAudioPlayingIntent(),
            phrases: [
                "\(.applicationName) でオーディオ再生状態を取得",
                "\(.applicationName) で音声再生を確認"
            ],
            shortTitle: "オーディオ再生状態を取得",
            systemImageName: "speaker.wave.3.fill"
        )
    }
}
