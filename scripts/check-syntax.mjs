import assert from "node:assert/strict";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { stripTypeScriptTypes } from "node:module";

const root = resolve(process.cwd());
const ignoredDirectories = new Set([
  ".git",
  ".next",
  ".turbo",
  "_secure",
  "artifacts",
  "coverage",
  "data",
  "node_modules",
  "private-content",
  "tmp",
  "vishal-portfolio-rebuild",
]);

function walk(directory = root) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) return [];
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return walk(path);
    if (entry.name.endsWith(".d.ts")) return [];
    return /\.(?:js|mjs|ts)$/.test(entry.name) ? [path] : [];
  });
}

// Preserve the exact existing Node parser invocations and every file. Worker
// threads only distribute independent read-only syntax checks; no shared cache.
export function syntaxWorkerCount(value = "2") {
  assert.ok(value === "1" || value === "2", "Syntax workers must be 1 or 2");
  return Number(value);
}

function checkFiles(files) {
  const failures = [];
  for (const file of files) {
    try {
      // TypeScript transformation keeps parameter properties and enums valid.
      // Strict type safety remains governed by the existing TypeScript check.
      const typescript = file.endsWith(".ts");
      const source = typescript ? stripTypeScriptTypes(readFileSync(file, "utf8"), { mode: "transform" }) : undefined;
      const arguments_ = typescript ? ["--input-type=module", "--check"] : ["--check", file];
      const result = spawnSync(process.execPath, arguments_, { encoding: "utf8", input: source });
      if (result.error) throw result.error;
      if (result.status !== 0) failures.push({ file, message: result.stderr || result.stdout || String(result.signal ?? result.status) });
    } catch (error) {
      failures.push({ file, message: String(error) });
    }
  }
  return { checked: files.length, failures };
}

function runWorker(files) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: files });
    let result;
    worker.once("message", value => { result = value; });
    worker.once("error", reject);
    worker.once("exit", code => {
      if (code !== 0 || !result || result.checked !== files.length || !Array.isArray(result.failures)) {
        reject(new Error("Syntax worker failed or returned incomplete evidence"));
      } else resolve(result);
    });
  });
}

export async function checkSyntaxFiles(files, concurrency = 2) {
  assert.ok(concurrency === 1 || concurrency === 2, "Unsafe syntax worker count");
  if (concurrency === 1 || files.length < 2) return checkFiles(files);
  const groups = [[], []];
  for (const [index, file] of files.entries()) groups[index % 2].push(file);
  // Wait for both workers, including on failure; never report a partial success.
  const results = await Promise.allSettled(groups.map(runWorker));
  const errors = results.filter(result => result.status === "rejected");
  if (errors.length) throw new AggregateError(errors.map(result => result.reason), "Syntax workers failed");
  const checked = results.reduce((total, result) => total + result.value.checked, 0);
  assert.equal(checked, files.length, "Incomplete syntax coverage");
  const order = new Map(files.map((file, index) => [file, index]));
  const failures = results.flatMap(result => result.value.failures).sort((left, right) => order.get(left.file) - order.get(right.file));
  return { checked, failures };
}

if (!isMainThread) {
  parentPort.postMessage(checkFiles(workerData));
} else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const files = walk();
    const started = performance.now();
    const { checked, failures } = await checkSyntaxFiles(files, syntaxWorkerCount(process.env.NOVAPHARM_SYNTAX_WORKERS ?? "2"));
    if (failures.length) {
      console.error("Syntax validation failed:\n" + failures.map(failure => relative(root, failure.file) + "\n" + failure.message).join("\n"));
      process.exitCode = 1;
    } else {
      console.log("Syntax validation passed for " + checked + " JavaScript, MJS and executable TypeScript files; declaration files remain governed by TypeScript compilation.");
    }
    console.log("Syntax check elapsed milliseconds: " + Math.round(performance.now() - started));
  } catch (error) {
    console.error("Syntax validation failed:", error);
    process.exitCode = 1;
  }
}
