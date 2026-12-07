import { createPublicKey, randomUUID, verify } from "node:crypto";
import { request } from "node:https";
import { createNovaPrivateBindings, createNovaAuthenticatedQuestionBoundary } from "./nova-private-bindings.mjs";

const deny=()=>Object.assign(new Error("NOVA external authority unavailable or denied"),{code:"nova_external_authority_denied"});
const ID=/^[A-Za-z0-9][A-Za-z0-9._:/-]{1,127}$/u;
const SHA=/^[a-f0-9]{64}$/u;
const purposes=new Set(["nova-inference","nova-evidence-admission","nova-source-right","nova-atlas-session","nova-medicine-authority","nova-normalized-lineage","nova-normalized-resource-right","nova-normalized-snapshot"]);
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const scopeKeys=["principalId","workspaceId","sessionRevision","purpose","subjectSha256"];
const validScope=x=>[x.principalId,x.workspaceId,x.sessionRevision].every(v=>typeof v==="string"&&ID.test(v))&&
  purposes.has(x.purpose)&&typeof x.subjectSha256==="string"&&SHA.test(x.subjectSha256);
const revocationKeys=[...scopeKeys,"decisionId","nonce","current","issuedAt","expiresAt"];
export function novaRevocationSigningBytes(payload) {
  if(!exact(payload,revocationKeys))throw deny();
  return Buffer.from(JSON.stringify(revocationKeys.map(k=>[k,payload[k]])),"utf8");
}
// The private endpoints and mTLS material must come from independently reviewed
// server configuration, never a browser or model request.
function endpoint(raw) {
  const u=new URL(raw);
  if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||!u.hostname.includes(".")||
     u.hostname.endsWith(".local")||/^\d+(?:\.\d+){3}$/u.test(u.hostname)||u.hostname.startsWith("["))
    throw deny();
  return u;
}
export function createNovaAuthorityHttpsTransport({enabled=false,receiptUrl,revocationUrl,ca,cert,key}={}) {
  if(enabled!==true||![ca,cert,key].every(x=>(typeof x==="string"||Buffer.isBuffer(x))&&x.length>0))throw deny();
  const urls={receipt:endpoint(receiptUrl),revocation:endpoint(revocationUrl)};
  if(urls.receipt.href===urls.revocation.href)throw deny();
  return async function send(kind,payload) {
    if(!Object.hasOwn(urls,kind))throw deny();
    const body=Buffer.from(JSON.stringify(payload));
    return new Promise((resolve,reject)=>{
      const req=request(urls[kind],{method:"POST",ca,cert,key,rejectUnauthorized:true,
        minVersion:"TLSv1.2",agent:false,signal:AbortSignal.timeout(4000),
        headers:{"content-type":"application/json","accept":"application/json","content-length":body.length}},res=>{
        // Native HTTPS does not follow redirects. No fallback on transport failure.
        if(res.statusCode!==200||!/^application\/json(?:\s*;|$)/iu.test(res.headers["content-type"]??"")){
          res.resume(); reject(deny()); return;
        }
        const chunks=[];let size=0;
        res.on("data",chunk=>{size+=chunk.length;if(size>16384){res.destroy(deny());reject(deny());}else chunks.push(chunk);});
        res.on("error",()=>reject(deny()));
        res.on("end",()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{reject(deny());}});
      });
      req.on("error",()=>reject(deny()));
      req.end(body);
    });
  };
}
// Independent revocation key, signed exact scope, fresh nonce, bounded validity.
// No unsigned "current:true" response can authorize egress.
export function createNovaExternalAuthority({enabled=false,approvalPublicKeyPem,revocationPublicKeyPem,transport,clock=Date.now}={}) {
  if(enabled!==true||typeof transport!=="function"||typeof clock!=="function")throw deny();
  const approvalKey=createPublicKey(approvalPublicKeyPem),revocationKey=createPublicKey(revocationPublicKeyPem);
  if(approvalKey.asymmetricKeyType!=="ed25519"||revocationKey.asymmetricKeyType!=="ed25519"||
      approvalKey.export({type:"spki",format:"der"}).equals(revocationKey.export({type:"spki",format:"der"})))throw deny();
  async function fetchReceipt(scope) {
    if(!exact(scope,scopeKeys)||!validScope(scope))throw deny();
    return transport("receipt",Object.freeze({...scope}));
  }
  async function checkCurrent(scope) {
    try {
      if(!exact(scope,[...scopeKeys,"decisionId"])||!validScope(scope)||typeof scope.decisionId!=="string"||!ID.test(scope.decisionId))return false;
      // Capture the exact scope once; caller changes during the network await cannot retarget a signed decision.
      const requestedScope=Object.freeze({...scope});
      const nonce=randomUUID(),before=clock();
      if(!Number.isSafeInteger(before)||before<0)return false;
      const response=await transport("revocation",Object.freeze({...requestedScope,nonce}));
      if(!exact(response,["payload","signature"])||!exact(response.payload,revocationKeys))return false;
      const p=response.payload,after=clock();
      if(!Number.isSafeInteger(after)||after<before||after-before>4000||
         !Number.isSafeInteger(p.issuedAt)||!Number.isSafeInteger(p.expiresAt)||
         p.issuedAt<before||p.issuedAt>after||p.expiresAt<=after||p.expiresAt-p.issuedAt>10000||
         p.current!==true||p.nonce!==nonce||![...scopeKeys,"decisionId"].every(k=>p[k]===requestedScope[k])||
         typeof response.signature!=="string"||!/^[A-Za-z0-9_-]{86}$/u.test(response.signature))return false;
      return verify(null,novaRevocationSigningBytes(p),revocationKey,Buffer.from(response.signature,"base64url"));
    }catch{return false;}
  }
  return Object.freeze({fetchReceipt,checkCurrent});
}
// Production service construction remains independently authorized. This
// composition never creates an endpoint, credential, database or paid call.
export function createNovaExternallyBoundPrivateRuntime({enabled=false,authorityConfig,...bindings}={}) {
  if(enabled!==true||!authorityConfig)throw deny();
  const transport=createNovaAuthorityHttpsTransport({...authorityConfig,enabled:true});
  const authority=createNovaExternalAuthority({...authorityConfig,enabled:true,transport});
  return createNovaPrivateBindings({...bindings,enabled:true,publicKeyPem:authorityConfig.approvalPublicKeyPem,
    fetchReceipt:authority.fetchReceipt,checkCurrent:authority.checkCurrent});
}


