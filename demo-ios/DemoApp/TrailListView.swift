import SwiftUI

struct TrailListView: View {
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("list.subtitle")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .accessibilityIdentifier("list.subtitle")

                    ForEach(Trail.all) { trail in
                        NavigationLink(value: trail) {
                            TrailCard(trail: trail)
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("trail.row." + trail.id)
                    }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 24)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("list.title")
            .navigationDestination(for: Trail.self) { trail in
                TrailDetailView(trail: trail)
            }
        }
    }
}

private struct TrailCard: View {
    let trail: Trail

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            TrailArtwork(trail: trail)
                .frame(height: 124)
                .overlay(alignment: .topLeading) {
                    DifficultyBadge(difficulty: trail.difficulty).padding(12)
                }

            VStack(alignment: .leading, spacing: 6) {
                Text(trail.text("name"))
                    .font(.title3.weight(.semibold))
                Label(trail.text("region"), systemImage: "mappin.and.ellipse")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                HStack(spacing: 16) {
                    Label(trail.text("distance"), systemImage: "figure.hiking")
                    Label(trail.text("gain"), systemImage: "arrow.up.right")
                    Label(trail.text("duration"), systemImage: "clock")
                }
                .font(.footnote.weight(.medium))
                .padding(.top, 4)
            }
            .padding(16)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(.secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .shadow(color: .black.opacity(0.06), radius: 10, y: 4)
        .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
}

#Preview {
    TrailListView()
}
