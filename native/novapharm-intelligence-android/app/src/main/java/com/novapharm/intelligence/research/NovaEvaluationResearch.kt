package com.novapharm.intelligence.research

import org.json.JSONObject

/** Read-only synthetic fixture calculator, not model execution or decision authority. */
object NovaEvaluationResearch {
    data class Score(val accuracy:Double,val abstention:Double?,val citationPrecision:Double?,val unsupported:Double?)
    data class Value(val total:Long,val reportedTarget:Long,val realised:Long?,val count:Int,val reported:Int) {
        val attainment:Double? get()=if(reportedTarget==0L||realised==null)null else realised.toDouble()/reportedTarget
    }
    private fun rows(o:JSONObject,key:String):List<JSONObject> { val a=o.getJSONArray(key); return (0 until a.length()).map{a.getJSONObject(it)} }
    private fun ids(o:JSONObject,key:String):List<String>{val a=o.getJSONArray(key);return (0 until a.length()).map{a.getString(it)}.also{require(it.size<=20&&it.distinct().size==it.size&&it.all{v->v.isNotEmpty()})}}
    private fun gate(f:JSONObject){require(f.getInt("schemaVersion")==1&&f.getBoolean("synthetic")&&!f.getBoolean("productionAccepted"))}
    private fun ratio(n:Int,d:Int):Double?=if(d==0)null else n.toDouble()/d
    fun score(f:JSONObject,b:Boolean):Score{
        gate(f);val nova=f.getJSONObject("nova");val cases=rows(nova,"cases");val predictions=rows(nova,if(b)"predictionsB" else "predictionsA")
        require(cases.size in 1..10000&&cases.size==predictions.size)
        val refs=cases.associateBy{it.getString("caseId")};require(refs.size==cases.size)
        cases.forEach{val label=it.getString("expectedLabel");val expected=ids(it,"referenceSourceIds");require(label in listOf("supported","contradicted","insufficient")&&(label=="insufficient"||expected.isNotEmpty()))}
        val seen=mutableSetOf<String>();var correct=0;var insufficient=0;var abstained=0;var assertions=0;var unsupported=0;var cited=0;var matched=0
        predictions.forEach{p->
            val id=p.getString("caseId");val ref=requireNotNull(refs[id]);require(seen.add(id))
            val output=p.getString("outputLabel");val confidence=p.getDouble("confidence");val citations=ids(p,"citedSourceIds")
            require(output in listOf("supported","contradicted","abstain")&&confidence.isFinite()&&confidence in 0.0..1.0&&(output!="abstain"||citations.isEmpty()))
            val expected=ids(ref,"referenceSourceIds");val truth=ref.getString("expectedLabel");val hits=citations.count{it in expected}
            val labelCorrect=if(truth=="insufficient")output=="abstain" else output==truth
            val grounded=output=="abstain"||(citations.isNotEmpty()&&hits==citations.size)
            if(labelCorrect&&grounded)correct++
            if(truth=="insufficient"){insufficient++;if(output=="abstain")abstained++}
            if(output!="abstain"){assertions++;if(!labelCorrect||!grounded)unsupported++}
            cited+=citations.size;matched+=hits
        }
        return Score(correct.toDouble()/cases.size,ratio(abstained,insufficient),ratio(matched,cited),ratio(unsupported,assertions))
    }
    fun value(f:JSONObject):Value{
        gate(f);val p=f.getJSONObject("pandora");val rows=rows(p,"initiatives");require(p.getString("currency")=="GBP"&&rows.size in 1..1000)
        val ids=mutableSetOf<String>();var total=0L;var target=0L;var actual=0L;var reported=0
        fun add(a:Long,b:Long):Long{require(b>=0&&b<=9007199254740991L-a);return a+b}
        fun amount(row:JSONObject,key:String):Long{val v=row.get(key);require(v is Int||v is Long);return (v as Number).toLong()}
        rows.forEach{row->val id=row.getString("id");require(id.startsWith("demo-")&&ids.add(id));val t=amount(row,"targetMinor");total=add(total,t);require(row.has("illustrativeRealisedMinor"))
            if(!row.isNull("illustrativeRealisedMinor")){target=add(target,t);actual=add(actual,amount(row,"illustrativeRealisedMinor"));reported++}
        }
        return Value(total,target,if(reported==0)null else actual,rows.size,reported)
    }
}
