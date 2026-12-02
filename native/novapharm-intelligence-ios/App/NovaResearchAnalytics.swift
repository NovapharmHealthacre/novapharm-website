import Foundation

/// Offline research arithmetic; no admission, authorisation, persistence or network.
public enum NovaResearchAnalytics {
    public enum Invalid: Error { case input }
    public static let maximum: Int64 = 9_007_199_254_740_991
    public static let maximumBenchmark: Int64 = 4_503_599_627_370_495
    public static let productionAccepted = false
    public static let decisionAuthority = false
    public struct CostLine: Codable { public let id: String; public let currency: String; public let amountMinor: Int64 }
    public struct SpendLine: Codable { public let id: String; public let supplierId: String; public let categoryId: String; public let amountMinor: Int64; public let currency: String; public let period: String }
    public struct Observation: Codable { public let entityId: String; public let metricId: String; public let unit: String; public let period: String; public let cohortId: String; public let value: Int64 }
    public struct CostResult { public let totalMinor: Int64; public let unitCostMinorRounded: Int64 }
    public struct SpendResult { public let totalMinor: Int64; public let supplierCount: Int; public let topThreeShareBasisPoints: Int64?; public let supplierTotals: [String: Int64]; public let categoryTotals: [String: Int64] }
    public struct BenchmarkResult { public let median: Double?; public let sampleSize: Int? }
    private static func matches(_ s: String, _ pattern: String) -> Bool { s.range(of: pattern, options: .regularExpression) != nil }
    private static func id(_ s: String) -> Bool { matches(s, #"\A[A-Za-z0-9_-]{1,64}\z"#) }
    private static func currency(_ s: String) -> Bool { matches(s, #"\A[A-Z]{3}\z"#) }
    private static func period(_ s: String) -> Bool { matches(s, #"\A[0-9]{4}-(0[1-9]|1[0-2])\z"#) && !s.hasPrefix("0000") }
    private static func add(_ a: Int64, _ b: Int64) throws -> Int64 { guard b >= 0, b <= maximum, a >= 0, a <= maximum - b else { throw Invalid.input }; return a + b }
    public static func batch(currency code: String, components: [CostLine], acceptedUnits: Int64) throws -> CostResult {
        guard currency(code), (1...1000).contains(components.count), acceptedUnits > 0, acceptedUnits <= maximum else { throw Invalid.input }
        var seen = Set<String>(); var total: Int64 = 0
        for row in components { guard id(row.id), row.currency == code, seen.insert(row.id).inserted else { throw Invalid.input }; total = try add(total, row.amountMinor) }
        let rounded = total / acceptedUnits + (2 * (total % acceptedUnits) >= acceptedUnits ? 1 : 0)
        return CostResult(totalMinor: total, unitCostMinorRounded: rounded)
    }
    public static func spend(currency code: String, period month: String, lines: [SpendLine]) throws -> SpendResult {
        guard currency(code), period(month), (1...1000).contains(lines.count) else { throw Invalid.input }
        var seen = Set<String>(); var total: Int64 = 0; var suppliers = [String: Int64](); var categories = [String: Int64]()
        for row in lines {
            guard row.currency == code, row.period == month, id(row.id), id(row.supplierId), id(row.categoryId), seen.insert(row.id).inserted else { throw Invalid.input }
            total = try add(total, row.amountMinor)
            suppliers[row.supplierId] = try add(suppliers[row.supplierId, default: 0], row.amountMinor)
            categories[row.categoryId] = try add(categories[row.categoryId, default: 0], row.amountMinor)
        }
        let top = suppliers.values.sorted(by: >).prefix(3).reduce(Int64(0), +)
        var share: Int64? = nil
        if total > 0 {
            // Exact full-width integer division; avoid overflow at the JS safe-integer ceiling.
            let numerator = UInt64(top).multipliedFullWidth(by: 10_000)
            let qr = UInt64(total).dividingFullWidth(numerator)
            share = Int64(qr.quotient + (2 * qr.remainder >= UInt64(total) ? 1 : 0))
        }
        return SpendResult(totalMinor: total, supplierCount: suppliers.count, topThreeShareBasisPoints: share, supplierTotals: suppliers, categoryTotals: categories)
    }
    public static func benchmark(metricId: String, unit: String, period month: String, cohortId: String, observations: [Observation]) throws -> BenchmarkResult {
        guard [metricId,unit,cohortId].allSatisfy(id), period(month), observations.count <= 1000 else { throw Invalid.input }
        var seen = Set<String>(); var values = [Int64]()
        for row in observations {
            guard id(row.entityId), seen.insert(row.entityId).inserted, row.metricId == metricId, row.unit == unit, row.period == month, row.cohortId == cohortId, (0...maximumBenchmark).contains(row.value) else { throw Invalid.input }
            values.append(row.value)
        }
        guard values.count >= 5 else { return BenchmarkResult(median: nil, sampleSize: nil) }
        values.sort(); let mid = values.count / 2; let low = values[values.count % 2 == 0 ? mid - 1 : mid]
        return BenchmarkResult(median: Double(low) + Double(values[mid] - low) / 2, sampleSize: values.count)
    }
}
