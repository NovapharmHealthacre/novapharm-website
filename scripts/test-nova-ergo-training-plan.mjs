import assert from "node:assert/strict";
import {test} from "node:test";
import {prepareErgoTrainingPlan} from "../src/core/ai/nova-ergo-training-plan.mjs";
const sample={task:"training-code",datasetDigest:"sha256:"+"a".repeat(64),targetModelDigest:"sha256:"+"b".repeat(64),
  dataClass:"public-nonpersonal",containsPersonalData:false,externalAiRightsApproved:true,globalProcessingApproved:true,
  exampleCount:1000,inputTokensPerExample:1000,outputTokensPerExample:300,availableMicros:2000000};
test("Ergo advisory plans are bounded, reproducible, and cannot execute training",()=>{
  const p=prepareErgoTrainingPlan(sample);
  assert.equal(p.status,"review-only");assert.equal(p.executionEnabled,false);assert.equal(p.weightsUpdated,false);
  assert.equal(p.plan.estimatedMicros,1900000);assert.equal(p.modelId,"global.amazon.ergo-1.0");
  assert.equal(p.planSha256,prepareErgoTrainingPlan(sample).planSha256);
  assert.equal(p.advisoryPrompt.includes(sample.datasetDigest),false);
  assert.equal(p.independentAuthorizationRequired,true);
});
test("Ergo plan rejects unlicensed, private and globally restricted data",()=>{
  for(const patch of [{containsPersonalData:true},{dataClass:"private"},{globalProcessingApproved:false},{externalAiRightsApproved:false}])
    assert.equal(prepareErgoTrainingPlan({...sample,...patch}).status,"blocked");
});
test("Ergo plan denies over-budget or unversioned requests and arbitrary content",()=>{
  for(const patch of [{availableMicros:1899999},{availableMicros:30000001},{datasetDigest:"latest"},{task:"constructor"},{exampleCount:10001},{prompt:"secret"},{outputTokensPerExample:381}])
    assert.equal(prepareErgoTrainingPlan({...sample,...patch}).status,"blocked");
});
test("Ergo plan rejects accessors without reading them",()=>{
  const p={...sample};Object.defineProperty(p,"task",{get(){throw Error("must not read");}});
  assert.equal(prepareErgoTrainingPlan(p).status,"blocked");
});

