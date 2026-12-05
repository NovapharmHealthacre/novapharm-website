"use client";
import { useState } from "react";
import { evaluateWorkspaceBatch, evaluateWorkspaceReference } from "../../../src/core/intelligence-module-functional-reference.mjs";

const samples = [{"slug":"medicine-search","inputs":["queryCode","candidateCode1","candidateCode2"],"values":[42,42,43]},{"slug":"medicine-overview","inputs":["identityRecords","marketRecords","evidenceRecords"],"values":[1,0,3]},{"slug":"identity","inputs":["canonicalCode","aliasTargetCode","conflictingMappings"],"values":[7,7,0]},{"slug":"evidence","inputs":["candidateCount","excludedCount","duplicateCount"],"values":[12,3,2]},{"slug":"observed-market","inputs":["periodUnits1","periodUnits2","periodUnits3"],"values":[10,20,30]},{"slug":"geography","inputs":["regionCode","recordRegion1","recordRegion2"],"values":[2,2,2]},{"slug":"market-structure","inputs":["segmentUnits","totalUnits","comparableUniverseFlag"],"values":[25,100,1]},{"slug":"forecasts","inputs":["previousUnits","latestUnits","syntheticSeasonalUnits"],"values":[4,7,3]},{"slug":"signals","inputs":["observedUnits","baselineUnits","deviationThreshold"],"values":[20,10,10]},{"slug":"medicine-tape","inputs":["eventTime1","eventTime2","eventTime3"],"values":[10,20,30]},{"slug":"supply-intelligence","inputs":["onHand","quarantined","expiredDisjoint"],"values":[100,20,10]},{"slug":"regulatory-intelligence","inputs":["effectiveDay","expiryDayExclusive","asOfDay"],"values":[10,20,10]},{"slug":"pricing-reimbursement","inputs":["packMinorUnits","packQuantity","comparableCurrencyFlag"],"values":[999,30,1]},{"slug":"tender-intelligence","inputs":["requiredUnits","availableUnits","syntheticEligibilityFlag"],"values":[50,60,1]},{"slug":"portfolio","inputs":["totalProducts","inactiveProducts","unresolvedDisjoint"],"values":[20,3,2]},{"slug":"biotech-intelligence","inputs":["preclinicalCandidates","clinicalCandidates","otherCandidates"],"values":[3,4,2]},{"slug":"capital-intelligence","inputs":["grossProceedsMinor","feesMinor","otherCostsMinor"],"values":[1000,100,50]},{"slug":"decision-workspace","inputs":["scenarioScoreA","scenarioScoreB","reviewRequiredFlag"],"values":[8,5,1]},{"slug":"watchlists","inputs":["selectedCode","savedCode1","savedCode2"],"values":[4,2,4]},{"slug":"alerts","inputs":["syntheticObserved","threshold","previewConsentFlag"],"values":[10,10,1]},{"slug":"reports","inputs":["requiredSections","completedSections","manifestPresentFlag"],"values":[5,5,1]},{"slug":"private-commercial","inputs":["syntheticTenant","recordTenant","previewRoleFlag"],"values":[1,1,1]}] as const;
export function ModuleFunctionalReference({slug}:{slug:string}) {
 const sample = samples.find(s=>s.slug===slug);
 // Results belong to the specific module that produced them, never the next workspace.
 const [run,setRun] = useState<{slug:string;result:number | null} | null>(null);
 const [batch,setBatch] = useState<ReturnType<typeof evaluateWorkspaceBatch>>(null);
 const ran = run?.slug === slug;
 const result = run?.slug === slug ? run.result : null;
 if (!sample) return null;
 return <details><summary>Synthetic functional reference — offline only</summary><p>Illustrative calculation. No accepted medicine facts, private records, access or decision authority.</p><dl>{sample.inputs.map((field,i)=><div key={field}><dt>{field}</dt><dd>{sample.values[i]}</dd></div>)}</dl><button type="button" onClick={()=>{setRun({slug,result:evaluateWorkspaceReference(slug,[...sample.values],"synthetic-offline")});}}>Run synthetic example</button><p role="status" aria-live="polite">{ran?(result===null?"Reference rejected":`Synthetic result: ${result}`):"No calculation run"}</p><hr/><button type="button" onClick={()=>setBatch(evaluateWorkspaceBatch(samples,"synthetic-offline"))}>Run all 22 synthetic module references</button>{batch ? <section aria-label="All-module synthetic execution"><p role="status" aria-live="polite">{batch.evaluated} evaluated / {batch.rejected} rejected. No production acceptance.</p><table><caption>One synthetic execution snapshot</caption><thead><tr><th scope="col">Module</th><th scope="col">Status</th><th scope="col">Result</th></tr></thead><tbody>{batch.modules.map(m=><tr key={m.slug}><th scope="row">{m.slug}</th><td>{m.status}</td><td>{m.value===null?"Unavailable":m.value}</td></tr>)}</tbody></table></section>:null}<GovernedSourceStatus key={slug} slug={slug}/></details>;
}

// A keyed child keeps pending evidence responses scoped to their original workspace.
function GovernedSourceStatus({slug}:{slug:string}) {
 const [evidenceStatus,setEvidenceStatus] = useState("Not checked");
 const [checking,setChecking] = useState(false);
 async function checkEvidence(){
  setChecking(true);
  try{
   const response=await fetch("/intelligence-module-evidence/?module="+encodeURIComponent(slug),{credentials:"same-origin",cache:"no-store",redirect:"error"});
   const data=await response.json();
   if(response.ok&&data.contract==="npi.module-evidence-status.v1"&&data.module===slug&&data.sourceRightsCertified===false&&data.tenantEvidenceReturned===false&&Number.isSafeInteger(data.inventory?.listed)&&Number.isSafeInteger(data.inventory?.total)){
    setEvidenceStatus(`Registry metadata: ${data.inventory.listed} of ${data.inventory.total} source entries. Independent rights and accepted evidence outstanding.`);
   }else setEvidenceStatus("Governed evidence status unavailable or not authorized.");
  }catch{setEvidenceStatus("Governed evidence status unavailable or not authorized.");}finally{setChecking(false);}
 }
 return <><button type="button" disabled={checking} onClick={()=>void checkEvidence()}>Check governed source status</button><p role="status" aria-live="polite">{evidenceStatus}</p></>;
}
