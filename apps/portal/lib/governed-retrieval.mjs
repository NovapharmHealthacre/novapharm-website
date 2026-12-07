// Unbound server retrieval candidate. Never use request claims as authenticated context or proof.
import { createHash } from "node:crypto";

const allowed=new Set(["medicine-search","medicine-overview","identity","evidence","observed-market","geography","market-structure","forecasts","signals","medicine-tape","supply-intelligence","regulatory-intelligence","pricing-reimbursement","tender-intelligence","portfolio","biotech-intelligence","capital-intelligence","decision-workspace","watchlists","alerts","reports","private-commercial"]);
const id=/^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const med=/^medicine-[a-f0-9]{32}$/;
const sha=/^[a-f0-9]{64}$/;
const safeId=v=>typeof v==="string"&&id.test(v);
function hasDisallowedControlCharacter(value){
 // Allow tabs, line feeds and carriage returns; reject the remaining C0 controls and DEL.
 for(const character of value){
  const code=character.charCodeAt(0);
  if((code<32&&code!==9&&code!==10&&code!==13)||code===127)return true;
 }
 return false;
}
const canonicalTime=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
const digest=row=>createHash("sha256").update(JSON.stringify([row.evidenceId,row.sourceId,row.tenantId,row.medicineId,row.module,row.observedAt,row.text])).digest("hex");
const abstain=reason=>({contract:"npi.governed-retrieval.v1",state:"abstain",reason,citations:[],decisionAuthority:false,productionAccepted:false,modelInvoked:false});
function permitted(c,scope){
 return c&&safeId(c.subjectId)&&safeId(c.tenantId)&&c.active===true&&c.mfaVerified===true&&Array.isArray(c.modules)&&c.modules.includes(scope)&&c.purpose==="internal-research";
}
export async function retrieveGovernedEvidence({request,sessionHandle,authority,asOf}={}){
 if(!request||!allowed.has(request.module)||typeof request.medicineId!=="string"||!med.test(request.medicineId)||!Number.isSafeInteger(request.limit)||request.limit<1||request.limit>10||!canonicalTime(asOf)||typeof sessionHandle!=="string"||sessionHandle.length<16||sessionHandle.length>512)return abstain("invalid_request");
 // The four callbacks must be supplied by an independently approved server adapter, never a client.
 if(!authority||!["resolveSession","readCandidates","verifyReceipt","recordAccess"].every(k=>typeof authority[k]==="function"))return abstain("authority_unbound");
 try{
  // Detach request and session claims before any asynchronous authority checks.
  const query=Object.freeze({module:request.module,medicineId:request.medicineId,limit:request.limit});
  const context=structuredClone(await authority.resolveSession(sessionHandle));
  if(!permitted(context,query.module))return abstain("not_authorized");
  const scope=Object.freeze({tenantId:context.tenantId,medicineId:query.medicineId,module:query.module,purpose:"internal-research",limit:query.limit});
  const loaded=await authority.readCandidates(scope);
  if(!Array.isArray(loaded)||loaded.length>query.limit)return abstain("invalid_candidate_set");
  // The verified hash and released excerpt must describe the same detached row.
  const rows=structuredClone(loaded);
  if(!rows.length)return abstain("no_accepted_evidence");
  const citations=[],seen=new Set(),receipts=new Set();
  for(const row of rows){
   if(!row||!safeId(row.evidenceId)||seen.has(row.evidenceId)||!safeId(row.sourceId)||row.tenantId!==scope.tenantId||row.medicineId!==scope.medicineId||row.module!==scope.module||row.sample!==false||row.accepted!==true||!canonicalTime(row.observedAt)||Date.parse(row.observedAt)>Date.parse(asOf)||typeof row.text!=="string"||!row.text.trim()||row.text.length>2000||hasDisallowedControlCharacter(row.text)||!sha.test(row.sha256??"")||digest(row)!==row.sha256)return abstain("unverified_candidate");
   const proof=await authority.verifyReceipt({...scope,evidenceId:row.evidenceId,sourceId:row.sourceId,sha256:row.sha256,asOf});
   if(!proof||!safeId(proof.receiptId)||receipts.has(proof.receiptId)||!safeId(proof.verifierId)||!safeId(proof.approverId)||proof.verifierId===proof.approverId||proof.sourceId!==row.sourceId||proof.evidenceId!==row.evidenceId||proof.sha256!==row.sha256||proof.tenantId!==scope.tenantId||proof.medicineId!==scope.medicineId||proof.module!==scope.module||proof.purpose!==scope.purpose||proof.rightsApproved!==true||proof.revoked!==false||proof.testFixture!==false||!canonicalTime(proof.verifiedAt)||!canonicalTime(proof.expiresAt)||Date.parse(proof.verifiedAt)<Date.parse(row.observedAt)||Date.parse(proof.verifiedAt)>Date.parse(asOf)||Date.parse(proof.expiresAt)<=Date.parse(asOf))return abstain("rights_or_provenance_unverified");
   seen.add(row.evidenceId);receipts.add(proof.receiptId);citations.push({evidenceId:row.evidenceId,sourceId:row.sourceId,observedAt:row.observedAt,sha256:row.sha256,receiptId:proof.receiptId,excerpt:row.text});
  }
  const current=await authority.resolveSession(sessionHandle);
  if(!permitted(current,scope.module)||current.subjectId!==context.subjectId||current.tenantId!==context.tenantId)return abstain("session_revoked");
  // Audit receipt is necessary but not sufficient for deployment. The approved adapter
  // must bind this audit and current revocation/rights checks to an authoritative snapshot.
  const audit=await authority.recordAccess({subjectId:context.subjectId,...scope,asOf,evidence:citations.map(({evidenceId,sha256,receiptId})=>({evidenceId,sha256,receiptId}))});
  if(!audit||audit.committed!==true||!safeId(audit.auditId))return abstain("audit_unverified");
  const afterAudit=await authority.resolveSession(sessionHandle);
  if(!permitted(afterAudit,scope.module)||afterAudit.subjectId!==context.subjectId||afterAudit.tenantId!==context.tenantId)return abstain("session_revoked_after_audit");
  return {contract:"npi.governed-retrieval.v1",state:"candidate_retrieval",citations,auditId:audit.auditId,decisionAuthority:false,productionAccepted:false,modelInvoked:false};
 }catch{return abstain("authority_unavailable");}
}
