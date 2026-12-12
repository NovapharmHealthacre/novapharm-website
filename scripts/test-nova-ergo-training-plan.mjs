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
