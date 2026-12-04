/** Metadata decoder only. Never authenticates a caller or grants evidence rights. */
export function decodeModuleEvidenceStatus(data,expectedModule){
 const known=new Set(["medicine-search","medicine-overview","identity","evidence","observed-market","geography","market-structure","forecasts","signals","medicine-tape","supply-intelligence","regulatory-intelligence","pricing-reimbursement","tender-intelligence","portfolio","biotech-intelligence","capital-intelligence","decision-workspace","watchlists","alerts","reports","private-commercial"]);
 const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const count=x=>Number.isSafeInteger(x)&&x>=0;
 if(!known.has(expectedModule)||!exact(data,["contract","module","inventory","evidenceStatus","sourceRightsCertified","tenantEvidenceReturned","productionAccepted","decisionAuthority"])||data.contract!=="npi.module-evidence-status.v1"||data.module!==expectedModule||data.evidenceStatus!=="abstain_pending_independent_source_rights"||data.sourceRightsCertified!==false||data.tenantEvidenceReturned!==false||data.productionAccepted!==false||data.decisionAuthority!==false)return null;
 const inv=data.inventory;
 if(!exact(inv,["total","listed","truncated","sources"])||!count(inv.total)||!count(inv.listed)||inv.listed>500||inv.listed>inv.total||inv.truncated!==(inv.total>inv.listed)||!Array.isArray(inv.sources)||inv.sources.length!==inv.listed)return null;
 const seen=new Set();
 for(const row of inv.sources){
  if(!exact(row,["sourceId","licenceRecorded","reportedNonSampleRuns","reportedNonSampleRows","citationType","productionRightsCertified"])||typeof row.sourceId!=="string"||!/^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(row.sourceId)||seen.has(row.sourceId)||typeof row.licenceRecorded!=="boolean"||!count(row.reportedNonSampleRuns)||!count(row.reportedNonSampleRows)||row.citationType!=="registry-metadata-only"||row.productionRightsCertified!==false)return null;
  seen.add(row.sourceId);
 }
 return {module:expectedModule,total:inv.total,listed:inv.listed,truncated:inv.truncated,evidenceStatus:"abstain_pending_independent_source_rights",productionAccepted:false,decisionAuthority:false};
}
