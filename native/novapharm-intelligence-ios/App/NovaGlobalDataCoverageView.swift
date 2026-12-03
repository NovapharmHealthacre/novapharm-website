import Foundation
import SwiftUI

/// Bundled candidate metadata only; no source calls, licences or live observations.
struct NovaGlobalDataCoverageView: View {
    private struct Market: Decodable { let iso2: String; let name: String; let nationalSourceIds: [String]; let discovery: String }
    private struct Domain: Decodable, Identifiable { let id: String; let name: String; let requiredFields: String; let globalSourceIds: [String]; let assessNational: Bool }
    private struct Source: Decodable, Identifiable { let id: String; let scope: String; let publisher: String; let mode: String; let admission: String }
    private struct Register: Decodable { let schema: String; let productionAccepted: Bool; let markets: [Market]; let domains: [Domain]; let sources: [Source] }
    let iso2: String
    @State private var domainID = "D01"
    private let register: Register? = {
        guard let url = Bundle.main.url(forResource: "GlobalDataMasterplan", withExtension: "json"),
              let data = try? Data(contentsOf: url), data.count <= 1_000_000,
              let value = try? JSONDecoder().decode(Register.self, from: data),
              value.schema == "novapharm.intelligence.global-data-masterplan.v1", !value.productionAccepted,
              value.markets.count == 250, value.domains.count == 30, value.sources.count == 160,
              value.sources.allSatisfy({ $0.admission == "not-admitted" }) else { return nil }
        return value
    }()
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Global data register").font(.headline)
            if let register, let market = register.markets.first(where: { $0.iso2 == iso2 }),
               let domain = register.domains.first(where: { $0.id == domainID }) {
                Text("250 markets · 160 sources · 30 domains · 7,500 research requirements").font(.caption)
                Text(market.name + " · " + String(market.nationalSourceIds.count) + " national publisher candidates")
                Picker("Data domain", selection: $domainID) {
                    ForEach(register.domains) { d in Text(d.name).tag(d.id) }
                }.pickerStyle(.menu)
                Text(domain.requiredFields)
                Text("Rights not reviewed · Ingestion not tested · No live coverage").foregroundStyle(.secondary)
                let ids = Set(domain.globalSourceIds + (domain.assessNational ? market.nationalSourceIds : []))
                ForEach(register.sources.filter { ids.contains($0.id) }) { source in
                    Text(source.publisher + " · " + source.scope + " · " + source.mode + " · not admitted").font(.caption)
                }
                Text("Jurisdiction discovery: " + market.discovery + ". No inherited approvals.").font(.caption)
            } else { Text("Research register unavailable. No data admitted.") }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
