package com.novapharm.intelligence.research
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File
class NovaEvaluationResearchTest {
    @Test fun fixtureParity(){
        val file=generateSequence(File(System.getProperty("user.dir")).absoluteFile){it.parentFile}.map{File(it,"native/novapharm-intelligence-android/app/src/main/assets/nova-pandora-fixtures.json")}.firstOrNull{it.isFile}?:error("Fixture unavailable")
        val f=JSONObject(file.readText());val a=NovaEvaluationResearch.score(f,false);val b=NovaEvaluationResearch.score(f,true);val v=NovaEvaluationResearch.value(f)
        assertEquals(0.5,a.accuracy,0.0);assertEquals(0.75,b.accuracy,0.0)
        assertEquals(0.0,a.abstention!!,0.0);assertEquals(1.0,b.abstention!!,0.0)
        assertEquals(2.0/3.0,a.citationPrecision!!,0.0);assertEquals(1.0,b.citationPrecision!!,0.0)
        assertEquals(1.0/3.0,a.unsupported!!,0.0);assertEquals(0.0,b.unsupported!!,0.0)
        assertEquals(2000000L,v.total);assertEquals(1500000L,v.reportedTarget);assertEquals(800000L,v.realised!!);assertEquals(2,v.reported);assertEquals(3,v.count);assertEquals(8.0/15.0,v.attainment!!,0.0)
        f.put("productionAccepted",true);assertThrows(IllegalArgumentException::class.java){NovaEvaluationResearch.value(f)}
    }
}
