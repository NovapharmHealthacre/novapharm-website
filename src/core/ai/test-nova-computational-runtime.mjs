import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createComputationalRuntime} from './nova-computational-runtime.mjs';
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
