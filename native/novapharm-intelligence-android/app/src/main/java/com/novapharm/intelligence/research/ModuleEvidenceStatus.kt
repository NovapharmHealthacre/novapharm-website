package com.novapharm.intelligence.research

import org.json.JSONObject

// Metadata decoder only. No session, network, source admission, or authority.
data class ModuleEvidenceStatus(val module:String,val total:Long,val listed:Long,val truncated:Boolean) {
 companion object {
  private val known=setOf("medicine-search","medicine-overview","identity","evidence","observed-market","geography","market-structure","forecasts","signals","medicine-tape","supply-intelligence","regulatory-intelligence","pricing-reimbursement","tender-intelligence","portfolio","biotech-intelligence","capital-intelligence","decision-workspace","watchlists","alerts","reports","private-commercial")
  private fun exact(o:JSONObject, vararg keys:String)=o.keys().asSequence().toSet()==keys.toSet()
  private fun count(v:Any?):Long? {
   if(v !is Number)return null
   val x=v.toDouble()
   if(!x.isFinite() || x<0 || x>9007199254740991.0 || x%1.0!=0.0)return null
   return x.toLong()
  }
  fun decode(raw:String,expectedModule:String):ModuleEvidenceStatus? {
   if(raw.toByteArray(Charsets.UTF_8).size>524288 || expectedModule !in known)return null
   return try {
    val d=JSONObject(raw)
    if(!exact(d,"contract","module","inventory","evidenceStatus","sourceRightsCertified","tenantEvidenceReturned","productionAccepted","decisionAuthority") ||
      d.opt("contract")!="npi.module-evidence-status.v1" || d.opt("module")!=expectedModule ||
      d.opt("evidenceStatus")!="abstain_pending_independent_source_rights" ||
      d.opt("sourceRightsCertified")!=false || d.opt("tenantEvidenceReturned")!=false || d.opt("productionAccepted")!=false || d.opt("decisionAuthority")!=false)return null
    val inv=d.optJSONObject("inventory")?:return null
    if(!exact(inv,"total","listed","truncated","sources"))return null
    val total=count(inv.opt("total"))?:return null
    val listed=count(inv.opt("listed"))?:return null
    val truncated=inv.opt("truncated") as? Boolean?:return null
    val rows=inv.optJSONArray("sources")?:return null
    if(listed>500 || listed>total || truncated!=(total>listed) || rows.length().toLong()!=listed)return null
    val seen=mutableSetOf<String>()
    for(i in 0 until rows.length()){
     val row=rows.optJSONObject(i)?:return null
     val id=row.opt("sourceId") as? String?:return null
     if(!exact(row,"sourceId","licenceRecorded","reportedNonSampleRuns","reportedNonSampleRows","citationType","productionRightsCertified") ||
      !Regex("^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$").matches(id) || !seen.add(id) ||
      row.opt("licenceRecorded") !is Boolean || count(row.opt("reportedNonSampleRuns"))==null || count(row.opt("reportedNonSampleRows"))==null ||
      row.opt("citationType")!="registry-metadata-only" || row.opt("productionRightsCertified")!=false)return null
    }
    ModuleEvidenceStatus(expectedModule,total,listed,truncated)
   } catch(_:Exception){null}
  }
 }
}
