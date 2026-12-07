// Server-owned, default-off synthetic runtime. No route or production authority.
import { spawn } from 'node:child_process';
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
