package com.novapharm.intelligence.research

import android.content.Context
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.widget.*
import org.json.JSONObject
import java.text.NumberFormat
import java.util.Locale

object NovaEvaluationScreen {
    fun create(context:Context,onBack:()->Unit):View {
        val scroll=ScrollView(context).apply{
            isFillViewport=true;setBackgroundColor(context.getColor(R.color.nova_research_canvas))
            if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.P)accessibilityPaneTitle="Evaluation research — synthetic only"
            setOnApplyWindowInsetsListener{v,i->
                if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.R){val bars=i.getInsets(WindowInsets.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom)}
                else{@Suppress("DEPRECATION") v.setPadding(i.systemWindowInsetLeft,i.systemWindowInsetTop,i.systemWindowInsetRight,i.systemWindowInsetBottom)};i
            }
        }
        val column=LinearLayout(context).apply{orientation=LinearLayout.VERTICAL;val pad=(20*resources.displayMetrics.density).toInt();setPadding(pad,pad,pad,pad)}
        scroll.addView(column)
        fun text(value:String,heading:Boolean=false)=TextView(context).apply{this.text=value;textSize=if(heading)22f else 16f;setTextColor(context.getColor(R.color.nova_research_primary));setPadding(0,8,0,8);if(heading&&Build.VERSION.SDK_INT>=Build.VERSION_CODES.P)setAccessibilityHeading(true);column.addView(this)}
        column.addView(Button(context).apply{text="Back to Intelligence";setOnClickListener{onBack()}})
        text("NOVA / Nova ML evaluation laboratory",true)
        text("Synthetic examples only. No connected model, measured model performance, real financial benefit or decision authority.")
        try{
            val f=JSONObject(context.assets.open("nova-pandora-fixtures.json").bufferedReader().use{it.readText()})
            val a=NovaEvaluationResearch.score(f,false);val b=NovaEvaluationResearch.score(f,true);val value=NovaEvaluationResearch.value(f)
            fun pct(v:Double?)=v?.let{String.format(Locale.UK,"%.1f%%",it*100)}?:"Not available"
            fun money(v:Long?)=v?.let{NumberFormat.getCurrencyInstance(Locale.UK).format(it/100.0)}?:"Not available"
            val result=text("").apply{accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE}
            fun show(s:NovaEvaluationResearch.Score,label:String){result.text=listOf(label,"Grounded accuracy: "+pct(s.accuracy),"Correct abstention: "+pct(s.abstention),"Citation precision: "+pct(s.citationPrecision),"Unsupported assertions: "+pct(s.unsupported)).joinToString("\n")}
            show(a,"Example A")
            column.addView(Button(context).apply{text="Show Example A";setOnClickListener{show(a,"Example A")}})
            column.addView(Button(context).apply{text="Show Example B";setOnClickListener{show(b,"Example B")}})
            text("PANDORA / Value realisation research",true)
            text("Illustrative target: "+money(value.total));text("Reported target: "+money(value.reportedTarget));text("Illustrative realised: "+money(value.realised));text("Reported-cohort attainment: "+pct(value.attainment));text("Reporting coverage: "+value.reported+"/"+value.count)
            text("Missing observations are not zero.")
        }catch(_:Exception){text("Research fixture unavailable.")}
        return scroll
    }
}
