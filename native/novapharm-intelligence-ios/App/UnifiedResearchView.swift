import SwiftUI
import Foundation

// Offline snapshot only: no model execution, network access, or user-data persistence.
private struct UnifiedResearchSnapshot: Decodable {
    struct Milestone: Decodable, Identifiable {
        let id: String
        let workstream: String
        let title: String
        let tracker: Int
        let sourceStage: String
        let productionAccepted: Bool
    }
    let schemaVersion: Int
    let snapshot: String
    let executionEnabled: Bool
    let productionCertified: Bool
    let agiDemonstrated: Bool
    let quantumHardwareVerified: Bool
    let milestones: [Milestone]
    static func load() -> Self? {
        guard let url = Bundle.main.url(forResource: "UnifiedAiResearchRegister", withExtension: "json"),
              let bytes = try? Data(contentsOf: url), bytes.count <= 262144,
              let value = try? JSONDecoder().decode(Self.self, from: bytes),
              value.schemaVersion == 1, !value.executionEnabled, !value.productionCertified,
              !value.agiDemonstrated, !value.quantumHardwareVerified,
              value.milestones.count == 40,
              Set(value.milestones.map(\.id)).count == 40,
              value.milestones.allSatisfy({ !$0.productionAccepted }) else { return nil }
        return value
    }
}
struct UnifiedResearchView: View {
    @State private var workstream = "All"
    @State private var search = ""
    private let register = UnifiedResearchSnapshot.load()
    var body: some View {
        List {
            Section {
                Text("Offline research snapshot. Source maturity is not production acceptance. No model or hardware execution.")
                    .font(.footnote).foregroundStyle(.secondary)
                if let register {
                    Text("Snapshot: " + register.snapshot).font(.caption)
                }
            }
            if let register {
                let groups = ["All"] + Set(register.milestones.map(\.workstream)).sorted()
                let rows = register.milestones.filter { row in
                    (workstream == "All" || workstream == row.workstream) &&
                    (search.isEmpty || [row.id, row.title, row.workstream, row.sourceStage, String(row.tracker)]
                        .contains { $0.localizedCaseInsensitiveContains(search) })
                }
                Section("Research requirements") {
                    Picker("Workstream", selection: $workstream) {
                        ForEach(groups, id: \.self) { Text($0).tag($0) }
                    }
                    Text("\(rows.count) of \(register.milestones.count) requirements")
                        .accessibilityIdentifier("novapharm.research-register.count")
                    ForEach(rows) { row in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(row.title).font(.body.weight(.semibold))
                            Text("\(row.id) · \(row.workstream) · #\(row.tracker)").font(.caption)
                            Text("\(row.sourceStage) · Production not accepted").font(.footnote)
                        }
                        .accessibilityElement(children: .combine)
                    }
                    if rows.isEmpty { Text("No matching research requirements.") }
                }
            } else {
                Text("Research snapshot unavailable or invalid. No capability is enabled.")
                    .accessibilityIdentifier("novapharm.research-register.unavailable")
            }
        }
        .searchable(text: $search, prompt: "Search research requirements")
        .navigationTitle("AI & Science Research")
    }
}
