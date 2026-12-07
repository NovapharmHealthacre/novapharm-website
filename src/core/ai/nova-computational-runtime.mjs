// Server-owned, default-off synthetic runtime. No route or production authority.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { realpathSync, statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
const script = fileURLToPath(new URL('../../../nova-core/science/computation_service.py', import.meta.url));
const operations = new Set(['pharmaceutical.reference','cpu.matrix.reference','model.lifecycle.reference','transformer.reference','quantum.learning.reference','quantum.chemistry.reference','quantum.benchmark.reference','quantum.vqe.reference','quantum.resources.reference','biology.alignment.reference']);
const rustOp = 'rust.spend.reference';
const deny = code => Object.assign(new Error(code), {code});
function executable(path) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw deny('trusted_executable_required');
  const resolved = realpathSync(path);
  if (!statSync(resolved).isFile()) throw deny('trusted_executable_required');
  return resolved;
}
function boundedCheck(check, authority, operation) {
  let timer;
  return Promise.race([
    Promise.resolve().then(() => check(authority, operation)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(deny('authority_timeout')), 1000); }),
  ]).finally(() => clearTimeout(timer));
}
function run(file, args, request) {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const child = spawn(file, args, {stdio:['pipe','pipe','pipe'], env:{LANG:'C',PYTHONUTF8:'1'}, shell:false});
    let chunks=[], bytes=0, error=null;
    const stop = code => { if (!error) { error=deny(code); child.kill('SIGKILL'); } };
    const timer=setTimeout(() => stop('execution_timeout'),5000);
    for (const [stream,keep] of [[child.stdout,true],[child.stderr,false]]) stream.on('data',chunk=>{
      bytes+=chunk.length;
      if(bytes>65536) stop('output_limit');
      else if(keep && !error) chunks.push(chunk);
    });
    child.on('error',()=>stop('execution_failed'));
    child.stdin.on('error',()=>stop('execution_failed'));
    child.on('close',code=>{
      clearTimeout(timer);
      if(error || code!==0) return reject(error || deny('execution_failed'));
      try {
        const response=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if(response.schema!==1 || response.operation!==request.operation || response.mode!==request.mode || response.production_accepted!==false || !Object.hasOwn(response,'result')) throw deny('invalid_response');
        resolve({response,childElapsedMs:performance.now()-started});
      } catch { reject(deny('invalid_response')); }
    });
    child.stdin.end(JSON.stringify(request));
  });
}
// Config and authority are trusted server inputs, never request JSON. No cloud or model dispatch.
export function createComputationalRuntime({enabled=false,pythonExecutable,rustExecutable,verifyCurrentAuthority}={}) {
  if(enabled!==true) return Object.freeze({execute:async()=>{throw deny('runtime_disabled');}});
  if(typeof verifyCurrentAuthority!=='function') throw deny('authority_dependency_required');
  const python=executable(pythonExecutable);
  const rust=rustExecutable===undefined?null:executable(rustExecutable);
  let active=0, completed=0, failed=0, rejected=0, elapsedMs=0;
  async function execute(operation, authority) {
    if(typeof operation!=='string' || !(operations.has(operation)||operation===rustOp && rust)) {rejected++;throw deny('unsupported_operation');}
    if(authority?.verified!==true || typeof authority.principalId!=='string' || typeof authority.workspaceId!=='string' || typeof authority.authorityRevision!=='string' || !Array.isArray(authority.accessScopes) || !authority.accessScopes.includes('intelligence:research')) {rejected++;throw deny('authority_denied');}
    const identity=Object.freeze({principalId:authority.principalId,workspaceId:authority.workspaceId,authorityRevision:authority.authorityRevision});
    if(active>=2) {rejected++;throw deny('runtime_busy');}
    active++;
    const start=performance.now();
    try {
      if(await boundedCheck(verifyCurrentAuthority,identity,operation)!==true) throw deny('authority_denied');
      const request={schema:1,operation,mode:'synthetic-reference'};
      const {response,childElapsedMs}=await run(operation===rustOp?rust:python,operation===rustOp?[]:['-I',script],request);
      if(await boundedCheck(verifyCurrentAuthority,identity,operation)!==true) throw deny('authority_revoked');
      completed++;
      return { ...response, telemetry:{childElapsedMs,elapsedMs:performance.now()-start,backend:operation===rustOp?'rust_cpu':'python_cpu'} };
    } catch(error) {failed++;throw error;}
    finally {elapsedMs+=performance.now()-start;active--;}
  }
  return Object.freeze({execute,metrics:()=>Object.freeze({active,completed,failed,rejected,elapsedMs})});
}

/**
 * Trusted-host composition, not a route or proof of a durable backend.
 * Resolver, verifier and audit sink must be independently reviewed server
 * dependencies. Requests carry only a fixed operation; no client identity,
 * credentials, provider or executable configuration is accepted.
 */
