import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createAtlasRetrievalAuthority } from "../src/data/atlas-governed-retrieval-authority.mjs";
import { retrieveWithAtomicAuthority } from "../apps/portal/lib/atomic-retrieval-authority.mjs";

const time=Date.parse("2026-12-04T00:00:00.000Z"), medicineId="medicine-"+"a".repeat(32);
const request={module:"evidence",medicineId,limit:1},sessionHandle="controlled-session-handle";
function fixture(mode="ok") {
  const context={subjectId:"board-user",tenantId:"tenant-a",active:true,mfaVerified:true,purpose:"internal-research",modules:["evidence"]};
  const row={evidenceId:"evidence-1",sourceId:"source-1",tenantId:"tenant-a",medicineId,module:"evidence",observedAt:"2026-12-03T00:00:00.000Z",text:"Controlled fixture, not real medicine evidence.",sample:false,accepted:true,sha256:""};
  row.sha256=createHash("sha256").update(JSON.stringify([row.evidenceId,row.sourceId,row.tenantId,row.medicineId,row.module,row.observedAt,row.text])).digest("hex");
  const proof={receiptId:"receipt-1",verifierId:"verifier-a",approverId:"approver-b",sourceId:row.sourceId,evidenceId:row.evidenceId,sha256:row.sha256,tenantId:row.tenantId,medicineId,module:"evidence",purpose:"internal-research",rightsApproved:true,revoked:false,testFixture:false,verifiedAt:row.observedAt,expiresAt:"2026-12-05T00:00:00.000Z"};
  const sf={key:"session-fence",revision:"revision-1",tenantId:"tenant-a"},rf={key:"rights-fence",revision:"revision-1",tenantId:"tenant-a"};
  let pending=null, durable=null, locked=[], committed=0, aborted=0, ended=0, transactions=0, receiptReads=0;
  const session={
    startTransaction(options){assert.equal(options.writeConcern.w,"majority");transactions++;},
    async commitTransaction(){if(mode==="commit-fail"||(mode==="final-commit-fail"&&transactions===2))throw Error("failed");if(transactions===1)durable=pending;committed++;},
    async abortTransaction(){pending=null;aborted++;},
    async endSession(){ended++;}
  };
  const fences={
    async updateOne(filter,update,options){
      assert.equal(options.session,session);assert.equal(options.upsert,false);
      assert.equal(update.$inc.retrieval_serial,1);locked.push(filter._id);
      const denied=filter._id===rf.key&&(mode==="fence-conflict"||(transactions===2&&["fence-revoked","final-fence-conflict"].includes(mode)));return {acknowledged:true,matchedCount:denied?0:1,modifiedCount:denied?0:1};
    },
    async findOne(filter,options){assert.equal(options.readConcern.level,"majority");return mode==="fence-revoked"&&filter._id===rf.key?null:filter;}
  };
  const audits={
    async insertOne(row,options){assert.equal(options.session,session);pending=structuredClone(row);return {acknowledged:mode!=="audit-fail",insertedId:"mock-id"};},
    async findOne(filter,options){if(options.session)assert.equal(options.session,session);else assert.equal(options.readConcern.level,"majority");if(mode==="missing-audit")return null;const found=durable&&Object.entries(filter).every(([k,v])=>durable[k]===v)?structuredClone(durable):null;if(found&&mode==="tampered-receipt-scope")found.receipt_checks[0].scope.medicineId="medicine-"+"b".repeat(32);if(found&&mode==="changed-audit"&&options.session)found.recorded_at="changed";return found;}
  };
  const database={databaseName:"novapharm_intelligence_production",collection:name=>name==="npi_audit_events"?audits:fences};
  const config={client:{startSession:()=>session},database,enabled:true,clock:()=>time,
    resolveVerifiedSession:async(handle,options)=>{
      assert.equal(handle,sessionHandle);
      return {context:{...context,active:!(mode==="session-revoked"&&committed>0)},fence:sf};
    },
    readAcceptedCandidates:async(scope,options)=>{assert.equal(scope.tenantId,"tenant-a");assert.equal(options.session,session);return [row];},
    resolveSignedReceipt:async(scope,options)=>{receiptReads++;return {proof:{...proof,revoked:mode==="rights-revoked"&&transactions===2},fence:mode==="changed-rights-revision"&&receiptReads>1?{...rf,revision:"revision-2"}:rf};}};
  return {config,stats:()=>({durable,locked,committed,aborted,ended})};
}
test("disabled adapter refuses construction",()=>{
  assert.throws(()=>createAtlasRetrievalAuthority({...fixture().config,enabled:false}));
});
test("transaction fences both authority and rights, writes scoped audit, and majority reads it back",async()=>{
  const f=fixture(),server=createAtlasRetrievalAuthority(f.config);
  const result=await retrieveWithAtomicAuthority({request,sessionHandle,server,clock:()=>time});
  assert.equal(result.state,"candidate_retrieval");assert.equal(result.citations.length,1);assert.equal(result.productionAccepted,false);
  const stats=f.stats();assert.deepEqual(stats.locked,["session-fence","rights-fence","session-fence","rights-fence"]);assert.equal(stats.committed,2);assert.equal(stats.ended,2);
  assert.equal(stats.durable.action,"medicine_evidence.governed_retrieval");
  assert.equal(JSON.stringify(stats.durable).includes(sessionHandle),false);
  assert.equal(JSON.stringify(stats.durable).includes(result.citations[0].excerpt),false);
});
test("failed lock, audit or commit cannot release evidence",async()=>{
  for(const mode of ["fence-conflict","audit-fail","commit-fail","changed-rights-revision"]){
    const f=fixture(mode),server=createAtlasRetrievalAuthority(f.config);
    const result=await retrieveWithAtomicAuthority({request,sessionHandle,server,clock:()=>time});
    assert.equal(result.state,"abstain",mode);assert.deepEqual(result.citations,[]);assert.equal(f.stats().committed,0);assert.equal(f.stats().aborted,1);assert.equal(f.stats().durable,null);
  }
});
test("missing durable audit or post-commit revocations cannot release evidence",async()=>{
  for(const mode of ["missing-audit","fence-revoked","rights-revoked","session-revoked","final-fence-conflict","final-commit-fail","tampered-receipt-scope","changed-audit"]){
    const f=fixture(mode),server=createAtlasRetrievalAuthority(f.config);
    const result=await retrieveWithAtomicAuthority({request,sessionHandle,server,clock:()=>time});
    assert.equal(result.state,"abstain",mode);assert.deepEqual(result.citations,[]);assert.equal(f.stats().committed,1);
  }
});
