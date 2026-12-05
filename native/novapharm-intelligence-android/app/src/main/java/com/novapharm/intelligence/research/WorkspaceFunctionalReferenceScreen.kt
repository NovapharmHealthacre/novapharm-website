package com.novapharm.intelligence.research

import android.content.Context
import android.widget.*
import android.view.View

object WorkspaceFunctionalReferenceScreen {
 private data class Example(val slug:String,val fields:List<String>,val values:List<Long>)
 private val examples=listOf(
  Example("medicine-search",listOf("queryCode","candidateCode1","candidateCode2"),listOf(42L,42L,43L)),
  Example("medicine-overview",listOf("identityRecords","marketRecords","evidenceRecords"),listOf(1L,0L,3L)),
  Example("identity",listOf("canonicalCode","aliasTargetCode","conflictingMappings"),listOf(7L,7L,0L)),
  Example("evidence",listOf("candidateCount","excludedCount","duplicateCount"),listOf(12L,3L,2L)),
  Example("observed-market",listOf("periodUnits1","periodUnits2","periodUnits3"),listOf(10L,20L,30L)),
  Example("geography",listOf("regionCode","recordRegion1","recordRegion2"),listOf(2L,2L,2L)),
  Example("market-structure",listOf("segmentUnits","totalUnits","comparableUniverseFlag"),listOf(25L,100L,1L)),
  Example("forecasts",listOf("previousUnits","latestUnits","syntheticSeasonalUnits"),listOf(4L,7L,3L)),
  Example("signals",listOf("observedUnits","baselineUnits","deviationThreshold"),listOf(20L,10L,10L)),
  Example("medicine-tape",listOf("eventTime1","eventTime2","eventTime3"),listOf(10L,20L,30L)),
  Example("supply-intelligence",listOf("onHand","quarantined","expiredDisjoint"),listOf(100L,20L,10L)),
  Example("regulatory-intelligence",listOf("effectiveDay","expiryDayExclusive","asOfDay"),listOf(10L,20L,10L)),
  Example("pricing-reimbursement",listOf("packMinorUnits","packQuantity","comparableCurrencyFlag"),listOf(999L,30L,1L)),
  Example("tender-intelligence",listOf("requiredUnits","availableUnits","syntheticEligibilityFlag"),listOf(50L,60L,1L)),
  Example("portfolio",listOf("totalProducts","inactiveProducts","unresolvedDisjoint"),listOf(20L,3L,2L)),
  Example("biotech-intelligence",listOf("preclinicalCandidates","clinicalCandidates","otherCandidates"),listOf(3L,4L,2L)),
  Example("capital-intelligence",listOf("grossProceedsMinor","feesMinor","otherCostsMinor"),listOf(1000L,100L,50L)),
  Example("decision-workspace",listOf("scenarioScoreA","scenarioScoreB","reviewRequiredFlag"),listOf(8L,5L,1L)),
  Example("watchlists",listOf("selectedCode","savedCode1","savedCode2"),listOf(4L,2L,4L)),
  Example("alerts",listOf("syntheticObserved","threshold","previewConsentFlag"),listOf(10L,10L,1L)),
  Example("reports",listOf("requiredSections","completedSections","manifestPresentFlag"),listOf(5L,5L,1L)),
  Example("private-commercial",listOf("syntheticTenant","recordTenant","previewRoleFlag"),listOf(1L,1L,1L))
 )
 fun create(context:Context,onBack:()->Unit):View {
  val root=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL; setPadding(24,24,24,24) }
  root.addView(Button(context).apply { text="Back";setOnClickListener { onBack() } })
  root.addView(TextView(context).apply { text="22 module synthetic references — offline only. No accepted facts or decision authority." })
  val spinner=Spinner(context)
  spinner.adapter=ArrayAdapter(context,android.R.layout.simple_spinner_dropdown_item,examples.map { it.slug })
  root.addView(spinner)
  val inputs=TextView(context)
  val output=TextView(context).apply { text="No calculation run";accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE }
  val run=Button(context).apply { text="Run synthetic example";setOnClickListener {
   val sample=examples[spinner.selectedItemPosition]
   val result=WorkspaceFunctionalReference.evaluate(sample.slug,sample.values,"synthetic-offline")
   output.text=result?.let { "Synthetic result: $it" } ?: "Reference rejected"
  } }
  spinner.onItemSelectedListener=object: android.widget.AdapterView.OnItemSelectedListener {
   override fun onItemSelected(parent:AdapterView<*>?,view:View?,position:Int,id:Long){
    val sample=examples[position];inputs.text=sample.fields.zip(sample.values).joinToString("\n"){(field,value)->"$field: $value"};output.text="No calculation run"
   }
   override fun onNothingSelected(parent:AdapterView<*>?) { inputs.text="";output.text="No calculation run" }
  }
  root.addView(inputs);root.addView(run);root.addView(output)
  val batchOutput=TextView(context).apply { accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE }
  root.addView(Button(context).apply { text="Run all 22 synthetic module references";setOnClickListener {
   val batch=WorkspaceFunctionalReference.evaluateBatch(examples.map { it.slug to it.values },"synthetic-offline")
   batchOutput.text=if(batch==null) "Batch rejected" else buildString {
    append("${batch.evaluated} evaluated / ${batch.rejected} rejected. No production acceptance.")
    for(row in batch.modules) append("\n${row.slug}: ${row.value?.toString() ?: "Unavailable"}")
   }
  } })
  root.addView(batchOutput)
  return ScrollView(context).apply { addView(root) }
 }
}
