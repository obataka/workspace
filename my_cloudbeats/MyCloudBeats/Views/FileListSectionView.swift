import AuthenticationServices
import SwiftUI
import UIKit

public struct FileListSectionView: View {
    @Bindable var viewModel: PlayerViewModel

    public init(viewModel: PlayerViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        VStack(spacing: 0) {
            // Top Toolbar
            HStack(spacing: 12) {
                Button {
                    viewModel.isShowingFolderPicker = true
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: "folder")
                        Text(folderDisplayLabel)
                            .lineLimit(1)
                            .truncationMode(.head)
                    }
                    .font(.subheadline.weight(.medium))
                }
                .disabled(!viewModel.isAuthenticated)

                Spacer()

                Button {
                    viewModel.toggleSortOrder()
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: viewModel.sortOrder == .ascending ? "arrow.up" : "arrow.down")
                        Text(viewModel.sortOrder == .ascending ? "昇順" : "降順")
                    }
                    .font(.caption.weight(.semibold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 5)
                    .background(Color(.tertiarySystemFill))
                    .clipShape(Capsule())
                }
                .buttonStyle(.plain)
                .disabled(!viewModel.isAuthenticated)

                Button {
                    viewModel.isShowingClearCacheConfirmation = true
                } label: {
                    Image(systemName: "trash.slash")
                        .font(.subheadline)
                }
                .disabled(!viewModel.isAuthenticated)
                .accessibilityLabel("全キャッシュ一括クリア")

                Button {
                    Task {
                        await viewModel.refreshFileList()
                    }
                } label: {
                    Image(systemName: "arrow.clockwise")
                        .font(.subheadline)
                }
                .disabled(!viewModel.isAuthenticated || viewModel.isLoading)
                .accessibilityLabel("一覧を更新")
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(Color(.secondarySystemBackground))

            Divider()

            // Main Content Area
            if !viewModel.isAuthenticated {
                VStack(spacing: 16) {
                    Spacer()
                    Image(systemName: "externaldrive.badge.icloud")
                        .font(.system(size: 44))
                        .foregroundStyle(.blue)
                    Text("Dropbox と連携してラジオ音源を再生")
                        .font(.headline)
                    Button {
                        if let anchor = Self.currentPresentationAnchor() {
                            Task {
                                await viewModel.startDropboxAuth(anchor: anchor)
                            }
                        }
                    } label: {
                        Text("Dropboxと連携")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 24)
                            .padding(.vertical, 12)
                            .background(Color.blue)
                            .clipShape(RoundedRectangle(cornerRadius: 10))
                    }
                    Spacer()
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if viewModel.files.isEmpty && !viewModel.isLoading {
                VStack(spacing: 12) {
                    Spacer()
                    Image(systemName: "music.note.list")
                        .font(.system(size: 36))
                        .foregroundStyle(.secondary)
                    Text("MP3ファイルがありません")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    Button("フォルダを選択") {
                        viewModel.isShowingFolderPicker = true
                    }
                    .font(.subheadline)
                    Spacer()
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                List {
                    ForEach(viewModel.files) { file in
                        fileRow(for: file)
                            .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                Button(role: .destructive) {
                                    viewModel.requestDeleteFile(file)
                                } label: {
                                    Label("削除", systemImage: "trash")
                                }
                            }
                    }
                }
                .listStyle(.plain)
                .refreshable {
                    await viewModel.refreshFileList()
                }
            }
        }
    }

    @ViewBuilder
    private func fileRow(for file: RadioFileItem) -> some View {
        let isSelected = (viewModel.currentFile?.id == file.id)
        HStack(spacing: 10) {
            Button {
                Task {
                    await viewModel.selectAndPlay(file)
                }
            } label: {
                HStack(spacing: 10) {
                    Image(systemName: isSelected ? "speaker.wave.2.fill" : "waveform")
                        .foregroundStyle(isSelected ? Color.accentColor : Color.secondary)
                        .frame(width: 22)

                    VStack(alignment: .leading, spacing: 4) {
                        Text(file.name)
                            .font(.subheadline.weight(isSelected ? .semibold : .regular))
                            .foregroundStyle(isSelected ? Color.accentColor : Color.primary)
                            .lineLimit(nil)
                            .fixedSize(horizontal: false, vertical: true)
                            .multilineTextAlignment(.leading)

                        HStack(spacing: 8) {
                            cacheBadge(for: file.cacheStatus)
                            if let resume = file.resumePosition, resume > 0 {
                                Text("途中: \(PlayerControllerSectionView.formatTime(resume))")
                                    .font(.caption2.monospacedDigit())
                                    .foregroundStyle(.orange)
                            }
                        }
                    }
                    Spacer()
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            Button(role: .destructive) {
                viewModel.requestDeleteFile(file)
            } label: {
                Image(systemName: "trash")
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .padding(6)
            }
            .buttonStyle(.borderless)
            .accessibilityLabel("\(file.name) を削除")
        }
        .padding(.vertical, 2)
    }

    @ViewBuilder
    private func cacheBadge(for status: CacheStatus) -> some View {
        switch status {
        case .notCached:
            Text("未キャッシュ")
                .font(.caption2)
                .foregroundStyle(.secondary)
        case .downloading(let progress):
            Text(String(format: "DL中 %.0f%%", progress * 100))
                .font(.caption2.monospacedDigit())
                .foregroundStyle(.blue)
        case .cached:
            HStack(spacing: 2) {
                Image(systemName: "checkmark.circle.fill")
                Text("キャッシュ済")
            }
            .font(.caption2)
            .foregroundStyle(.green)
        }
    }

    private var folderDisplayLabel: String {
        guard let path = viewModel.selectedFolderPath else {
            return "フォルダ未選択"
        }
        return path.isEmpty ? "/ (ルート)" : path
    }

    private static func currentPresentationAnchor() -> ASPresentationAnchor? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        if let keyWindow = scenes.flatMap(\.windows).first(where: \.isKeyWindow) {
            return keyWindow
        }
        return scenes.flatMap(\.windows).first
    }
}
