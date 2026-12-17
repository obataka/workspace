import Foundation
import XCTest
@testable import MyCloudBeats

final class AudioCacheManagerTests: XCTestCase {
    private var tempDirectoryURL: URL!
    private var cacheManager: AudioCacheManager!

    override func setUpWithError() throws {
        try super.setUpWithError()
        tempDirectoryURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("AudioCacheManagerTests_\(UUID().uuidString)", isDirectory: true)
        cacheManager = AudioCacheManager(cacheDirectoryURL: tempDirectoryURL)
    }

    override func tearDownWithError() throws {
        if let tempDirectoryURL, FileManager.default.fileExists(atPath: tempDirectoryURL.path) {
            try? FileManager.default.removeItem(at: tempDirectoryURL)
        }
        cacheManager = nil
        tempDirectoryURL = nil
        try super.tearDownWithError()
    }

    func testSanitizeFileIdAndExcludedFromBackupFlag() async throws {
        let rawId = "id:a4ayc_80_OE/test"
        let sanitized = AudioCacheManager.sanitizeFileId(rawId)
        XCTAssertEqual(sanitized, "id-a4ayc-80-OE-test")

        let dirValues = try tempDirectoryURL.resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(dirValues.isExcludedFromBackup, true)

        let sourceURL = tempDirectoryURL.appendingPathComponent("sample_source.mp3")
        try Data("dummy mp3 content".utf8).write(to: sourceURL)

        let cachedURL = try await cacheManager.startCaching(fileId: rawId, from: sourceURL) { _ in }
        XCTAssertEqual(cachedURL.lastPathComponent, "id-a4ayc-80-OE-test.mp3")
        let fileValues = try cachedURL.resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(fileValues.isExcludedFromBackup, true)
        try? FileManager.default.removeItem(at: sourceURL)
    }

    func testRemoveCacheDeletesOnlyTargetFileAndPart() throws {
        let fileIdA = "id:file_A"
        let fileIdB = "id:file_B"

        let urlA = cacheManager.finalFileURL(for: fileIdA)
        let partA = cacheManager.partFileURL(for: fileIdA)
        let urlB = cacheManager.finalFileURL(for: fileIdB)

        try Data("A".utf8).write(to: urlA)
        try Data("A_part".utf8).write(to: partA)
        try Data("B".utf8).write(to: urlB)

        try cacheManager.removeCache(for: fileIdA)

        XCTAssertNil(cacheManager.cachedFileURL(for: fileIdA))
        XCTAssertFalse(FileManager.default.fileExists(atPath: partA.path))
        XCTAssertNotNil(cacheManager.cachedFileURL(for: fileIdB))
    }

    func testPurgeOrphanedCachesRemovesOnlyInvalidFileIds() throws {
        let validId = "id:valid_1"
        let orphanedId = "id:orphaned_2"

        let validURL = cacheManager.finalFileURL(for: validId)
        let orphanedURL = cacheManager.finalFileURL(for: orphanedId)
        let orphanedPartURL = cacheManager.partFileURL(for: orphanedId)

        try Data("valid".utf8).write(to: validURL)
        try Data("orphan".utf8).write(to: orphanedURL)
        try Data("orphan_part".utf8).write(to: orphanedPartURL)

        try cacheManager.purgeOrphanedCaches(validFileIds: [validId])

        XCTAssertNotNil(cacheManager.cachedFileURL(for: validId))
        XCTAssertNil(cacheManager.cachedFileURL(for: orphanedId))
        XCTAssertFalse(FileManager.default.fileExists(atPath: orphanedPartURL.path))
    }

    func testClearAllCachesEmptiesDirectory() throws {
        let url1 = cacheManager.finalFileURL(for: "id:1")
        let url2 = cacheManager.finalFileURL(for: "id:2")
        let part3 = cacheManager.partFileURL(for: "id:3")

        try Data("1".utf8).write(to: url1)
        try Data("2".utf8).write(to: url2)
        try Data("3".utf8).write(to: part3)

        try cacheManager.clearAllCaches()

        let remaining = try FileManager.default.contentsOfDirectory(at: tempDirectoryURL, includingPropertiesForKeys: nil)
        XCTAssertTrue(remaining.isEmpty)
    }
}
