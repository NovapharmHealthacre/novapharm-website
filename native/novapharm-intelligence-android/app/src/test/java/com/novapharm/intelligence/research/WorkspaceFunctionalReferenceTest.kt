package com.novapharm.intelligence.research
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
class WorkspaceFunctionalReferenceTest {
 @Test fun sharedGoldenCases() {
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("medicine-search",listOf(42L,42L,43L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("medicine-search",listOf(9L,1L,2L),"synthetic-offline"))
  assertEquals(2L,WorkspaceFunctionalReference.evaluate("medicine-overview",listOf(1L,0L,3L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("medicine-overview",listOf(0L,0L,0L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("identity",listOf(7L,7L,0L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("identity",listOf(7L,7L,1L),"synthetic-offline"))
  assertEquals(7L,WorkspaceFunctionalReference.evaluate("evidence",listOf(12L,3L,2L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("evidence",listOf(2L,2L,0L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("evidence",listOf(1L,1L,1L),"synthetic-offline"))
  assertEquals(60L,WorkspaceFunctionalReference.evaluate("observed-market",listOf(10L,20L,30L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("observed-market",listOf(0L,1L,0L),"synthetic-offline"))
  assertEquals(2L,WorkspaceFunctionalReference.evaluate("geography",listOf(2L,2L,2L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("geography",listOf(1L,2L,3L),"synthetic-offline"))
  assertEquals(2500L,WorkspaceFunctionalReference.evaluate("market-structure",listOf(25L,100L,1L),"synthetic-offline"))
  assertEquals(3333L,WorkspaceFunctionalReference.evaluate("market-structure",listOf(1L,3L,1L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("market-structure",listOf(2L,1L,1L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("market-structure",listOf(1L,2L,0L),"synthetic-offline"))
  assertEquals(7L,WorkspaceFunctionalReference.evaluate("forecasts",listOf(4L,7L,3L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("forecasts",listOf(8L,0L,9L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("signals",listOf(20L,10L,10L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("signals",listOf(12L,10L,3L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("signals",listOf(1L,1L,0L),"synthetic-offline"))
  assertEquals(20L,WorkspaceFunctionalReference.evaluate("medicine-tape",listOf(10L,20L,30L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("medicine-tape",listOf(10L,10L,20L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("medicine-tape",listOf(30L,20L,10L),"synthetic-offline"))
  assertEquals(70L,WorkspaceFunctionalReference.evaluate("supply-intelligence",listOf(100L,20L,10L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("supply-intelligence",listOf(0L,0L,0L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("supply-intelligence",listOf(10L,8L,5L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("regulatory-intelligence",listOf(10L,20L,10L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("regulatory-intelligence",listOf(10L,20L,20L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("regulatory-intelligence",listOf(20L,10L,15L),"synthetic-offline"))
  assertEquals(33L,WorkspaceFunctionalReference.evaluate("pricing-reimbursement",listOf(999L,30L,1L),"synthetic-offline"))
  assertEquals(25L,WorkspaceFunctionalReference.evaluate("pricing-reimbursement",listOf(100L,4L,1L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("pricing-reimbursement",listOf(100L,0L,1L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("pricing-reimbursement",listOf(100L,4L,0L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("tender-intelligence",listOf(50L,60L,1L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("tender-intelligence",listOf(50L,60L,0L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("tender-intelligence",listOf(50L,49L,1L),"synthetic-offline"))
  assertEquals(15L,WorkspaceFunctionalReference.evaluate("portfolio",listOf(20L,3L,2L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("portfolio",listOf(2L,2L,1L),"synthetic-offline"))
  assertEquals(9L,WorkspaceFunctionalReference.evaluate("biotech-intelligence",listOf(3L,4L,2L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("biotech-intelligence",listOf(0L,0L,1L),"synthetic-offline"))
  assertEquals(850L,WorkspaceFunctionalReference.evaluate("capital-intelligence",listOf(1000L,100L,50L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("capital-intelligence",listOf(1L,2L,0L),"synthetic-offline"))
  assertEquals(3L,WorkspaceFunctionalReference.evaluate("decision-workspace",listOf(8L,5L,1L),"synthetic-offline"))
  assertEquals(-3L,WorkspaceFunctionalReference.evaluate("decision-workspace",listOf(2L,5L,1L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("decision-workspace",listOf(8L,5L,0L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("watchlists",listOf(4L,2L,4L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("watchlists",listOf(9L,2L,4L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("alerts",listOf(10L,10L,1L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("alerts",listOf(12L,10L,0L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("alerts",listOf(1L,10L,1L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("reports",listOf(5L,5L,1L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("reports",listOf(5L,4L,1L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("reports",listOf(5L,5L,0L),"synthetic-offline"))
  assertEquals(null,WorkspaceFunctionalReference.evaluate("reports",listOf(5L,6L,1L),"synthetic-offline"))
  assertEquals(1L,WorkspaceFunctionalReference.evaluate("private-commercial",listOf(1L,1L,1L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("private-commercial",listOf(1L,2L,1L),"synthetic-offline"))
  assertEquals(0L,WorkspaceFunctionalReference.evaluate("private-commercial",listOf(1L,1L,0L),"synthetic-offline"))
 }
 @Test fun denyLiveAndInvalid() {
  assertNull(WorkspaceFunctionalReference.evaluate("medicine-search",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("medicine-search",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("medicine-overview",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("medicine-overview",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("identity",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("identity",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("evidence",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("evidence",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("observed-market",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("observed-market",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("geography",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("geography",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("market-structure",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("market-structure",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("forecasts",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("forecasts",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("signals",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("signals",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("medicine-tape",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("medicine-tape",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("supply-intelligence",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("supply-intelligence",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("regulatory-intelligence",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("regulatory-intelligence",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("pricing-reimbursement",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("pricing-reimbursement",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("tender-intelligence",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("tender-intelligence",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("portfolio",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("portfolio",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("biotech-intelligence",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("biotech-intelligence",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("capital-intelligence",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("capital-intelligence",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("decision-workspace",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("decision-workspace",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("watchlists",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("watchlists",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("alerts",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("alerts",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("reports",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("reports",listOf(-1L,2L,3L),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluate("private-commercial",listOf(1L,2L,3L),"live"))
  assertNull(WorkspaceFunctionalReference.evaluate("private-commercial",listOf(-1L,2L,3L),"synthetic-offline"))
 }
 @Test fun completeBatchGoldenParityAndDenials() {
  val entries = mutableListOf(
   "medicine-search" to listOf(42L,42L,43L),
   "medicine-overview" to listOf(1L,0L,3L),
   "identity" to listOf(7L,7L,0L),
   "evidence" to listOf(12L,3L,2L),
   "observed-market" to listOf(10L,20L,30L),
   "geography" to listOf(2L,2L,2L),
   "market-structure" to listOf(25L,100L,1L),
   "forecasts" to listOf(4L,7L,3L),
   "signals" to listOf(20L,10L,10L),
   "medicine-tape" to listOf(10L,20L,30L),
   "supply-intelligence" to listOf(100L,20L,10L),
   "regulatory-intelligence" to listOf(10L,20L,10L),
   "pricing-reimbursement" to listOf(999L,30L,1L),
   "tender-intelligence" to listOf(50L,60L,1L),
   "portfolio" to listOf(20L,3L,2L),
   "biotech-intelligence" to listOf(3L,4L,2L),
   "capital-intelligence" to listOf(1000L,100L,50L),
   "decision-workspace" to listOf(8L,5L,1L),
   "watchlists" to listOf(4L,2L,4L),
   "alerts" to listOf(10L,10L,1L),
   "reports" to listOf(5L,5L,1L),
   "private-commercial" to listOf(1L,1L,1L)
  )
  val expected = listOf(1L,2L,1L,7L,60L,2L,2500L,7L,1L,20L,70L,1L,33L,1L,15L,9L,850L,3L,1L,1L,1L,1L)
  val result = requireNotNull(WorkspaceFunctionalReference.evaluateBatch(entries.reversed(),"synthetic-offline"))
  assertEquals(entries.map { it.first },result.modules.map { it.slug })
  assertEquals(expected,result.modules.map { it.value })
  assertEquals(22,result.evaluated)
  assertEquals(0,result.rejected)
  assertEquals(false,result.productionAccepted)
  assertEquals(false,result.decisionAuthority)
  assertNull(WorkspaceFunctionalReference.evaluateBatch(entries,"live"))
  assertNull(WorkspaceFunctionalReference.evaluateBatch(entries.drop(1),"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluateBatch(entries.drop(1)+entries[1],"synthetic-offline"))
  assertNull(WorkspaceFunctionalReference.evaluateBatch(listOf("unknown" to listOf(1L,2L,3L))+entries.drop(1),"synthetic-offline"))
  entries[0] = entries[0].first to listOf(-1L,2L,3L)
  val partial = requireNotNull(WorkspaceFunctionalReference.evaluateBatch(entries,"synthetic-offline"))
  assertEquals(21,partial.evaluated)
  assertEquals(1,partial.rejected)
  assertNull(partial.modules[0].value)
  assertEquals(expected,result.modules.map { it.value })
 }
}
