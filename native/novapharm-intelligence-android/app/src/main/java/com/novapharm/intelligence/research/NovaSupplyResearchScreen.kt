package com.novapharm.intelligence.research

import android.content.Context
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.TextView
import org.json.JSONObject
import java.text.NumberFormat
import java.util.Locale

/** Offline synthetic calculations only; no customer input or permissions. */
object NovaSupplyResearchScreen {
    private fun rows(o:JSONObject,key:String):List<JSONObject> {
        val a=o.getJSONArray(key)
        return (0 until a.length()).map{a.getJSONObject(it)}
    }
    fun create(context:Context,onBack:()->Unit):View {
        val scroll=ScrollView(context).apply {
            isFillViewport=true
            setBackgroundColor(context.getColor(R.color.nova_research_canvas))
            if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.P) accessibilityPaneTitle="Supply research — synthetic only"
            setOnApplyWindowInsetsListener { view,insets ->
                if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.R){
                    val bars=insets.getInsets(WindowInsets.Type.systemBars())
                    view.setPadding(bars.left,bars.top,bars.right,bars.bottom)
                }else{
                    @Suppress("DEPRECATION")
                    view.setPadding(insets.systemWindowInsetLeft,insets.systemWindowInsetTop,insets.systemWindowInsetRight,insets.systemWindowInsetBottom)
                };insets
            }
        }
        val column=LinearLayout(context).apply {
            orientation=LinearLayout.VERTICAL
            val pad=(20*resources.displayMetrics.density).toInt()
            setPadding(pad,pad,pad,pad)
        }
        scroll.addView(column)
        fun text(value:String,size:Float=16f,heading:Boolean=false):TextView=TextView(context).apply{
            this.text=value;textSize=size
            setTextColor(context.getColor(R.color.nova_research_primary));setPadding(0,8,0,8)
            if(heading&&Build.VERSION.SDK_INT>=Build.VERSION_CODES.P)setAccessibilityHeading(true)
            column.addView(this)
        }
        column.addView(Button(context).apply{text="Back to Intelligence";setOnClickListener{onBack()}})
        text("Supply research",28f,true)
        text("Synthetic research only. No real supplier, price or institution data. Operational Supply Intelligence remains gated.")
        try {
            val f=JSONObject(context.assets.open("supply-research-fixtures.json").bufferedReader().use{it.readText()})
            require(f.getInt("schemaVersion")==1&&f.getBoolean("synthetic")&&!f.getBoolean("productionAccepted"))
            val c=f.getJSONObject("batchCost").getJSONObject("input")
            val s=f.getJSONObject("spend").getJSONObject("input")
            val b=f.getJSONObject("benchmark").getJSONObject("input")
            require(c.getString("currency")=="GBP"&&s.getString("currency")=="GBP")
            val components=rows(c,"components").map{NovaResearchAnalytics.CostLine(it.getString("id"),it.getString("currency"),it.getLong("amountMinor"))}
            val lines=rows(s,"lines").map{NovaResearchAnalytics.SpendLine(it.getString("id"),it.getString("supplierId"),it.getString("categoryId"),it.getLong("amountMinor"),it.getString("currency"),it.getString("period"))}
            val observations=rows(b,"observations").map{NovaResearchAnalytics.Observation(it.getString("entityId"),it.getString("metricId"),it.getString("unit"),it.getString("period"),it.getString("cohortId"),it.getLong("value"))}
            val spend=NovaResearchAnalytics.spend("GBP",s.getString("period"),lines)
            val bench=NovaResearchAnalytics.benchmark(b.getString("metricId"),b.getString("unit"),b.getString("period"),b.getString("cohortId"),observations)
            val pounds=NumberFormat.getCurrencyInstance(Locale.UK)
            fun money(minor:Long)=pounds.format(minor/100.0)
            val initial=NovaResearchAnalytics.batch("GBP",components,10000)
            text("Batch cost",22f,true)
            text("Total batch cost: "+money(initial.totalMinor))
            val quantity=text("Accepted units: 10,000")
            val unitCost=text("Cost per accepted unit: "+money(initial.unitCostMinorRounded)).apply{accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE}
            column.addView(SeekBar(context).apply{
                max=20;progress=10;contentDescription="Illustrative accepted units"
                setOnSeekBarChangeListener(object:SeekBar.OnSeekBarChangeListener{
                    override fun onProgressChanged(bar:SeekBar?,progress:Int,fromUser:Boolean){
                        val units=5000L+progress*500L
                        val result=NovaResearchAnalytics.batch("GBP",components,units)
                        quantity.text="Accepted units: "+NumberFormat.getIntegerInstance(Locale.UK).format(units)
                        unitCost.text="Cost per accepted unit: "+money(result.unitCostMinorRounded)
                    }
                    override fun onStartTrackingTouch(bar:SeekBar?){}
                    override fun onStopTrackingTouch(bar:SeekBar?){}
                })
            })
            text("Procurement spend",22f,true)
            text("Illustrative suppliers: ${spend.supplierCount}")
            text("Top three share: "+(spend.topThreeShareBasisPoints?.let{String.format(Locale.UK,"%.2f%%",it/100.0)}?:"Not available"))
            spend.categoryTotals.toSortedMap().forEach{(key,value)->text("$key: "+money(value))}
            text("Productivity benchmark",22f,true)
            text("Median accepted units/hour: "+(bench.median?.toString()?:"Suppressed"))
            text("Comparable sites: "+(bench.sampleSize?.toString()?:"Suppressed"))
            text("Small cohorts are suppressed. No individual ranking or recommendation.")
        } catch(_:Exception){
            text("Research fixture unavailable. No calculated values are available.")
        }
        return scroll
    }
}
