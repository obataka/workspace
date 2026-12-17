import AuthenticationServices
import Foundation
@testable import MyCloudBeats

public final class SharedCallOrderRecorder: @unchecked Sendable {
    private let lock = NSLock()
    public private(set) var events: [String] = []

    public init() {}

    public func record(_ event: String) {
        lock.lock()
        defer { lock.unlock() }
        events.append(event)
    }

    public func reset() {
        lock.lock()
        defer { lock.unlock() }
        events.removeAll()
    }
}

public final class MockDropboxService: DropboxServicing, @unchecked Sendable {
    public let recorder: SharedCallOrderRecorder
    public var authenticated: Bool = true
    public var foldersToReturn: [DropboxFolderItem] = []
    public var filesToReturn: [RadioFileItem] = []
    public var temporaryURLToReturn: URL = URL(string: "https://example.com/temp_stream.mp3")!
    public var deletedFilePaths: [String] = []

    public init(recorder: SharedCallOrderRecorder = SharedCallOrderRecorder()) {
        self.recorder = recorder
    }

    public func isAuthenticated() async -> Bool {
        recorder.record("dropbox.isAuthenticated")
        return authenticated
    }

    @MainActor
    public func authenticate(presentationAnchor: ASPresentationAnchor) async throws {
        recorder.record("dropbox.authenticate")
        authenticated = true
    }

    @MainActor
    @discardableResult
    public func handleOpenURL(_ url: URL) -> Bool {
        recorder.record("dropbox.handleOpenURL")
        return true
    }

    public func listFolders(at path: String) async throws -> [DropboxFolderItem] {
        recorder.record("dropbox.listFolders")
        return foldersToReturn
    }

    public func listMP3Files(in folderPath: String) async throws -> [RadioFileItem] {
        recorder.record("dropbox.listMP3Files")
        return filesToReturn
    }

    public func getTemporaryStreamingURL(for filePath: String) async throws -> URL {
        recorder.record("dropbox.getTemporaryStreamingURL")
        return temporaryURLToReturn
    }

    public func deleteFile(at filePath: String) async throws {
        recorder.record("dropbox.deleteFile")
        deletedFilePaths.append(filePath)
        filesToReturn.removeAll { $0.pathLower == filePath || $0.pathDisplay == filePath }
    }
}

public final class MockAudioCacheManager: AudioCacheManaging, @unchecked Sendable {
    public let recorder: SharedCallOrderRecorder
    public var cachedURLs: [String: URL] = [:]
    public var purgedValidFileIds: Set<String>?
    public var removedFileIds: [String] = []
    public var cancelledFileIds: [String] = []
    public var didClearAllCaches: Bool = false
    public var simulatedCachedOutputURL: URL = URL(fileURLWithPath: "/tmp/simulated_cached.mp3")

    public init(recorder: SharedCallOrderRecorder = SharedCallOrderRecorder()) {
        self.recorder = recorder
    }

    public func cachedFileURL(for fileId: String) -> URL? {
        cachedURLs[fileId]
    }

    public func startCaching(
        fileId: String,
        from remoteURL: URL,
        onProgress: @escaping @Sendable (Double) -> Void
    ) async throws -> URL {
        recorder.record("cache.startCaching")
        onProgress(0.5)
        onProgress(1.0)
        cachedURLs[fileId] = simulatedCachedOutputURL
        return simulatedCachedOutputURL
    }

    public func cancelCaching(for fileId: String) {
        recorder.record("cache.cancelCaching")
        cancelledFileIds.append(fileId)
    }

    public func removeCache(for fileId: String) throws {
        recorder.record("cache.removeCache")
        removedFileIds.append(fileId)
        cachedURLs.removeValue(forKey: fileId)
    }

    public func purgeOrphanedCaches(validFileIds: Set<String>) throws {
        recorder.record("cache.purgeOrphanedCaches")
        purgedValidFileIds = validFileIds
        cachedURLs = cachedURLs.filter { validFileIds.contains($0.key) }
    }

    public func clearAllCaches() throws {
        recorder.record("cache.clearAllCaches")
        didClearAllCaches = true
        cachedURLs.removeAll()
    }
}

