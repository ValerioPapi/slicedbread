import SwiftUI

/// Deterministic vector illustration: sky, sun and two ridges.
struct TrailArtwork: View {
    let trail: Trail

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [Color(hex: trail.skyTop), Color(hex: trail.skyBottom)],
                startPoint: .top, endPoint: .bottom
            )
            GeometryReader { proxy in
                let side = min(proxy.size.width, proxy.size.height)
                Circle()
                    .fill(.white.opacity(0.75))
                    .frame(width: side * 0.34, height: side * 0.34)
                    .position(x: proxy.size.width * trail.sunX, y: proxy.size.height * 0.30)
            }
            RidgeShape(peaks: trail.peaks.reversed(), scale: 0.78)
                .fill(Color(hex: trail.ridge).opacity(0.45))
            RidgeShape(peaks: trail.peaks, scale: 0.58)
                .fill(Color(hex: trail.ridge))
        }
        .accessibilityHidden(true)
    }
}

private struct RidgeShape: Shape {
    let peaks: [CGFloat]
    let scale: CGFloat

    func path(in rect: CGRect) -> Path {
        var path = Path()
        guard peaks.count > 1 else { return path }
        let step = rect.width / CGFloat(peaks.count - 1)
        path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        for (index, peak) in peaks.enumerated() {
            path.addLine(to: CGPoint(
                x: rect.minX + CGFloat(index) * step,
                y: rect.maxY - rect.height * peak * scale
            ))
        }
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}

struct DifficultyBadge: View {
    let difficulty: Trail.Difficulty

    var body: some View {
        Text(difficulty.label)
            .font(.caption.weight(.semibold))
            .foregroundStyle(.white)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(difficulty.color, in: Capsule())
    }
}
