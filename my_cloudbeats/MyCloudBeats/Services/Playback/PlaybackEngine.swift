import AVFoundation
import Foundation
import MediaPlayer

public enum SkipInterval: TimeInterval, CaseIterable, Sendable {
    case back60 = -60
    case back30 = -30
    case back10 = -10
    case forward10 = 10
    case forward30 = 30
    case forward60 = 60

    public var label: String {
        switch self {
        case .back60: return "-1m"
        case .back30: return "-30s"
        case .back10: return "-10s"
        case .forward10: return "+10s"
        case .forward30: return "+30s"
        case .forward60: return "+1m"
        }
    }
}

@MainActor
public protocol PlaybackControlling: AnyObject {
    var isPlaying: Bool { get }
    var currentFileId: String? { get }
    var currentTime: TimeInterval { get }
    var duration: TimeInterval { get }
    var playbackSpeed: PlaybackSpeed { get }
    var onPeriodicTimeUpdate: ((String, TimeInterval) -> Void)? { get set }
    var onStateChange: ((_ isPlaying: Bool, _ currentTime: TimeInterval, _ duration: TimeInterval) -> Void)? { get set }
    /// AirPods double-press (remote nextTrack command).
    var onRemoteToggleSpeed: (() -> Void)? { get set }
    /// AirPods triple-press (remote previousTrack command).
    var onRemoteSkip: ((SkipInterval) -> Void)? { get set }
    /// Apple Watch "Now Playing" speed button (remote changePlaybackRate command).
    var onRemoteSetSpeed: ((PlaybackSpeed) -> Void)? { get set }

    func loadAndPlay(
        fileId: String,
        title: String,
        sourceURL: URL,
        resumeTime: TimeInterval,
        speed: PlaybackSpeed
    )
    func switchToLocalFile(fileId: String, localURL: URL, isScrubbing: Bool)
    func togglePlayPause()
    func seek(to time: TimeInterval)
    func skip(_ interval: SkipInterval)
    func setSpeed(_ speed: PlaybackSpeed)
    func stopAndReset()
}

@MainActor
public final class PlaybackEngine: NSObject, PlaybackControlling {
    public private(set) var isPlaying: Bool = false
    public private(set) var currentFileId: String?
    public private(set) var currentTime: TimeInterval = 0
    public private(set) var duration: TimeInterval = 0
    public private(set) var playbackSpeed: PlaybackSpeed = .x1_0
    public private(set) var currentSourceURL: URL?

    public var onPeriodicTimeUpdate: ((String, TimeInterval) -> Void)?
    public var onStateChange: ((_ isPlaying: Bool, _ currentTime: TimeInterval, _ duration: TimeInterval) -> Void)?
    public var onRemoteToggleSpeed: (() -> Void)?
    public var onRemoteSkip: ((SkipInterval) -> Void)?
    public var onRemoteSetSpeed: ((PlaybackSpeed) -> Void)?

    public let player: AVPlayer
    private var currentTitle: String = ""
    private var timeObserverToken: Any?
    private var lastPeriodicSaveTime: Date = .distantPast
    private var statusObservation: NSKeyValueObservation?
    private var endOfPlayObserver: NSObjectProtocol?
    private var interruptionObserver: NSObjectProtocol?
    private var routeChangeObserver: NSObjectProtocol?

    public override init() {
        self.player = AVPlayer()
        super.init()
        configureAudioSession()
        configureRemoteCommands()
        setupPeriodicTimeObserver()
        setupAudioNotifications()
    }

    public static func makeVoiceOptimizedPlayerItem(url: URL) -> AVPlayerItem {
        let asset = AVURLAsset(url: url)
        let item = AVPlayerItem(asset: asset)
        // Always apply .timeDomain so >1x speeds remain clear for spoken radio voices
        // (1.0x bypasses time-pitch stretching automatically).
        item.audioTimePitchAlgorithm = .timeDomain
        if !url.isFileURL {
            item.preferredForwardBufferDuration = 5.0
        }
        return item
    }

    public static func clampedSeekTime(
        currentTime: TimeInterval,
        delta: TimeInterval,
        duration: TimeInterval
    ) -> TimeInterval {
        let target = currentTime + delta
        if duration > 0 && duration.isFinite {
            return min(max(target, 0), duration)
        }
        return max(target, 0)
    }

    public func loadAndPlay(
        fileId: String,
        title: String,
        sourceURL: URL,
        resumeTime: TimeInterval,
        speed: PlaybackSpeed
    ) {
        configureAudioSession()

        self.currentFileId = fileId
        self.currentTitle = title
        self.currentSourceURL = sourceURL
        self.playbackSpeed = speed
        self.currentTime = max(0, resumeTime)
        self.duration = 0

        let item = Self.makeVoiceOptimizedPlayerItem(url: sourceURL)
        observeItem(item)
        player.replaceCurrentItem(with: item)

        let targetTime = CMTime(seconds: self.currentTime, preferredTimescale: 600)
        if self.currentTime > 0 {
            player.seek(to: targetTime, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
                Task { @MainActor [weak self] in
                    guard let self, self.currentFileId == fileId else { return }
                    self.startPlaybackAtCurrentSpeed()
                }
            }
        } else {
            startPlaybackAtCurrentSpeed()
        }
    }

