// Explicitly guarded operator CLI; no automatic deployments or trust enrollment.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { compileExpiredReplacement } from "./compile-expired-connective-replacement.mjs";

const TABLE="novapharm-production-nutraxin-payment-ledger", REGION="eu-north-1";
const TRUST_PARAMETER="/novapharm/production/connective/expired-offer-execution-trust";
const unix=()=>Math.floor(Date.now()/1000);
const json=JSON.stringify;
const stamp=s=>{
  if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(s))return NaN;
  const ms=Date.parse(s);
  return Number.isFinite(ms)&&new Date(ms).toISOString()===s.replace("Z",".000Z")?ms/1000:NaN;
};
function projectedRows(rows){
  assert(Array.isArray(rows),"Missing ledger rows");
  const map=new Map();
  for(const r of rows){
    assert(r?.pk?.S==="RETAIL#APPROVED"&&typeof r?.sk?.S==="string"&&typeof r?.offerJson?.S==="string"&&!map.has(r.sk.S),"Invalid or duplicate live row");
    map.set(r.sk.S,r.offerJson.S);
  }
  return map;
}
function sameLedger(a,b){
  const x=projectedRows(a),y=projectedRows(b);
  return x.size===y.size&&[...x].every(([k,v])=>y.get(k)===v);
}
function reconcile(items,actual){
  assert(Array.isArray(actual)&&actual.length===items.length,"Incomplete transaction readback");
  return items.every((i,n)=>{
    const row=actual[n];
    if(i.Update){
      return row?.pk?.S===i.Update.Key.pk.S&&row?.sk?.S===i.Update.Key.sk.S&&row?.offerJson?.S===i.Update.ExpressionAttributeValues[":after"].S;
    }
    return Object.entries(i.Put.Item).every(([k,v])=>json(row?.[k])===json(v));
  });
}
export function executeExpiredReplacement({input,trust,approval,sourceHead,adapter,commit=false,now=unix}){
  assert(typeof commit==="boolean","Invalid execution mode");
  assert(input?.scope?.sourceHead===sourceHead&&trust?.sourceHead===sourceHead,"Exact source head mismatch");
  assert(trust?.executionEnabled===true&&typeof trust.executorArn==="string"&&trust.executorArn.length>0,
    "Trusted execution configuration not enabled");
  const receipt=input.intake?.releaseAcceptance;
  const t=stamp(receipt?.observedAt);
  assert(receipt?.nonCharging===true&&receipt?.passed===true&&typeof receipt.reference==="string"&&
    receipt.reference.trim().length>0&&receipt.reference.length<=500&&Number.isFinite(t)&&t<=now()&&now()-t<48*3600,
    "Current signed non-charging checkout acceptance evidence required");
  const identity=adapter.identity();
  assert(identity?.Account===input.scope.account&&identity.Account===trust.account&&identity.Arn===trust.executorArn,
    "AWS account or authorised execution identity mismatch");
  // Recompile the signed input, not an arbitrary caller-provided transaction JSON.
  const tx=compileExpiredReplacement(input,trust,approval,now());
  assert(sameLedger(input.snapshot.rows,adapter.readLedger()),"Complete live ledger differs from signed snapshot");
  const cutoff=Math.min(tx.validUntil,t+48*3600);
  assert(now()+15<cutoff,"Insufficient remaining execution window");
  const summary={bindingHash:tx.bindingHash,requested:input.intake.records.length,validUntil:cutoff,
    mode:commit?"commit":"dry-run",executed:false,ledgerReconciled:false,liveCheckoutVerified:false};
  if(!commit)return summary;
  // One submission only. Unknown outcomes are reconciled, never retried automatically.
  let responseUnknown=false;
  try{adapter.transact({ClientRequestToken:tx.ClientRequestToken,TransactItems:tx.TransactItems},cutoff);}
  catch{responseUnknown=true;}
  let reconciled=false;
  try{reconciled=reconcile(tx.TransactItems,adapter.readTransactionItems(tx.TransactItems));}
  catch{ /* Return unknown; never declare success or retry blindly. */ }
  return {...summary,executed:reconciled,ledgerReconciled:reconciled,
    outcome:reconciled?"ledger_committed_and_reconciled":"unknown_stop_and_investigate",responseUnknown};
}

