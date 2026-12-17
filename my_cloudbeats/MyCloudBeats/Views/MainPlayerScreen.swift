import SwiftUI

public struct MainPlayerScreen: View {
    @Bindable var viewModel: PlayerViewModel

    public init(viewModel: PlayerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        GeometryReader { geometry in
            VStack(spacing: 0) {
                FileListSectionView(viewModel: viewModel)
                    .frame(height: geometry.size.height * 0.58)

                Divider()

                PlayerControllerSectionView(viewModel: viewModel)
                    .frame(height: geometry.size.height * 0.42)
            }
        }
        .sheet(isPresented: $viewModel.isShowingFolderPicker) {
            FolderPickerSheetView(viewModel: viewModel)
        }
        .alert(
            "Dropboxとローカルキャッシュから削除しますか？",
            isPresented: Binding(
                get: { viewModel.filePendingDeletion != nil },
                set: { isPresented in
                    if !isPresented {
                        viewModel.cancelDeleteFile()
                    }
                }
            ),
            presenting: viewModel.filePendingDeletion
        ) { file in
            Button("削除", role: .destructive) {
                Task {
                    await viewModel.confirmDeleteFile(file)
                }
            }
            Button("キャンセル", role: .cancel) {
                viewModel.cancelDeleteFile()
            }
        } message: { file in
            Text("『\(file.name)』をDropboxおよび端末内のキャッシュから削除します。この操作は元に戻せません。")
        }
        .alert(
            "すべてのキャッシュをクリアしますか？",
            isPresented: $viewModel.isShowingClearCacheConfirmation
        ) {
            Button("すべてクリア", role: .destructive) {
                viewModel.clearAllCachesAndReset()
            }
            Button("キャンセル", role: .cancel) {}
        } message: {
            Text("端末内の全ローカルキャッシュファイルおよび各ファイルの再生位置の記憶を一括でリセットします（Dropbox上の元ファイルは削除されません）。")
        }
        .alert(
            "エラー",
            isPresented: Binding(
                get: { viewModel.errorMessage != nil },
                set: { isPresented in
                    if !isPresented {
                        viewModel.errorMessage = nil
                    }
                }
            )
        ) {
            Button("OK", role: .cancel) {
                viewModel.errorMessage = nil
            }
        } message: {
            Text(viewModel.errorMessage ?? "")
        }
        .task {
            await viewModel.checkAuthAndLoadInitialData()
        }
    }
}
