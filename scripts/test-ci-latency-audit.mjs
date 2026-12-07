import assert from "node:assert/strict";
import { test } from "node:test";
import { percentile, jobObservation, summarizeRuns, stepObservations } from "./ci/ci-latency-audit.mjs";

const baseJob = {
  name: "Unit checks",
  created_at: "2026-11-23T09:00:00Z",
  started_at: "2026-11-23T09:03:00Z",
  completed_at: "2026-11-23T09:08:00Z",
  conclusion: "success",
};

test("nearest-rank percentiles and empty samples are deterministic", () => {
  assert.equal(percentile([], 0.95), null);
  assert.equal(percentile([9, 1, 5, 3], 0.5), 3);
  assert.equal(percentile([9, 1, 5, 3], 0.95), 9);
  assert.throws(() => percentile([1], 0), /Percentile/);
});

test("job queue time is kept separate from execution", () => {
  assert.deepEqual(jobObservation(baseJob, "Production readiness"), {
    workflow: "Production readiness", job: "Unit checks",
    queueMinutes: 3, executionMinutes: 5, conclusion: "success",
  });
});

test("incomplete and impossible timestamps are never treated as zero latency", () => {
  assert.equal(jobObservation({ ...baseJob, started_at: null }, "CI"), null);
  assert.equal(jobObservation({ ...baseJob, completed_at: "2026-11-23T08:00:00Z" }, "CI"), null);
});

test("read-only report aggregates completed job observations and flags limitations", () => {
  const result = summarizeRuns([
    { name: "Production readiness", jobs: [baseJob] },
    { name: "CodeQL", jobs: [{ ...baseJob, created_at: "2026-11-23T08:00:00Z" }] },
  ]);
  assert.equal(result.sampledCompletedPrRuns, 2);
  assert.equal(result.timedJobs, 2);
  assert.equal(result.queueP50Minutes, 3);
  assert.equal(result.queueP95Minutes, 63);
  assert.equal(result.executionP95Minutes, 5);
  assert.equal(result.byWorkflow.length, 2);
  assert.equal(result.byJob.length, 2);
  assert.deepEqual(result.byJob.map(job => job.executionP95Minutes), [5, 5]);
  assert.ok(result.byJob.some(job => job.job === "Unit checks" && job.samples === 1));
  assert.match(result.limitations.join(" "), /runner-capacity/);
});

test("missing queue metadata does not discard valid execution evidence", () => {
  const withoutQueue = { ...baseJob, created_at: null };
  assert.equal(jobObservation(withoutQueue, "CI").queueMinutes, null);
  assert.equal(jobObservation(withoutQueue, "CI").executionMinutes, 5);
  const result = summarizeRuns([{ name: "CI", jobs: [baseJob, withoutQueue] }]);
  assert.equal(result.timedJobs, 2);
  assert.equal(result.queueTimedJobs, 1);
  assert.equal(result.jobsMissingQueueTime, 1);
  assert.equal(result.queueP50Minutes, 3);
  assert.equal(result.executionP95Minutes, 5);
  assert.equal(summarizeRuns([{ name: "CI", jobs: [withoutQueue] }]).queueP50Minutes, null);
});

test("step timing retains completed success and failure observations but rejects missing, skipped and impossible times", () => {
  const step = { name: "Full browser validation", started_at: baseJob.started_at,
    completed_at: baseJob.completed_at, conclusion: "success" };
  const job = { ...baseJob, steps: [step,
    { ...step, name: "failed test", conclusion: "failure" },
    { ...step, conclusion: "skipped" }, { ...step, completed_at: null },
    { ...step, completed_at: "2026-11-23T08:00:00Z" }] };
  assert.equal(stepObservations(job, "CI").length, 2);
  const report = summarizeRuns([{ name: "CI", jobs: [job] }]);
  assert.equal(report.timedSteps, 2);
  assert.equal(report.slowestSteps[0].executionMinutes, 5);
  assert.equal(report.slowestSteps[1].conclusion, "failure");
});
