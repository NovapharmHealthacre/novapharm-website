import test from "node:test";
import assert from "node:assert/strict";
import {runSpeechReference,runGpuReference} from "./speech-gpu-offline-reference.mjs";
import {readFileSync} from "node:fs";
test("known synthetic speech scoring oracle",()=>{
 const r=runSpeechReference();
 assert.deepEqual(r.fixtures.map(x=>x.editDistance),[0,1,1,1]);
 assert.deepEqual(r.fixtures.map(x=>x.wordErrorRate),[0,0.25,0.25,0.25]);
 assert.equal(r.corpusWordErrorRate,3/16);
 for(const k of ["modelExecuted","audioCaptured","externalTransfer","productionApproved"])assert.equal(r[k],false);
 assert.deepEqual(r,runSpeechReference());
});
test("bounded integer CPU tiled matrix reference including partial tiles",()=>{
 const r=runGpuReference();
 assert.deepEqual(r.results.map(x=>x.shape),[[3,5,7],[8,8,8],[5,3,2],[1,1,1]]);
 assert.deepEqual(r.results.map(x=>x.outputElements),[15,64,15,1]);
 assert.ok(r.results.every(x=>x.maximumAbsoluteError===0));
 for(const k of ["gpuExecuted","kernelCompiled","externalTransfer","productionApproved"])assert.equal(r[k],false);
 assert.equal(r.cpuOnly,true);
 assert.deepEqual(r,runGpuReference());
});
test("private exact paths and no new execution authority",()=>{
 for(const name of ["publish-aws-contact-production.yml","dispatch-approved-aws-contact-release.yml"]){
  const c=readFileSync(new URL("../../.github/workflows/"+name,import.meta.url),"utf8");
  for(const path of ["scripts/research/speech-gpu-offline-reference.mjs","scripts/research/test-speech-gpu-offline-reference.mjs","docs/intelligence/SPEECH_GPU_OFFLINE_QUALIFICATION_20261203.md",".github/workflows/intelligence-speech-gpu-offline-reference.yml"])assert.ok(c.includes(path+"|"));
 }
});
