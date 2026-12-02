package com.novapharm.intelligence.research

import java.math.BigInteger

/** Offline research arithmetic; no source admission, network, or operational authority. */
object NovaResearchAnalytics {
    const val maximum = 9_007_199_254_740_991L
    const val maximumBenchmark = 4_503_599_627_370_495L
    const val productionAccepted = false
    const val decisionAuthority = false
    data class CostLine(val id:String,val currency:String,val amountMinor:Long)
    data class SpendLine(val id:String,val supplierId:String,val categoryId:String,val amountMinor:Long,val currency:String,val period:String)
    data class Observation(val entityId:String,val metricId:String,val unit:String,val period:String,val cohortId:String,val value:Long)
    data class CostResult(val totalMinor:Long,val unitCostMinorRounded:Long)
    data class SpendResult(val totalMinor:Long,val supplierCount:Int,val topThreeShareBasisPoints:Long?,val supplierTotals:Map<String,Long>,val categoryTotals:Map<String,Long>)
    data class BenchmarkResult(val median:Double?,val sampleSize:Int?)
    private fun id(s:String) = Regex("[A-Za-z0-9_-]{1,64}").matches(s)
    private fun currency(s:String) = Regex("[A-Z]{3}").matches(s)
    private fun period(s:String) = Regex("[0-9]{4}-(0[1-9]|1[0-2])").matches(s) && !s.startsWith("0000")
    private fun add(a:Long,b:Long):Long { require(b in 0..maximum && a in 0..(maximum-b));return a+b }
    fun batch(currency:String,components:List<CostLine>,acceptedUnits:Long):CostResult {
        require(this.currency(currency)&&components.size in 1..1000&&acceptedUnits in 1..maximum)
        val seen=mutableSetOf<String>();var total=0L
        for(row in components){require(id(row.id)&&row.currency==currency&&seen.add(row.id));total=add(total,row.amountMinor)}
        return CostResult(total,total/acceptedUnits+if(2*(total%acceptedUnits)>=acceptedUnits) 1L else 0L)
    }
    fun spend(currency:String,period:String,lines:List<SpendLine>):SpendResult{
        require(this.currency(currency)&&this.period(period)&&lines.size in 1..1000)
        val seen=mutableSetOf<String>();val suppliers=mutableMapOf<String,Long>();val categories=mutableMapOf<String,Long>();var total=0L
        for(row in lines){require(row.currency==currency&&row.period==period&&id(row.id)&&id(row.supplierId)&&id(row.categoryId)&&seen.add(row.id));total=add(total,row.amountMinor);suppliers[row.supplierId]=add(suppliers[row.supplierId]?:0,row.amountMinor);categories[row.categoryId]=add(categories[row.categoryId]?:0,row.amountMinor)}
        val top=suppliers.values.sortedDescending().take(3).sum()
        val share=if(total==0L)null else ((BigInteger.valueOf(top)*BigInteger.valueOf(20000)+BigInteger.valueOf(total))/(BigInteger.valueOf(total)*BigInteger.valueOf(2L))).longValueExact()
        return SpendResult(total,suppliers.size,share,suppliers.toMap(),categories.toMap())
    }
    fun benchmark(metricId:String,unit:String,period:String,cohortId:String,observations:List<Observation>):BenchmarkResult{
        require(listOf(metricId,unit,cohortId).all(::id)&&this.period(period)&&observations.size<=1000)
        val seen=mutableSetOf<String>()
        val values=observations.map{row->require(id(row.entityId)&&seen.add(row.entityId)&&row.metricId==metricId&&row.unit==unit&&row.period==period&&row.cohortId==cohortId&&row.value in 0..maximumBenchmark);row.value}.sorted()
        if(values.size<5)return BenchmarkResult(null,null)
        val mid=values.size/2;val low=values[if(values.size%2==0)mid-1 else mid]
        return BenchmarkResult(low.toDouble()+(values[mid]-low).toDouble()/2,values.size)
    }
}
