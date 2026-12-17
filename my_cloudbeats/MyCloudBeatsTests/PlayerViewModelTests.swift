import Foundation
import XCTest
@testable import MyCloudBeats

@MainActor
final class PlayerViewModelTests: XCTestCase {
    private var recorder: SharedCallOrderRecorder!
    private var mockDropbox: MockDropboxService!
    private var mockCache: MockAudioCacheManager!
    private var mockPlayback: MockPlaybackEngine!
    private var mockStateStore: MockPlaybackStateStore!
    private var viewModel: PlayerViewModel!

    override func setUp() async throws {
        try await super.setUp()
        await MainActor.run {
            recorder = SharedCallOrderRecorder()
            mockDropbox = MockDropboxService(recorder: recorder)
            mockCache = MockAudioCacheManager(recorder: recorder)
            mockPlayback = MockPlaybackEngine(recorder: recorder)
            mockStateStore = MockPlaybackStateStore(recorder: recorder)

            viewModel = PlayerViewModel(
                dropboxClient: mockDropbox,
                cacheManager: mockCache,
                playbackEngine: mockPlayback,
                stateStore: mockStateStore
            )
        }
    }

    func testFilenameSortingWithYYYYMMDDHHMMSSPrefix() async {
        let itemOld = RadioFileItem(
            id: "id:1",
            name: "20261028210000_news.mp3",
            pathLower: "/radio/20261028210000_news.mp3",
            pathDisplay: "/radio/20261028210000_news.mp3",
            size: 1000
        )
        let itemMid = RadioFileItem(
            id: "id:2",
            name: "20261029090000_morning.mp3",
            pathLower: "/radio/20261029090000_morning.mp3",
            pathDisplay: "/radio/20261029090000_morning.mp3",
            size: 1000
        )
        let itemNew = RadioFileItem(
            id: "id:3",
            name: "20261030010000_late.mp3",
            pathLower: "/radio/20261030010000_late.mp3",
            pathDisplay: "/radio/20261030010000_late.mp3",
            size: 1000
        )

        mockDropbox.filesToReturn = [itemMid, itemOld, itemNew]
        viewModel.sortOrder = .descending

        await viewModel.refreshFileList()

        XCTAssertEqual(viewModel.files.map(\.name), [
            "20261030010000_late.mp3",
            "20261029090000_morning.mp3",
            "20261028210000_news.mp3"
        ])

        viewModel.toggleSortOrder()
        XCTAssertEqual(viewModel.sortOrder, .ascending)
        XCTAssertEqual(viewModel.files.map(\.name), [
            "20261028210000_news.mp3",
            "20261029090000_morning.mp3",
            "20261030010000_late.mp3"
        ])
    }

    func testRefreshFileListPurgesOrphanedCacheAndResumePositions() async {
        let validItem = RadioFileItem(
            id: "id:valid",
            name: "20261030120000_valid.mp3",
            pathLower: "/radio/20261030120000_valid.mp3",
            pathDisplay: "/radio/20261030120000_valid.mp3",
            size: 2048
        )
        mockDropbox.filesToReturn = [validItem]

        mockCache.cachedURLs = [
            "id:valid": URL(fileURLWithPath: "/tmp/id-valid.mp3"),
            "id:deleted_on_pc": URL(fileURLWithPath: "/tmp/id-deleted-on-pc.mp3")
        ]
        mockStateStore.positions = [
            "id:valid": 125.0,
            "id:deleted_on_pc": 600.0
        ]

        await viewModel.refreshFileList()

        XCTAssertEqual(mockCache.purgedValidFileIds, ["id:valid"])
        XCTAssertNil(mockCache.cachedURLs["id:deleted_on_pc"])
        XCTAssertNil(mockStateStore.positions["id:deleted_on_pc"])
        XCTAssertEqual(mockStateStore.positions["id:valid"], 125.0)
        XCTAssertEqual(viewModel.files.first?.resumePosition, 125.0)
    }

    func testConfirmDeleteCurrentlyPlayingFileExecutesInStrictOrder() async {
        let playingItem = RadioFileItem(
            id: "id:playing_1",
            name: "20261030150000_show.mp3",
            pathLower: "/radio/20261030150000_show.mp3",
            pathDisplay: "/radio/20261030150000_show.mp3",
            size: 4096
        )
        mockDropbox.filesToReturn = [playingItem]
        mockCache.cachedURLs["id:playing_1"] = URL(fileURLWithPath: "/tmp/id-playing-1.mp3")
        mockStateStore.positions["id:playing_1"] = 300.0

        await viewModel.refreshFileList()
        await viewModel.selectAndPlay(playingItem)
        XCTAssertEqual(viewModel.currentFile?.id, "id:playing_1")

        recorder.reset()
        viewModel.requestDeleteFile(playingItem)
        await viewModel.confirmDeleteFile()

        let relevantEvents = recorder.events.filter {
            [
                "playback.stopAndReset",
                "dropbox.deleteFile",
                "cache.removeCache",
                "state.removeResumePosition",
                "dropbox.listMP3Files"
            ].contains($0)
        }

        XCTAssertEqual(relevantEvents, [
            "playback.stopAndReset",
            "dropbox.deleteFile",
            "cache.removeCache",
            "state.removeResumePosition",
            "dropbox.listMP3Files"
        ])
        XCTAssertNil(viewModel.currentFile)
        XCTAssertFalse(viewModel.isPlaying)
        XCTAssertTrue(viewModel.files.isEmpty)
        XCTAssertNil(mockStateStore.positions["id:playing_1"])
    }

