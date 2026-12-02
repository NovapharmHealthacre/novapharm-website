import Foundation
import SwiftUI

struct NovaEvaluationView: View {
    @State private var exampleB = false
    private let fixture: NovaEvaluationResearch? = {
        guard let url = Bundle.main.url(forResource:"NovaPandoraFixtures",withExtension:"json"), let data = try? Data(contentsOf:url) else { return nil }
        return try? JSONDecoder().decode(NovaEvaluationResearch.self,from:data)
    }()
    private func percent(_ value: Double?) -> String { value.map { $0.formatted(.percent.precision(.fractionLength(1))) } ?? "Not available" }
    private func money(_ value: Int64?) -> String { value.map { (Double($0)/100).formatted(.currency(code:"GBP").locale(Locale(identifier:"en_GB"))) } ?? "Not available" }
    var body: some View {
        List {
            Section { Text("Synthetic examples only. No connected model, measured model performance, actual financial benefit or decision authority.").foregroundStyle(.secondary) }
            if let f = fixture, let score = try? f.score(exampleB ? f.nova.predictionsB : f.nova.predictionsA), let value = try? f.value() {
                Section("NOVA / Nova ML evaluation laboratory") {
                    Picker("Predefined answer set",selection:$exampleB) { Text("Example A").tag(false); Text("Example B").tag(true) }.pickerStyle(.segmented)
                    LabeledContent("Grounded accuracy",value:percent(score.accuracy))
                    LabeledContent("Correct abstention",value:percent(score.abstention))
                    LabeledContent("Citation precision",value:percent(score.citationPrecision))
                    LabeledContent("Unsupported assertions",value:percent(score.unsupported))
                }
                Section("PANDORA / Value realisation research") {
                    LabeledContent("Illustrative target",value:money(value.total))
                    LabeledContent("Reported target",value:money(value.reportedTarget))
                    LabeledContent("Illustrative realised",value:money(value.realised))
                    LabeledContent("Reported-cohort attainment",value:percent(value.attainment))
                    LabeledContent("Reporting coverage",value:"\(value.reported)/\(value.count)")
                    Text("Missing observations are not zero.").foregroundStyle(.secondary)
                }
            } else { Text("Research fixture unavailable.") }
        }.navigationTitle("Evaluation research")
    }
}
