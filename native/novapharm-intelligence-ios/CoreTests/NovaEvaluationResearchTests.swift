import Foundation
import Testing
@testable import NovaPharmNativeCore
struct NovaEvaluationResearchTests {
    @Test func syntheticFixture() throws {
        let url=URL(fileURLWithPath:#filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("App/NovaPandoraFixtures.json")
        let f=try JSONDecoder().decode(NovaEvaluationResearch.self,from:Data(contentsOf:url))
        let a=try f.score(f.nova.predictionsA); let b=try f.score(f.nova.predictionsB); let v=try f.value()
        #expect(a.accuracy == 0.5 && b.accuracy == 0.75)
        #expect(a.abstention == 0 && b.abstention == 1)
        #expect(a.citationPrecision == 2.0/3.0 && b.citationPrecision == 1)
        #expect(a.unsupported == 1.0/3.0 && b.unsupported == 0)
        #expect(v.total == 2_000_000 && v.reportedTarget == 1_500_000 && v.realised == 800_000 && v.reported == 2 && v.count == 3)
        #expect(v.attainment == 8.0/15.0)
        #expect(throws: NovaEvaluationResearch.Invalid.self){try f.score([])}
    }
}