    func testConfirmDeleteWhenAlertDismissesBeforeTaskRunsStillDeletesAndRefreshesList() async {
        let targetItem = RadioFileItem(
            id: "id:delete_me",
            name: "20261030180000_target.mp3",
            pathLower: "/radio/20261030180000_target.mp3",
            pathDisplay: "/radio/20261030180000_target.mp3",
            size: 2048
        )
        let remainingItem = RadioFileItem(
            id: "id:keep_me",
            name: "20261030190000_keep.mp3",
            pathLower: "/radio/20261030190000_keep.mp3",
            pathDisplay: "/radio/20261030190000_keep.mp3",
            size: 2048
        )
        mockDropbox.filesToReturn = [targetItem, remainingItem]
        await viewModel.refreshFileList()
        XCTAssertEqual(viewModel.files.count, 2)

        recorder.reset()
        viewModel.requestDeleteFile(targetItem)
        let capturedAlertItem = viewModel.filePendingDeletion
        XCTAssertEqual(capturedAlertItem?.id, "id:delete_me")

        // Simulate SwiftUI .alert setting isPresented = false (calling cancelDeleteFile)
        // before the destructive button's async Task executes confirmDeleteFile(_:)
        viewModel.cancelDeleteFile()
        XCTAssertNil(viewModel.filePendingDeletion)

        await viewModel.confirmDeleteFile(capturedAlertItem)

        XCTAssertEqual(mockDropbox.deletedFilePaths, ["/radio/20261030180000_target.mp3"])
        XCTAssertTrue(recorder.events.contains("dropbox.listMP3Files"))
        XCTAssertEqual(viewModel.files.map(\.id), ["id:keep_me"])
    }

    func testClearAllCachesAndResetStopsPlaybackAndClearsAllCachesAndResumePositions() async {
        let item1 = RadioFileItem(
            id: "id:1",
            name: "20261030100000_a.mp3",
            pathLower: "/radio/20261030100000_a.mp3",
            pathDisplay: "/radio/20261030100000_a.mp3",
            size: 1024
        )
        mockDropbox.filesToReturn = [item1]
        mockCache.cachedURLs["id:1"] = URL(fileURLWithPath: "/tmp/id-1.mp3")
        mockStateStore.positions["id:1"] = 45.0

        await viewModel.refreshFileList()
        await viewModel.selectAndPlay(item1)

        viewModel.clearAllCachesAndReset()

        XCTAssertTrue(mockCache.didClearAllCaches)
        XCTAssertTrue(mockStateStore.didClearAllResumePositions)
        XCTAssertTrue(mockStateStore.positions.isEmpty)
        XCTAssertNil(viewModel.currentFile)
        XCTAssertFalse(viewModel.isPlaying)
        XCTAssertEqual(viewModel.files.first?.cacheStatus, .notCached)
        XCTAssertNil(viewModel.files.first?.resumePosition)
    }

    func testHandleOpenURLDelegatesToDropboxServiceAndValidatesPathNormalization() throws {
        let callbackURL = try XCTUnwrap(URL(string: "db-testappkey://1/connect?oauth_code=abc"))
        let handled = viewModel.handleOpenURL(callbackURL)
        XCTAssertTrue(handled)
        XCTAssertTrue(recorder.events.contains("dropbox.handleOpenURL"))

        XCTAssertEqual(DropboxAPIClient.normalizeDropboxPath("/"), "")
        XCTAssertEqual(DropboxAPIClient.normalizeDropboxPath("radio"), "/radio")
        XCTAssertEqual(DropboxAPIClient.normalizeDropboxPath("/radio/late"), "/radio/late")

        let unconfiguredClient = DropboxAPIClient(appKeyProvider: { "YOUR_DROPBOX_APP_KEY" })
        XCTAssertThrowsError(try unconfiguredClient.validatedAppKey()) { error in
            XCTAssertEqual(error as? DropboxAPIError, .missingAppKey)
        }
    }

    func testRemoteDoublePressTogglesSpeedBetween1xAnd3xAndPersists() {
        mockPlayback.onRemoteToggleSpeed?()
        XCTAssertEqual(viewModel.selectedSpeed, .x3_0)
        XCTAssertEqual(mockPlayback.playbackSpeed, .x3_0)
        XCTAssertEqual(mockStateStore.selectedSpeed, .x3_0)

        mockPlayback.onRemoteToggleSpeed?()
        XCTAssertEqual(viewModel.selectedSpeed, .x1_0)

        viewModel.setSpeed(.x1_5)
        mockPlayback.onRemoteToggleSpeed?()
        XCTAssertEqual(viewModel.selectedSpeed, .x1_0)
    }

    func testRemoteChangePlaybackRateSetsSpeedAndPersists() {
        mockPlayback.onRemoteSetSpeed?(.x3_0)
        XCTAssertEqual(viewModel.selectedSpeed, .x3_0)
        XCTAssertEqual(mockPlayback.playbackSpeed, .x3_0)
        XCTAssertEqual(mockStateStore.selectedSpeed, .x3_0)

        mockPlayback.onRemoteSetSpeed?(.x1_0)
        XCTAssertEqual(viewModel.selectedSpeed, .x1_0)
        XCTAssertEqual(mockStateStore.selectedSpeed, .x1_0)
    }

    func testRemoteTriplePressSkipsBack10sAndSavesResumePosition() {
        mockPlayback.currentFileId = "id:1"
        mockPlayback.currentTime = 100
        mockPlayback.onRemoteSkip?(.back10)
        XCTAssertEqual(mockPlayback.currentTime, 90)
        XCTAssertEqual(mockStateStore.positions["id:1"], 90)
    }
}
