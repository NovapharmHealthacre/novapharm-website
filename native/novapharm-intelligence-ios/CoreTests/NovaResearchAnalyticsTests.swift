import Foundation
import Testing
@testable import NovaPharmNativeCore

struct NovaResearchAnalyticsTests {
    private struct BatchInput: Decodable { let currency: String; let components: [NovaResearchAnalytics.CostLine]; let acceptedUnits: Int64 }
    private struct SpendInput: Decodable { let currency: String; let period: String; let lines: [NovaResearchAnalytics.SpendLine] }
    private struct BenchmarkInput: Decodable { let metricId: String; let unit: String; let period: String; let cohortId: String; let observations: [NovaResearchAnalytics.Observation] }
    private struct Expected: Decodable { let totalMinor: Int64?; let unitCostMinorRounded: Int64?; let topThreeShareBasisPoints: Int64?; let supplierCount: Int?; let median: Double?; let sampleSize: Int? }
    private struct Case<T: Decodable>: Decodable { let input: T; let expected: Expected }
    private struct Fixtures: Decodable { let synthetic: Bool; let productionAccepted: Bool; let batchCost: Case<BatchInput>; let spend: Case<SpendInput>; let benchmark: Case<BenchmarkInput> }
    @Test func sharedFixtureAndDenial() throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let f = try JSONDecoder().decode(Fixtures.self, from: Data(contentsOf: root.appendingPathComponent("docs/intelligence/consulting-research-fixtures-v1.json")))
        #expect(f.synthetic && !f.productionAccepted)
        let c = f.batchCost.input; let cost = try NovaResearchAnalytics.batch(currency: c.currency, components: c.components, acceptedUnits: c.acceptedUnits)
        #expect(cost.totalMinor == f.batchCost.expected.totalMinor); #expect(cost.unitCostMinorRounded == f.batchCost.expected.unitCostMinorRounded)
        let s = f.spend.input; let spend = try NovaResearchAnalytics.spend(currency: s.currency, period: s.period, lines: s.lines)
        #expect(spend.totalMinor == f.spend.expected.totalMinor); #expect(spend.supplierCount == f.spend.expected.supplierCount); #expect(spend.topThreeShareBasisPoints == f.spend.expected.topThreeShareBasisPoints)
        let b = f.benchmark.input; let bench = try NovaResearchAnalytics.benchmark(metricId: b.metricId, unit: b.unit, period: b.period, cohortId: b.cohortId, observations: b.observations)
        #expect(bench.median == f.benchmark.expected.median); #expect(bench.sampleSize == f.benchmark.expected.sampleSize)
        let small = try NovaResearchAnalytics.benchmark(metricId: b.metricId, unit: b.unit, period: b.period, cohortId: b.cohortId, observations: Array(b.observations.prefix(4)))
        #expect(small.median == nil && small.sampleSize == nil)
        #expect(throws: NovaResearchAnalytics.Invalid.self) { try NovaResearchAnalytics.batch(currency: c.currency, components: c.components, acceptedUnits: 0) }
        #expect(throws: NovaResearchAnalytics.Invalid.self) { try NovaResearchAnalytics.spend(currency: s.currency, period: s.period, lines: s.lines + s.lines) }
        #expect(throws: NovaResearchAnalytics.Invalid.self) { try NovaResearchAnalytics.benchmark(metricId: b.metricId, unit: "incompatible", period: b.period, cohortId: b.cohortId, observations: b.observations) }
        #expect(!NovaResearchAnalytics.productionAccepted && !NovaResearchAnalytics.decisionAuthority)
    }
}
