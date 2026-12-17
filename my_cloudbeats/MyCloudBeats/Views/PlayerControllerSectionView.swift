import SwiftUI

public struct PlayerControllerSectionView: View {
    @Bindable var viewModel: PlayerViewModel
    @State private var sliderValue: Double = 0

    public init(viewModel: PlayerViewModel) {
        self.viewModel = viewModel
    }

    private var hasActiveFile: Bool {
        viewModel.currentFile != nil
    }

    private var effectiveTime: Double {
        viewModel.isScrubbing ? sliderValue : viewModel.currentTime
    }

    private var maxDuration: Double {
        max(viewModel.duration, 1.0)
    }

    public var body: some View {
        VStack(spacing: 12) {
            // Row 1: Title & SeekBar with Elapsed / Remaining Time
            VStack(spacing: 4) {
                Text(viewModel.currentFile?.name ?? "ファイルを選択してください")
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(nil)
                    .fixedSize(horizontal: false, vertical: true)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .foregroundStyle(hasActiveFile ? .primary : .secondary)

                Slider(
                    value: Binding(
                        get: { min(max(effectiveTime, 0), maxDuration) },
                        set: { newValue in
                            sliderValue = newValue
                        }
                    ),
                    in: 0...maxDuration,
                    onEditingChanged: { editing in
                        if editing {
                            sliderValue = viewModel.currentTime
                            viewModel.isScrubbing = true
                        } else {
                            viewModel.isScrubbing = false
                            viewModel.seek(to: sliderValue)
                        }
                    }
                )
                .disabled(!hasActiveFile || viewModel.duration <= 0)

                HStack {
                    Text(Self.formatTime(effectiveTime))
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                    Spacer()
                    let remaining = max(0, viewModel.duration - effectiveTime)
                    Text("-\(Self.formatTime(remaining))")
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                }
            }

            // Row 2: 6 Skip Buttons (-1m, -30s, -10s, +10s, +30s, +1m)
            HStack(spacing: 6) {
                ForEach(SkipInterval.allCases, id: \.rawValue) { interval in
                    Button {
                        viewModel.skip(interval)
                    } label: {
                        Text(interval.label)
                            .font(.footnote.weight(.semibold).monospacedDigit())
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(Color(.tertiarySystemFill))
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                    .disabled(!hasActiveFile)
                }
            }

            // Row 3: Play/Pause Toggle + 4 Speed Buttons (1x, 1.5x, 2x, 3x)
            HStack(spacing: 8) {
                Button {
                    viewModel.togglePlayPause()
                } label: {
                    Image(systemName: viewModel.isPlaying ? "pause.fill" : "play.fill")
                        .font(.title3.weight(.bold))
                        .foregroundStyle(.white)
                        .frame(width: 56, height: 42)
                        .background(hasActiveFile ? Color.accentColor : Color.gray.opacity(0.4))
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)
                .disabled(!hasActiveFile)
                .accessibilityLabel(viewModel.isPlaying ? "一時停止" : "再生")

                HStack(spacing: 6) {
                    ForEach(PlaybackSpeed.allCases, id: \.rawValue) { speed in
                        let isSelected = (viewModel.selectedSpeed == speed)
                        Button {
                            viewModel.setSpeed(speed)
                        } label: {
                            Text(speed.label)
                                .font(.footnote.weight(.bold).monospacedDigit())
                                .frame(maxWidth: .infinity)
                                .frame(height: 42)
                                .foregroundStyle(isSelected ? Color.white : Color.primary)
                                .background(isSelected ? Color.orange : Color(.tertiarySystemFill))
                                .clipShape(RoundedRectangle(cornerRadius: 8))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            // Row 4: Volume Slider
            HStack(spacing: 10) {
                Image(systemName: "speaker.fill")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                SystemVolumeSlider()
                    .frame(height: 28)
                Image(systemName: "speaker.wave.3.fill")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(Color(.secondarySystemBackground))
    }

    public static func formatTime(_ seconds: TimeInterval) -> String {
        guard seconds.isFinite && seconds >= 0 else { return "00:00" }
        let totalSeconds = Int(seconds.rounded(.down))
        let hours = totalSeconds / 3600
        let minutes = (totalSeconds % 3600) / 60
        let secs = totalSeconds % 60
        if hours > 0 {
            return String(format: "%d:%02d:%02d", hours, minutes, secs)
        } else {
            return String(format: "%02d:%02d", minutes, secs)
        }
    }
}
