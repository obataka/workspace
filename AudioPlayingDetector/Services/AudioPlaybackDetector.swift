import Foundation
import AVFoundation

/// オーディオの再生状態を取得するサービスクラス
public enum AudioPlaybackDetector {
    /// 他のアプリがオーディオを再生中かどうかを取得
    public static var isOtherAudioPlaying: Bool {
        AVAudioSession.sharedInstance().isOtherAudioPlaying
    }

    /// 他のプライマリアーディオが再生中であるため、副次的音声を消音すべきかどうかのヒント
    public static var secondaryAudioShouldBeSilenced: Bool {
        AVAudioSession.sharedInstance().secondaryAudioShouldBeSilencedHint
    }
}
