import SwiftUI

public struct FolderPickerSheetView: View {
    @Bindable var viewModel: PlayerViewModel
    @State private var currentBrowsingPath: String = ""

    public init(viewModel: PlayerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                HStack {
                    Image(systemName: "folder.fill")
                        .foregroundStyle(.blue)
                    Text(currentBrowsingPath.isEmpty ? "/ (ルートフォルダ)" : currentBrowsingPath)
                        .font(.subheadline.monospaced())
                        .lineLimit(1)
                        .truncationMode(.head)
                    Spacer()
                    if !currentBrowsingPath.isEmpty {
                        Button("上へ") {
                            navigateUp()
                        }
                        .font(.subheadline)
                    }
                }
                .padding()
                .background(Color(.secondarySystemBackground))

                List {
                    Section {
                        Button {
                            Task {
                                await viewModel.selectTargetFolder(currentBrowsingPath)
                            }
                        } label: {
                            HStack {
                                Image(systemName: "checkmark.circle.fill")
                                    .foregroundStyle(.green)
                                Text("このフォルダを選択する")
                                    .fontWeight(.semibold)
                            }
                        }
                    }

                    Section("サブフォルダ") {
                        if viewModel.availableFolders.isEmpty && !viewModel.isLoading {
                            Text("サブフォルダはありません")
                                .foregroundStyle(.secondary)
                        } else {
                            ForEach(viewModel.availableFolders) { folder in
                                Button {
                                    currentBrowsingPath = folder.pathDisplay
                                    Task {
                                        await viewModel.loadFolders(at: folder.pathLower)
                                    }
                                } label: {
                                    HStack {
                                        Image(systemName: "folder")
                                            .foregroundStyle(.blue)
                                        Text(folder.name)
                                            .foregroundStyle(.primary)
                                        Spacer()
                                        Image(systemName: "chevron.right")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("対象フォルダの選択")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("閉じる") {
                        viewModel.isShowingFolderPicker = false
                    }
                }
            }
            .task {
                currentBrowsingPath = viewModel.selectedFolderPath ?? ""
                await viewModel.loadFolders(at: currentBrowsingPath)
            }
        }
    }

    private func navigateUp() {
        guard !currentBrowsingPath.isEmpty else { return }
        let components = currentBrowsingPath.split(separator: "/").dropLast()
        if components.isEmpty {
            currentBrowsingPath = ""
        } else {
            currentBrowsingPath = "/" + components.joined(separator: "/")
        }
        Task {
            await viewModel.loadFolders(at: currentBrowsingPath)
        }
    }
}
