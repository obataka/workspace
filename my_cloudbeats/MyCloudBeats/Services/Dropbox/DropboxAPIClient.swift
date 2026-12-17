import AuthenticationServices
import Foundation
@preconcurrency import SwiftyDropbox
import UIKit

public enum DropboxAPIError: Error, LocalizedError, Equatable {
    case missingAppKey
    case notAuthenticated
    case userCancelledAuth
    case authFailed(String)
    case apiError(String)
    case invalidResponse

    public var errorDescription: String? {
        switch self {
        case .missingAppKey:
            return "DROPBOX_APP_KEY が設定されていません。Info.plist または project.yml で Dropbox App Key を設定してください。"
        case .notAuthenticated:
            return "Dropbox と連携されていません。"
        case .userCancelledAuth:
            return "Dropbox 認証がキャンセルされました。"
        case .authFailed(let description):
            return "Dropbox 認証エラー: \(description)"
        case .apiError(let message):
            return "Dropbox API エラー: \(message)"
        case .invalidResponse:
            return "Dropbox API からの応答が不正です。"
        }
    }
}

public protocol DropboxServicing: Sendable {
    func isAuthenticated() async -> Bool
    @MainActor func authenticate(presentationAnchor: ASPresentationAnchor) async throws
    @MainActor @discardableResult func handleOpenURL(_ url: URL) -> Bool
    func listFolders(at path: String) async throws -> [DropboxFolderItem]
    func listMP3Files(in folderPath: String) async throws -> [RadioFileItem]
    func getTemporaryStreamingURL(for filePath: String) async throws -> URL
    func deleteFile(at filePath: String) async throws
}

public final class DropboxAPIClient: NSObject, DropboxServicing, @unchecked Sendable {
    public static let requiredScopes = [
        "files.metadata.read",
        "files.content.read",
        "files.content.write"
    ]

    private let appKeyProvider: @Sendable () -> String?
    @MainActor private var isSDKConfigured = false
    @MainActor private var authContinuation: CheckedContinuation<Void, Error>?
    @MainActor private var foregroundCancelTask: Task<Void, Never>?
    @MainActor private var didBecomeActiveObserver: NSObjectProtocol?
    @MainActor private weak var activePresentingController: UIViewController?

    public init(
        appKeyProvider: @escaping @Sendable () -> String? = {
            Bundle.main.object(forInfoDictionaryKey: "DROPBOX_APP_KEY") as? String
        }
    ) {
        self.appKeyProvider = appKeyProvider
        super.init()
    }

    public static func normalizeDropboxPath(_ path: String) -> String {
        let trimmed = path.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty || trimmed == "/" {
            return ""
        }
        return trimmed.hasPrefix("/") ? trimmed : "/\(trimmed)"
    }

    public func validatedAppKey() throws -> String {
        guard let rawKey = appKeyProvider()?.trimmingCharacters(in: .whitespacesAndNewlines),
              !rawKey.isEmpty,
              rawKey != "YOUR_DROPBOX_APP_KEY",
              !rawKey.hasPrefix("$(") else {
            throw DropboxAPIError.missingAppKey
        }
        return rawKey
    }

    @MainActor
    private func ensureSDKInitialized() throws {
        guard !isSDKConfigured else { return }
        let appKey = try validatedAppKey()
        if DropboxOAuthManager.sharedOAuthManager == nil {
            DropboxClientsManager.setupWithAppKey(appKey)
        }
        isSDKConfigured = true
    }

    public func isAuthenticated() async -> Bool {
        await MainActor.run {
            guard (try? ensureSDKInitialized()) != nil else {
                return false
            }
            return DropboxClientsManager.authorizedClient != nil
        }
    }

    @MainActor
    @discardableResult
    public func handleOpenURL(_ url: URL) -> Bool {
        guard url.scheme?.lowercased().hasPrefix("db-") == true else {
            return false
        }
        guard (try? ensureSDKInitialized()) != nil else {
            return false
        }
        return DropboxClientsManager.handleRedirectURL(url, includeBackgroundClient: false) { [weak self] authResult in
            Task { @MainActor [weak self] in
                guard let self, let continuation = self.authContinuation else { return }
                self.cleanupForegroundCancelObserver()
                self.authContinuation = nil

                switch authResult {
                case .success:
                    continuation.resume(returning: ())
                case .cancel, .none:
                    continuation.resume(throwing: DropboxAPIError.userCancelledAuth)
                case .error(_, let description):
                    continuation.resume(
                        throwing: DropboxAPIError.authFailed(
                            description ?? "Dropbox 認証に失敗しました。"
                        )
                    )
                }
            }
        }
    }

