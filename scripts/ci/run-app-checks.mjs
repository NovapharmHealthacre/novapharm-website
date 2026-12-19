import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export const REQUIRED_APPS = Object.freeze(["founder", "technology", "corporate", "api", "portal", "status"]);
// Longer observed build tail first; no application or check may be omitted.
export const TRIAL_ORDER = Object.freeze(["founder", "technology", "portal", "corporate", "status", "api"]);
export function applicationOrder(mode = "original") {
  assert.ok(mode === "original" || mode === "trial", "Unknown application schedule");
  return mode === "trial" ? TRIAL_ORDER : REQUIRED_APPS;
}
const root = fileURLToPath(new URL("../../", import.meta.url));

// Never silently scale beyond two large simultaneous Next.js builds.
export function workerCount(value = "2") {
  assert.ok(value === "1" || value === "2", "Application check workers must be 1 or 2");
  return Number(value);
}

// Execute *all* original checks, including on failure, and collect each result.
// No cache, no package-manager switching, and no reduced test suite.
export async function runApplicationChecks(apps, concurrency, run, mode = "original") {
  assert.deepEqual(apps, REQUIRED_APPS, "Every original application check is mandatory");
  const schedule = applicationOrder(mode);
  assert.deepEqual([...schedule].sort(), [...REQUIRED_APPS].sort(), "Invalid application schedule");
  assert.ok(concurrency === 1 || concurrency === 2, "Unsafe concurrent application checks");
  assert.equal(typeof run, "function");
  let next = 0;
  const failures = [];
  const completed = [];
  async function worker() {
    while (next < apps.length) {
      const index = next++;
      const app = schedule[index];
      try {
        await run(app);
        completed.push(app);
      } catch (error) {
        failures.push({ app, error });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, apps.length) }, () => worker()));
  if (failures.length) {
    throw new AggregateError(failures.map(item => item.error),
      "Application checks failed: " + failures.map(item => item.app).join(", "));
  }
  assert.equal(completed.length, apps.length, "Not all application checks completed");
  return completed;
}

function runApp(app) {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    console.log("[CI] Checking @novapharm/" + app + " (full workspace check)");
    const child = spawn(process.platform === "win32" ? "npm.cmd" : "npm",
      ["run", app + ":check"], { cwd: root, stdio: "inherit", env: process.env });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      console.log(JSON.stringify({ applicationCheckTiming: true, application: app, elapsedMs: Math.round(performance.now() - started), passed: code === 0 }));
      if (code === 0) resolve();
      else reject(new Error(app + " full check exited " + (signal ?? code)));
    });
  });
}

if (process.argv[1] && fileURLToPath(new URL(process.argv[1], "file:///")) === fileURLToPath(import.meta.url)) {
  try {
    const mode = process.env.GITHUB_ACTIONS === "true"
      && process.env.GITHUB_EVENT_NAME === "pull_request"
      && process.env.GITHUB_WORKFLOW === "Production readiness"
      && process.env.RUNNER_ENVIRONMENT === "github-hosted"
      && process.env.GITHUB_JOB === "verify"
      && process.env.GITHUB_HEAD_REF === "ci/architecture-v72-app-scheduling-20261207" ? "trial" : "original";
    const started = performance.now();
    await runApplicationChecks(REQUIRED_APPS, workerCount(process.env.NOVAPHARM_APP_CHECK_WORKERS ?? "2"), runApp, mode);
    console.log(JSON.stringify({ applicationScheduleTiming: true, mode, elapsedMs: Math.round(performance.now() - started) }));
    console.log("All six original application checks passed.");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
