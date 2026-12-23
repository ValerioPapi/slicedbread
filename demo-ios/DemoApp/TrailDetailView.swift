import SwiftUI

struct TrailDetailView: View {
    let trail: Trail

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                TrailArtwork(trail: trail)
                    .frame(height: 200)
                    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                    .overlay(alignment: .topLeading) {
                        DifficultyBadge(difficulty: trail.difficulty).padding(16)
                    }

                VStack(alignment: .leading, spacing: 6) {
                    Text(trail.text("name"))
                        .font(.largeTitle.weight(.bold))
                        .accessibilityIdentifier("detail.title")
                    Label(trail.text("region"), systemImage: "mappin.and.ellipse")
                        .font(.body)
                        .foregroundStyle(.secondary)
                }

                HStack(spacing: 12) {
                    StatTile(title: "stat.distance", value: trail.text("distance"), symbol: "figure.hiking")
                    StatTile(title: "stat.gain", value: trail.text("gain"), symbol: "arrow.up.right")
                    StatTile(title: "stat.duration", value: trail.text("duration"), symbol: "clock")
                }
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("detail.stats")

                VStack(alignment: .leading, spacing: 8) {
                    Text("detail.about").font(.title3.weight(.semibold))
                    Text(trail.text("summary"))
                        .font(.body)
                        .foregroundStyle(.secondary)
                        .accessibilityIdentifier("detail.summary")
                }

                VStack(alignment: .leading, spacing: 12) {
                    Text("detail.highlights").font(.title3.weight(.semibold))
                    ForEach(["h1", "h2", "h3"], id: \.self) { field in
                        Label {
                            Text(trail.text(field))
                        } icon: {
                            Image(systemName: "checkmark.seal.fill").foregroundStyle(.tint)
                        }
                        .font(.body)
                    }
                }
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("detail.highlights")
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 24)
        }
        .background(Color(.systemGroupedBackground))
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            Button {
            } label: {
                Text("detail.start")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.capsule)
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
            .background(.bar)
            .accessibilityIdentifier("detail.start")
        }
    }
}

private struct StatTile: View {
    let title: LocalizedStringKey
    let value: LocalizedStringKey
    let symbol: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Image(systemName: symbol)
                .font(.headline)
                .foregroundStyle(.tint)
                .frame(height: 24)
            Text(value)
                .font(.headline)
            Text(title)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

#Preview {
    NavigationStack {
        TrailDetailView(trail: Trail.all[0])
    }
}
