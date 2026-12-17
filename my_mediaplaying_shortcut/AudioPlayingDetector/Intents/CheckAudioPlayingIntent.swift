import AppIntents
import AVFoundation

/// ショートカット向け：オーディオ再生判定カスタムアクション
struct CheckAudioPlayingIntent: AppIntent {
    static let title: LocalizedStringResource = "オーディオ再生状態を取得"
    static let description = IntentDescription("他アプリを含め、端末で音声が再生中かどうかを判定します。")

    // アプリをフォアグラウンドに開かずバックグラウンドで即座に実行
    static let openAppWhenRun: Bool = false

    // ショートカット側へBool値を返却（If文の条件として直接利用可能）
    func perform() async throws -> some ReturnsValue<Bool> {
        let isPlaying = AVAudioSession.sharedInstance().isOtherAudioPlaying
        return .result(value: isPlaying)
    }
}
