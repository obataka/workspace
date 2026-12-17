import AuthenticationServices
import Foundation
import Observation

@Observable
@MainActor
public final class PlayerViewModel {
    public var isAuthenticated: Bool = false
    public var availableFolders: [DropboxFolderItem] = []
    public var files: [RadioFileItem] = []
    public var sortOrder: SortOrder
    public var selectedFolderPath: String?
    public var currentFile: RadioFileItem?
    public var isPlaying: Bool = false
    public var currentTime: TimeInterval = 0
    public var duration: TimeInterval = 0
    public var isScrubbing: Bool = false
    public var selectedSpeed: PlaybackSpeed
    public var filePendingDeletion: RadioFileItem?
    public var isShowingClearCacheConfirmation: Bool = false
    public var isShowingFolderPicker: Bool = false
    public var isLoading: Bool = false
    public var errorMessage: String?

    private let dropboxClient: DropboxServicing
    private let cacheManager: AudioCacheManaging
    private let playbackEngine: PlaybackControlling
    private let stateStore: PlaybackStateStoring
    private var cachingTasks: [String: Task<Void, Never>] = [:]

    public init(
        dropboxClient: DropboxServicing,
        cacheManager: AudioCacheManaging,
        playbackEngine: PlaybackControlling,
        stateStore: PlaybackStateStoring
    ) {
        self.dropboxClient = dropboxClient
        self.cacheManager = cacheManager
        self.playbackEngine = playbackEngine
        self.stateStore = stateStore
        self.sortOrder = stateStore.sortOrder
        self.selectedFolderPath = stateStore.selectedFolderPath
        self.selectedSpeed = stateStore.selectedSpeed

        bindPlaybackEngineCallbacks()
    }

    private func bindPlaybackEngineCallbacks() {
        playbackEngine.onPeriodicTimeUpdate = { [weak self] fileId, position in
            guard let self else { return }
            self.stateStore.saveResumePosition(position, for: fileId)
            self.updateFileResumePositionInList(fileId: fileId, position: position)
        }

        playbackEngine.onStateChange = { [weak self] playing, time, totalDuration in
            guard let self else { return }
            self.isPlaying = playing
            if !self.isScrubbing {
                self.currentTime = time
            }
            self.duration = totalDuration
        }

        playbackEngine.onRemoteToggleSpeed = { [weak self] in
            self?.toggleSpeedBetween1xAnd3x()
        }

        playbackEngine.onRemoteSkip = { [weak self] interval in
            self?.skip(interval)
        }

        playbackEngine.onRemoteSetSpeed = { [weak self] speed in
            self?.setSpeed(speed)
        }
    }

    public func checkAuthAndLoadInitialData() async {
        isAuthenticated = await dropboxClient.isAuthenticated()
        guard isAuthenticated else {
            return
        }
        if selectedFolderPath != nil {
            await refreshFileList()
        } else {
            await loadFolders(at: "")
            isShowingFolderPicker = true
        }
    }

