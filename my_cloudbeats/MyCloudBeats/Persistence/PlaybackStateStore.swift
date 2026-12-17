import Foundation

public protocol PlaybackStateStoring: AnyObject, Sendable {
    func resumePosition(for fileId: String) -> TimeInterval?
    func saveResumePosition(_ position: TimeInterval, for fileId: String)
    func removeResumePosition(for fileId: String)
    func retainOnlyResumePositions(for validFileIds: Set<String>)
    func clearAllResumePositions()
    var selectedFolderPath: String? { get set }
    var sortOrder: SortOrder { get set }
    var selectedSpeed: PlaybackSpeed { get set }
}

public final class PlaybackStateStore: PlaybackStateStoring, @unchecked Sendable {
    private enum Keys {
        static let resumePositions = "com.example.MyCloudBeats.resumePositions"
        static let selectedFolderPath = "com.example.MyCloudBeats.selectedFolderPath"
        static let sortOrder = "com.example.MyCloudBeats.sortOrder"
        static let selectedSpeed = "com.example.MyCloudBeats.selectedSpeed"
    }

    private let defaults: UserDefaults
    private let lock = NSLock()

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    public func resumePosition(for fileId: String) -> TimeInterval? {
        lock.lock()
        defer { lock.unlock() }
        let dict = defaults.dictionary(forKey: Keys.resumePositions) as? [String: Double]
        return dict?[fileId]
    }

    public func saveResumePosition(_ position: TimeInterval, for fileId: String) {
        lock.lock()
        defer { lock.unlock() }
        var dict = (defaults.dictionary(forKey: Keys.resumePositions) as? [String: Double]) ?? [:]
        dict[fileId] = max(0, position)
        defaults.set(dict, forKey: Keys.resumePositions)
    }

    public func removeResumePosition(for fileId: String) {
        lock.lock()
        defer { lock.unlock() }
        guard var dict = defaults.dictionary(forKey: Keys.resumePositions) as? [String: Double] else {
            return
        }
        dict.removeValue(forKey: fileId)
        defaults.set(dict, forKey: Keys.resumePositions)
    }

    public func retainOnlyResumePositions(for validFileIds: Set<String>) {
        lock.lock()
        defer { lock.unlock() }
        guard let dict = defaults.dictionary(forKey: Keys.resumePositions) as? [String: Double] else {
            return
        }
        let filtered = dict.filter { validFileIds.contains($0.key) }
        defaults.set(filtered, forKey: Keys.resumePositions)
    }

    public func clearAllResumePositions() {
        lock.lock()
        defer { lock.unlock() }
        defaults.removeObject(forKey: Keys.resumePositions)
    }

    public var selectedFolderPath: String? {
        get {
            lock.lock()
            defer { lock.unlock() }
            return defaults.string(forKey: Keys.selectedFolderPath)
        }
        set {
            lock.lock()
            defer { lock.unlock() }
            if let newValue {
                defaults.set(newValue, forKey: Keys.selectedFolderPath)
            } else {
                defaults.removeObject(forKey: Keys.selectedFolderPath)
            }
        }
    }

    public var sortOrder: SortOrder {
        get {
            lock.lock()
            defer { lock.unlock() }
            guard let raw = defaults.string(forKey: Keys.sortOrder),
                  let order = SortOrder(rawValue: raw) else {
                return .descending
            }
            return order
        }
        set {
            lock.lock()
            defer { lock.unlock() }
            defaults.set(newValue.rawValue, forKey: Keys.sortOrder)
        }
    }

    public var selectedSpeed: PlaybackSpeed {
        get {
            lock.lock()
            defer { lock.unlock() }
            let raw = defaults.float(forKey: Keys.selectedSpeed)
            guard raw > 0, let speed = PlaybackSpeed(rawValue: raw) else {
                return .x1_0
            }
            return speed
        }
        set {
            lock.lock()
            defer { lock.unlock() }
            defaults.set(newValue.rawValue, forKey: Keys.selectedSpeed)
        }
    }
}
