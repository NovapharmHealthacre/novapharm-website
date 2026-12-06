import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { percentile } from "./ci-latency-audit.mjs";

const REQUIRED = ["Policy coverage and invariant verification",
  "Cross-estate regulated, AI, Google, Apple and native contracts"];
const shaPattern = /^[a-f0-9]{40}$/;
const timestamp = value => {
  const n = Date.parse(value ?? "");
  assert.ok(Number.isFinite(n), "Missing or invalid timestamp");
  return n;
};
function signature(values) {
  assert.ok(Array.isArray(values) && values.length > 0, "Missing expected signature");
  assert.ok(values.every(v => typeof v === "string" && v.length > 0), "Invalid signature");
  return JSON.stringify([...values].sort());
}
function exactList(payload, field) {
  assert.ok(Array.isArray(payload[field]) && payload[field].length > 0 &&
    payload.total_count === payload[field].length && payload.total_count <= 100,
    "Missing or paginated " + field + "; cannot certify an incomplete cohort");
  return payload[field];
}
export function observeHead(sha, workflows, checks, expected) {
  assert.match(sha, shaPattern);
  const runs = exactList(workflows, "workflow_runs");
  const jobs = exactList(checks, "check_runs");
  assert.equal(signature(runs.map(r => r.name)), signature(expected.workflows),
    "Workflow signature differs");
  assert.equal(signature(jobs.map(j => j.name)), signature(expected.checks),
    "Check signature differs");
  assert.equal(new Set(runs.map(r => r.id)).size, runs.length, "Duplicate run IDs");
  assert.equal(new Set(jobs.map(j => j.id)).size, jobs.length, "Duplicate check IDs");
  for (const name of REQUIRED) assert.equal(jobs.filter(j => j.name === name).length, 1,
    "Missing or ambiguous mandatory context: " + name);
  for (const r of runs) {
    assert.equal(r.head_sha, sha, "Wrong workflow head");
    assert.equal(r.event, "pull_request", "Wrong event");
    assert.equal(r.status, "completed", "Pending workflow");
    assert.equal(r.conclusion, "success", "Non-success workflow");
    assert.equal(r.run_attempt, 1, "Retry cohort not comparable");
    assert.ok(timestamp(r.updated_at) >= timestamp(r.created_at), "Impossible run time");
  }
  for (const j of jobs) {
    assert.equal(j.head_sha, sha, "Wrong check head");
    assert.equal(j.status, "completed", "Pending check");
    assert.equal(j.conclusion, "success", "Non-success check");
    assert.ok(timestamp(j.completed_at) >= timestamp(j.started_at), "Impossible check time");
  }
  const start = Math.min(...runs.map(r => timestamp(r.created_at)));
  const end = Math.max(...runs.map(r => timestamp(r.updated_at)), ...jobs.map(j => timestamp(j.completed_at)));
  assert.ok(end > start, "Non-positive observation interval");
  return { sha, elapsedMinutes: (end-start)/60000, workflowCount:runs.length,
    checkCount:jobs.length, runIds:runs.map(r=>r.id), checkIds:jobs.map(j=>j.id) };
}
export function summarizePairs(pairs, rejected=[]) {
  const before = pairs.map(p=>p.before.elapsedMinutes);
  const after = pairs.map(p=>p.after.elapsedMinutes);
  const beforeP50=percentile(before,.5), afterP50=percentile(after,.5);
  const reduction = beforeP50 === null || beforeP50 <= 0 ? null : 100*(1-afterP50/beforeP50);
  return { acceptedPairs:pairs.length, rejectedPairs:rejected.length,
    beforeP50, afterP50, beforeP95:percentile(before,.95), afterP95:percentile(after,.95),
    medianReductionPercent:reduction === null ? null : Number(reduction.toFixed(2)),
    medianIndividualPairReduction:percentile(pairs.map(p=>100*(1-p.after.elapsedMinutes/p.before.elapsedMinutes)),.5),
    // An observational timing threshold is not coverage equivalence or release approval.
    observedThresholdMet:pairs.length>=25 && rejected.length===0 && reduction!==null && reduction>50,
    target70Observed:pairs.length>=25 && rejected.length===0 && reduction!==null && reduction>=70,
    coverageEquivalenceCertified:false, migrationApproved:false, pairs, rejected,
    limitations:["Explicitly selected same-risk, same-name workflow/check cohorts only.",
      "Matching names is not semantic coverage equivalence.",
      "No failed, skipped, retried, pending or incomplete cohorts admitted; rejected pairs are reported.",
      "Workflow creation to final completion is observed CI latency, not author/reviewer waiting or causal proof.",
      "Independent coverage review, comparable runner conditions and separate failure/retry analysis remain mandatory."] };
}
export function validateManifest(manifest) {
  assert.equal(manifest.schemaVersion,1);
  assert.ok(Array.isArray(manifest.pairs) && manifest.pairs.length>0 && manifest.pairs.length<=50,
    "Supply 1–50 explicitly reviewed pairs");
  const used=new Set();
  for(const p of manifest.pairs){
    assert.ok(typeof p.riskClass==="string" && p.riskClass.trim() && typeof p.rationale==="string" && p.rationale.trim(),
      "Document comparable change scope for each pair");
    for(const sha of [p.before,p.after]){
      assert.match(sha,shaPattern); assert.ok(!used.has(sha),"Reused head would bias the cohort"); used.add(sha);
    }
    signature(p.expected?.workflows); signature(p.expected?.checks);
  }
  return manifest.pairs;
}
// GitHub Actions can omit pull_requests on a run. A separate exact-head
// pull-request metadata export can establish the reported PR association.
// This validates structure/consistency, not the authenticity of an offline export.
export function pullRequestAssociation(snapshot) {
  const pr = snapshot?.pullRequest;
  if (!pr) return null;
  assert.ok(Number.isSafeInteger(pr.number) && pr.number > 0, "Invalid PR number");
  assert.equal(pr.head?.sha, snapshot.sha, "PR metadata head differs from evidence head");
  assert.equal(pr.base?.repo?.full_name, "NovapharmHealthacre/novapharm-website",
    "Unexpected PR base repository");
  return pr.number;
}

