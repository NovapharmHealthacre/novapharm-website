import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
// The JS contract is intentionally server-only and has no production adapter.
import { retrieveGovernedEvidence } from "../lib/governed-retrieval.mjs";

const medicineId="medicine-"+"a".repeat(32),asOf="2026-12-04T00:00:00.000Z";
const context={subjectId:"board-user",tenantId:"tenant-a",active:true,mfaVerified:true,purpose:"internal-research",modules:["evidence"]};
function fixture(){
 const row={evidenceId:"evidence-1",sourceId:"source-1",tenantId:"tenant-a",medicineId,module:"evidence",observedAt:"2026-12-03T00:00:00.000Z",text:"Controlled test evidence; not a real medicine claim.",sample:false,accepted:true,sha256:""};
 row.sha256=createHash("sha256").update(JSON.stringify([row.evidenceId,row.sourceId,row.tenantId,row.medicineId,row.module,row.observedAt,row.text])).digest("hex");
 const proof={receiptId:"receipt-1",verifierId:"verifier-a",approverId:"approver-b",sourceId:row.sourceId,evidenceId:row.evidenceId,sha256:row.sha256,tenantId:row.tenantId,medicineId,module:"evidence",purpose:"internal-research",rightsApproved:true,revoked:false,testFixture:false,verifiedAt:row.observedAt,expiresAt:"2026-12-05T00:00:00.000Z"};
 const authority={resolveSession:async()=>context,readCandidates:async()=>[row],verifyReceipt:async()=>proof,recordAccess:async()=>({committed:true,auditId:"audit-1"})};
 return {row,proof,authority};
}
const input={request:{module:"evidence",medicineId,limit:2},sessionHandle:"test-session-handle-123",asOf};
test("trusted adapter contract retrieves exact evidence and cites hash and independent receipt after audit",async()=>{
 const f=fixture(),r=await retrieveGovernedEvidence({...input,authority:f.authority});
 assert.equal(r.state,"candidate_retrieval");assert.equal(r.citations.length,1);const [citation]=r.citations;assert.ok(citation);assert.equal(citation.sha256,f.row.sha256);assert.equal(r.productionAccepted,false);assert.equal(r.modelInvoked,false);
});
test("unbound authority and unauthorized session abstain before reading",async()=>{
 assert.equal((await retrieveGovernedEvidence(input)).state,"abstain");
 const f=fixture();let reads=0;f.authority.resolveSession=async()=>({...context,mfaVerified:false});f.authority.readCandidates=async()=>{reads++;return [f.row];};assert.equal((await retrieveGovernedEvidence({...input,authority:f.authority})).state,"abstain");assert.equal(reads,0);
});
test("cross-tenant, stale, forged, sample, revoked, duplicate and missing audit cases abstain without excerpts",async()=>{
 const changes: Array<(f:ReturnType<typeof fixture>)=>void> = [f=>{f.row.tenantId="tenant-b";},f=>{f.row.text+=" altered";},f=>{f.row.sample=true;},f=>{f.proof.revoked=true;},f=>{f.proof.expiresAt=asOf;},f=>{f.proof.approverId=f.proof.verifierId;},f=>{f.proof.testFixture=true;},f=>{f.authority.readCandidates=async()=>[f.row,f.row];},f=>{f.authority.recordAccess=async()=>({committed:false,auditId:"audit-1"});},f=>{let calls=0;f.authority.resolveSession=async()=>++calls===1?context:{...context,active:false};}];
 for(const change of changes){
  const f=fixture();change(f);const r=await retrieveGovernedEvidence({...input,authority:f.authority});assert.equal(r.state,"abstain");assert.deepEqual(r.citations,[]);
 }
});

test("receipt must postdate the observed evidence; session revocation during audit denies result",async()=>{
 const stale=fixture();stale.proof.verifiedAt="2026-12-02T00:00:00.000Z";assert.equal((await retrieveGovernedEvidence({...input,authority:stale.authority})).state,"abstain");
 const revoked=fixture();let audited=false;revoked.authority.recordAccess=async()=>{audited=true;return {committed:true,auditId:"audit-1"};};revoked.authority.resolveSession=async()=>audited?{...context,active:false}:context;
 const result=await retrieveGovernedEvidence({...input,authority:revoked.authority});assert.equal(result.reason,"session_revoked_after_audit");assert.deepEqual(result.citations,[]);
});


test("retrieval binds the released excerpt to the detached admitted row and original request",async()=>{
 const f=fixture(),original=f.row.text,originalHash=f.row.sha256;
 const request={...input.request};
 f.authority.resolveSession=async()=>{request.module="reports";request.limit=10;return context;};
 f.authority.verifyReceipt=async()=>{f.row.text="unadmitted replacement";f.row.sha256="b".repeat(64);return f.proof;};
 const result=await retrieveGovernedEvidence({...input,request,authority:f.authority});
 assert.equal(result.state,"candidate_retrieval");
 assert.equal(result.citations[0]?.excerpt,original);
 assert.equal(result.citations[0]?.sha256,originalHash);
});
