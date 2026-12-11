import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,openSync,writeSync,fsyncSync,closeSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createComputationalRuntime,createAuthenticatedComputationalRuntime,createComputationalAuditSink} from './nova-computational-runtime.mjs';
const authority={verified:true,principalId:'p1',workspaceId:'w1',authorityRevision:'r1',accessScopes:['intelligence:research']};
const op='cpu.matrix.reference';
function fixture(t,behavior='normal') {
  const dir=mkdtempSync(join(tmpdir(),'nova-runtime-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'worker');
  writeFileSync(file,`#!${process.execPath}\nlet s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{const q=JSON.parse(s);const behavior=${JSON.stringify(behavior)};if(behavior==='oversize'){process.stdout.write('x'.repeat(70000));return;}if(behavior==='invalid'){console.log('{}');return;}if(behavior==='slow'){setTimeout(()=>{},60000);return;}setTimeout(()=>console.log(JSON.stringify({...q,production_accepted:false,result:360})),30);});\n`,{mode:0o700});
  return file;
}
const make=(file,check=async()=>true,extra={})=>createComputationalRuntime({enabled:true,pythonExecutable:file,verifyCurrentAuthority:check,...extra});
test('default disabled',async()=>assert.rejects(createComputationalRuntime().execute(op,authority),{code:'runtime_disabled'}));
test('requires trusted absolute executable',()=>assert.throws(()=>make('python3'),{code:'trusted_executable_required'}));
test('valid execution and actual telemetry',async t=>{const r=make(fixture(t));const x=await r.execute(op,authority);assert.equal(x.result,360);assert.ok(x.telemetry.childElapsedMs>0);assert.equal(r.metrics().completed,1);assert.equal(r.metrics().active,0);});
test('deny unverified and unknown before spawn',async t=>{const r=make(fixture(t));await assert.rejects(r.execute(op,{...authority,verified:false}),{code:'authority_denied'});await assert.rejects(r.execute('hardware.run',authority),{code:'unsupported_operation'});assert.equal(r.metrics().rejected,2);});
test('denies revoked authority before release',async t=>{let checks=0;const r=make(fixture(t),async()=>++checks===1);await assert.rejects(r.execute(op,authority),{code:'authority_revoked'});assert.equal(r.metrics().failed,1);});
test('max two active requests; no queue',async t=>{const r=make(fixture(t));const a=r.execute(op,authority),b=r.execute(op,authority);await assert.rejects(r.execute(op,authority),{code:'runtime_busy'});await Promise.all([a,b]);assert.equal(r.metrics().completed,2);});
test('reject excessive output',async t=>{await assert.rejects(make(fixture(t,'oversize')).execute(op,authority),{code:'output_limit'});});
test('reject malformed response',async t=>{await assert.rejects(make(fixture(t,'invalid')).execute(op,authority),{code:'invalid_response'});});
test('kill timed out child and release slot',async t=>{const r=make(fixture(t,'slow'));await assert.rejects(r.execute(op,authority),{code:'execution_timeout'});assert.equal(r.metrics().active,0);});
test('authority timeout releases slot',async t=>{const r=make(fixture(t),()=>new Promise(()=>{}));await assert.rejects(r.execute(op,authority),{code:'authority_timeout'});assert.equal(r.metrics().active,0);});
test('Rust executable opt-in contract',async t=>{const file=fixture(t),r=make(file,async()=>true,{rustExecutable:file});const x=await r.execute('rust.spend.reference',authority);assert.equal(x.telemetry.backend,'rust_cpu');assert.equal(x.result,360);});
test('real parent Python service and Rust library', {skip:!process.env.NOVA_TEST_PYTHON||!process.env.NOVA_TEST_RUST}, async()=>{
  const r=make(process.env.NOVA_TEST_PYTHON,async()=>true,{rustExecutable:process.env.NOVA_TEST_RUST});
  const a=await r.execute(op,authority), b=await r.execute('rust.spend.reference',authority);
  assert.equal(a.result.operations,210);assert.equal(b.result.total_minor,360);assert.equal(r.metrics().completed,2);
  console.log(JSON.stringify({qualification:'real_workers',pythonChildMs:a.telemetry.childElapsedMs,rustChildMs:b.telemetry.childElapsedMs}));
});

const trustedSession=Object.freeze({hostSession:'fixture'});
const authenticatedIdentity=Object.freeze({verified:true,mfaVerified:true,principalId:'p1',workspaceId:'w1',sessionRevision:'r1',accessScopes:['intelligence:research']});
const makeHost=(file,extra={})=>createAuthenticatedComputationalRuntime({
  enabled:true,pythonExecutable:file,
  resolveIdentity:async ctx=>ctx===trustedSession?authenticatedIdentity:null,
  verifyCurrentAuthority:async id=>id.principalId==='p1'&&id.workspaceId==='w1'&&id.authorityRevision==='r1'&&typeof id.operation==='string',
  recordAudit:async e=>({committed:true,eventId:e.eventId,stage:e.stage}),...extra
});
test('authenticated host disabled and missing sink denied',async()=>{
  await assert.rejects(createAuthenticatedComputationalRuntime().execute({operation:op},trustedSession),{code:'runtime_disabled'});
  assert.throws(()=>createAuthenticatedComputationalRuntime({enabled:true}),{code:'host_dependencies_required'});
});
test('host denies client identity injection and absent MFA',async t=>{
  const r=makeHost(fixture(t),{resolveIdentity:async()=>({...authenticatedIdentity,mfaVerified:false})});
  await assert.rejects(r.execute({operation:op,authority:authenticatedIdentity},trustedSession),{code:'unsupported_operation'});
  await assert.rejects(r.execute({operation:op},trustedSession),{code:'authority_denied'});
  assert.equal(r.metrics().completed,0);
});
test('host denies invalid or unrecognised session',async t=>{
  const r=makeHost(fixture(t));
  await assert.rejects(r.execute({operation:op},{}),{code:'authority_denied'});
  assert.equal(r.metrics().admitted,0);
});
test('preflight audit acknowledgement required before execution',async t=>{
  const r=makeHost(fixture(t),{recordAudit:async e=>({committed:true,eventId:'wrong-id',stage:e.stage})});
  await assert.rejects(r.execute({operation:op},trustedSession),{code:'audit_unavailable'});
  assert.equal(r.metrics().completed,0);
});
test('completion audit failure prevents result release',async t=>{
  const r=makeHost(fixture(t),{recordAudit:async e=>({committed:e.stage==='preflight',eventId:e.eventId,stage:e.stage})});
  await assert.rejects(r.execute({operation:op},trustedSession),{code:'audit_unavailable'});
  assert.equal(r.metrics().admitted,0);
});
test('revocation during completion audit prevents result release',async t=>{
  let allowed=true;
  const r=makeHost(fixture(t),{verifyCurrentAuthority:async()=>allowed,
    recordAudit:async e=>{if(e.stage==='completed')allowed=false;return {committed:true,eventId:e.eventId,stage:e.stage};}});
  await assert.rejects(r.execute({operation:op},trustedSession),{code:'authority_revoked'});
});
test('metadata-only audit survives close and reopen of fsync fixture',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'nova-audit-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const ledger=join(dir,'events.jsonl');
  const r=makeHost(fixture(t),{recordAudit:async e=>{
    const fd=openSync(ledger,'a',0o600);
    try {writeSync(fd,JSON.stringify(e)+'\n');fsyncSync(fd);} finally {closeSync(fd);}
    return {committed:true,eventId:e.eventId,stage:e.stage};
  }});
  const result=await r.execute({operation:op},trustedSession);
  assert.equal(result.result,360);
  const [pre,end]=readFileSync(ledger,'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(pre.stage,'preflight');assert.equal(end.stage,'completed');assert.equal(pre.eventId,end.eventId);
  assert.equal(end.resultBodyStored,false);assert.equal(end.productionAccepted,false);
  assert.equal(end.workspaceId,'w1');assert.ok(end.telemetry.childElapsedMs>0);
  assert.equal(Object.hasOwn(end,'result'),false);assert.equal(Object.hasOwn(end,'request'),false);
});
test('host admission limits include pending audit',async t=>{
  let release;const blocked=new Promise(resolve=>{release=resolve;});
  const r=makeHost(fixture(t),{recordAudit:async e=>{if(e.stage==='preflight')await blocked;return {committed:true,eventId:e.eventId,stage:e.stage};}});
  const a=r.execute({operation:op},trustedSession),b=r.execute({operation:op},trustedSession);
  try {await assert.rejects(r.execute({operation:op},trustedSession),{code:'runtime_busy'});} finally {release();}
  await Promise.all([a,b]);assert.equal(r.metrics().admitted,0);
});
test('authenticated composition uses actual Python and compiled Rust workers',{skip:!process.env.NOVA_TEST_PYTHON||!process.env.NOVA_TEST_RUST},async()=>{
  const events=[];
  const r=makeHost(process.env.NOVA_TEST_PYTHON,{rustExecutable:process.env.NOVA_TEST_RUST,
    recordAudit:async e=>{events.push(e);return {committed:true,eventId:e.eventId,stage:e.stage};}});
  const a=await r.execute({operation:op},trustedSession),b=await r.execute({operation:'rust.spend.reference'},trustedSession);
  assert.equal(a.result.operations,210);assert.equal(b.result.total_minor,360);
  assert.deepEqual(events.map(e=>e.stage),['preflight','completed','preflight','completed']);
});

const auditId='12345678-1234-4234-8234-123456789abc';
const auditBase=Object.freeze({eventId:auditId,stage:'preflight',operation:op,principalId:'p1',workspaceId:'w1',authorityRevision:'r1',mode:'synthetic-reference',resultBodyStored:false,productionAccepted:false});
const completion={...auditBase,stage:'completed',telemetry:{childElapsedMs:1,elapsedMs:2,backend:'python_cpu'}};
const atomicFixture=()=>{
  const rows=new Map();
  return {rows,insertIfAbsent:async entry=>{
    if(rows.has(entry.key))return {committed:false,key:entry.key,digest:entry.digest};
    rows.set(entry.key,entry);return {committed:true,key:entry.key,digest:entry.digest};
  }};
};
test('atomic audit sink defaults off',()=>assert.throws(()=>createComputationalAuditSink(),{code:'audit_sink_disabled'}));
test('audit sink rejects bodies, mismatched backend, invalid durations and extra fields',async()=>{
  const a=atomicFixture(),sink=createComputationalAuditSink({enabled:true,insertIfAbsent:a.insertIfAbsent});
  for(const event of [{...auditBase,result:'private'}, {...completion,telemetry:{...completion.telemetry,backend:'rust_cpu'}},
    {...completion,telemetry:{...completion.telemetry,childElapsedMs:3}}, {...completion,telemetry:{...completion.telemetry,elapsedMs:Infinity}},
    {...auditBase,eventId:'invalid'}, {...auditBase,productionAccepted:true}]) await assert.rejects(sink(event),{code:'audit_event_invalid'});
  assert.equal(a.rows.size,0);
});
test('atomic insert acknowledgement binds exact event key and digest',async()=>{
  const a=atomicFixture(),sink=createComputationalAuditSink({enabled:true,insertIfAbsent:a.insertIfAbsent,clock:()=>123});
  const pre=await sink(auditBase),end=await sink(completion);
  assert.deepEqual(pre,{committed:true,eventId:auditId,stage:'preflight'});
  assert.equal(end.stage,'completed');assert.equal(a.rows.size,2);
  const entry=a.rows.get('compute:'+auditId+':completed');
  assert.match(entry.digest,/^[a-f0-9]{64}$/);assert.equal(entry.record.recordedAt,123);
  await assert.rejects(sink(completion),{code:'audit_unavailable'});
  assert.equal(a.rows.size,2);
});
test('wrong digest or cancelled audit never acknowledges',async()=>{
  const sink=createComputationalAuditSink({enabled:true,insertIfAbsent:async e=>({committed:true,key:e.key,digest:'wrong'})});
  await assert.rejects(sink(auditBase),{code:'audit_unavailable'});
  const c=new AbortController();c.abort();
  await assert.rejects(sink(auditBase,c.signal),{code:'audit_unavailable'});
});
test('existing authenticated host composes atomic sink and tracks released results',async t=>{
  const a=atomicFixture(),r=makeHost(fixture(t),{recordAudit:createComputationalAuditSink({enabled:true,insertIfAbsent:a.insertIfAbsent})});
  const result=await r.execute({operation:op},trustedSession);
  assert.equal(result.result,360);assert.equal(a.rows.size,2);assert.equal(r.metrics().completed,1);
  assert.equal(r.metrics().released,1);assert.equal(r.metrics().hostFailed,0);
});
test('worker success does not count as released if completion acknowledgement fails',async t=>{
  const r=makeHost(fixture(t),{recordAudit:async e=>({committed:e.stage==='preflight',eventId:e.eventId,stage:e.stage})});
  await assert.rejects(r.execute({operation:op},trustedSession),{code:'audit_unavailable'});
  assert.equal(r.metrics().completed,1);assert.equal(r.metrics().released,0);assert.equal(r.metrics().hostFailed,1);
});
