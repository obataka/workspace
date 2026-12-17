import Foundation

public enum CacheStatus: Equatable, Sendable {
    case notCached
    case downloading(progress: Double)
    case cached(localURL: URL)
}

public struct RadioFileItem: Identifiable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let pathLower: String
    public let pathDisplay: String
    public let size: Int64
    public var cacheStatus: CacheStatus
    public var resumePosition: TimeInterval?

    public init(
        id: String,
        name: String,
        pathLower: String,
        pathDisplay: String,
        size: Int64,
        cacheStatus: CacheStatus = .notCached,
        resumePosition: TimeInterval? = nil
    ) {
        self.id = id
        self.name = name
        self.pathLower = pathLower
        self.pathDisplay = pathDisplay
        self.size = size
        self.cacheStatus = cacheStatus
        self.resumePosition = resumePosition
    }

    public static func isMP3FileName(_ fileName: String) -> Bool {
        fileName.lowercased().hasSuffix(".mp3")
    }
}

public struct DropboxFolderItem: Identifiable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let pathDisplay: String
    public let pathLower: String

    public init(id: String, name: String, pathDisplay: String, pathLower: String) {
        self.id = id
        self.name = name
        self.pathDisplay = pathDisplay
        self.pathLower = pathLower
    }
}

public enum SortOrder: String, Codable, CaseIterable, Sendable {
    case ascending
    case descending

    public var displayTitle: String {
        switch self {
        case .ascending:
            return "昇順 (古い順)"
        case .descending:
            return "降順 (新しい順)"
        }
    }

    public mutating func toggle() {
        self = (self == .ascending) ? .descending : .ascending
    }

    public func sort(_ items: [RadioFileItem]) -> [RadioFileItem] {
        items.sorted { lhs, rhs in
            let comparison = lhs.name.compare(rhs.name, options: [.numeric, .caseInsensitive])
            switch self {
            case .ascending:
                if comparison == .orderedSame {
                    return lhs.id < rhs.id
                }
                return comparison == .orderedAscending
            case .descending:
                if comparison == .orderedSame {
                    return lhs.id > rhs.id
                }
                return comparison == .orderedDescending
            }
        }
    }
}

public enum PlaybackSpeed: Float, Codable, CaseIterable, Sendable {
    case x1_0 = 1.0
    case x1_5 = 1.5
    case x2_0 = 2.0
    case x3_0 = 3.0

    public var label: String {
        switch self {
        case .x1_0:
            return "1x"
        case .x1_5:
            return "1.5x"
        case .x2_0:
            return "2x"
        case .x3_0:
            return "3x"
        }
    }
}
