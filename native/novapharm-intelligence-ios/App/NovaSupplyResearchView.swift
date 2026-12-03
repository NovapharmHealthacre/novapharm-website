import Foundation
import SwiftUI

/// Offline synthetic calculations only; no customer inputs or operational data.
struct NovaSupplyResearchView: View {
    private struct Batch: Decodable { let currency: String; let components: [NovaResearchAnalytics.CostLine] }
    private struct Spend: Decodable { let currency: String; let period: String; let lines: [NovaResearchAnalytics.SpendLine] }
    private struct Benchmark: Decodable { let metricId: String; let unit: String; let period: String; let cohortId: String; let observations: [NovaResearchAnalytics.Observation] }
    private struct Example<T: Decodable>: Decodable { let input: T }
    private struct Fixtures: Decodable {
        let schemaVersion: Int; let synthetic: Bool; let productionAccepted: Bool
        let batchCost: Example<Batch>; let spend: Example<Spend>; let benchmark: Example<Benchmark>
    }
    @State private var units: Double = 10_000
    private let fixture: Fixtures? = {
        guard let url = Bundle.main.url(forResource: "SupplyResearchFixtures", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let f = try? JSONDecoder().decode(Fixtures.self, from: data),
              f.schemaVersion == 1, f.synthetic, !f.productionAccepted else { return nil }
        return f
    }()
    private func money(_ minor: Int64) -> String {
        (Double(minor) / 100).formatted(.currency(code: "GBP").locale(Locale(identifier: "en_GB")))
    }
    var body: some View {
        List {
            Section {
                Text("Synthetic research only. No real supplier, price or institution data. Operational Supply Intelligence remains gated.")
                    .foregroundStyle(.secondary).accessibilityIdentifier("novapharm.supply.synthetic-notice")
            }
            if let f = fixture, f.batchCost.input.currency == "GBP", f.spend.input.currency == "GBP",
               let cost = try? NovaResearchAnalytics.batch(currency: "GBP", components: f.batchCost.input.components, acceptedUnits: Int64(units)),
               let spend = try? NovaResearchAnalytics.spend(currency: "GBP", period: f.spend.input.period, lines: f.spend.input.lines),
               let bench = try? NovaResearchAnalytics.benchmark(metricId: f.benchmark.input.metricId, unit: f.benchmark.input.unit, period: f.benchmark.input.period, cohortId: f.benchmark.input.cohortId, observations: f.benchmark.input.observations) {
                Section("Batch cost") {
                    LabeledContent("Total batch cost", value: money(cost.totalMinor))
                    LabeledContent("Accepted units", value: Int(units).formatted())
                    Slider(value: $units, in: 5000...15000, step: 500) { Text("Illustrative accepted units") }
                        .accessibilityValue(Int(units).formatted()).accessibilityIdentifier("novapharm.supply.units")
                    LabeledContent("Cost per accepted unit", value: money(cost.unitCostMinorRounded))
                        .accessibilityIdentifier("novapharm.supply.unit-cost")
                }
                Section("Procurement spend") {
                    LabeledContent("Illustrative suppliers", value: spend.supplierCount.formatted())
                    LabeledContent("Top three share", value: spend.topThreeShareBasisPoints.map { (Double($0) / 10000).formatted(.percent.precision(.fractionLength(2))) } ?? "Not available")
                    ForEach(spend.categoryTotals.keys.sorted(), id: \.self) { key in
                        LabeledContent(key, value: money(spend.categoryTotals[key] ?? 0))
                    }
                }
                Section("Productivity benchmark") {
                    LabeledContent("Median accepted units/hour", value: bench.median.map { $0.formatted() } ?? "Suppressed")
                    LabeledContent("Comparable sites", value: bench.sampleSize.map { $0.formatted() } ?? "Suppressed")
                    Text("Small cohorts are suppressed. No individual ranking or recommendation.").foregroundStyle(.secondary)
                }
            } else {
                ContentUnavailableView("Research fixture unavailable", systemImage: "chart.bar", description: Text("No calculated values are available."))
            }
        }.navigationTitle("Supply research")
    }
}
