import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { retrieveWithAtomicAuthority } from "../lib/atomic-retrieval-authority.mjs";

const medicineId="medicine-"+"a".repeat(32),time=Date.parse("2026-12-04T00:00:00.000Z");
const request={module:"evidence",medicineId,limit:1}, sessionHandle="controlled-test-session";
function fixture(mode="ok"){
 const context={subjectId:"board-user",tenantId:"tenant-a",active:true,mfaVerified:true,purpose:"internal-research",modules:["evidence"]};
 const row={evidenceId:"evidence-1",sourceId:"source-1",tenantId:"tenant-a",medicineId,module:"evidence",observedAt:"2026-12-03T00:00:00.000Z",text:"Controlled fixture, not medicine evidence.",sample:false,accepted:true,sha256:""};
 row.sha256=createHash("sha256").update(JSON.stringify([row.evidenceId,row.sourceId,row.tenantId,row.medicineId,row.module,row.observedAt,row.text])).digest("hex");
 const proof={receiptId:"receipt-1",verifierId:"verifier-a",approverId:"approver-b",sourceId:row.sourceId,evidenceId:row.evidenceId,sha256:row.sha256,tenantId:row.tenantId,medicineId,module:"evidence",purpose:"internal-research",rightsApproved:true,revoked:false,testFixture:false,verifiedAt:row.observedAt,expiresAt:"2026-12-05T00:00:00.000Z"};
 let reads=0,verified=0;
 const tx={
  resolveSession:async()=>context,
  readCandidates:async()=>[row],
  verifyReceipt:async()=>({...proof,revoked:++reads>1&&mode==="revoked"}),
  recordBoundAccess:async(input:{eventId:string;bindingSha256:string})=>({committed:true,eventId:input.eventId,bindingSha256:input.bindingSha256,auditId:"audit-1"})
 };
 const server={
  runAtomic:async(work:(tx:unknown)=>Promise<unknown>)=>{
   const result=await work(tx);
   if(mode==="rollback")throw Error("rollback");
   return {...(result as object),committed:true,...(mode==="wrong-binding"?{bindingSha256:"wrong"}:{})};
  },
  confirmRelease:async(input:{eventId:string;bindingSha256:string;auditId:string;sessionHandle:string})=>{
   verified++;return {...input,committed:true,authorityCurrent:mode!=="session-revoked",rightsCurrent:mode!=="rights-revoked"};
  }
 };
 return {server,verified:()=>verified};
}
test("atomic candidate releases only after matching commit and independent confirmation",async()=>{
 const f=fixture();const result=await retrieveWithAtomicAuthority({request,sessionHandle,server:f.server,clock:()=>time});
 assert.equal(result.state,"candidate_retrieval");assert.equal(result.citations.length,1);assert.equal(f.verified(),1);assert.equal(result.productionAccepted,false);
});
test("unbound, revoked, rolled back, mismatched and stale authority never return excerpts",async()=>{
 assert.equal((await retrieveWithAtomicAuthority({request,sessionHandle})).state,"abstain");
 for(const mode of ["revoked","rollback","wrong-binding","session-revoked","rights-revoked"]){
  const f=fixture(mode);const result=await retrieveWithAtomicAuthority({request,sessionHandle,server:f.server,clock:()=>time});
  assert.equal(result.state,"abstain",mode);assert.deepEqual(result.citations,[]);
 }
});
