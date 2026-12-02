package com.novapharm.intelligence.research

import android.content.Context
import android.os.Build
import android.view.View
import android.widget.*
import org.json.JSONObject

/** Bundled candidate metadata only; no source calls, credentials, licences or observed values. */
class NovaGlobalDataCoveragePanel(context: Context) {
    val view = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val register = try {
        val data = context.assets.open("global-data-masterplan.json").bufferedReader().use { it.readText() }
        require(data.length <= 1000000)
        JSONObject(data).also { f ->
            require(f.getString("schema") == "novapharm.intelligence.global-data-masterplan.v1" && !f.getBoolean("productionAccepted"))
            require(f.getJSONArray("markets").length() == 250 && f.getJSONArray("domains").length() == 30 && f.getJSONArray("sources").length() == 160)
            require(rows(f,"sources").all { it.getString("admission") == "not-admitted" })
        }
    } catch (_: Exception) { null }
    private fun rows(o: JSONObject, key: String): List<JSONObject> {
        val a = o.getJSONArray(key); return (0 until a.length()).map { a.getJSONObject(it) }
    }
    private fun ids(o: JSONObject, key: String): List<String> {
        val a = o.getJSONArray(key); return (0 until a.length()).map { a.getString(it) }
    }
    private val domains = register?.let { rows(it,"domains") } ?: emptyList()
    private var selectedMarket: String = ""
    private var selectedDomain = 0
    private val details = TextView(context).apply {
        setTextColor(context.getColor(R.color.nova_research_primary))
        textSize = 14f
        accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
    }
    init {
        view.addView(TextView(context).apply {
            text="Global data register";textSize=20f;setTextColor(context.getColor(R.color.nova_research_primary))
            if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.P)setAccessibilityHeading(true)
        })
        if(domains.isNotEmpty()) {
            view.addView(Spinner(context).apply {
                contentDescription="Data domain"
                adapter=ArrayAdapter(context,android.R.layout.simple_spinner_dropdown_item,domains.map{it.getString("name")})
                onItemSelectedListener=object:AdapterView.OnItemSelectedListener{
                    override fun onItemSelected(parent:AdapterView<*>?,v:View?,position:Int,id:Long){selectedDomain=position;refresh()}
                    override fun onNothingSelected(parent:AdapterView<*>?){}
                }
            })
        }
        view.addView(details)
        refresh()
    }
    fun selectMarket(code:String) { selectedMarket=code;refresh() }
    private fun refresh() {
        val f=register;val d=domains.getOrNull(selectedDomain)
        val market=f?.let{rows(it,"markets").firstOrNull{m->m.getString("iso2")==selectedMarket}}
        if(f==null||market==null||d==null){details.text="Research register unavailable. No data admitted.";return}
        val national=ids(market,"nationalSourceIds")
        val selected=(ids(d,"globalSourceIds")+(if(d.getBoolean("assessNational"))national else emptyList())).toSet()
        val sourceLines=rows(f,"sources").filter{it.getString("id") in selected}.map{it.getString("publisher")+" · "+it.getString("scope")+" · "+it.getString("mode")+" · not admitted"}
        details.text=(listOf("250 markets · 160 sources · 30 domains · 7,500 research requirements",market.getString("name")+" · "+national.size+" national publisher candidates",d.getString("requiredFields"),"Rights not reviewed · Ingestion not tested · No live coverage","Jurisdiction discovery: "+market.getString("discovery")+". No inherited approvals.")+sourceLines).joinToString("\n")
    }
}
