import Foundation

public protocol AudioCacheManaging: AnyObject, Sendable {
    func cachedFileURL(for fileId: String) -> URL?
    func startCaching(
        fileId: String,
        from remoteURL: URL,
        onProgress: @escaping @Sendable (Double) -> Void
    ) async throws -> URL
    func cancelCaching(for fileId: String)
    func removeCache(for fileId: String) throws
    func purgeOrphanedCaches(validFileIds: Set<String>) throws
    func clearAllCaches() throws
}

public final class AudioCacheManager: NSObject, AudioCacheManaging, @unchecked Sendable {
    public let cacheDirectoryURL: URL
    private let fileManager: FileManager
    private let lock = NSLock()
    private var activeTasks: [String: URLSessionTask] = [:]
    private let urlSession: URLSession

    public init(
        cacheDirectoryURL: URL? = nil,
        fileManager: FileManager = .default,
        urlSession: URLSession = .shared
    ) {
        self.fileManager = fileManager
        self.urlSession = urlSession

        if let cacheDirectoryURL {
            self.cacheDirectoryURL = cacheDirectoryURL
        } else {
            let appSupport = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
            self.cacheDirectoryURL = appSupport.appendingPathComponent("AudioCache", isDirectory: true)
        }
        super.init()
        prepareCacheDirectory()
    }

    public static func sanitizeFileId(_ fileId: String) -> String {
        let allowed = CharacterSet.alphanumerics
        let transformed = fileId.unicodeScalars.map { scalar -> String in
            if allowed.contains(scalar) && scalar.isASCII {
                return String(scalar)
            }
            return "-"
        }
        let result = transformed.joined()
        return result.isEmpty ? "unknown" : result
    }

    public func finalFileURL(for fileId: String) -> URL {
        let sanitized = Self.sanitizeFileId(fileId)
        return cacheDirectoryURL.appendingPathComponent("\(sanitized).mp3", isDirectory: false)
    }

    public func partFileURL(for fileId: String) -> URL {
        let sanitized = Self.sanitizeFileId(fileId)
        return cacheDirectoryURL.appendingPathComponent("\(sanitized).part", isDirectory: false)
    }

    public func cachedFileURL(for fileId: String) -> URL? {
        let targetURL = finalFileURL(for: fileId)
        guard fileManager.fileExists(atPath: targetURL.path) else {
            return nil
        }
        return targetURL
    }

    public func startCaching(
        fileId: String,
        from remoteURL: URL,
        onProgress: @escaping @Sendable (Double) -> Void
    ) async throws -> URL {
        if let existing = cachedFileURL(for: fileId) {
            onProgress(1.0)
            return existing
        }

        prepareCacheDirectory()
        cancelCaching(for: fileId)

        let partURL = partFileURL(for: fileId)
        let destinationURL = finalFileURL(for: fileId)

        let downloadTask = urlSession.downloadTask(with: remoteURL)
        downloadTask.priority = URLSessionTask.lowPriority

        lock.withLock {
            activeTasks[fileId] = downloadTask
        }

        let progressObservation = downloadTask.progress.observe(\.fractionCompleted, options: [.new]) { progress, _ in
            let fraction = min(max(progress.fractionCompleted, 0.0), 1.0)
            onProgress(fraction)
        }

        defer {
            progressObservation.invalidate()
            _ = lock.withLock {
                activeTasks.removeValue(forKey: fileId)
            }
        }

        do {
            let (tempURL, response) = try await performDownload(from: remoteURL, trackingTask: downloadTask)
            defer {
                try? fileManager.removeItem(at: tempURL)
            }

            if let httpResponse = response as? HTTPURLResponse,
               !(200...299).contains(httpResponse.statusCode) {
                try? fileManager.removeItem(at: partURL)
                throw URLError(.badServerResponse)
            }

            if fileManager.fileExists(atPath: partURL.path) {
                try? fileManager.removeItem(at: partURL)
            }
            try fileManager.moveItem(at: tempURL, to: partURL)

            if fileManager.fileExists(atPath: destinationURL.path) {
                _ = try fileManager.replaceItemAt(destinationURL, withItemAt: partURL)
            } else {
                try fileManager.moveItem(at: partURL, to: destinationURL)
            }

            excludeFromBackup(url: destinationURL)
            onProgress(1.0)
            return destinationURL
        } catch {
            if fileManager.fileExists(atPath: partURL.path) {
                try? fileManager.removeItem(at: partURL)
            }
            throw error
        }
    }

    public func cancelCaching(for fileId: String) {
        lock.lock()
        let task = activeTasks.removeValue(forKey: fileId)
        lock.unlock()
        task?.cancel()

        let partURL = partFileURL(for: fileId)
        if fileManager.fileExists(atPath: partURL.path) {
            try? fileManager.removeItem(at: partURL)
        }
    }

    public func removeCache(for fileId: String) throws {
        cancelCaching(for: fileId)
        let mp3URL = finalFileURL(for: fileId)
        let partURL = partFileURL(for: fileId)

        if fileManager.fileExists(atPath: mp3URL.path) {
            try fileManager.removeItem(at: mp3URL)
        }
        if fileManager.fileExists(atPath: partURL.path) {
            try fileManager.removeItem(at: partURL)
        }
    }

    public func purgeOrphanedCaches(validFileIds: Set<String>) throws {
        prepareCacheDirectory()
        let validSanitizedPrefixes = Set(validFileIds.map { Self.sanitizeFileId($0) })
        let validFileNames = Set(validSanitizedPrefixes.flatMap { ["\($0).mp3", "\($0).part"] })

        let contents = try fileManager.contentsOfDirectory(
            at: cacheDirectoryURL,
            includingPropertiesForKeys: nil,
            options: [.skipsHiddenFiles]
        )

        for fileURL in contents {
            let name = fileURL.lastPathComponent
            if !validFileNames.contains(name) {
                try? fileManager.removeItem(at: fileURL)
            }
        }
    }

    public func clearAllCaches() throws {
        lock.lock()
        let tasks = Array(activeTasks.values)
        activeTasks.removeAll()
        lock.unlock()

        tasks.forEach { $0.cancel() }

        guard fileManager.fileExists(atPath: cacheDirectoryURL.path) else {
            return
        }
        let contents = try fileManager.contentsOfDirectory(
            at: cacheDirectoryURL,
            includingPropertiesForKeys: nil,
            options: []
        )
        for fileURL in contents {
            try fileManager.removeItem(at: fileURL)
        }
    }

    // MARK: - Private

    private func performDownload(from remoteURL: URL, trackingTask: URLSessionTask) async throws -> (URL, URLResponse) {
        try await withTaskCancellationHandler {
            try await urlSession.download(from: remoteURL)
        } onCancel: {
            trackingTask.cancel()
        }
    }

    private func prepareCacheDirectory() {
        if !fileManager.fileExists(atPath: cacheDirectoryURL.path) {
            try? fileManager.createDirectory(at: cacheDirectoryURL, withIntermediateDirectories: true)
        }
        excludeFromBackup(url: cacheDirectoryURL)
    }

    private func excludeFromBackup(url: URL) {
        var resourceValues = URLResourceValues()
        resourceValues.isExcludedFromBackup = true
        var mutableURL = url
        try? mutableURL.setResourceValues(resourceValues)
    }
}