    public func startDropboxAuth(anchor: ASPresentationAnchor) async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            try await dropboxClient.authenticate(presentationAnchor: anchor)
            isAuthenticated = true
            if selectedFolderPath == nil {
                await loadFolders(at: "")
                isShowingFolderPicker = true
            } else {
                await refreshFileList()
            }
        } catch DropboxAPIError.userCancelledAuth {
            // Do not show an error alert when the user cancels login
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    @discardableResult
    public func handleOpenURL(_ url: URL) -> Bool {
        dropboxClient.handleOpenURL(url)
    }

    public func loadFolders(at path: String) async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            availableFolders = try await dropboxClient.listFolders(at: path)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    public func selectTargetFolder(_ path: String) async {
        let normalized = DropboxAPIClient.normalizeDropboxPath(path)
        selectedFolderPath = normalized
        stateStore.selectedFolderPath = normalized
        isShowingFolderPicker = false
        await refreshFileList()
    }

    public func refreshFileList() async {
        guard let folderPath = selectedFolderPath else {
            return
        }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            let remoteFiles = try await dropboxClient.listMP3Files(in: folderPath)
            let validFileIds = Set(remoteFiles.map(\.id))

            // Automatically purge orphaned local caches and orphaned resume positions
            try cacheManager.purgeOrphanedCaches(validFileIds: validFileIds)
            stateStore.retainOnlyResumePositions(for: validFileIds)

            let existingStatuses = Dictionary(uniqueKeysWithValues: files.map { ($0.id, $0.cacheStatus) })
            let enriched = remoteFiles.map { item -> RadioFileItem in
                var updated = item
                if let localURL = cacheManager.cachedFileURL(for: item.id) {
                    updated.cacheStatus = .cached(localURL: localURL)
                } else if cachingTasks[item.id] != nil,
                          case .downloading(let progress) = existingStatuses[item.id] {
                    updated.cacheStatus = .downloading(progress: progress)
                } else {
                    updated.cacheStatus = .notCached
                }
                updated.resumePosition = stateStore.resumePosition(for: item.id)
                return updated
            }

            files = sortOrder.sort(enriched)

            // If the currently playing file was deleted remotely, stop playback
            if let currentId = currentFile?.id, !validFileIds.contains(currentId) {
                playbackEngine.stopAndReset()
                currentFile = nil
            } else if let currentId = currentFile?.id,
                      let updatedCurrent = files.first(where: { $0.id == currentId }) {
                currentFile = updatedCurrent
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    public func toggleSortOrder() {
        sortOrder.toggle()
        stateStore.sortOrder = sortOrder
        files = sortOrder.sort(files)
    }

    public func selectAndPlay(_ file: RadioFileItem) async {
        // Persist previous file's resume position before switching
        persistCurrentPlaybackState()

        currentFile = file
        let resumeTime = stateStore.resumePosition(for: file.id) ?? 0

        if let localURL = cacheManager.cachedFileURL(for: file.id) {
            updateFileCacheStatus(fileId: file.id, status: .cached(localURL: localURL))
            playbackEngine.loadAndPlay(
                fileId: file.id,
                title: file.name,
                sourceURL: localURL,
                resumeTime: resumeTime,
                speed: selectedSpeed
            )
            return
        }

        do {
            let tempStreamURL = try await dropboxClient.getTemporaryStreamingURL(for: file.pathLower)
            playbackEngine.loadAndPlay(
                fileId: file.id,
                title: file.name,
                sourceURL: tempStreamURL,
                resumeTime: resumeTime,
                speed: selectedSpeed
            )

            // Start parallel background download for local caching
            startBackgroundCaching(for: file, remoteURL: tempStreamURL)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func startBackgroundCaching(for file: RadioFileItem, remoteURL: URL) {
        cachingTasks[file.id]?.cancel()
        updateFileCacheStatus(fileId: file.id, status: .downloading(progress: 0.0))

        let fileId = file.id
        let task = Task { [weak self] in
            guard let self else { return }
            do {
                let localURL = try await self.cacheManager.startCaching(
                    fileId: fileId,
                    from: remoteURL
                ) { [weak self] progress in
                    Task { @MainActor [weak self] in
                        self?.updateFileCacheStatus(fileId: fileId, status: .downloading(progress: progress))
                    }
                }
                guard !Task.isCancelled else { return }
                self.updateFileCacheStatus(fileId: fileId, status: .cached(localURL: localURL))
                self.playbackEngine.switchToLocalFile(
                    fileId: fileId,
                    localURL: localURL,
                    isScrubbing: self.isScrubbing
                )
            } catch {
                guard !Task.isCancelled else { return }
                // Fallback: keep streaming from remote URL without interrupting playback
                self.updateFileCacheStatus(fileId: fileId, status: .notCached)
            }
            self.cachingTasks.removeValue(forKey: fileId)
        }
        cachingTasks[file.id] = task
    }

    public func togglePlayPause() {
        playbackEngine.togglePlayPause()
        persistCurrentPlaybackState()
    }

    public func seek(to time: TimeInterval) {
        playbackEngine.seek(to: time)
        if let currentId = playbackEngine.currentFileId {
            stateStore.saveResumePosition(playbackEngine.currentTime, for: currentId)
            updateFileResumePositionInList(fileId: currentId, position: playbackEngine.currentTime)
        }
    }

    public func skip(_ interval: SkipInterval) {
        playbackEngine.skip(interval)
        if let currentId = playbackEngine.currentFileId {
            stateStore.saveResumePosition(playbackEngine.currentTime, for: currentId)
            updateFileResumePositionInList(fileId: currentId, position: playbackEngine.currentTime)
        }
    }

    public func setSpeed(_ speed: PlaybackSpeed) {
        selectedSpeed = speed
        stateStore.selectedSpeed = speed
        playbackEngine.setSpeed(speed)
    }

    /// 1x -> 3x, any other speed -> 1x.
    public func toggleSpeedBetween1xAnd3x() {
        setSpeed(selectedSpeed == .x1_0 ? .x3_0 : .x1_0)
    }

    public func persistCurrentPlaybackState() {
        if let activeId = playbackEngine.currentFileId {
            let currentPos = playbackEngine.currentTime
            stateStore.saveResumePosition(currentPos, for: activeId)
            updateFileResumePositionInList(fileId: activeId, position: currentPos)
        }
    }

    public func requestDeleteFile(_ file: RadioFileItem) {
        filePendingDeletion = file
    }

    public func cancelDeleteFile() {
        filePendingDeletion = nil
    }

    public func confirmDeleteFile(_ file: RadioFileItem? = nil) async {
        guard let targetFile = file ?? filePendingDeletion else {
            return
        }
        filePendingDeletion = nil
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        // 1. If the file is currently selected/playing or downloading, stop playback and cancel download first
        if currentFile?.id == targetFile.id || playbackEngine.currentFileId == targetFile.id {
            playbackEngine.stopAndReset()
            currentFile = nil
            isPlaying = false
            currentTime = 0
            duration = 0
        }
        cachingTasks[targetFile.id]?.cancel()
        cachingTasks.removeValue(forKey: targetFile.id)
        cacheManager.cancelCaching(for: targetFile.id)

        do {
            // 2. Delete from Dropbox
            try await dropboxClient.deleteFile(at: targetFile.pathLower)

            // 3. Remove local cache file and resume position
            try cacheManager.removeCache(for: targetFile.id)
            stateStore.removeResumePosition(for: targetFile.id)

            // 4. Remove from UI list and refresh file list from Dropbox
            files.removeAll { $0.id == targetFile.id }
            await refreshFileList()
            files.removeAll { $0.id == targetFile.id }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    public func clearAllCachesAndReset() {
        isShowingClearCacheConfirmation = false

        // 1. Stop playback and cancel all background downloads
        playbackEngine.stopAndReset()
        currentFile = nil
        isPlaying = false
        currentTime = 0
        duration = 0

        for task in cachingTasks.values {
            task.cancel()
        }
        cachingTasks.removeAll()

        do {
            // 2. Clear all local cache files
            try cacheManager.clearAllCaches()
            // 3. Reset all resume positions
            stateStore.clearAllResumePositions()

            // 4. Reset UI state for all listed files
            files = files.map { item in
                var copy = item
                copy.cacheStatus = .notCached
                copy.resumePosition = nil
                return copy
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    // MARK: - Helpers

    private func updateFileCacheStatus(fileId: String, status: CacheStatus) {
        if let idx = files.firstIndex(where: { $0.id == fileId }) {
            files[idx].cacheStatus = status
        }
        if currentFile?.id == fileId {
            currentFile?.cacheStatus = status
        }
    }

    private func updateFileResumePositionInList(fileId: String, position: TimeInterval) {
        if let idx = files.firstIndex(where: { $0.id == fileId }) {
            files[idx].resumePosition = position
        }
        if currentFile?.id == fileId {
            currentFile?.resumePosition = position
        }
    }
}