import {generateKeyPairSync,sign} from "node:crypto";
import {novaAuthoritySigningBytes} from "../src/core/ai/nova-signed-authority.mjs";
import {createNovaErgoTrainingAdvisor} from "../src/core/ai/nova-ergo-training-advisor.mjs";
function advisorHarness({allow=true,revokeAt=Infinity,budget=100000}={}){
  const {publicKey,privateKey}=generateKeyPairSync("ed25519");
  const identity={principalId:"engineer-1",workspaceId:"nova-internal",sessionRevision:"revision-1",verified:true,mfaVerified:true,accessScopes:["intelligence:engineering"]};
  const S=S=>({S}),N=n=>({N:String(n)});
  const policy={approved:{BOOL:true},modelId:S("global.amazon.ergo-1.0"),revision:S("revision-1"),expiresAt:N(2000),remainingMicros:N(budget),maxInputTokens:N(512),maxOutputTokens:N(380),inputMicrosPerToken:N(1),outputMicrosPerToken:N(3)};
  let reservation,checks=0,sends=0;
  const audits=[];
  const dynamoClient={async send(c){
    const x=c.input;
    if(x.Key)return {Item:x.Key.pk.S.startsWith("budget:")?policy:reservation};
    if(x.TransactItems){const put=x.TransactItems.find(i=>i.Put);if(put)reservation=put.Put.Item;else reservation={...reservation,state:S("settled")};return {};}
    if(x.Item){audits.push(x.Item);return {};}
    throw Error("unexpected mock operation");
  }};
  class BedrockRuntimeClient{
    constructor(o){assert.deepEqual(o,{region:"eu-north-1",maxAttempts:1});}
    async send(c){sends++;assert.equal(c.input.modelId,"global.amazon.ergo-1.0");assert.equal("toolConfig" in c.input,false);
      assert.equal(c.input.messages[0].content[0].text,prepareErgoTrainingPlan(sample).advisoryPrompt);
      assert.doesNotMatch(JSON.stringify(c.input),/sha256:[a-f0-9]{64}/);
      return {stopReason:"end_turn",usage:{inputTokens:42,outputTokens:10,totalTokens:52},output:{message:{content:[{text:"Review synthetic fixtures."}]}}};}
  }
  class ConverseCommand{constructor(input){this.input=input;}}
  const options={enabled:true,identity,planMetadata:sample,publicKeyPem:publicKey.export({type:"spki",format:"pem"}),
    checkCurrent:async()=>++checks<revokeAt,fetchReceipt:async scope=>{
      const payload={...scope,decisionId:"advisory-1",issuedAt:1000,expiresAt:2000,approved:allow};
      return {payload,signature:sign(null,novaAuthoritySigningBytes(payload),privateKey).toString("base64url")};
    },sdk:{BedrockRuntimeClient,ConverseCommand},dynamoClient,ledgerTable:"novapharm-nova-ergo-staging-budget",
    budgetKey:"ergo-advisory-staging",auditTable:"novapharm-nova-ergo-staging-audit",clock:()=>1500,
    verifyInputTokenBound:async r=>({verified:true,requestId:r.id,modelId:r.modelId,upperBound:512})};
  return {options,audits,sends:()=>sends};
}
test("Ergo advisor denies unapproved identity, budget key, disabled state and private metadata",()=>{
  const {options}=advisorHarness();
  assert.throws(()=>createNovaErgoTrainingAdvisor(),/denied/);
  assert.throws(()=>createNovaErgoTrainingAdvisor({...options,budgetKey:"ergo-synthetic-staging"}),/denied/);
  assert.throws(()=>createNovaErgoTrainingAdvisor({...options,identity:{...options.identity,mfaVerified:false}}),/denied/);
  assert.throws(()=>createNovaErgoTrainingAdvisor({...options,planMetadata:{...sample,containsPersonalData:true}}),/denied/);
});
test("Ergo advisor returns a review-only draft, no data hashes or tool calls, one invocation",async()=>{
  const h=advisorHarness(),a=createNovaErgoTrainingAdvisor(h.options);
  await assert.rejects(a.advise("private text"),/denied/);
  const r=await a.advise();
  assert.equal(r.status,"advisory_requires_human_review");assert.equal(r.outputTrainingUseAllowed,false);
  assert.equal(r.executionEnabled,false);assert.equal(r.weightsUpdated,false);assert.equal(r.advisoryText,"Review synthetic fixtures.");
  assert.equal(r.planSha256,prepareErgoTrainingPlan(sample).planSha256);
  assert.equal(h.sends(),1);assert.equal(h.audits.length,2);
  assert.ok(h.audits.every(x=>x.promptBodyStored.BOOL===false));
  await assert.rejects(a.advise(),/denied/);
});
test("Ergo advisor refuses revoked or unsigned requests and depleted budgets",async()=>{
  for(const [config,pattern] of [[{allow:false},/authority_rejected/],[{revokeAt:2},/authority_rejected/],[{budget:0},/budget_denied/]]){
    const h=advisorHarness(config);
    await assert.rejects(createNovaErgoTrainingAdvisor(h.options).advise(),pattern);
    assert.equal(h.sends(),0);
  }
});
test("Ergo advisor suppresses results revoked after inference",async()=>{
  const h=advisorHarness({revokeAt:3});
  await assert.rejects(createNovaErgoTrainingAdvisor(h.options).advise(),/authority_rejected/);
  assert.equal(h.sends(),1);
});

import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
test("synthetic CPU training performs actual reproducible weight updates without Ergo or cloud jobs",()=>{
  const path=fileURLToPath(new URL("../tooling/python/nova_synthetic_training_baseline.py",import.meta.url));
  const result=JSON.parse(execFileSync("python3",[path],{encoding:"utf8",timeout:10000}));
  assert.equal(result.status,"synthetic_cpu_baseline_passed");
  assert.equal(result.actual_weight_updates,true);
  assert.equal(result.training_rows,256);assert.equal(result.heldout_rows,128);
  assert.ok(result.heldout_mse<0.002);
  assert.ok(result.heldout_mse<0.01*result.baseline_heldout_mse);
  assert.equal(result.clinical_validation,false);assert.equal(result.ergo_invoked,false);
  assert.equal(result.aws_training_job_created,false);
});

import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
test("SageMaker synthetic pilot produces reproducible model and evaluation artifacts without AWS",()=>{
  const dir=mkdtempSync(join(tmpdir(),"nova-training-"));
  const modulePath=fileURLToPath(new URL("../tooling/python/nova_sagemaker_pilot_train.py",import.meta.url));
  try{
    const code="from nova_sagemaker_pilot_train import write_pilot_artifacts; import sys; write_pilot_artifacts(sys.argv[1])";
    execFileSync("python3",["-B","-c",code,dir],{cwd:dirname(modulePath),timeout:10000});
    const model=JSON.parse(readFileSync(join(dir,"model.json"),"utf8"));
    const evalResult=JSON.parse(readFileSync(join(dir,"evaluation.json"),"utf8"));
    assert.equal(model.kind,"linear-regression");assert.equal(model.data_class,"synthetic");
    assert.deepEqual(model.weights,evalResult.weights);
    assert.equal(model.production_approved,false);assert.equal(evalResult.ergo_invoked,false);
    assert.ok(evalResult.heldout_mse<0.002);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
