import { PutItemCommand } from "@aws-sdk/client-dynamodb";
const ID=/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u;
const allowedModels=new Set(["openai.gpt-oss-120b-1:0","global.amazon.ergo-1.0"]);
const deny=()=>Object.assign(new Error("NOVA durable audit denied"),{code:"nova_durable_audit_denied"});
const valid=v=>typeof v==="string"&&ID.test(v);
const S=S=>({S});
const N=n=>({N:String(n)});
// Separate approved append-only table; no creation or writes at construction.
// Unique conditional insertion prevents silently overwriting an audit event.
export function createNovaDurableAudit({enabled=false,client,tableName,workspaceId,principalId,clock=Date.now}={}) {
  if(enabled!==true||typeof client?.send!=="function"||![tableName,workspaceId,principalId].every(valid))throw deny();
  return async function recordAudit(event) {
    if(!event||Object.keys(event).some(k=>!["id","modelId","tier","reservationId","stage"].includes(k))||
       !valid(event.id)||event.reservationId!==event.id||!allowedModels.has(event.modelId)||
       !["operational","advanced"].includes(event.tier)||!["preflight","completed"].includes(event.stage)||
       (event.tier==="operational")!==(event.modelId==="openai.gpt-oss-120b-1:0"))throw deny();
    const at=clock();
    if(!Number.isSafeInteger(at)||at<0)throw deny();
    const item={pk:S("audit:"+event.id+":"+event.stage),requestId:S(event.id),reservationId:S(event.reservationId),
      workspaceId:S(workspaceId),principalId:S(principalId),modelId:S(event.modelId),tier:S(event.tier),
      stage:S(event.stage),recordedAt:N(at),promptBodyStored:{BOOL:false},productionWriteAllowed:{BOOL:false}};
    await client.send(new PutItemCommand({TableName:tableName,Item:item,ConditionExpression:"attribute_not_exists(pk)"}));
    return {committed:true};
  };
}

// Separate question-level audit and metric events, using the same approved
// append-only audit table but independent keys. No model or answer bodies.
export function createNovaAnswerAuditSinks({enabled=false,client,tableName,workspaceId,principalId,sessionRevision,clock=Date.now}={}) {
  if(enabled!==true||typeof client?.send!=="function"||
     ![tableName,workspaceId,principalId,sessionRevision].every(valid))throw deny();
  const exact=(event,keys)=>event&&typeof event==="object"&&!Array.isArray(event)&&
    Object.keys(event).length===keys.length&&keys.every(k=>Object.hasOwn(event,k));
  const count=n=>Number.isSafeInteger(n)&&n>=1&&n<=8;
  const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/u.test(x);
  async function put(pk,fields) {
    const at=clock();
    if(!Number.isSafeInteger(at)||at<0)throw deny();
    await client.send(new PutItemCommand({TableName:tableName,ConditionExpression:"attribute_not_exists(pk)",
      Item:{pk:S(pk),workspaceId:S(workspaceId),principalId:S(principalId),sessionRevision:S(sessionRevision),
        recordedAt:N(at),promptBodyStored:{BOOL:false},answerBodyStored:{BOOL:false},...fields}}));
  }
  async function recordAudit(event) {
    if(!valid(event?.eventId)||event.workspaceId!==workspaceId||event.principalId!==principalId||
       !count(event.sourceCount)||event.promptBodyStored!==false)throw deny();
    const base={eventId:S(event.eventId),sourceCount:N(event.sourceCount)};
    if(event.action==="nova.medicine_answer.preflight") {
      if(!exact(event,["eventId","action","workspaceId","principalId","authorityRevision","medicineFingerprint",
        "sourceFingerprint","sourceCount","promptBodyStored"])||event.authorityRevision!==sessionRevision||
        !hash(event.medicineFingerprint)||!hash(event.sourceFingerprint))throw deny();
      await put("answer:"+event.eventId,{...base,action:S(event.action),
        medicineFingerprint:S(event.medicineFingerprint),sourceFingerprint:S(event.sourceFingerprint)});
    } else if(event.action==="nova.medicine_answer.draft") {
      if(!exact(event,["eventId","parentEventId","action","workspaceId","principalId","sourceCount","citationCount",
        "answerBodyStored","promptBodyStored"])||!valid(event.parentEventId)||event.parentEventId===event.eventId||
        !count(event.citationCount)||event.citationCount>event.sourceCount||event.answerBodyStored!==false)throw deny();
      await put("answer:"+event.eventId,{...base,action:S(event.action),
        parentEventId:S(event.parentEventId),citationCount:N(event.citationCount)});
    } else throw deny();
    return {committed:true,eventId:event.eventId};
  }
  async function recordMetric(event) {
    if(!valid(event?.eventId))throw deny();
    const base={eventId:S(event.eventId)};
    if(event.event==="nova_inference_preflight") {
      if(!exact(event,["eventId","event","sourceCount"])||!count(event.sourceCount))throw deny();
      await put("metric:"+event.eventId+":preflight",{...base,event:S(event.event),sourceCount:N(event.sourceCount)});
    } else if(event.event==="nova_inference_completed") {
      if(!exact(event,["eventId","event","outcome","citationCount"])||
         event.outcome!=="draft_requires_human_review"||!count(event.citationCount))throw deny();
      await put("metric:"+event.eventId+":completed",{...base,event:S(event.event),
        outcome:S(event.outcome),citationCount:N(event.citationCount)});
    } else throw deny();
    return {recorded:true};
  }
  return Object.freeze({recordAudit,recordMetric});
}
