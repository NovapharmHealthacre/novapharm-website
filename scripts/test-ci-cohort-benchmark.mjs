import assert from "node:assert/strict";
import test from "node:test";
import { observeHead, summarizePairs, validateManifest, compareEvidence } from "./ci/compare-ci-cohorts.mjs";
const sha="a".repeat(40), next="b".repeat(40);
const names=["Policy coverage and invariant verification","Cross-estate regulated, AI, Google, Apple and native contracts"];
const expected={workflows:["Unified"],checks:names};
const fixture=()=>({
  workflows:{total_count:1,workflow_runs:[{id:1,name:"Unified",head_sha:sha,event:"pull_request",status:"completed",
    conclusion:"success",run_attempt:1,created_at:"2026-12-06T12:00:00Z",updated_at:"2026-12-06T12:10:00Z"}]},
  checks:{total_count:2,check_runs:names.map((name,i)=>({id:i+1,name,head_sha:sha,status:"completed",conclusion:"success",
    started_at:"2026-12-06T12:01:00Z",completed_at:"2026-12-06T12:09:59Z"}))}
});
test("exact-head wall clock includes runner waiting and all terminal checks",()=>{
  const f=fixture(); assert.equal(observeHead(sha,f.workflows,f.checks,expected).elapsedMinutes,10);
});
test("incomplete, wrong SHA, retry, skipped or failed evidence cannot pass",()=>{
  for(const mutate of [
    f=>f.workflows.total_count=2,
    f=>f.checks.check_runs[0].head_sha=next,
    f=>f.workflows.workflow_runs[0].run_attempt=2,
    f=>f.checks.check_runs[0].conclusion="skipped",
    f=>f.checks.check_runs[0].conclusion="failure",
    f=>f.workflows.workflow_runs[0].status="in_progress",
    f=>f.checks.check_runs[1].name="renamed"
  ]){const f=fixture();mutate(f);assert.throws(()=>observeHead(sha,f.workflows,f.checks,expected));}
});
test("timing target needs at least 25 pairs, no rejects; never certifies coverage",()=>{
  const p={before:{elapsedMinutes:30},after:{elapsedMinutes:9}};
  assert.equal(summarizePairs([p]).observedThresholdMet,false);
  const sample=Array.from({length:25},()=>p);
  assert.equal(summarizePairs(sample).medianReductionPercent,70);
  assert.equal(summarizePairs(sample).observedThresholdMet,true);
  assert.equal(summarizePairs(sample).target70Observed,true);
  assert.equal(summarizePairs(sample).coverageEquivalenceCertified,false);
  assert.equal(summarizePairs(sample,[{}]).observedThresholdMet,false);
});
test("manifest prevents reusing the same head or unreviewed scope",()=>{
  const p={riskClass:"R3",rationale:"same publisher validation scope",before:sha,after:next,expected};
  assert.equal(validateManifest({schemaVersion:1,pairs:[p]}).length,1);
  assert.throws(()=>validateManifest({schemaVersion:1,pairs:[p,p]}));
  assert.throws(()=>validateManifest({schemaVersion:1,pairs:[{...p,rationale:""}]}));
});

test("offline comparator accepts only complete exact-head evidence and never certifies provenance",()=>{
  const a=fixture(), b=fixture();
  b.workflows.workflow_runs[0].head_sha=next;
  for(const check of b.checks.check_runs)check.head_sha=next;
  const manifest={schemaVersion:1,pairs:[{riskClass:"R3",rationale:"same scope",before:sha,after:next,expected}]};
  const evidence={schemaVersion:1,snapshots:[{sha,...a},{sha:next,...b}]};
  const report=compareEvidence(manifest,evidence);
  assert.equal(report.acceptedPairs,1);
  assert.equal(report.evidenceProvenanceVerified,false);
  assert.equal(report.observedThresholdMet,false);
  assert.equal(compareEvidence(manifest,{schemaVersion:1,snapshots:[{sha,...a}]}).rejectedPairs,1);
  assert.throws(()=>compareEvidence(manifest,{schemaVersion:1,snapshots:[{sha,...a},{sha,...a}]}),/Duplicate evidence snapshot/);
  b.checks.check_runs[0].head_sha=sha;
  assert.equal(compareEvidence(manifest,evidence).rejectedPairs,1);
});

test("PR association cannot reuse the same PR within or across pairs, and missing metadata is descriptive only",()=>{
  const baseFixture=fixture();
  const make=(head,number)=>({
    sha:head,
    workflows:{...baseFixture.workflows,workflow_runs:baseFixture.workflows.workflow_runs.map(r=>({...r,head_sha:head}))},
    checks:{...baseFixture.checks,check_runs:baseFixture.checks.check_runs.map(r=>({...r,head_sha:head}))},
    ...(number===null?{}:{pullRequest:{number,head:{sha:head},base:{repo:{full_name:"NovapharmHealthacre/novapharm-website"}}}})
  });
  const manifest={schemaVersion:1,pairs:[{riskClass:"R3",rationale:"same scope",before:sha,after:next,expected}]};
  const evidence={schemaVersion:1,snapshots:[make(sha,1),make(next,2)]};
  assert.equal(compareEvidence(manifest,evidence).independenceEvidenceComplete,true);
  evidence.snapshots[1]=make(next,1);
  assert.equal(compareEvidence(manifest,evidence).rejectedPairs,1);
  evidence.snapshots[1]=make(next,null);
  assert.equal(compareEvidence(manifest,evidence).acceptedPairs,1);
  assert.equal(compareEvidence(manifest,evidence).independenceEvidenceComplete,false);
  evidence.snapshots[1]=make(next,2);
  evidence.snapshots[1].pullRequest.head.sha=sha;
  assert.equal(compareEvidence(manifest,evidence).rejectedPairs,1);
  const third="c".repeat(40), fourth="d".repeat(40);
  const two={schemaVersion:1,pairs:[...manifest.pairs,{riskClass:"R3",rationale:"same scope",before:third,after:fourth,expected}]};
  assert.equal(compareEvidence(two,{schemaVersion:1,snapshots:[make(sha,1),make(next,2),make(third,2),make(fourth,3)]}).rejectedPairs,1);
});
