// Server-only, read-only board candidate. Registry metadata is not admitted evidence.
const slugs=new Set(["medicine-search","medicine-overview","identity","evidence","observed-market","geography","market-structure","forecasts","signals","medicine-tape","supply-intelligence","regulatory-intelligence","pricing-reimbursement","tender-intelligence","portfolio","biotech-intelligence","capital-intelligence","decision-workspace","watchlists","alerts","reports","private-commercial"]);
const sourceId=/^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const count=n=>Number.isSafeInteger(n)&&n>=0;
const deny=(status,code)=>({status,body:{code,productionAccepted:false,decisionAuthority:false}});
function originFor(value,production,validationMode){
 try{
  const u=new URL(value);
  if(u.username||u.password||u.pathname!=="/"||u.search||u.hash)return null;
  if(validationMode)return u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname)?u.origin:null;
  if(u.protocol==="https:")return u.origin;
  if(!production&&u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname))return u.origin;
 }catch{}
 return null;
}
function board(user){
 return user&&typeof user.username==="string"&&user.username.trim().length>0&&["board","admin"].includes(user.accessType)&&user.mustChangePassword===false&&Array.isArray(user.accessScopes)&&user.accessScopes.some(s=>s==="board"||s==="admin");
}
function discardBody(body){
 // Release rejected responses without delaying the caller's unavailable result.
 if(body) void body.cancel().catch(()=>{});
}
async function boundedJson(response,max=524288){
 const mediaType=response.headers.get("content-type")?.split(";",1)[0]?.trim().toLowerCase();
 if(!response.body||mediaType!=="application/json"){
  discardBody(response.body);
  throw Error("Unexpected response");
 }
 const reader=response.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});let length=0,body="";
 try{
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max)throw Error("Oversize");body+=decoder.decode(value,{stream:true});}
  body+=decoder.decode();return JSON.parse(body);
 }catch(error){discardBody(reader);throw error;}finally{reader.releaseLock();}
}
export async function loadModuleEvidenceStatus({slug,cookieValue,apiOrigin,production=true,validationMode=false,enabled=false,verifySession,fetchImpl=globalThis.fetch}={}){
 if(!slugs.has(slug))return deny(400,"invalid_module");
 if(enabled!==true)return deny(503,"independent_activation_required");
 if(typeof cookieValue!=="string"||!/^[A-Za-z0-9_-]{16,128}\.[a-f0-9]{64}$/.test(cookieValue)||typeof verifySession!=="function")return deny(401,"session_required");
 const origin=originFor(apiOrigin,production,validationMode);if(!origin)return deny(503,"trusted_backend_unavailable");
 try{
  const user=await verifySession(cookieValue);if(!board(user))return deny(403,"board_required");
  const response=await fetchImpl(new URL("/api/v1/intelligence/readiness",origin),{method:"GET",headers:{Cookie:"np_session="+encodeURIComponent(cookieValue),Accept:"application/json"},cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(5000)});
  if(response.status!==200){discardBody(response.body);return deny(503,"registry_unavailable");}
  const data=await boundedJson(response), reg=data?.sourceRegister;
  if(data?.contract!=="novapharm.intelligence.release-readiness.v1"||data?.access!=="board-admin-only"||data?.production?.status!=="not-certified"||!reg||!count(reg.total)||typeof reg.truncated!=="boolean"||!Array.isArray(reg.sources)||reg.sources.length>500||reg.total<reg.sources.length||reg.truncated!==(reg.total>reg.sources.length))return deny(503,"invalid_registry_contract");
  const seen=new Set(),entries=[];
  for(const row of reg.sources){
   if(!row||typeof row.sourceId!=="string"||!sourceId.test(row.sourceId)||seen.has(row.sourceId)||typeof row.licenceRecorded!=="boolean"||!count(row.nonSampleAcceptedRuns)||!count(row.nonSampleAcceptedRows)||row.productionRightsCertified!==false)return deny(503,"invalid_registry_contract");
   seen.add(row.sourceId);entries.push({sourceId:row.sourceId,licenceRecorded:row.licenceRecorded,reportedNonSampleRuns:row.nonSampleAcceptedRuns,reportedNonSampleRows:row.nonSampleAcceptedRows,citationType:"registry-metadata-only",productionRightsCertified:false});
  }
  // Recheck the same revocable session before any result leaves this server.
  const current=await verifySession(cookieValue);if(!board(current)||current.username!==user.username)return deny(403,"session_no_longer_authorized");
  return {status:200,body:{contract:"npi.module-evidence-status.v1",module:slug,inventory:{total:reg.total,listed:entries.length,truncated:reg.truncated,sources:entries},evidenceStatus:"abstain_pending_independent_source_rights",sourceRightsCertified:false,tenantEvidenceReturned:false,productionAccepted:false,decisionAuthority:false}};
 }catch{return deny(503,"registry_unavailable");}
}
