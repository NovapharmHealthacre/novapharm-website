import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, openSync, closeSync, fstatSync, constants } from "node:fs";
import { join, resolve, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

const hash = value => createHash("sha256").update(value).digest("hex");
export const reuseFlag = "--reuse-checked-ci-build";

// Open first, then check and read the same descriptor. O_NOFOLLOW rejects
// final-component symlinks, and O_NONBLOCK prevents a substituted FIFO from
// hanging verification. No path-based check followed by a path-based read.
function withDescriptor(path, run, directoryOnly = false) {
  assert.ok(Number.isInteger(constants.O_NOFOLLOW) && constants.O_NOFOLLOW > 0,
    "Safe no-follow file opens are unavailable on this platform");
  assert.ok(Number.isInteger(constants.O_NONBLOCK) && constants.O_NONBLOCK > 0,
    "Safe nonblocking file opens are unavailable on this platform");
  const flags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK |
    (directoryOnly ? constants.O_DIRECTORY : 0);
  const fd = openSync(path, flags);
  try {
    const before = fstatSync(fd, { bigint: true });
    const result = run(fd, before);
    const after = fstatSync(fd, { bigint: true });
    for (const key of ["dev", "ino", "mode", "size", "mtimeNs", "ctimeNs"]) {
      assert.equal(after[key], before[key], "Checked build entry changed during verification");
    }
    return result;
  } finally {
    closeSync(fd);
  }
}

function readRegularFile(path) {
  return withDescriptor(path, (fd, info) => {
    assert.ok(info.isFile(), "Checked build entry is not a regular file");
    return readFileSync(fd);
  });
}

// Bind every regular static-file path and its SHA-256 contents. Linux Actions
// anchors child resolution to the already-open parent via /proc/self/fd.
// Non-Linux local diagnostics use the normal directory path: final entries
// still open no-follow, but ancestor replacement protection is Linux-only.
// The reuse boundary is the isolated, trusted same-job Linux workspace;
// this is not a sandbox against a malicious process with workspace access.
export function hashStaticTree(root) {
  const digest = createHash("sha256");
  let files = 0;
  function walk(fd, info, directory, relative = "") {
    assert.ok(info.isDirectory(), "Static build root is not a directory");
    const anchored = process.platform === "linux" ? "/proc/self/fd/" + fd : directory;
    for (const name of readdirSync(anchored).sort()) {
      const absolute = join(anchored, name);
      const logical = relative ? relative + "/" + name : name;
      withDescriptor(absolute, (childFd, childInfo) => {
        if (childInfo.isDirectory()) {
          walk(childFd, childInfo, absolute, logical);
        } else {
          assert.ok(childInfo.isFile(), "Static build contains a non-regular file");
          digest.update(JSON.stringify([logical, hash(readFileSync(childFd))]) + "\n");
          files += 1;
        }
      });
    }
  }
  withDescriptor(root, (fd, info) => walk(fd, info, root), true);
  assert.ok(files > 0, "Standalone static assets missing");
  return { files, sha256: digest.digest("hex") };
}

// Only a fresh build within the same Actions job may be reused. No cross-run
// artifact/cache lookup, credential persistence, or source checkout fallback.
export function captureBuildIdentity(root, identity) {
  const next = join(root, "apps", "portal", ".next");
  const standalone = join(next, "standalone", "apps", "portal");
  const buildId = readRegularFile(join(next, "BUILD_ID")).toString("utf8").trim();
  assert.ok(buildId, "Missing Portal build identity");
  assert.equal(readRegularFile(join(standalone, ".next", "BUILD_ID")).toString("utf8").trim(),
    buildId, "Standalone build ID differs from the checked build");
  return { ...identity, buildId, serverSha256: hash(readRegularFile(join(standalone, "server.js"))),
    lockSha256: hash(readRegularFile(join(root, "package-lock.json"))),
    staticTree: hashStaticTree(join(standalone, ".next", "static")),
    serverTree: hashStaticTree(join(standalone, ".next", "server")),
    publicTree: hashStaticTree(join(standalone, "public")) };
}

export function assertSameBuild(record, current) {
  assert.deepEqual(record, current, "Checked Portal build identity changed; rebuild required");
}

export function checkedBuildExecutionIdentity(env) {
  assert.match(env.GITHUB_RUN_ID ?? "", /^\d+$/);
  assert.match(env.GITHUB_RUN_ATTEMPT ?? "", /^\d+$/);
  assert.match(env.GITHUB_JOB ?? "", /^[A-Za-z0-9_-]+$/, "Missing or invalid Actions job identity");
  return { runId: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT, job: env.GITHUB_JOB,
    runtime: { node: process.version, abi: process.versions.modules,
      platform: process.platform, arch: process.arch } };
}

function context(root, env) {
  assert.equal(env.GITHUB_ACTIONS, "true", "Build reuse is Actions-only");
  assert.equal(process.platform, "linux", "Checked build reuse requires Linux descriptor-anchored traversal");
  assert.match(env.PORTAL_CI_EXPECTED_SHA ?? "", /^[0-9a-f]{40}$/);
  const execution = checkedBuildExecutionIdentity(env);
  assert.ok(env.RUNNER_TEMP && isAbsolute(env.RUNNER_TEMP), "Missing runner temp directory");
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(sha, env.PORTAL_CI_EXPECTED_SHA, "Portal build is not from the exact checked commit");
  return { receipt: join(env.RUNNER_TEMP, "novapharm-portal-checked-build.json"),
    identity: { sha, ...execution } };
}

export function recordCheckedBuild(root = process.cwd(), env = process.env) {
  const { receipt, identity } = context(root, env);
  const current = captureBuildIdentity(root, identity);
  writeFileSync(receipt, JSON.stringify(current), { flag: "wx", mode: 0o600 });
  console.log("Recorded checked Portal build for same-job browser acceptance.");
}

export function requireCheckedBuild(root = process.cwd(), env = process.env) {
  const { receipt, identity } = context(root, env);
  assertSameBuild(JSON.parse(readRegularFile(receipt).toString("utf8")), captureBuildIdentity(root, identity));
  console.log("Reusing exact-commit checked Portal build within this Actions job.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv[2], "record", "Unsupported build receipt command");
  recordCheckedBuild();
}
