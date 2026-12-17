import AVFoundation
import Foundation
import XCTest
@testable import MyCloudBeats

@MainActor
final class PlaybackEngineTests: XCTestCase {
    private var engine: PlaybackEngine!
    private var dummyRemoteURL: URL!
    private var dummyLocalURL: URL!

    override func setUp() async throws {
        try await super.setUp()
        try await MainActor.run {
            engine = PlaybackEngine()
            dummyRemoteURL = URL(string: "https://example.com/20261030120000_radio.mp3")!
            dummyLocalURL = FileManager.default.temporaryDirectory
                .appendingPathComponent("test_local_\(UUID().uuidString).mp3")
            try Data("dummy audio".utf8).write(to: dummyLocalURL)
        }
    }

    override func tearDown() async throws {
        await MainActor.run {
            engine.stopAndReset()
            if let dummyLocalURL, FileManager.default.fileExists(atPath: dummyLocalURL.path) {
                try? FileManager.default.removeItem(at: dummyLocalURL)
            }
            engine = nil
        }
        try await super.tearDown()
    }

    func testVoiceOptimizedPlayerItemAlwaysUsesTimeDomainAlgorithm() {
        let remoteItem = PlaybackEngine.makeVoiceOptimizedPlayerItem(url: dummyRemoteURL)
        XCTAssertEqual(remoteItem.audioTimePitchAlgorithm, .timeDomain)

        let localItem = PlaybackEngine.makeVoiceOptimizedPlayerItem(url: dummyLocalURL)
        XCTAssertEqual(localItem.audioTimePitchAlgorithm, .timeDomain)
    }

    func testClampedSeekTimeRespectsBoundsForAllSixSkipIntervals() {
        let duration: TimeInterval = 120.0

        // Underflow clamping to 0
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 5.0, delta: SkipInterval.back10.rawValue, duration: duration),
            0.0
        )
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 20.0, delta: SkipInterval.back30.rawValue, duration: duration),
            0.0
        )
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 45.0, delta: SkipInterval.back60.rawValue, duration: duration),
            0.0
        )

        // Normal middle range
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 50.0, delta: SkipInterval.forward10.rawValue, duration: duration),
            60.0
        )
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 50.0, delta: SkipInterval.forward30.rawValue, duration: duration),
            80.0
        )
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 50.0, delta: SkipInterval.forward60.rawValue, duration: duration),
            110.0
        )

        // Overflow clamping to duration
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 115.0, delta: SkipInterval.forward10.rawValue, duration: duration),
            120.0
        )
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 100.0, delta: SkipInterval.forward30.rawValue, duration: duration),
            120.0
        )
        XCTAssertEqual(
            PlaybackEngine.clampedSeekTime(currentTime: 80.0, delta: SkipInterval.forward60.rawValue, duration: duration),
            120.0
        )
    }

    func testSpeedPersistenceAcrossPauseResumeAndHotSwap() {
        engine.loadAndPlay(
            fileId: "id:radio_1",
            title: "20261030120000_radio.mp3",
            sourceURL: dummyRemoteURL,
            resumeTime: 0,
            speed: .x3_0
        )

        XCTAssertEqual(engine.playbackSpeed, .x3_0)
        XCTAssertTrue(engine.isPlaying)
        XCTAssertEqual(engine.player.currentItem?.audioTimePitchAlgorithm, .timeDomain)

        // Pause -> Resume preserves 3.0x speed
        engine.togglePlayPause()
        XCTAssertFalse(engine.isPlaying)
        XCTAssertEqual(engine.playbackSpeed, .x3_0)

        engine.togglePlayPause()
        XCTAssertTrue(engine.isPlaying)
        XCTAssertEqual(engine.playbackSpeed, .x3_0)

        // Scrubbing blocks hot-swap
        engine.switchToLocalFile(fileId: "id:radio_1", localURL: dummyLocalURL, isScrubbing: true)
        XCTAssertEqual(engine.currentSourceURL, dummyRemoteURL)

        // Stop and reset clears all state
        engine.stopAndReset()
        XCTAssertNil(engine.currentFileId)
        XCTAssertFalse(engine.isPlaying)
        XCTAssertEqual(engine.currentTime, 0)
    }
}