// Private Fetch Request handler candidate. Host must install independent
// request admission (CSRF/origin or native bearer policy), live session
// verification, rate limiting and trusted runtime bindings. Never mount by default.
export function createNovaPrivateQuestionHandler({enabled=false,authorizeRequest,resolveSession,createRuntime}={}){
  if(enabled!==true||[authorizeRequest,resolveSession,createRuntime].some(f=>typeof f!=="function"))throw deny();
  const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{
    "content-type":"application/json; charset=utf-8","cache-control":"no-store, private",
    "x-content-type-options":"nosniff","vary":"Authorization, Cookie"}});
  const fail=(status)=>json(status,{error:"NOVA private request unavailable"});
  return async function handle(req){
    if(!(req instanceof Request))return fail(400);
    if(req.method!=="POST")return new Response(null,{status:405,headers:{allow:"POST","cache-control":"no-store"}});
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/iu.test(req.headers.get("content-type")??"")||
       !["","identity"].includes(req.headers.get("content-encoding")??""))return fail(415);
    const declared=req.headers.get("content-length");
    if(declared!==null&&(!/^\d+$/u.test(declared)||Number(declared)>4096))return fail(413);
    let reader;
    try{
      if(req.signal.aborted||await authorizeRequest(req)!==true)return fail(403);
      if(!req.body)return fail(400);
      reader=req.body.getReader();
      const chunks=[];let total=0;
      while(true){
        if(req.signal.aborted)throw deny();
        const {done,value}=await reader.read();
        if(done)break;
        total+=value.byteLength;
        if(total>4096){await reader.cancel();return fail(413);}
        chunks.push(Buffer.from(value));
      }
      let body;
      try{body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));}
      catch{return fail(400);}
      // Recheck admission and session before composing the runtime and before
      // releasing the draft. Only the existing governed runtime may answer.
      const boundary=createNovaAuthenticatedQuestionBoundary({enabled:true,
        resolveSession:async()=>{
          if(req.signal.aborted||await authorizeRequest(req)!==true)throw deny();
          return resolveSession(req);
        },createRuntime});
      const result=await boundary(body);
      if(req.signal.aborted)return fail(403);
      return json(200,result);
    }catch{return fail(403);}
    finally{if(reader){try{reader.releaseLock();}catch{}}}
  };
}

// Concrete server composition: no request-provided configuration or grants.
// Still a factory, not a registered route or activation.
export function createNovaExternallyBoundQuestionHandler({enabled=false,authorizeRequest,resolveSession,runtimeConfig}={}){
  if(enabled!==true||!runtimeConfig||typeof runtimeConfig!=="object"||Array.isArray(runtimeConfig))throw deny();
  const config=Object.freeze({...runtimeConfig});
  return createNovaPrivateQuestionHandler({enabled:true,authorizeRequest,resolveSession,
    createRuntime:identity=>createNovaExternallyBoundPrivateRuntime({...config,identity,enabled:true})});
}
