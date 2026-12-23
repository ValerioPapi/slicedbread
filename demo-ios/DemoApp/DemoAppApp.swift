import SwiftUI

@main
struct DemoAppApp: App {
    init() {
        // Automatic captures must not depend on how long the animations last.
        if ProcessInfo.processInfo.arguments.contains("-uiTesting") {
            UIView.setAnimationsEnabled(false)
        }
    }

    var body: some Scene {
        WindowGroup {
            TrailListView()
                .tint(.trail)
        }
    }
}

private extension Color {
    /// Green of the buttons and icons: lighter in dark mode, to stay readable on black.
    static let trail = Color(uiColor: UIColor { traits in
        UIColor(Color(hex: traits.userInterfaceStyle == .dark ? 0x2F9A72 : 0x1F6F54))
    })
}
