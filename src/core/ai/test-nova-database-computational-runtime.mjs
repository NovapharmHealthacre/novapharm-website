import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SqliteProvider} from '../../data/providers/sqlite.mjs';
import {createDatabaseComputationalAudit,createDatabaseComputationalRuntime} from './nova-database-computational-runtime.mjs';
const approval=Object.freeze({verifiedServerSide:true,independentReviewAccepted:true,atomicAuditAccepted:true,computationalAuthorityAccepted:true,syntheticOnly:true,productionAccepted:false,reviewRevision:'fixture-review-1'});
const op='cpu.matrix.reference',scope='intelligence:research';
const event=Object.freeze({eventId:'12345678-1234-4234-8234-123456789abc',stage:'preflight',operation:op,principalId:'principal1',workspaceId:'workspace1',authorityRevision:'session1',mode:'synthetic-reference',resultBodyStored:false,productionAccepted:false});
const completed={...event,stage:'completed',telemetry:{childElapsedMs:1,elapsedMs:2,backend:'python_cpu'}};
const schema=readFileSync(new URL('../../../database/schema.sql',import.meta.url),'utf8').match(/CREATE TABLE IF NOT EXISTS audit_logs\s*\([\s\S]*?\);/u)?.[0];
assert.ok(schema,'existing audit table schema required');
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'nova-existing-audit-'));
  const path=join(dir,'audit.sqlite');
  const provider=new SqliteProvider({DATABASE_PATH:path});
  provider.raw=new DatabaseSync(path);
  provider.raw.exec('PRAGMA synchronous=FULL; '+schema);
  t.after(async()=>{await provider.close();rmSync(dir,{recursive:true,force:true});});
  const rows=()=>provider.raw.prepare('SELECT * FROM audit_logs ORDER BY id').all();
  return {provider,path,rows};
}
const sinkFor=(provider,extra={})=>createDatabaseComputationalAudit({enabled:true,approval,provider,clock:()=>1234,...extra});
test('database binding default-off and independent review required',async()=>{
  assert.throws(()=>createDatabaseComputationalAudit(),{code:'database_runtime_disabled'});
  assert.throws(()=>createDatabaseComputationalAudit({enabled:true,approval:{...approval,independentReviewAccepted:false}}),{code:'database_runtime_not_approved'});
  await assert.rejects(createDatabaseComputationalRuntime().execute({operation:op},{}),{code:'runtime_disabled'});
});
test('existing SQLite audit table atomic insert and durable reopen',async t=>{
  const f=fixture(t),sink=sinkFor(f.provider);
  await sink(event);await sink(completed);
  const db=new DatabaseSync(f.path,{readOnly:true});
  try {
    const rows=db.prepare('SELECT * FROM audit_logs ORDER BY id').all();
    assert.equal(rows.length,2);
    for(const row of rows){
      const details=JSON.parse(row.details_json);
      assert.match(details.digest,/^[a-f0-9]{64}$/);
      assert.equal(details.record.resultBodyStored,false);
      assert.equal(Object.hasOwn(details.record,'result'),false);
    }
  }finally{db.close();}
});
test('duplicates and concurrent duplicate insert never acknowledge twice',async t=>{
  const f=fixture(t),sink=sinkFor(f.provider);
  const outcomes=await Promise.allSettled([sink(event),sink(event)]);
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(f.rows().length,1);
  await sink(completed);
  await assert.rejects(sink(completed),{code:'audit_unavailable'});
  assert.equal(f.rows().length,2);
});
test('completion requires existing same-session preflight and chronological order',async t=>{
  const f=fixture(t),sink=sinkFor(f.provider);
  await assert.rejects(sink(completed));
  assert.equal(f.rows().length,0);
  await sink(event);
  for(const change of [{workspaceId:'other'},{principalId:'other'},{authorityRevision:'other'},{operation:'model.lifecycle.reference'}])
    await assert.rejects(sink({...completed,...change}),{code:'audit_preflight_mismatch'});
  await assert.rejects(sinkFor(f.provider,{clock:()=>1233})(completed),{code:'audit_preflight_mismatch'});
  assert.equal(f.rows().length,1);
});
test('transaction rollback never acknowledges',async t=>{
  const f=fixture(t),provider={transaction:work=>f.provider.transaction(async tx=>{await work(tx);throw Error('simulated rollback');})};
  await assert.rejects(sinkFor(provider)(event));
  assert.equal(f.rows().length,0);
});
test('abort after commit denies acknowledgement without erasing record',async t=>{
  const f=fixture(t),controller=new AbortController();
  const provider={transaction:async work=>{const r=await f.provider.transaction(work);controller.abort();return r;}};
  await assert.rejects(sinkFor(provider)(event,controller.signal),{code:'audit_cancelled'});
  assert.equal(f.rows().length,1);
});
const session=Object.freeze({verifiedServerSide:true,mfaVerified:true,principalId:'principal1',workspaceId:'workspace1',sessionRevision:'session1',accessScopes:[scope]});
const context=Object.freeze({fixture:true});
const grant=i=>({verifiedServerSide:true,approved:true,revoked:false,mfaVerified:true,scope,syntheticOnly:true,productionAccepted:false,reviewRevision:approval.reviewRevision,principalId:i.principalId,workspaceId:i.workspaceId,sessionRevision:i.authorityRevision,operation:i.operation,expiresAt:9999});
const runtime=(provider,extra={})=>createDatabaseComputationalRuntime({enabled:true,approval,provider,clock:()=>1234,
  pythonExecutable:process.env.NOVA_TEST_PYTHON,rustExecutable:process.env.NOVA_TEST_RUST,
  resolveSession:async c=>c===context?session:null,loadCurrentGrant:async i=>grant(i),...extra});
test('medicine-search, founder read-only and missing MFA do not authorize computation',async t=>{
  const f=fixture(t);
  for(const s of [{...session,accessScopes:['medicine-search']},{...session,accessScopes:['founder-shell-read-only']},{...session,mfaVerified:false}]){
    const r=runtime(f.provider,{resolveSession:async()=>s});
    await assert.rejects(r.execute({operation:op},context),{code:'authority_denied'});
  }
  assert.equal(f.rows().length,0);
});
test('current grant rejects cross-workspace, stale session, wrong operation, expired and revoked decisions',async t=>{
  const f=fixture(t);
  for(const change of [{workspaceId:'other'},{sessionRevision:'other'},{operation:'other'},{expiresAt:1234},{revoked:true},{reviewRevision:'other'}]){
    const r=runtime(f.provider,{loadCurrentGrant:async i=>({...grant(i),...change})});
    await assert.rejects(r.execute({operation:op},context),{code:'authority_denied'});
  }
  assert.equal(f.rows().length,0);
});
test('actual Python and compiled Rust execute through database and authority composition',async t=>{
  assert.ok(process.env.NOVA_TEST_PYTHON&&process.env.NOVA_TEST_RUST,'real workers required');
  const f=fixture(t),r=runtime(f.provider);
  const a=await r.execute({operation:op},context),b=await r.execute({operation:'rust.spend.reference'},context);
  assert.equal(a.result.operations,210);assert.equal(b.result.total_minor,360);
  assert.equal(r.metrics().released,2);assert.equal(f.rows().length,4);
});
