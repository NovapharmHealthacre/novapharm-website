import Foundation

/// Bundled invented cases only; no network, model, customer or decision authority.
struct NovaEvaluationResearch: Decodable {
    struct Case: Decodable { let caseId: String; let expectedLabel: String; let referenceSourceIds: [String] }
    struct Prediction: Decodable { let caseId: String; let outputLabel: String; let citedSourceIds: [String]; let confidence: Double }
    struct Nova: Decodable { let cases: [Case]; let predictionsA: [Prediction]; let predictionsB: [Prediction] }
    struct Initiative: Decodable { let id: String; let targetMinor: Int64; let illustrativeRealisedMinor: Int64? }
    struct Pandora: Decodable { let currency: String; let period: String; let initiatives: [Initiative] }
    struct Score { let accuracy: Double; let abstention: Double?; let citationPrecision: Double?; let unsupported: Double? }
    struct Value { let total: Int64; let reportedTarget: Int64; let realised: Int64?; let count: Int; let reported: Int
        var attainment: Double? { guard reportedTarget > 0, let realised else { return nil }; return Double(realised) / Double(reportedTarget) }
    }
    let schemaVersion: Int; let synthetic: Bool; let productionAccepted: Bool; let nova: Nova; let pandora: Pandora
    enum Invalid: Error { case fixture }
    static func ratio(_ n: Int, _ d: Int) -> Double? { d == 0 ? nil : Double(n) / Double(d) }
    func score(_ predictions: [Prediction]) throws -> Score {
        guard schemaVersion == 1, synthetic, !productionAccepted, !nova.cases.isEmpty, nova.cases.count <= 10000, predictions.count == nova.cases.count else { throw Invalid.fixture }
        var refs: [String: Case] = [:]
        for c in nova.cases {
            guard refs[c.caseId] == nil, !c.caseId.isEmpty, ["supported","contradicted","insufficient"].contains(c.expectedLabel),
                  Set(c.referenceSourceIds).count == c.referenceSourceIds.count, c.referenceSourceIds.count <= 20,
                  c.referenceSourceIds.allSatisfy({ !$0.isEmpty }), c.expectedLabel == "insufficient" || !c.referenceSourceIds.isEmpty else { throw Invalid.fixture }
            refs[c.caseId] = c
        }
        var seen = Set<String>(); var correct = 0; var insufficient = 0; var abstained = 0; var assertions = 0; var unsupported = 0; var cited = 0; var matched = 0
        for p in predictions {
            guard let c = refs[p.caseId], seen.insert(p.caseId).inserted, ["supported","contradicted","abstain"].contains(p.outputLabel),
                  p.confidence.isFinite, (0...1).contains(p.confidence), p.citedSourceIds.count <= 20, Set(p.citedSourceIds).count == p.citedSourceIds.count,
                  p.citedSourceIds.allSatisfy({ !$0.isEmpty }), p.outputLabel != "abstain" || p.citedSourceIds.isEmpty else { throw Invalid.fixture }
            let hits = p.citedSourceIds.filter { c.referenceSourceIds.contains($0) }.count
            let labelCorrect = c.expectedLabel == "insufficient" ? p.outputLabel == "abstain" : p.outputLabel == c.expectedLabel
            let grounded = p.outputLabel == "abstain" || (!p.citedSourceIds.isEmpty && hits == p.citedSourceIds.count)
            if labelCorrect && grounded { correct += 1 }
            if c.expectedLabel == "insufficient" { insufficient += 1; if p.outputLabel == "abstain" { abstained += 1 } }
            if p.outputLabel != "abstain" { assertions += 1; if !labelCorrect || !grounded { unsupported += 1 } }
            cited += p.citedSourceIds.count; matched += hits
        }
        return Score(accuracy: Double(correct)/Double(nova.cases.count), abstention: Self.ratio(abstained,insufficient), citationPrecision: Self.ratio(matched,cited), unsupported: Self.ratio(unsupported,assertions))
    }
    func value() throws -> Value {
        guard schemaVersion == 1, synthetic, !productionAccepted, pandora.currency == "GBP", !pandora.initiatives.isEmpty, pandora.initiatives.count <= 1000 else { throw Invalid.fixture }
        var ids = Set<String>(); var total: Int64 = 0; var target: Int64 = 0; var actual: Int64 = 0; var reported = 0
        func add(_ a: Int64, _ b: Int64) throws -> Int64 { guard b >= 0, b <= 9_007_199_254_740_991 - a else { throw Invalid.fixture }; return a+b }
        for row in pandora.initiatives {
            guard row.id.hasPrefix("demo-"), ids.insert(row.id).inserted else { throw Invalid.fixture }
            total = try add(total,row.targetMinor)
            if let v = row.illustrativeRealisedMinor { target = try add(target,row.targetMinor); actual = try add(actual,v); reported += 1 }
        }
        return Value(total:total,reportedTarget:target,realised:reported == 0 ? nil : actual,count:ids.count,reported:reported)
    }
}
