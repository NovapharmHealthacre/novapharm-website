import SwiftUI
private struct WorkspaceExample {
 let fields:[String]
 let values:[Int64]
}
struct WorkspaceFunctionalReferenceView: View {
 let slug:String
 @State private var output:String = "No calculation run"
 @State private var batch: WorkspaceFunctionalReference.BatchResult?
 private static let examples:[String:WorkspaceExample] = [
  "medicine-search": .init(fields:["queryCode","candidateCode1","candidateCode2"],values:[42,42,43]),
  "medicine-overview": .init(fields:["identityRecords","marketRecords","evidenceRecords"],values:[1,0,3]),
  "identity": .init(fields:["canonicalCode","aliasTargetCode","conflictingMappings"],values:[7,7,0]),
  "evidence": .init(fields:["candidateCount","excludedCount","duplicateCount"],values:[12,3,2]),
  "observed-market": .init(fields:["periodUnits1","periodUnits2","periodUnits3"],values:[10,20,30]),
  "geography": .init(fields:["regionCode","recordRegion1","recordRegion2"],values:[2,2,2]),
  "market-structure": .init(fields:["segmentUnits","totalUnits","comparableUniverseFlag"],values:[25,100,1]),
  "forecasts": .init(fields:["previousUnits","latestUnits","syntheticSeasonalUnits"],values:[4,7,3]),
  "signals": .init(fields:["observedUnits","baselineUnits","deviationThreshold"],values:[20,10,10]),
  "medicine-tape": .init(fields:["eventTime1","eventTime2","eventTime3"],values:[10,20,30]),
  "supply-intelligence": .init(fields:["onHand","quarantined","expiredDisjoint"],values:[100,20,10]),
  "regulatory-intelligence": .init(fields:["effectiveDay","expiryDayExclusive","asOfDay"],values:[10,20,10]),
  "pricing-reimbursement": .init(fields:["packMinorUnits","packQuantity","comparableCurrencyFlag"],values:[999,30,1]),
  "tender-intelligence": .init(fields:["requiredUnits","availableUnits","syntheticEligibilityFlag"],values:[50,60,1]),
  "portfolio": .init(fields:["totalProducts","inactiveProducts","unresolvedDisjoint"],values:[20,3,2]),
  "biotech-intelligence": .init(fields:["preclinicalCandidates","clinicalCandidates","otherCandidates"],values:[3,4,2]),
  "capital-intelligence": .init(fields:["grossProceedsMinor","feesMinor","otherCostsMinor"],values:[1000,100,50]),
  "decision-workspace": .init(fields:["scenarioScoreA","scenarioScoreB","reviewRequiredFlag"],values:[8,5,1]),
  "watchlists": .init(fields:["selectedCode","savedCode1","savedCode2"],values:[4,2,4]),
  "alerts": .init(fields:["syntheticObserved","threshold","previewConsentFlag"],values:[10,10,1]),
  "reports": .init(fields:["requiredSections","completedSections","manifestPresentFlag"],values:[5,5,1]),
  "private-commercial": .init(fields:["syntheticTenant","recordTenant","previewRoleFlag"],values:[1,1,1])
 ]
 var body: some View {
  if let sample=Self.examples[slug] {
   Section("Synthetic functional reference") {
    Text("Offline illustration only. No accepted facts or decision authority.").font(.footnote)
    ForEach(sample.fields.indices,id:\.self) { index in
     LabeledContent(sample.fields[index],value:String(sample.values[index]))
    }
    Button("Run synthetic example") {
     let result=WorkspaceFunctionalReference.evaluate(slug,sample.values,mode:"synthetic-offline")
     output=result.map { "Synthetic result: \($0)" } ?? "Reference rejected"
    }.frame(minHeight:44).accessibilityIdentifier("novapharm.reference.run")
    Text(output).accessibilityIdentifier("novapharm.reference.result")
    Button("Run all 22 synthetic module references") {
     batch = WorkspaceFunctionalReference.evaluateBatch(Self.examples.map { ($0.key,$0.value.values) },mode:"synthetic-offline")
    }.frame(minHeight:44).accessibilityIdentifier("novapharm.reference.batch.run")
    if let batch {
     Text("\(batch.evaluated) evaluated / \(batch.rejected) rejected. No production acceptance.")
      .accessibilityIdentifier("novapharm.reference.batch.status")
     ForEach(batch.modules,id:\.slug) { row in
      LabeledContent(row.slug,value:row.value.map { String($0) } ?? "Unavailable")
     }
    }
   }.onChange(of: slug) { _, _ in output = "No calculation run"; batch = nil }
  }
 }
}
