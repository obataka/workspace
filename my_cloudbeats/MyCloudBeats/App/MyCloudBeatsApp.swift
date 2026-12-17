import SwiftUI

@main
struct MyCloudBeatsApp: App {
    @Environment(\.scenePhase) private var scenePhase
    @State private var viewModel: PlayerViewModel

    init() {
        let dropboxClient = DropboxAPIClient()
        let cacheManager = AudioCacheManager()
        let playbackEngine = PlaybackEngine()
        let stateStore = PlaybackStateStore()

        _viewModel = State(
            initialValue: PlayerViewModel(
                dropboxClient: dropboxClient,
                cacheManager: cacheManager,
                playbackEngine: playbackEngine,
                stateStore: stateStore
            )
        )
    }

    var body: some Scene {
        WindowGroup {
            MainPlayerScreen(viewModel: viewModel)
                .onAppear {
                    // Keep the screen awake while the app is in the foreground
                    // (iOS only honors this flag while the app is frontmost).
                    UIApplication.shared.isIdleTimerDisabled = true
                }
                .onOpenURL { url in
                    viewModel.handleOpenURL(url)
                }
        }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .inactive || newPhase == .background {
                viewModel.persistCurrentPlaybackState()
            }
        }
    }
}