function git(root,args){
  const r=spawnSync("git",["-C",root,...args],{encoding:"utf8",timeout:10000});
  assert(!r.error&&r.status===0,"Git source validation failed");
  return r.stdout.trim();
}
function aws(args,timeout=20000){
  assert(timeout>=1000,"Insufficient AWS request window");
  const r=spawnSync("aws",[...args,"--region",REGION,"--output","json","--no-cli-pager"],{
    encoding:"utf8",maxBuffer:8*1024*1024,timeout,
    env:{...process.env,AWS_MAX_ATTEMPTS:"1",AWS_RETRY_MODE:"standard",AWS_CLI_AUTO_PROMPT:"off",AWS_IGNORE_CONFIGURED_ENDPOINT_URLS:"true"}
  });
  assert(!r.error&&r.status===0,"AWS operation did not return success");
  return r.stdout.trim()?JSON.parse(r.stdout):{};
}
function payloadFile(data,fn){
  const dir=mkdtempSync(join(tmpdir(),"np-expired-exec-"));
  try{
    const file=join(dir,"payload.json");writeFileSync(file,json(data),{mode:0o600});
    return fn("file://"+file);
  }finally{rmSync(dir,{recursive:true,force:true});}
}
function awsAdapter(){
  return {
    identity:()=>aws(["sts","get-caller-identity"]),
    readLedger:()=>{
      const rows=[];let cursor;
      for(let page=0;page<100;page++){
        const args=["dynamodb","query","--table-name",TABLE,"--key-condition-expression","pk = :p",
          "--expression-attribute-values",json({":p":{S:"RETAIL#APPROVED"}}),"--projection-expression","pk,sk,offerJson",
          "--consistent-read","--no-paginate"];
        if(cursor)args.push("--exclusive-start-key",json(cursor));
        const r=aws(args);assert(Array.isArray(r.Items),"Missing ledger page");
        rows.push(...r.Items);
        cursor=r.LastEvaluatedKey;if(!cursor||!Object.keys(cursor).length)return rows;
      }
      throw Error("Ledger pagination limit reached");
    },
    transact:(request,cutoff)=>payloadFile(request,file=>{
      const ms=Math.min(20000,(cutoff-unix()-2)*1000);
      return aws(["dynamodb","transact-write-items","--cli-input-json",file],ms);
    }),
    readTransactionItems:items=>payloadFile({TransactItems:items.map(i=>({Get:{
      TableName:TABLE,Key:i.Update?i.Update.Key:{pk:i.Put.Item.pk,sk:i.Put.Item.sk}
    }}))},file=>{
      const r=aws(["dynamodb","transact-get-items","--cli-input-json",file]);
      return r.Responses?.map(x=>x.Item);
    })
  };
}
function main(){
  const args=process.argv.slice(2);
  assert((args.length===2||args.length===3)&&args[0]==="--bundle"&&args[1]&&
    (args.length===2||args[2]==="--commit"),"Usage: --bundle /private/signed-bundle.json [--commit]");
  const root=realpathSync(join(dirname(fileURLToPath(import.meta.url)),".."));
  const file=realpathSync(args[1]);
  assert(file!==root&&!file.startsWith(root+sep),"Private bundle must be outside repository");
  const head=git(root,["rev-parse","HEAD"]);
  assert(git(root,["status","--porcelain","--untracked-files=no"])==="","Tracked source must be clean");
  const bundle=JSON.parse(readFileSync(file,"utf8"));
  const adapter=awsAdapter();
  const identity=adapter.identity();
  assert(identity.Account===bundle.scope?.account,"Unexpected AWS account");
  // Fixed parameter, not caller-provided trust keys. IAM ownership and integrity of this
  // parameter must be established before deployment; this script never provisions it.
  const trust=JSON.parse(aws(["ssm","get-parameter","--name",TRUST_PARAMETER]).Parameter.Value);
  const catalogue=JSON.parse(readFileSync(join(root,"src/content/approved-consumer-catalogue.json"),"utf8"));
  const result=executeExpiredReplacement({input:{scope:bundle.scope,snapshot:bundle.snapshot,intake:bundle.intake,catalogue,root},
    trust,approval:bundle.approval,sourceHead:head,adapter,commit:args.includes("--commit")});
  console.log(json(result,null,2));
  if(result.mode==="commit"&&!result.ledgerReconciled)process.exitCode=3;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{main();}catch{
    console.error("Execution refused or preflight unavailable. No successful activation is asserted.");
    process.exitCode=2;
  }
}
