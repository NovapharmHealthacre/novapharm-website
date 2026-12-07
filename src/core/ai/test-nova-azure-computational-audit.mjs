// Actual existing provider, simulated driver only. Never connects to Azure.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AzureSqlProvider} from '../../data/providers/azure-sql.mjs';
import {createDatabaseComputationalAudit} from './nova-database-computational-runtime.mjs';
const approval=Object.freeze({verifiedServerSide:true,independentReviewAccepted:true,atomicAuditAccepted:true,computationalAuthorityAccepted:true,syntheticOnly:true,productionAccepted:false,reviewRevision:'fixture-review-1'});
const event=Object.freeze({eventId:'12345678-1234-4234-8234-123456789abc',stage:'preflight',operation:'cpu.matrix.reference',principalId:'principal1',workspaceId:'workspace1',authorityRevision:'session1',mode:'synthetic-reference',resultBodyStored:false,productionAccepted:false});
const completed={...event,stage:'completed',telemetry:{childElapsedMs:1,elapsedMs:2,backend:'python_cpu'}};
function fixture({commitFails=false}={}){
  const rows=new Map(),trace=[],pool={connected:true};
  class Transaction{
    constructor(actual){assert.equal(actual,pool);this.pending=new Map();}
    async begin(level){assert.equal(level,'serializable');trace.push('begin');}
    request(){
      const params=[];
      return {input:(key,val)=>{assert.equal(key,'p'+params.length);params.push(val);},
        query:async sql=>{
          if(sql.startsWith('SELECT id, actor')){
            assert.match(sql,/WHERE id = @p0$/u);assert.equal(params.length,1);
            trace.push('read');return {recordset:[rows.get(params[0])].filter(Boolean)};
          }
          assert.match(sql,/^MERGE \[audit_logs\] WITH \(HOLDLOCK\)/u);
          assert.match(sql,/target\.\[id\] = source\.\[id\]/u);
          assert.doesNotMatch(sql,/WHEN MATCHED THEN UPDATE/u);
          assert.match(sql,/WHEN NOT MATCHED THEN INSERT/u);
          assert.equal(params.length,10);trace.push('insert');
          if(rows.has(params[0])||this.pending.has(params[0]))return {rowsAffected:[0]};
          const keys=['id','actor','action','entity_type','entity_id','correlation_id','before_hash','after_hash','details_json','occurred_at'];
          this.pending.set(params[0],Object.fromEntries(keys.map((k,i)=>[k,params[i]])));
          return {rowsAffected:[1]};
        }};
    }
    async commit(){trace.push('commit');if(commitFails)throw Error('fixture commit failure');for(const [k,v] of this.pending)rows.set(k,v);}
    async rollback(){trace.push('rollback');this.pending.clear();}
  }
  const provider=new AzureSqlProvider({}, {connectionOptions:{fixtureOnly:true}});
  provider.pool=pool;provider.driver={Transaction,ISOLATION_LEVEL:{SERIALIZABLE:'serializable'}};
  const sink=createDatabaseComputationalAudit({enabled:true,approval,provider,clock:()=>1234});
  return {sink,trace,rows};
}
test('Azure provider uses serializable transaction and parameterized insert-only MERGE',async()=>{
  const {sink,rows,trace}=fixture();
  const a=await sink(event);
  assert.equal(a.committed,true);
  assert.deepEqual(trace,['begin','insert','commit']);
  assert.equal(rows.size,1);
  const b=await sink(completed);
  assert.equal(b.committed,true);
  assert.deepEqual(trace.slice(3),['begin','read','insert','commit']);
  assert.equal(rows.size,2);
  assert.equal(rows.get('compute:'+event.eventId+':completed').entity_id,'workspace1');
});
test('Azure provider duplicate and mismatched session cannot acknowledge',async()=>{
  const {sink,rows,trace}=fixture();await sink(event);
  await assert.rejects(sink(event),{code:'audit_unavailable'});
  await assert.rejects(sink({...completed,authorityRevision:'different'}),{code:'audit_preflight_mismatch'});
  assert.equal(rows.size,1);assert.equal(trace.at(-1),'rollback');
});
test('Azure provider failed commit rolls back and never returns receipt',async()=>{
  const {sink,rows,trace}=fixture({commitFails:true});
  await assert.rejects(sink(event),/fixture commit failure/u);
  assert.deepEqual(trace,['begin','insert','commit','rollback']);assert.equal(rows.size,0);
});
