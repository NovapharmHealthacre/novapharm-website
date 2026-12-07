// Review-only composition over the existing database provider transaction API.
// No database initialization, migrations, credentials, routes or external inference.
import {createHash} from 'node:crypto';
import {createComputationalAuditSink,createAuthenticatedComputationalRuntime} from './nova-computational-runtime.mjs';
const deny=code=>Object.assign(new Error(code),{code});
const hash=value=>createHash('sha256').update(value).digest('hex');
const checkSignal=signal=>{if(signal?.aborted)throw deny('audit_cancelled');};
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u.test(value);
const scope='intelligence:research';
function requireApproval(approval) {
  if(approval?.verifiedServerSide!==true||approval.independentReviewAccepted!==true||
    approval.atomicAuditAccepted!==true||approval.computationalAuthorityAccepted!==true||
    approval.syntheticOnly!==true||approval.productionAccepted!==false||
    !id(approval.reviewRevision))throw deny('database_runtime_not_approved');
}
// Inject an independently reviewed, dedicated provider connection. Never use
// database.mjs's ambient/nestable transaction wrapper: acknowledgement must
// follow the actual outer COMMIT. The provider owns transaction isolation.
export function createDatabaseComputationalAudit({enabled=false,approval,provider,clock=Date.now}={}) {
  if(enabled!==true)throw deny('database_runtime_disabled');
  requireApproval(approval);
  if(typeof provider?.transaction!=='function')throw deny('database_provider_required');
  const insertIfAbsent=async ({key,digest,record},signal)=>{
    checkSignal(signal);
    // Only the strict existing computational sink invokes this callback.
    if(key!=='compute:'+record.eventId+':'+record.stage||digest!==hash(JSON.stringify(record)))
      throw deny('audit_entry_invalid');
    const accepted=await provider.transaction(async tx=>{
      checkSignal(signal);
      if(typeof tx?.insertIgnore!=='function'||typeof tx?.one!=='function')throw deny('database_transaction_required');
      if(record.stage==='completed'){
        const preKey='compute:'+record.eventId+':preflight';
        const pre=await tx.one('SELECT id, actor, action, entity_type, entity_id, correlation_id, details_json FROM audit_logs WHERE id = ?',[preKey]);
        checkSignal(signal);
        let detail;
        try {detail=JSON.parse(pre?.details_json);} catch {throw deny('audit_preflight_missing');}
        const prior=detail?.record;
        if(pre?.id!==preKey||pre.actor!==record.principalId||pre.action!=='nova.compute.preflight'||
          pre.entity_type!=='nova_computation'||pre.entity_id!==record.workspaceId||pre.correlation_id!==record.eventId||
          !prior||detail.digest!==hash(JSON.stringify(prior))||prior.stage!=='preflight'||
          ['eventId','operation','principalId','workspaceId','authorityRevision','mode','resultBodyStored','productionAccepted'].some(k=>prior[k]!==record[k])||
          !Number.isSafeInteger(prior.recordedAt)||prior.recordedAt>record.recordedAt)throw deny('audit_preflight_mismatch');
      }
      const result=await tx.insertIgnore('audit_logs',{
        id:key,actor:record.principalId,action:'nova.compute.'+record.stage,
        entity_type:'nova_computation',entity_id:record.workspaceId,correlation_id:record.eventId,
        before_hash:null,after_hash:null,details_json:JSON.stringify({digest,record}),
        occurred_at:new Date(record.recordedAt).toISOString()
      },['id']);
      checkSignal(signal);
      return Number(result?.changes)===1;
    });
    // Provider.transaction returns only after the outer commit. A cancelled
    // call may have committed: deny release, preserve record for reconciliation.
    checkSignal(signal);
    return {committed:accepted===true,key,digest};
  };
  return createComputationalAuditSink({enabled:true,insertIfAbsent,clock});
}
// Server-owned session and grant readers are independently approved inputs.
// Existing medicine-search and founder-read-only scopes are not compute grants.
export function createDatabaseComputationalRuntime({
  enabled=false,approval,provider,pythonExecutable,rustExecutable,resolveSession,loadCurrentGrant,clock=Date.now
}={}) {
  if(enabled!==true)return Object.freeze({execute:async()=>{throw deny('runtime_disabled');}});
  requireApproval(approval);
  const reviewRevision=approval.reviewRevision;
  if(typeof resolveSession!=='function'||typeof loadCurrentGrant!=='function'||typeof clock!=='function')
    throw deny('authority_dependency_required');
  const recordAudit=createDatabaseComputationalAudit({enabled:true,approval,provider,clock});
  const resolveIdentity=async (context,signal)=>{
    const s=await resolveSession(context,signal);
    if(signal?.aborted||s?.verifiedServerSide!==true||s.mfaVerified!==true||
      !id(s.principalId)||!id(s.workspaceId)||!id(s.sessionRevision)||
      !Array.isArray(s.accessScopes)||!s.accessScopes.includes(scope))return null;
    return Object.freeze({verified:true,mfaVerified:true,principalId:s.principalId,
      workspaceId:s.workspaceId,sessionRevision:s.sessionRevision,accessScopes:Object.freeze([scope])});
  };
  const verifyCurrentAuthority=async (identity,signal)=>{
    const g=await loadCurrentGrant(identity,signal),now=clock();
    return !signal?.aborted&&Number.isSafeInteger(now)&&now>=0&&
      g?.verifiedServerSide===true&&g.approved===true&&g.revoked===false&&g.mfaVerified===true&&
      g.scope===scope&&g.syntheticOnly===true&&g.productionAccepted===false&&
      g.reviewRevision===reviewRevision&&g.principalId===identity.principalId&&
      g.workspaceId===identity.workspaceId&&g.sessionRevision===identity.authorityRevision&&
      g.operation===identity.operation&&Number.isSafeInteger(g.expiresAt)&&g.expiresAt>now;
  };
  return createAuthenticatedComputationalRuntime({enabled:true,pythonExecutable,rustExecutable,
    resolveIdentity,verifyCurrentAuthority,recordAudit});
}
