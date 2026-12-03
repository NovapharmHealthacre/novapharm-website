import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const releaseRoot = path.join(root, "artifacts", "azure-release");
const manifest = JSON.parse(await fs.readFile(path.join(releaseRoot, "release-manifest.json"), "utf8"));
const nextApplications = process.argv.includes("--api-only") ? [] : ["corporate", "technology", "founder", "portal", "status"];
const expected = [...nextApplications, "api"];
assert.deepEqual(manifest.applications.map((entry) => entry.application).sort(), expected.sort(), "The release manifest must contain exactly the selected applications.");

for (const entry of manifest.applications) {
  assert.match(entry.digest, /^[a-f0-9]{64}$/, `${entry.application} needs a deterministic SHA-256 digest.`);
  assert.ok(entry.fileCount > 0 && entry.totalBytes > 0, `${entry.application} artifact is empty.`);
}

for (const application of nextApplications) {
  await fs.access(path.join(releaseRoot, application, "apps", application, "server.js"));
  await fs.access(path.join(releaseRoot, application, "apps", application, ".next", "static"));
}
await fs.access(path.join(releaseRoot, "api", "apps", "api", "dist", "server.js"));
await fs.access(path.join(releaseRoot, "api", "server.mjs"));
await fs.access(path.join(releaseRoot, "api", "database", "azure", "005_portal_gateway_replay_protection.sql"));
await fs.access(path.join(releaseRoot, "api", "node_modules", "@aws-sdk", "client-dynamodb", "package.json"));
await fs.access(path.join(releaseRoot, "api", "node_modules", "@azure", "identity", "package.json"));
await fs.access(path.join(releaseRoot, "api", "node_modules", "@azure", "abort-controller", "package.json"));

// Independently enumerate the exact required static API import closure.
const apiRootForReferences = path.join(releaseRoot, "api");
const expectedResearchReferences = [
  "docs/intelligence/openai-science-methods-20261118.json",
  "docs/intelligence/global-data-masterplan-20261202.json",
  "docs/intelligence/global-api-masterplan-20261202.json",
  "apps/portal/data/atlas-v3-catalog.json",
];
assert.deepEqual((await fs.readdir(path.join(apiRootForReferences, "docs"))).sort(), ["intelligence"]);
assert.deepEqual(
  (await fs.readdir(path.join(apiRootForReferences, "docs", "intelligence"))).sort(),
  ["global-api-masterplan-20261202.json", "global-data-masterplan-20261202.json", "openai-science-methods-20261118.json"],
  "API docs must contain exactly the enumerated static research references.",
);
assert.deepEqual(await fs.readdir(path.join(apiRootForReferences, "apps", "portal")), ["data"]);
assert.deepEqual(await fs.readdir(path.join(apiRootForReferences, "apps", "portal", "data")), ["atlas-v3-catalog.json"]);
for (const relative of expectedResearchReferences) {
  assert.deepEqual(
    await fs.readFile(path.join(apiRootForReferences, relative)),
    await fs.readFile(path.join(root, relative)),
    `Packaged static research reference differs from reviewed source: ${relative}`,
  );
}

// Exercise the packaged module itself, rather than only the repository source.
// The injected board-authorizer is a synthetic contract fixture, not a live session.
const packagedMetadata = await import(pathToFileURL(path.join(apiRootForReferences, "src", "core", "intelligence-global-data-api.mjs")).href);
const anonymous = packagedMetadata.createGlobalResearchMetadataGateway({ authorizeBoardRequest: async () => false });
const syntheticBoard = packagedMetadata.createGlobalResearchMetadataGateway({ authorizeBoardRequest: async () => true });
const metadataRequests = [
  "/api/v1/intelligence/geography/countries?limit=1",
  "/api/v1/intelligence/geography/GB/overview",
  "/api/v1/intelligence/geography/GB/coverage",
  "/api/v1/intelligence/atlas/layers",
];
for (const url of metadataRequests) {
  const request = { method: "GET", url };
  const denied = await anonymous(request);
  assert.equal(denied.status, 403);
  assert.equal(denied.headers["Cache-Control"], "no-store");
  const candidate = await syntheticBoard(request);
  assert.equal(candidate.status, 200);
  assert.equal(candidate.headers["Cache-Control"], "no-store");
  assert.equal(candidate.body.productionAccepted, false);
  assert.equal(candidate.body.liveObservationsAvailable, false);
}
assert.equal((await syntheticBoard({ method: "GET", url: metadataRequests[0] })).body.total, 250);

async function runNodeCheck(file) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--check", file], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(output || `${file} failed node --check`)));
  });
}

for (const application of nextApplications) {
  await runNodeCheck(path.join(releaseRoot, application, "apps", application, "server.js"));
}
await runNodeCheck(path.join(releaseRoot, "api", "apps", "api", "dist", "server.js"));
await runNodeCheck(path.join(releaseRoot, "api", "server.mjs"));

const runtimeRoot = await fs.mkdtemp(path.join(os.tmpdir(), "novapharm-release-api-"));
const apiRoot = path.join(releaseRoot, "api");
const apiProcess = spawn(process.execPath, ["apps/api/dist/server.js"], {
  cwd: apiRoot,
  env: {
    ...process.env,
    NODE_ENV: "development",
    BROWSER_VALIDATION_MODE: "true",
    HOST: "127.0.0.1",
    PORT: "4178",
    PUBLIC_ORIGIN: "http://127.0.0.1:4178",
    PUBLIC_API_ORIGIN: "http://127.0.0.1:4178",
    PORTAL_ORIGIN: "http://127.0.0.1:4303",
    DATABASE_PROVIDER: "sqlite",
    DATABASE_PATH: path.join(runtimeRoot, "database.sqlite"),
    DOCUMENT_STORAGE_PROVIDER: "local-validation",
    DOCUMENT_STORAGE_ROOT: path.join(runtimeRoot, "documents"),
    EMAIL_PROVIDER: "local-capture",
    EMAIL_CAPTURE_ROOT: path.join(runtimeRoot, "email"),
    SESSION_SECRET: Buffer.alloc(48, 7).toString("base64"),
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let apiOutput = "";
apiProcess.stdout.on("data", (chunk) => { apiOutput += chunk; });
apiProcess.stderr.on("data", (chunk) => { apiOutput += chunk; });

try {
  let response;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      response = await fetch("http://127.0.0.1:4178/api/health/live", { signal: AbortSignal.timeout(1_000) });
      if (response.status === 200) break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  assert.equal(response?.status, 200, `Packaged API did not become live.\n${apiOutput}`);
  const payload = await response.json();
  assert.deepEqual({ status: payload.status, service: payload.service }, { status: "live", service: "novapharm-api" }, "Packaged API health contract is invalid.");
} finally {
  apiProcess.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => apiProcess.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 2_000)),
  ]);
  if (apiProcess.exitCode === null) apiProcess.kill("SIGKILL");
  await fs.rm(runtimeRoot, { recursive: true, force: true });
}

console.log("Selected release artifacts validated: required assets, API migrations, runtime dependencies and packaged API startup passed.");