// Analysis is deliberately offline. The reviewed manifest and exported
// GitHub responses are data only: no network client, token or outbound request.
export function compareEvidence(manifest, evidence) {
  const specs = validateManifest(manifest);
  assert.equal(evidence?.schemaVersion, 1, "Unsupported evidence schema");
  assert.ok(Array.isArray(evidence.snapshots), "Missing evidence snapshots");
  const snapshots = new Map();
  for (const snapshot of evidence.snapshots) {
    assert.match(snapshot?.sha, shaPattern, "Invalid evidence head");
    assert.ok(!snapshots.has(snapshot.sha), "Duplicate evidence snapshot");
    snapshots.set(snapshot.sha, snapshot);
  }
  const pairs = [], rejected = [];
  const associatedPRs = new Set();
  function load(sha, expected) {
    const snapshot = snapshots.get(sha);
    assert.ok(snapshot, "Missing exact-head evidence snapshot");
    return { ...observeHead(sha, snapshot.workflows, snapshot.checks, expected),
      pullRequestNumber: pullRequestAssociation(snapshot) };
  }
  for (const p of specs) {
    try {
      const before = load(p.before, p.expected), after = load(p.after, p.expected);
      const associations = [before.pullRequestNumber, after.pullRequestNumber].filter(n => n !== null);
      assert.equal(new Set(associations).size, associations.length, "Pair reuses one pull request");
      assert.ok(associations.every(n => !associatedPRs.has(n)), "Pull request reused across pairs");
      for (const n of associations) associatedPRs.add(n);
      pairs.push({ riskClass:p.riskClass, rationale:p.rationale, before, after });
    } catch (error) {
      rejected.push({ before:p.before, after:p.after, reason:error.message });
    }
  }
  const summary = summarizePairs(pairs, rejected);
  const independenceEvidenceComplete = pairs.length > 0 && associatedPRs.size === pairs.length * 2;
  return {
    ...summary,
    observedThresholdMet: summary.observedThresholdMet && independenceEvidenceComplete,
    target70Observed: summary.target70Observed && independenceEvidenceComplete,
    independenceEvidenceComplete,
    distinctAssociatedPullRequests: associatedPRs.size,
    limitations: [...summary.limitations,
      "Threshold requires separately exported exact-head metadata for distinct pull requests; absent associations remain descriptive only.",
      "Offline metadata consistency is not independent provenance or proof of causal comparability."],
    evidenceSource: "offline GitHub response exports; provenance requires independent verification",
    evidenceProvenanceVerified: false
  };
}
async function main() {
  const [manifestPath, evidencePath] = process.argv.slice(2);
  assert.ok(manifestPath && evidencePath,
    "Usage: node scripts/ci/compare-ci-cohorts.mjs manifest.json evidence.json");
  const report = compareEvidence(
    JSON.parse(readFileSync(manifestPath, "utf8")),
    JSON.parse(readFileSync(evidencePath, "utf8"))
  );
  console.log(JSON.stringify(report, null, 2));
  if (report.rejectedPairs) process.exitCode = 1;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
