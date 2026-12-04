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