    public func switchToLocalFile(fileId: String, localURL: URL, isScrubbing: Bool) {
        guard currentFileId == fileId, !isScrubbing else {
            return
        }
        let wasPlaying = isPlaying
        let snapshotTime = currentPlayerSeconds() ?? currentTime
        let targetCMTime = CMTime(seconds: max(0, snapshotTime), preferredTimescale: 600)

        let localItem = Self.makeVoiceOptimizedPlayerItem(url: localURL)
        localItem.seek(to: targetCMTime, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self, self.currentFileId == fileId else { return }
                self.currentSourceURL = localURL
                self.observeItem(localItem)
                self.player.replaceCurrentItem(with: localItem)
                self.currentTime = max(0, snapshotTime)
                if wasPlaying {
                    self.player.playImmediately(atRate: self.playbackSpeed.rawValue)
                    self.isPlaying = true
                } else {
                    self.player.pause()
                    self.isPlaying = false
                }
                self.notifyStateChanged()
            }
        }
    }

    public func togglePlayPause() {
        guard currentFileId != nil else { return }
        if isPlaying {
            player.pause()
            isPlaying = false
            if let fileId = currentFileId {
                onPeriodicTimeUpdate?(fileId, currentTime)
            }
        } else {
            configureAudioSession()
            player.playImmediately(atRate: playbackSpeed.rawValue)
            isPlaying = true
        }
        notifyStateChanged()
    }

    public func seek(to time: TimeInterval) {
        guard currentFileId != nil else { return }
        let clamped = Self.clampedSeekTime(currentTime: time, delta: 0, duration: duration)
        currentTime = clamped
        let cmTime = CMTime(seconds: clamped, preferredTimescale: 600)
        player.seek(to: cmTime, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self else { return }
                if self.isPlaying {
                    self.player.playImmediately(atRate: self.playbackSpeed.rawValue)
                }
                if let fileId = self.currentFileId {
                    self.onPeriodicTimeUpdate?(fileId, self.currentTime)
                }
                self.notifyStateChanged()
            }
        }
        notifyStateChanged()
    }

    public func skip(_ interval: SkipInterval) {
        guard currentFileId != nil else { return }
        let baseTime = currentPlayerSeconds() ?? currentTime
        let target = Self.clampedSeekTime(
            currentTime: baseTime,
            delta: interval.rawValue,
            duration: duration
        )
        seek(to: target)
    }

    public func setSpeed(_ speed: PlaybackSpeed) {
        playbackSpeed = speed
        if let item = player.currentItem {
            item.audioTimePitchAlgorithm = .timeDomain
        }
        if isPlaying {
            player.playImmediately(atRate: speed.rawValue)
        }
        notifyStateChanged()
    }

    public func stopAndReset() {
        player.pause()
        statusObservation?.invalidate()
        statusObservation = nil
        if let endOfPlayObserver {
            NotificationCenter.default.removeObserver(endOfPlayObserver)
            self.endOfPlayObserver = nil
        }
        player.replaceCurrentItem(with: nil)

        isPlaying = false
        currentFileId = nil
        currentTitle = ""
        currentSourceURL = nil
        currentTime = 0
        duration = 0

        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        notifyStateChanged()
    }

    // MARK: - Private Helpers

    private func startPlaybackAtCurrentSpeed() {
        player.playImmediately(atRate: playbackSpeed.rawValue)
        isPlaying = true
        notifyStateChanged()
    }

    private func currentPlayerSeconds() -> TimeInterval? {
        guard player.currentItem != nil else { return nil }
        let seconds = CMTimeGetSeconds(player.currentTime())
        guard seconds.isFinite && seconds >= 0 else { return nil }
        return seconds
    }

    private func observeItem(_ item: AVPlayerItem) {
        statusObservation?.invalidate()
        if let endOfPlayObserver {
            NotificationCenter.default.removeObserver(endOfPlayObserver)
            self.endOfPlayObserver = nil
        }

        statusObservation = item.observe(\.status, options: [.initial, .new]) { [weak self] observedItem, _ in
            Task { @MainActor [weak self] in
                guard let self else { return }
                let itemDuration = CMTimeGetSeconds(observedItem.duration)
                if itemDuration.isFinite && itemDuration > 0 {
                    self.duration = itemDuration
                    self.notifyStateChanged()
                }
            }
        }

        endOfPlayObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.isPlaying = false
                self.currentTime = 0
                if let fileId = self.currentFileId {
                    self.onPeriodicTimeUpdate?(fileId, 0)
                }
                self.notifyStateChanged()
            }
        }
    }

    private func setupPeriodicTimeObserver() {
        let interval = CMTime(seconds: 0.5, preferredTimescale: 600)
        timeObserverToken = player.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
            Task { @MainActor [weak self] in
                guard let self, let fileId = self.currentFileId else { return }
                let seconds = CMTimeGetSeconds(time)
                if seconds.isFinite && seconds >= 0 {
                    self.currentTime = seconds
                }
                if let item = self.player.currentItem {
                    let itemSeconds = CMTimeGetSeconds(item.duration)
                    if itemSeconds.isFinite && itemSeconds > 0 {
                        self.duration = itemSeconds
                    }
                }
                let now = Date()
                if self.isPlaying && now.timeIntervalSince(self.lastPeriodicSaveTime) >= 5.0 {
                    self.lastPeriodicSaveTime = now
                    self.onPeriodicTimeUpdate?(fileId, self.currentTime)
                }
                self.notifyStateChanged()
            }
        }
    }

    private func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }

    private func setupAudioNotifications() {
        interruptionObserver = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: AVAudioSession.sharedInstance(),
            queue: .main
        ) { [weak self] notification in
            guard let typeValue = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type = AVAudioSession.InterruptionType(rawValue: typeValue) else {
                return
            }
            Task { @MainActor [weak self] in
                guard let self else { return }
                if type == .began && self.isPlaying {
                    self.player.pause()
                    self.isPlaying = false
                    if let fileId = self.currentFileId {
                        self.onPeriodicTimeUpdate?(fileId, self.currentTime)
                    }
                    self.notifyStateChanged()
                }
            }
        }

        routeChangeObserver = NotificationCenter.default.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: AVAudioSession.sharedInstance(),
            queue: .main
        ) { [weak self] notification in
            guard let reasonValue = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                  let reason = AVAudioSession.RouteChangeReason(rawValue: reasonValue) else {
                return
            }
            Task { @MainActor [weak self] in
                guard let self else { return }
                if reason == .oldDeviceUnavailable && self.isPlaying {
                    self.player.pause()
                    self.isPlaying = false
                    if let fileId = self.currentFileId {
                        self.onPeriodicTimeUpdate?(fileId, self.currentTime)
                    }
                    self.notifyStateChanged()
                }
            }
        }
    }

    private func configureRemoteCommands() {
        let center = MPRemoteCommandCenter.shared()

        center.playCommand.isEnabled = true
        center.playCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            if !self.isPlaying {
                self.togglePlayPause()
            }
            return .success
        }

        center.pauseCommand.isEnabled = true
        center.pauseCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            if self.isPlaying {
                self.togglePlayPause()
            }
            return .success
        }

        center.togglePlayPauseCommand.isEnabled = true
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            self.togglePlayPause()
            return .success
        }

        center.skipForwardCommand.isEnabled = true
        center.skipForwardCommand.preferredIntervals = [30]
        center.skipForwardCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            self.skip(.forward30)
            return .success
        }

        center.skipBackwardCommand.isEnabled = true
        center.skipBackwardCommand.preferredIntervals = [10]
        center.skipBackwardCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            self.skip(.back10)
            return .success
        }

        // Next / Previous track are NOT used for file navigation (Non-Goals).
        // They are repurposed for AirPods stem gestures:
        //   double-press (nextTrack)     -> toggle 1x <-> 3x
        //   triple-press (previousTrack) -> back 10s
        center.nextTrackCommand.isEnabled = true
        center.nextTrackCommand.addTarget { [weak self] _ in
            guard let self, self.currentFileId != nil else { return .commandFailed }
            self.onRemoteToggleSpeed?()
            return .success
        }

        center.previousTrackCommand.isEnabled = true
        center.previousTrackCommand.addTarget { [weak self] _ in
            guard let self, self.currentFileId != nil else { return .commandFailed }
            self.onRemoteSkip?(.back10)
            return .success
        }

        // Speed button on Apple Watch "Now Playing" etc. Only 1x / 3x are offered
        // so the system UI behaves as a 1x <-> 3x toggle.
        center.changePlaybackRateCommand.isEnabled = true
        center.changePlaybackRateCommand.supportedPlaybackRates = [
            NSNumber(value: PlaybackSpeed.x1_0.rawValue),
            NSNumber(value: PlaybackSpeed.x3_0.rawValue)
        ]
        center.changePlaybackRateCommand.addTarget { [weak self] event in
            guard let self, self.currentFileId != nil,
                  let rateEvent = event as? MPChangePlaybackRateCommandEvent,
                  let speed = PlaybackSpeed(rawValue: rateEvent.playbackRate)
            else { return .commandFailed }
            self.onRemoteSetSpeed?(speed)
            return .success
        }
    }

    private func notifyStateChanged() {
        onStateChange?(isPlaying, currentTime, duration)
        updateNowPlayingInfo()
    }

    private func updateNowPlayingInfo() {
        guard currentFileId != nil else {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            return
        }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: currentTitle,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: currentTime,
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? playbackSpeed.rawValue : 0.0,
            MPNowPlayingInfoPropertyDefaultPlaybackRate: playbackSpeed.rawValue
        ]
        if duration > 0 {
            info[MPMediaItemPropertyPlaybackDuration] = duration
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }
}
