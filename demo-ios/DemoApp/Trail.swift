import SwiftUI

/// Fixed sample data: no network, no dates, no random values.
/// All visible texts live in `Localizable.xcstrings` with keys `trail.<id>.<field>`.
struct Trail: Identifiable, Hashable {
    enum Difficulty: Hashable {
        case easy, moderate, hard

        var label: LocalizedStringKey {
            switch self {
            case .easy: "difficulty.easy"
            case .moderate: "difficulty.moderate"
            case .hard: "difficulty.hard"
            }
        }

        var color: Color {
            switch self {
            case .easy: Color(hex: 0x2E8B57)
            case .moderate: Color(hex: 0xD98A1F)
            case .hard: Color(hex: 0xC2452D)
            }
        }
    }

    let id: String
    let difficulty: Difficulty
    let skyTop: UInt32
    let skyBottom: UInt32
    let ridge: UInt32
    /// Relative heights (0...1) of the vertices of the mountain profile.
    let peaks: [CGFloat]
    let sunX: CGFloat

    func text(_ field: String) -> LocalizedStringKey {
        let key = "trail." + id + "." + field
        return LocalizedStringKey(key)
    }

    static let all: [Trail] = [
        Trail(id: "lakes", difficulty: .easy,
              skyTop: 0x7FD1C7, skyBottom: 0xE9F7D9, ridge: 0x1F6F54,
              peaks: [0.30, 0.62, 0.40, 0.85, 0.48, 0.66, 0.34], sunX: 0.78),
        Trail(id: "ridge", difficulty: .hard,
              skyTop: 0x5B6EE1, skyBottom: 0xF6B7A5, ridge: 0x2B2F5A,
              peaks: [0.45, 0.90, 0.55, 0.72, 0.95, 0.50, 0.60], sunX: 0.22),
        Trail(id: "pines", difficulty: .moderate,
              skyTop: 0x9BD08B, skyBottom: 0xF4F1C9, ridge: 0x2F5D3A,
              peaks: [0.50, 0.58, 0.44, 0.63, 0.52, 0.70, 0.46], sunX: 0.60),
        Trail(id: "hut", difficulty: .moderate,
              skyTop: 0xF39C6B, skyBottom: 0xFFE3A8, ridge: 0x6B3A2E,
              peaks: [0.25, 0.55, 0.80, 0.52, 0.68, 0.36, 0.44], sunX: 0.40),
        Trail(id: "falls", difficulty: .easy,
              skyTop: 0x6DB7E8, skyBottom: 0xE4F3FB, ridge: 0x24557A,
              peaks: [0.60, 0.42, 0.74, 0.50, 0.38, 0.64, 0.56], sunX: 0.85),
    ]
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}