    @MainActor
    public func authenticate(presentationAnchor: ASPresentationAnchor) async throws {
        try ensureSDKInitialized()

        if let existing = authContinuation {
            cleanupForegroundCancelObserver()
            authContinuation = nil
            existing.resume(throwing: DropboxAPIError.userCancelledAuth)
        }

        let rootViewController = presentationAnchor.rootViewController
        activePresentingController = rootViewController

        let scopeRequest = ScopeRequest(
            scopeType: .user,
            scopes: Self.requiredScopes,
            includeGrantedScopes: false
        )

        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            self.authContinuation = continuation
            self.registerForegroundCancelObserver()

            DropboxClientsManager.authorizeFromControllerV2(
                UIApplication.shared,
                controller: rootViewController,
                loadingStatusDelegate: nil,
                openURL: { url in
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                },
                scopeRequest: scopeRequest
            )
        }
    }

    @MainActor
    private func registerForegroundCancelObserver() {
        cleanupForegroundCancelObserver()
        didBecomeActiveObserver = NotificationCenter.default.addObserver(
            forName: UIApplication.didBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.foregroundCancelTask?.cancel()
                self.foregroundCancelTask = Task { @MainActor [weak self] in
                    try? await Task.sleep(nanoseconds: 1_000_000_000)
                    guard !Task.isCancelled, let self else { return }
                    // If no web auth sheet is presented and handleOpenURL was not invoked after returning from Dropbox app
                    if self.activePresentingController?.presentedViewController == nil,
                       let pending = self.authContinuation {
                        self.cleanupForegroundCancelObserver()
                        self.authContinuation = nil
                        pending.resume(throwing: DropboxAPIError.userCancelledAuth)
                    }
                }
            }
        }
    }

    @MainActor
    private func cleanupForegroundCancelObserver() {
        foregroundCancelTask?.cancel()
        foregroundCancelTask = nil
        if let observer = didBecomeActiveObserver {
            NotificationCenter.default.removeObserver(observer)
            didBecomeActiveObserver = nil
        }
    }

    public func listFolders(at path: String) async throws -> [DropboxFolderItem] {
        let entries = try await fetchAllEntries(at: path)
        return entries.compactMap { entry -> DropboxFolderItem? in
            guard let folder = entry as? Files.FolderMetadata else { return nil }
            return DropboxFolderItem(
                id: folder.id,
                name: folder.name,
                pathDisplay: folder.pathDisplay ?? "/\(folder.name)",
                pathLower: folder.pathLower ?? "/\(folder.name.lowercased())"
            )
        }
        .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    public func listMP3Files(in folderPath: String) async throws -> [RadioFileItem] {
        let entries = try await fetchAllEntries(at: folderPath)
        return entries.compactMap { entry -> RadioFileItem? in
            guard let file = entry as? Files.FileMetadata,
                  RadioFileItem.isMP3FileName(file.name),
                  let pathLower = file.pathLower else {
                return nil
            }
            return RadioFileItem(
                id: file.id,
                name: file.name,
                pathLower: pathLower,
                pathDisplay: file.pathDisplay ?? pathLower,
                size: Int64(file.size)
            )
        }
    }

    public func getTemporaryStreamingURL(for filePath: String) async throws -> URL {
        let client = try await authorizedClient()
        let link: String = try await withCheckedThrowingContinuation { continuation in
            client.files.getTemporaryLink(path: filePath).response { result, error in
                if let result {
                    continuation.resume(returning: result.link)
                } else if let error {
                    continuation.resume(throwing: DropboxAPIError.apiError(error.description))
                } else {
                    continuation.resume(throwing: DropboxAPIError.invalidResponse)
                }
            }
        }
        guard let url = URL(string: link) else {
            throw DropboxAPIError.invalidResponse
        }
        return url
    }

    public func deleteFile(at filePath: String) async throws {
        let client = try await authorizedClient()
        let normalizedPath = Self.normalizeDropboxPath(filePath)
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            client.files.deleteV2(path: normalizedPath).response { result, error in
                if result != nil {
                    continuation.resume(returning: ())
                } else if let error {
                    continuation.resume(throwing: DropboxAPIError.apiError(error.description))
                } else {
                    continuation.resume(throwing: DropboxAPIError.invalidResponse)
                }
            }
        }
    }

    // MARK: - Internal Helpers

    @MainActor
    private func authorizedClient() throws -> DropboxClient {
        try ensureSDKInitialized()
        guard let client = DropboxClientsManager.authorizedClient else {
            throw DropboxAPIError.notAuthenticated
        }
        return client
    }

    private func fetchAllEntries(at path: String) async throws -> [Files.Metadata] {
        let client = try await authorizedClient()
        let normalized = Self.normalizeDropboxPath(path)
        var allEntries: [Files.Metadata] = []

        var page = try await listFolderPage(client: client, path: normalized)
        allEntries.append(contentsOf: page.entries)

        while page.hasMore {
            page = try await listFolderContinuePage(client: client, cursor: page.cursor)
            allEntries.append(contentsOf: page.entries)
        }

        return allEntries
    }

    private func listFolderPage(
        client: DropboxClient,
        path: String
    ) async throws -> Files.ListFolderResult {
        try await withCheckedThrowingContinuation { continuation in
            client.files.listFolder(path: path, recursive: false).response { result, error in
                if let result {
                    continuation.resume(returning: result)
                } else if let error {
                    continuation.resume(throwing: DropboxAPIError.apiError(error.description))
                } else {
                    continuation.resume(throwing: DropboxAPIError.invalidResponse)
                }
            }
        }
    }

    private func listFolderContinuePage(
        client: DropboxClient,
        cursor: String
    ) async throws -> Files.ListFolderResult {
        try await withCheckedThrowingContinuation { continuation in
            client.files.listFolderContinue(cursor: cursor).response { result, error in
                if let result {
                    continuation.resume(returning: result)
                } else if let error {
                    continuation.resume(throwing: DropboxAPIError.apiError(error.description))
                } else {
                    continuation.resume(throwing: DropboxAPIError.invalidResponse)
                }
            }
        }
    }
}
