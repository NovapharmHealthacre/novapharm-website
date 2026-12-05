import XCTest
@testable import NovaPharmNativeCore
final class WorkspaceFunctionalReferenceTests: XCTestCase {
 func testSharedGoldenCases() {
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("medicine-search",[42,42,43],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("medicine-search",[9,1,2],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("medicine-overview",[1,0,3],mode:"synthetic-offline"),2)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("medicine-overview",[0,0,0],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("identity",[7,7,0],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("identity",[7,7,1],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("evidence",[12,3,2],mode:"synthetic-offline"),7)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("evidence",[2,2,0],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("evidence",[1,1,1],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("observed-market",[10,20,30],mode:"synthetic-offline"),60)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("observed-market",[0,1,0],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("geography",[2,2,2],mode:"synthetic-offline"),2)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("geography",[1,2,3],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("market-structure",[25,100,1],mode:"synthetic-offline"),2500)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("market-structure",[1,3,1],mode:"synthetic-offline"),3333)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("market-structure",[2,1,1],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("market-structure",[1,2,0],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("forecasts",[4,7,3],mode:"synthetic-offline"),7)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("forecasts",[8,0,9],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("signals",[20,10,10],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("signals",[12,10,3],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("signals",[1,1,0],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("medicine-tape",[10,20,30],mode:"synthetic-offline"),20)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("medicine-tape",[10,10,20],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("medicine-tape",[30,20,10],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("supply-intelligence",[100,20,10],mode:"synthetic-offline"),70)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("supply-intelligence",[0,0,0],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("supply-intelligence",[10,8,5],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("regulatory-intelligence",[10,20,10],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("regulatory-intelligence",[10,20,20],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("regulatory-intelligence",[20,10,15],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("pricing-reimbursement",[999,30,1],mode:"synthetic-offline"),33)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("pricing-reimbursement",[100,4,1],mode:"synthetic-offline"),25)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("pricing-reimbursement",[100,0,1],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("pricing-reimbursement",[100,4,0],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("tender-intelligence",[50,60,1],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("tender-intelligence",[50,60,0],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("tender-intelligence",[50,49,1],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("portfolio",[20,3,2],mode:"synthetic-offline"),15)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("portfolio",[2,2,1],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("biotech-intelligence",[3,4,2],mode:"synthetic-offline"),9)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("biotech-intelligence",[0,0,1],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("capital-intelligence",[1000,100,50],mode:"synthetic-offline"),850)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("capital-intelligence",[1,2,0],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("decision-workspace",[8,5,1],mode:"synthetic-offline"),3)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("decision-workspace",[2,5,1],mode:"synthetic-offline"),-3)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("decision-workspace",[8,5,0],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("watchlists",[4,2,4],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("watchlists",[9,2,4],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("alerts",[10,10,1],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("alerts",[12,10,0],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("alerts",[1,10,1],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("reports",[5,5,1],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("reports",[5,4,1],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("reports",[5,5,0],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("reports",[5,6,1],mode:"synthetic-offline"),nil)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("private-commercial",[1,1,1],mode:"synthetic-offline"),1)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("private-commercial",[1,2,1],mode:"synthetic-offline"),0)
  XCTAssertEqual(WorkspaceFunctionalReference.evaluate("private-commercial",[1,1,0],mode:"synthetic-offline"),0)
 }
 func testDenyLiveAndInvalid() {
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("medicine-search",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("medicine-search",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("medicine-overview",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("medicine-overview",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("identity",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("identity",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("evidence",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("evidence",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("observed-market",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("observed-market",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("geography",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("geography",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("market-structure",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("market-structure",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("forecasts",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("forecasts",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("signals",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("signals",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("medicine-tape",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("medicine-tape",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("supply-intelligence",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("supply-intelligence",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("regulatory-intelligence",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("regulatory-intelligence",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("pricing-reimbursement",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("pricing-reimbursement",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("tender-intelligence",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("tender-intelligence",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("portfolio",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("portfolio",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("biotech-intelligence",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("biotech-intelligence",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("capital-intelligence",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("capital-intelligence",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("decision-workspace",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("decision-workspace",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("watchlists",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("watchlists",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("alerts",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("alerts",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("reports",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("reports",[-1,2,3],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("private-commercial",[1,2,3],mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluate("private-commercial",[-1,2,3],mode:"synthetic-offline"))
 }
 func testCompleteBatchGoldenParityAndDenials() throws {
  var entries: [(String,[Int64])] = [
   ("medicine-search",[42,42,43]),
   ("medicine-overview",[1,0,3]),
   ("identity",[7,7,0]),
   ("evidence",[12,3,2]),
   ("observed-market",[10,20,30]),
   ("geography",[2,2,2]),
   ("market-structure",[25,100,1]),
   ("forecasts",[4,7,3]),
   ("signals",[20,10,10]),
   ("medicine-tape",[10,20,30]),
   ("supply-intelligence",[100,20,10]),
   ("regulatory-intelligence",[10,20,10]),
   ("pricing-reimbursement",[999,30,1]),
   ("tender-intelligence",[50,60,1]),
   ("portfolio",[20,3,2]),
   ("biotech-intelligence",[3,4,2]),
   ("capital-intelligence",[1000,100,50]),
   ("decision-workspace",[8,5,1]),
   ("watchlists",[4,2,4]),
   ("alerts",[10,10,1]),
   ("reports",[5,5,1]),
   ("private-commercial",[1,1,1])
  ]
  let expected: [Int64?] = [1,2,1,7,60,2,2500,7,1,20,70,1,33,1,15,9,850,3,1,1,1,1]
  let result = try XCTUnwrap(WorkspaceFunctionalReference.evaluateBatch(Array(entries.reversed()),mode:"synthetic-offline"))
  XCTAssertEqual(result.modules.map(\.slug), entries.map { $0.0 })
  XCTAssertEqual(result.modules.map(\.value), expected)
  XCTAssertEqual(result.evaluated,22)
  XCTAssertEqual(result.rejected,0)
  XCTAssertFalse(result.productionAccepted)
  XCTAssertFalse(result.decisionAuthority)
  XCTAssertNil(WorkspaceFunctionalReference.evaluateBatch(entries,mode:"live"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluateBatch(Array(entries.dropFirst()),mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluateBatch(Array(entries.dropFirst()) + [entries[1]],mode:"synthetic-offline"))
  XCTAssertNil(WorkspaceFunctionalReference.evaluateBatch([("unknown",[1,2,3])] + Array(entries.dropFirst()),mode:"synthetic-offline"))
  entries[0].1[0] = -1
  let partial = try XCTUnwrap(WorkspaceFunctionalReference.evaluateBatch(entries,mode:"synthetic-offline"))
  XCTAssertEqual(partial.evaluated,21)
  XCTAssertEqual(partial.rejected,1)
  XCTAssertNil(partial.modules[0].value)
  XCTAssertEqual(result.modules.map(\.value),expected)
 }
}