export function createAuthenticatedComputationalRuntime({
  enabled=false,pythonExecutable,rustExecutable,resolveIdentity,verifyCurrentAuthority,recordAudit
}={}) {
  if(enabled!==true) return Object.freeze({execute:async()=>{throw deny('runtime_disabled');}});
  if([resolveIdentity,verifyCurrentAuthority,recordAudit].some(fn=>typeof fn!=='function')) throw deny('host_dependencies_required');
  const idPattern=/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u;
  const validId=value=>typeof value==='string'&&idPattern.test(value);
  // Timeout is fail-closed; trusted dependencies must themselves honor cancellation.
  async function call(fn,value,code) {
    const controller=new AbortController();
    let timer;
    try {
      return await Promise.race([
        Promise.resolve().then(()=>fn(value,controller.signal)),
        new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(deny(code));},1000);})
      ]);
    } finally {clearTimeout(timer);}
  }
  const current=(identity,operation)=>call(verifyCurrentAuthority,Object.freeze({...identity,operation}),'authority_timeout');
  const runtime=createComputationalRuntime({enabled:true,pythonExecutable,rustExecutable,verifyCurrentAuthority:current});
  let admitted=0, released=0, hostFailed=0;
  async function execute(request,serverContext) {
    if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).length!==1||
       !Object.hasOwn(request,'operation')||typeof request.operation!=='string'||
       !(operations.has(request.operation)||(request.operation===rustOp&&rustExecutable!==undefined))) throw deny('unsupported_operation');
    if(admitted>=2) throw deny('runtime_busy');
    admitted++;
    try {
      const operation=request.operation;
      const resolved=await call(resolveIdentity,serverContext,'identity_timeout');
      if(resolved?.verified!==true||resolved.mfaVerified!==true||
         !validId(resolved.principalId)||!validId(resolved.workspaceId)||!validId(resolved.sessionRevision)||
         !Array.isArray(resolved.accessScopes)||!resolved.accessScopes.includes('intelligence:research')) throw deny('authority_denied');
      const identity=Object.freeze({principalId:resolved.principalId,workspaceId:resolved.workspaceId,authorityRevision:resolved.sessionRevision});
      const authority=Object.freeze({...identity,verified:true,accessScopes:Object.freeze(['intelligence:research'])});
      const eventId=randomUUID();
      async function audit(stage,telemetry) {
        const event=Object.freeze({eventId,stage,operation,...identity,mode:'synthetic-reference',
          resultBodyStored:false,productionAccepted:false,...(telemetry?{telemetry:Object.freeze({...telemetry})}:{})});
        const ack=await call(recordAudit,event,'audit_timeout');
        if(ack?.committed!==true||ack.eventId!==eventId||ack.stage!==stage) throw deny('audit_unavailable');
      }
      if(await current(identity,operation)!==true) throw deny('authority_denied');
      await audit('preflight');
      const result=await runtime.execute(operation,authority);
      // No result or request body is written; only bounded runtime metadata.
      await audit('completed',result.telemetry);
      if(await current(identity,operation)!==true) throw deny('authority_revoked');
      released++;
      return result;
    } catch(error) {hostFailed++;throw error;}
    finally {admitted--;}
  }
  return Object.freeze({execute,metrics:()=>Object.freeze({...runtime.metrics(),admitted,released,hostFailed})});
}

/**
 * Candidate adapter for a separately approved atomic, append-only audit store.
 * No cloud SDK, storage creation or write at construction. Store must enforce
 * insert-if-absent and acknowledge only after durable commit.
 */
export function createComputationalAuditSink({enabled=false,insertIfAbsent,clock=Date.now}={}) {
  if(enabled!==true||typeof insertIfAbsent!=='function'||typeof clock!=='function') throw deny('audit_sink_disabled');
  const id=/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u;
  const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
  const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
  const duration=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=60000;
  return async function recordAudit(event,signal) {
    const common=['eventId','stage','operation','principalId','workspaceId','authorityRevision','mode','resultBodyStored','productionAccepted'];
    const stage=event?.stage;
    if(!['preflight','completed'].includes(stage)||!exact(event,stage==='completed'?[...common,'telemetry']:common)||
      typeof event.eventId!=='string'||!uuid.test(event.eventId)||
      ![event.principalId,event.workspaceId,event.authorityRevision].every(x=>typeof x==='string'&&id.test(x))||
      !(operations.has(event.operation)||event.operation===rustOp)||event.mode!=='synthetic-reference'||
      event.resultBodyStored!==false||event.productionAccepted!==false) throw deny('audit_event_invalid');
    const at=clock();
    if(!Number.isSafeInteger(at)||at<0||signal?.aborted) throw deny('audit_unavailable');
    let telemetry;
    if(stage==='completed') {
      const t=event.telemetry;
      if(!exact(t,['childElapsedMs','elapsedMs','backend'])||!duration(t.childElapsedMs)||!duration(t.elapsedMs)||
        t.childElapsedMs>t.elapsedMs||t.backend!==(event.operation===rustOp?'rust_cpu':'python_cpu')) throw deny('audit_event_invalid');
      telemetry=Object.freeze({childElapsedMs:t.childElapsedMs,elapsedMs:t.elapsedMs,backend:t.backend});
    }
    const record=Object.freeze({eventId:event.eventId,stage,operation:event.operation,principalId:event.principalId,
      workspaceId:event.workspaceId,authorityRevision:event.authorityRevision,mode:event.mode,
      resultBodyStored:false,productionAccepted:false,recordedAt:at,...(telemetry?{telemetry}:{})});
    const key='compute:'+event.eventId+':'+stage;
    const digest=createHash('sha256').update(JSON.stringify(record)).digest('hex');
    const ack=await insertIfAbsent(Object.freeze({key,digest,record}),signal);
    if(signal?.aborted||!exact(ack,['committed','key','digest'])||ack.committed!==true||ack.key!==key||ack.digest!==digest) throw deny('audit_unavailable');
    return Object.freeze({committed:true,eventId:event.eventId,stage});
  };
}
