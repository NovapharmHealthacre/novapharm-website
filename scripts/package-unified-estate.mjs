import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { assertSecretFree, scanAndHashFile, boundedRecords } from "./ci/azure-artifact-validation.mjs";

const root = process.cwd();
const outputRoot = path.join(root, "artifacts", "azure-release");
const apiOnly = process.argv.includes("--api-only");
const benchmarkValidation = process.argv.includes("--benchmark-validation");
if (benchmarkValidation && !(process.env.GITHUB_ACTIONS === "true" && process.env.GITHUB_EVENT_NAME === "pull_request" && process.env.GITHUB_WORKFLOW === "Production readiness" && process.env.GITHUB_JOB === "verify")) throw Error("Artifact benchmark requires hosted PR readiness");
const nextApplications = apiOnly ? [] : ["corporate", "technology", "founder", "portal", "status"];
const releaseVersion = String(process.env.GITHUB_SHA || process.env.RELEASE_VERSION || "local-uncommitted").trim();

// Exact static research assets imported by the API. No generic docs or portal
// directory copying: every path is enumerated and must match the source bytes.
const apiResearchReferences = Object.freeze([
  "docs/intelligence/openai-science-methods-20261118.json",
  "docs/intelligence/global-data-masterplan-20261202.json",
  "docs/intelligence/global-api-masterplan-20261202.json",
  "apps/portal/data/atlas-v3-catalog.json",
]);

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function walk(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symbolic links are prohibited in release artifacts: ${path.relative(root, target)}`);
    return entry.isDirectory() ? walk(target) : [target];
  }));
  return nested.flat();
}

function shouldCopy(source) {
  const basename = path.basename(source);
  return basename !== ".DS_Store" && !source.endsWith(".map") && basename !== ".env";
}

async function copyTree(source, destination) {
  assert.ok(await exists(source), `Required release source is missing: ${path.relative(root, source)}`);
  await fs.cp(source, destination, { recursive: true, dereference: true, filter: shouldCopy });
}

async function resolveInstalledPackage(packageName, fromDirectory) {
  let cursor = await fs.realpath(fromDirectory);
  while (true) {
    const candidate = path.join(cursor, "node_modules", ...packageName.split("/"));
    if (await exists(path.join(candidate, "package.json"))) return fs.realpath(candidate);
    const parent = path.dirname(cursor);
    if (parent === cursor) return null;
    cursor = parent;
  }
}

async function copyProductionDependencyClosure(destinationRoot) {
  const rootPackage = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
  const queue = Object.keys(rootPackage.dependencies ?? {}).sort().map((name) => ({
    name,
    from: root,
    parentDestination: destinationRoot,
    required: true,
  }));
  const copied = new Map();

  while (queue.length) {
    const request = queue.shift();
    const source = await resolveInstalledPackage(request.name, request.from);
    if (!source) {
      assert.equal(request.required, false, `Required runtime dependency ${request.name} is not installed.`);
      continue;
    }
    const packageJson = JSON.parse(await fs.readFile(path.join(source, "package.json"), "utf8"));
    assert.equal(packageJson.name, request.name, `Resolved runtime dependency name mismatch for ${request.name}.`);
    const sourceRelative = path.relative(root, source);
    assert.ok(
      !sourceRelative.startsWith("..") && sourceRelative.split(path.sep).includes("node_modules"),
      `Runtime dependency escaped the frozen installation: ${sourceRelative}`,
    );

    const identity = `${packageJson.name}@${packageJson.version}:${sourceRelative}`;
    const topLevelDestination = path.join(destinationRoot, "node_modules", ...request.name.split("/"));
    let destination = topLevelDestination;
    const topLevelIdentity = copied.get(topLevelDestination);
    if (topLevelIdentity && topLevelIdentity !== identity) {
      destination = path.join(request.parentDestination, "node_modules", ...request.name.split("/"));
    }

    const existingIdentity = copied.get(destination);
    if (existingIdentity) {
      assert.equal(existingIdentity, identity, `Conflicting runtime dependency placement for ${request.name}.`);
      continue;
    }

    copied.set(destination, identity);
    await copyTree(source, destination);

    const requiredDependencies = { ...(packageJson.dependencies ?? {}) };
    const optionalDependencies = { ...(packageJson.optionalDependencies ?? {}) };
    const peerDependencies = { ...(packageJson.peerDependencies ?? {}) };
    const peerMetadata = packageJson.peerDependenciesMeta ?? {};
    const dependencyRequests = new Map();
    for (const name of Object.keys(requiredDependencies)) dependencyRequests.set(name, true);
    for (const name of Object.keys(optionalDependencies)) {
      if (!dependencyRequests.has(name)) dependencyRequests.set(name, false);
    }
    for (const name of Object.keys(peerDependencies)) {
      if (!dependencyRequests.has(name)) dependencyRequests.set(name, peerMetadata[name]?.optional !== true);
    }
    for (const name of [...dependencyRequests.keys()].sort()) {
      queue.push({
        name,
        from: source,
        parentDestination: destination,
        required: dependencyRequests.get(name),
      });
    }
  }
  return copied.size;
}

async function packageNextApplication(name) {
  const source = path.join(root, "apps", name, ".next", "standalone");
  const destination = path.join(outputRoot, name);
  await copyTree(source, destination);
  await fs.access(path.join(destination, "apps", name, "server.js"));
}

async function packageApi() {
  const destination = path.join(outputRoot, "api");
  await fs.mkdir(destination, { recursive: true });
  await Promise.all([
    copyTree(path.join(root, "apps", "api", "dist"), path.join(destination, "apps", "api", "dist")),
    copyTree(path.join(root, "src"), path.join(destination, "src")),
    copyTree(path.join(root, "database"), path.join(destination, "database")),
    copyTree(path.join(root, "config"), path.join(destination, "config")),
    copyTree(path.join(root, "packages", "portal-contracts", "src"), path.join(destination, "packages", "portal-contracts", "src")),
    fs.copyFile(path.join(root, "server.mjs"), path.join(destination, "server.mjs")),
  ]);
  for (const relative of apiResearchReferences) {
    const source = path.join(root, relative);
    const target = path.join(destination, relative);
    assert.ok((await fs.lstat(source)).isFile(), `Required research reference must be a regular file: ${relative}`);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(source, target);
  }
  await fs.mkdir(path.join(destination, "_secure"), { recursive: true });
  await fs.writeFile(path.join(destination, "package.json"), `${JSON.stringify({ name: "novapharm-api-release", private: true, type: "module", engines: { node: "24.x" } }, null, 2)}\n`);
  return copyProductionDependencyClosure(destination);
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

async function referenceRecords(directory, files) {
  for (const file of files) {
    const relative = path.relative(directory, file);
    if (!/[.](?:css|html|js|json|mjs|mts|ts|txt|xml)$/i.test(file)) continue;
    const handle = await fs.open(file, "r");
    try {
      const stat = await handle.stat();
      if (stat.size > 2 * 1024 * 1024) continue;
      const content = await handle.readFile({ encoding: "utf8" });
      assertSecretFree(content, relative);
    } finally {
      await handle.close();
    }
  }


  return await Promise.all(files.map(async (file) => {
    const content = await fs.readFile(file);
    return { path: path.relative(directory, file), bytes: content.length, sha256: sha256(content) };
  }));

}

async function validateArtifact(name) {
  const directory = path.join(outputRoot, name);
  const files = await walk(directory);
  const forbidden = files.filter((file) => {
    const relative = path.relative(directory, file);
    const firstPartyPath = !relative.startsWith("node_modules/");
    const approvedResearchReference = name === "api" && apiResearchReferences.includes(relative);
    const unexpectedPortalFile = name === "api" && relative.startsWith("apps/portal/") && !approvedResearchReference;
    return unexpectedPortalFile || (firstPartyPath && !approvedResearchReference &&
      /(?:^|\/)(?:\.git|\.github|test|tests|docs|artifacts|private-content|tmp)(?:\/|$)/.test(relative))
      || /(?:^|\/)(?:\.env|\.DS_Store)$/.test(relative)
      || /\.(?:map|sqlite|sqlite-shm|sqlite-wal)$/i.test(relative);
  });
  assert.deepEqual(forbidden, [], `${name} contains forbidden files: ${forbidden.map((file) => path.relative(directory, file)).join(", ")}`);

  const scanStarted = performance.now();
  const records = await boundedRecords(files, file => scanAndHashFile(directory, file));
  const candidateMs = Math.round(performance.now() - scanStarted);
  if (benchmarkValidation) {
    const referenceStarted = performance.now();
    const reference = await referenceRecords(directory, files);
    const referenceMs = Math.round(performance.now() - referenceStarted);
    assert.deepEqual(records, reference, "Artifact validation record parity failed: " + name);
    console.log(JSON.stringify({ azureArtifactValidationBenchmark: true, application: name,
      files: files.length, candidateMs, referenceMs, exactParity: true }));
  }
  records.sort((left, right) => left.path.localeCompare(right.path));
  return {
    application: name,
    releaseVersion,
    fileCount: records.length,
    totalBytes: records.reduce((sum, record) => sum + record.bytes, 0),
    digest: sha256(records.map((record) => `${record.sha256}  ${record.path}`).join("\n")),
  };
}

await fs.rm(outputRoot, { recursive: true, force: true });
await fs.mkdir(outputRoot, { recursive: true });
for (const application of nextApplications) await packageNextApplication(application);
const apiDependencyCount = await packageApi();

const manifests = [];
for (const application of [...nextApplications, "api"]) manifests.push(await validateArtifact(application));
const releaseManifest = {
  schemaVersion: 1,
  releaseVersion,
  generatedAt: new Date().toISOString(),
  apiDependencyPackages: apiDependencyCount,
  applications: manifests,
};
await fs.writeFile(path.join(outputRoot, "release-manifest.json"), `${JSON.stringify(releaseManifest, null, 2)}\n`);

for (const manifest of manifests) {
  console.log(`${manifest.application}: ${manifest.fileCount} files, ${manifest.totalBytes} bytes, ${manifest.digest.slice(0, 16)}`);
}
console.log(`Packaged ${manifests.length} isolated release artifacts at ${path.relative(root, outputRoot)}.`);
