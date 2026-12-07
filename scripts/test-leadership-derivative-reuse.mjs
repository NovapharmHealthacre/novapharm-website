import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import sharp from "sharp";

const generator = fileURLToPath(new URL("./materialize-leadership-media.mjs", import.meta.url));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("readiness job reuse verifies bytes and never crosses job attempts or production", async () => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), "leadership-reuse-test-"));
  try {
    const runnerTemp = path.join(cwd, "runner");
    await mkdir(runnerTemp);
    await mkdir(path.join(cwd, "config"));
    const master = await sharp({
      create: { width: 32, height: 32, channels: 3, background: "#123456" }
    }).png().toBuffer();
    await writeFile(path.join(cwd, "master.png"), master);
    await writeFile(path.join(cwd, "config/leadership-media.json"), JSON.stringify({
      deliveryCeilingBytes: 307200,
      portraits: [{
        master: "master.png", masterSha256: digest(master), outputBase: "generated/portrait",
        widths: [8, 16, 32], width: 32, height: 32
      }]
    }));
    const env = {
      ...process.env,
      GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "pull_request",
      GITHUB_WORKFLOW: "Production readiness", RUNNER_ENVIRONMENT: "github-hosted",
      GITHUB_JOB: "verify", RUNNER_TEMP: runnerTemp,
      GITHUB_RUN_ID: "fixture", GITHUB_RUN_ATTEMPT: "1"
    };
    function run(overrides = {}) {
      return spawnSync(process.execPath, [generator], {
        cwd, env: { ...env, ...overrides }, encoding: "utf8", timeout: 60000
      });
    }
    function expectCounts(encoded, reused, overrides) {
      const result = run(overrides);
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, new RegExp(`Leadership derivatives: ${encoded} encoded, ${reused} reused`));
    }
    const derivativeFiles = [8, 16, 32].flatMap(width => ["avif", "webp", "jpg"].map(format => path.join(cwd, `generated/portrait-${width}.${format}`)));
    const serial = run({ NOVAPHARM_LEADERSHIP_ENCODERS: "1" });
    assert.equal(serial.status, 0, serial.stderr);
    assert.match(serial.stdout, /Leadership encoding workers: 1/);
    const serialBytes = await Promise.all(derivativeFiles.map(file => readFile(file)));
    const parallel = run({ NOVAPHARM_LEADERSHIP_ENCODERS: "2", GITHUB_RUN_ATTEMPT: "parallel-fixture" });
    assert.equal(parallel.status, 0, parallel.stderr);
    assert.match(parallel.stdout, /Leadership encoding workers: 2/);
    assert.match(parallel.stdout, /Leadership derivatives: 9 encoded, 0 reused/);
    assert.deepEqual(await Promise.all(derivativeFiles.map(file => readFile(file))), serialBytes);
    // Existing serial receipt remains valid only if all parallel bytes match.
    expectCounts(0, 9);
    const invalidWorkers = run({ NOVAPHARM_LEADERSHIP_ENCODERS: "3" });
    assert.notEqual(invalidWorkers.status, 0);
    assert.match(invalidWorkers.stderr, /Leadership encoders must be 1 or 2/);
    const output = path.join(cwd, "generated/portrait-8.jpg");
    const original = await readFile(output);
    expectCounts(0, 9);
    assert.deepEqual(await readFile(output), original);
    // A valid, same-sized but different image must be regenerated, not trusted.
    await sharp({ create: { width: 8, height: 8, channels: 3, background: "#ff0000" } }).jpeg().toFile(output);
    expectCounts(1, 8);
    assert.deepEqual(await readFile(output), original);
    await rm(output);
    expectCounts(1, 8);
    assert.deepEqual(await readFile(output), original);
    expectCounts(9, 0, { GITHUB_RUN_ATTEMPT: "2" });
    const push = run({ GITHUB_EVENT_NAME: "push", NOVAPHARM_LEADERSHIP_ENCODERS: "2" });
    assert.equal(push.status, 0, push.stderr);
    assert.match(push.stdout, /Leadership derivatives: 9 encoded, 0 reused/);
    assert.match(push.stdout, /Leadership encoding workers: 1/);
    expectCounts(9, 0, { GITHUB_WORKFLOW: "Other workflow" });
    expectCounts(9, 0, { RUNNER_ENVIRONMENT: "self-hosted" });
    // A failing derivative must not publish any new receipt.
    const configPath = path.join(cwd, "config/leadership-media.json");
    const config = JSON.parse(await readFile(configPath, "utf8"));
    await writeFile(configPath, JSON.stringify({ ...config, deliveryCeilingBytes: 1 }));
    const receiptsBefore = (await readdir(runnerTemp)).sort();
    const failed = run({ GITHUB_RUN_ATTEMPT: "failure-fixture" });
    assert.notEqual(failed.status, 0);
    assert.match(failed.stderr, /exceeds 1 bytes/);
    assert.deepEqual((await readdir(runnerTemp)).sort(), receiptsBefore);
    await writeFile(configPath, JSON.stringify(config));
    await writeFile(path.join(cwd, "master.png"), Buffer.from("invalid master"));
    const rejected = run();
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /Approved leadership master checksum changed/);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