@MainActor
public final class MockPlaybackEngine: PlaybackControlling {
    public let recorder: SharedCallOrderRecorder
    public var isPlaying: Bool = false
    public var currentFileId: String?
    public var currentTime: TimeInterval = 0
    public var duration: TimeInterval = 1800
    public var playbackSpeed: PlaybackSpeed = .x1_0
    public var onPeriodicTimeUpdate: ((String, TimeInterval) -> Void)?
    public var onStateChange: ((_ isPlaying: Bool, _ currentTime: TimeInterval, _ duration: TimeInterval) -> Void)?
    public var onRemoteToggleSpeed: (() -> Void)?
    public var onRemoteSkip: ((SkipInterval) -> Void)?
    public var onRemoteSetSpeed: ((PlaybackSpeed) -> Void)?
    public var switchedLocalURL: URL?

    public init(recorder: SharedCallOrderRecorder = SharedCallOrderRecorder()) {
        self.recorder = recorder
    }

    public func loadAndPlay(
        fileId: String,
        title: String,
        sourceURL: URL,
        resumeTime: TimeInterval,
        speed: PlaybackSpeed
    ) {
        recorder.record("playback.loadAndPlay")
        currentFileId = fileId
        currentTime = resumeTime
        playbackSpeed = speed
        isPlaying = true
        onStateChange?(isPlaying, currentTime, duration)
    }

    public func switchToLocalFile(fileId: String, localURL: URL, isScrubbing: Bool) {
        recorder.record("playback.switchToLocalFile")
        guard currentFileId == fileId, !isScrubbing else { return }
        switchedLocalURL = localURL
    }

    public func togglePlayPause() {
        recorder.record("playback.togglePlayPause")
        isPlaying.toggle()
        onStateChange?(isPlaying, currentTime, duration)
    }

    public func seek(to time: TimeInterval) {
        recorder.record("playback.seek")
        currentTime = max(0, min(time, duration))
        onStateChange?(isPlaying, currentTime, duration)
    }

    public func skip(_ interval: SkipInterval) {
        recorder.record("playback.skip")
        currentTime = PlaybackEngine.clampedSeekTime(
            currentTime: currentTime,
            delta: interval.rawValue,
            duration: duration
        )
        onStateChange?(isPlaying, currentTime, duration)
    }

    public func setSpeed(_ speed: PlaybackSpeed) {
        recorder.record("playback.setSpeed")
        playbackSpeed = speed
        onStateChange?(isPlaying, currentTime, duration)
    }

    public func stopAndReset() {
        recorder.record("playback.stopAndReset")
        isPlaying = false
        currentFileId = nil
        currentTime = 0
        duration = 0
        onStateChange?(false, 0, 0)
    }
}

public final class MockPlaybackStateStore: PlaybackStateStoring, @unchecked Sendable {
    public let recorder: SharedCallOrderRecorder
    public var positions: [String: TimeInterval] = [:]
    public var selectedFolderPath: String? = "/radio"
    public var sortOrder: MyCloudBeats.SortOrder = .descending
    public var selectedSpeed: PlaybackSpeed = .x1_0
    public var didClearAllResumePositions: Bool = false

    public init(recorder: SharedCallOrderRecorder = SharedCallOrderRecorder()) {
        self.recorder = recorder
    }

    public func resumePosition(for fileId: String) -> TimeInterval? {
        positions[fileId]
    }

    public func saveResumePosition(_ position: TimeInterval, for fileId: String) {
        recorder.record("state.saveResumePosition")
        positions[fileId] = position
    }

    public func removeResumePosition(for fileId: String) {
        recorder.record("state.removeResumePosition")
        positions.removeValue(forKey: fileId)
    }

    public func retainOnlyResumePositions(for validFileIds: Set<String>) {
        recorder.record("state.retainOnlyResumePositions")
        positions = positions.filter { validFileIds.contains($0.key) }
    }

    public func clearAllResumePositions() {
        recorder.record("state.clearAllResumePositions")
        didClearAllResumePositions = true
        positions.removeAll()
    }
}
