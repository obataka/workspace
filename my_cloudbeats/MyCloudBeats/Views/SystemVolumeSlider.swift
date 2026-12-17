import MediaPlayer
import SwiftUI
import UIKit

public struct SystemVolumeSlider: UIViewRepresentable {
    public init() {}

    public func makeUIView(context: Context) -> MPVolumeView {
        let volumeView = MPVolumeView(frame: .zero)
        volumeView.showsRouteButton = false
        return volumeView
    }

    public func updateUIView(_ uiView: MPVolumeView, context: Context) {}
}
