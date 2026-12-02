package com.novapharm.intelligence.research

import org.junit.Assert.*
import org.junit.Test
import org.json.JSONObject
import java.io.File

class NovaResearchAnalyticsTest {
    private fun rows(o:JSONObject,key:String):List<JSONObject>{val a=o.getJSONArray(key);return (0 until a.length()).map{a.getJSONObject(it)}}
    @Test fun sharedFixtureAndDenial(){
        val file=generateSequence(File(System.getProperty("user.dir")).absoluteFile){it.parentFile}.map{File(it,"docs/intelligence/consulting-research-fixtures-v1.json")}.firstOrNull{it.isFile}?:error("Canonical fixture not found")
        val f=JSONObject(file.readText());assertTrue(f.getBoolean("synthetic"));assertFalse(f.getBoolean("productionAccepted"))
        val c=f.getJSONObject("batchCost");val ci=c.getJSONObject("input");val ce=c.getJSONObject("expected")
        val components=rows(ci,"components").map{NovaResearchAnalytics.CostLine(it.getString("id"),it.getString("currency"),it.getLong("amountMinor"))}
        val cost=NovaResearchAnalytics.batch(ci.getString("currency"),components,ci.getLong("acceptedUnits"))
        assertEquals(ce.getLong("totalMinor"),cost.totalMinor);assertEquals(ce.getLong("unitCostMinorRounded"),cost.unitCostMinorRounded)
        val s=f.getJSONObject("spend");val si=s.getJSONObject("input");val se=s.getJSONObject("expected")
        val lines=rows(si,"lines").map{NovaResearchAnalytics.SpendLine(it.getString("id"),it.getString("supplierId"),it.getString("categoryId"),it.getLong("amountMinor"),it.getString("currency"),it.getString("period"))}
        val spend=NovaResearchAnalytics.spend(si.getString("currency"),si.getString("period"),lines)
        assertEquals(se.getLong("totalMinor"),spend.totalMinor);assertEquals(se.getInt("supplierCount"),spend.supplierCount);assertEquals(se.getLong("topThreeShareBasisPoints"),spend.topThreeShareBasisPoints?:-1L)
        val b=f.getJSONObject("benchmark");val bi=b.getJSONObject("input");val be=b.getJSONObject("expected")
        val observations=rows(bi,"observations").map{NovaResearchAnalytics.Observation(it.getString("entityId"),it.getString("metricId"),it.getString("unit"),it.getString("period"),it.getString("cohortId"),it.getLong("value"))}
        fun benchmark(values:List<NovaResearchAnalytics.Observation>,unit:String=bi.getString("unit"))=NovaResearchAnalytics.benchmark(bi.getString("metricId"),unit,bi.getString("period"),bi.getString("cohortId"),values)
        val result=benchmark(observations);assertEquals(be.getDouble("median"),result.median?:Double.NaN,0.0);assertEquals(be.getInt("sampleSize"),result.sampleSize?:-1)
        assertNull(benchmark(observations.take(4)).median);assertNull(benchmark(observations.take(4)).sampleSize)
        assertThrows(IllegalArgumentException::class.java){NovaResearchAnalytics.batch("GBP",components,0)}
        assertThrows(IllegalArgumentException::class.java){NovaResearchAnalytics.spend(si.getString("currency"),si.getString("period"),lines+lines)}
        assertThrows(IllegalArgumentException::class.java){benchmark(observations,"incompatible")}
        assertFalse(NovaResearchAnalytics.productionAccepted);assertFalse(NovaResearchAnalytics.decisionAuthority)
    }
}
