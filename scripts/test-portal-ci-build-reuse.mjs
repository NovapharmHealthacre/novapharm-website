import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, symlinkSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureBuildIdentity, assertSameBuild, requireCheckedBuild, hashStaticTree, checkedBuildExecutionIdentity } from "./portal-ci-build-reuse.mjs";

test("same-job build receipt rejects changed server, lock, build ID, and run identity", () => {
  const root = mkdtempSync(join(tmpdir(), "novapharm-portal-build-test-"));
  try {
    const next = join(root, "apps", "portal", ".next");
    const standalone = join(next, "standalone", "apps", "portal");
    mkdirSync(join(standalone, ".next", "static"), { recursive: true });
    mkdirSync(join(standalone, ".next", "server"), { recursive: true });
    mkdirSync(join(standalone, "public"), { recursive: true });
    const id = join(next, "BUILD_ID"), standaloneId = join(standalone, ".next", "BUILD_ID");
    const server = join(standalone, "server.js"), lock = join(root, "package-lock.json");
    writeFileSync(id, "build-one");
    writeFileSync(standaloneId, "build-one");
    writeFileSync(join(standalone, ".next", "static", "example.js"), "asset");
    writeFileSync(join(standalone, ".next", "server", "route.js"), "server-route");
    writeFileSync(join(standalone, "public", "brand.svg"), "public-asset");
    writeFileSync(server, "server-one");
    writeFileSync(lock, "locked");
    const identity = { sha: "a".repeat(40), runId: "1", attempt: "1" };
    const receipt = captureBuildIdentity(root, identity);
    assert.doesNotThrow(() => assertSameBuild(receipt, captureBuildIdentity(root, identity)));
    assert.throws(() => assertSameBuild(receipt, captureBuildIdentity(root, { ...identity, attempt: "2" })), /identity changed/);
    assert.throws(() => assertSameBuild(receipt, captureBuildIdentity(root, { ...identity, sha: "b".repeat(40) })), /identity changed/);
    writeFileSync(server, "server-two");
    assert.throws(() => assertSameBuild(receipt, captureBuildIdentity(root, identity)), /identity changed/);
    writeFileSync(server, "server-one");
    const staticFile = join(standalone, ".next", "static", "example.js");
    writeFileSync(staticFile, "changed asset");
    assert.throws(() => assertSameBuild(receipt, captureBuildIdentity(root, identity)), /identity changed/);
    writeFileSync(staticFile, "asset");
    const routeFile = join(standalone, ".next", "server", "route.js");
    writeFileSync(routeFile, "changed route");
    assert.throws(() => assertSameBuild(receipt, captureBuildIdentity(root, identity)), /identity changed/);
    writeFileSync(routeFile, "server-route");
    const publicFile = join(standalone, "public", "brand.svg");
    writeFileSync(publicFile, "changed public");
    assert.throws(() => assertSameBuild(receipt, captureBuildIdentity(root, identity)), /identity changed/);
    writeFileSync(publicFile, "public-asset");
    assert.doesNotThrow(() => assertSameBuild(receipt, captureBuildIdentity(root, identity)));
    writeFileSync(lock, "changed");
    assert.throws(() => assertSameBuild(receipt, captureBuildIdentity(root, identity)), /identity changed/);
    writeFileSync(standaloneId, "build-two");
    assert.throws(() => captureBuildIdentity(root, identity), /build ID differs/);
    assert.throws(() => requireCheckedBuild(root, {}), /Actions-only/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("only the secure Portal browser matrix reuses its same-job checked build", () => {
  const workflow = readFileSync(new URL("../.github/workflows/browser-acceptance.yml", import.meta.url), "utf8");
  const portal = workflow.split("\n  secure-portal:")[1].split("\n  portal-lighthouse:")[0];
  const lighthouse = workflow.split("\n  portal-lighthouse:")[1].split("\n  backend-workflows:")[0];
  const check = portal.indexOf("npm run api:check && npm run portal:check");
  const record = portal.indexOf("node scripts/portal-ci-build-reuse.mjs record");
  const browser = portal.indexOf("npm run portal:test:browser -- --reuse-checked-ci-build");
  assert.ok(check >= 0 && check < record && record < browser);
  assert.ok(!portal.includes("portal:test:lighthouse"), "Lighthouse must not serialize the browser matrix");
  assert.ok(lighthouse.includes("run: npm run portal:test:lighthouse"));
  assert.ok(lighthouse.includes("run: npm ci --ignore-scripts --prefer-offline"));
  assert.ok(lighthouse.includes("run: node --test scripts/test-lighthouse-transient-navigation.mjs"));
  assert.ok(!lighthouse.includes("--reuse-checked-ci-build") && !lighthouse.includes("portal-ci-build-reuse.mjs record"));
  const source = readFileSync(new URL("./run-portal-browser-acceptance.mjs", import.meta.url), "utf8");
  assert.match(source, /if \(process\.argv\.includes\(reuseFlag\)\) requireCheckedBuild\(repositoryRoot\);/);
  assert.match(source, /else run\("npm", \["run", "build", "--workspace=@novapharm\/portal"\]/);
  const benchmark = readFileSync(new URL("./run-portal-lighthouse.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(benchmark, /reuseFlag|requireCheckedBuild/);
  assert.match(benchmark, /run\("npm", \["run", "build", "--workspace=@novapharm\/portal"\]/);
});

test("independent Lighthouse stays mandatory and protected artifacts stay private", () => {
  const workflow = readFileSync(new URL("../.github/workflows/browser-acceptance.yml", import.meta.url), "utf8");
  const portal = workflow.split("\n  secure-portal:")[1].split("\n  portal-lighthouse:")[0];
  const lighthouse = workflow.split("\n  portal-lighthouse:")[1].split("\n  backend-workflows:")[0];
  const gate = workflow.split("\n  acceptance-gate:")[1];
  assert.ok(portal.includes("npm run api:check && npm run portal:check"));
  assert.ok(portal.includes("npm run portal:test:browser -- --reuse-checked-ci-build"));
  assert.ok(portal.includes("engine: [chromium, webkit]"), "Every supported browser engine must run");
  assert.ok(portal.includes("fail-fast: false"), "One engine failing must not skip sibling checks");
  assert.ok(portal.includes("PORTAL_BROWSER_ENGINES: ${{ matrix.engine }}"), "Each job must run only its assigned engine");
  assert.ok(portal.includes("portal-browser-${{ matrix.engine }}-"), "Protected evidence must not collide across engines");
  const suite = readFileSync(new URL("../apps/portal/test/browser-acceptance.ts", import.meta.url), "utf8");
  assert.ok(suite.includes('process.env["PORTAL_BROWSER_ENGINES"] ?? "chromium,webkit"'));
  assert.ok(suite.includes("for (const engine of selectedEngines) await runEngine"));
  assert.ok(portal.includes("always() && github.event.repository.private"));
  assert.ok(lighthouse.includes("name: Independent Portal Lighthouse acceptance"));
  assert.ok(lighthouse.includes("name: Run portal Lighthouse acceptance"));
  assert.ok(lighthouse.includes("artifacts/portal-lighthouse"));
  assert.ok(lighthouse.includes("always() && github.event.repository.private"));
  assert.ok(lighthouse.includes("always() && !github.event.repository.private"));
  assert.ok(gate.includes("- secure-portal"));
  assert.ok(gate.includes("- portal-lighthouse"));
  assert.ok(gate.includes("needs.secure-portal.result"));
  assert.ok(gate.includes("needs.portal-lighthouse.result"));
  assert.ok(gate.includes("= success"));
});

test("descriptor-based static tree binds nested paths and bytes and rejects symlink substitution", () => {
  const root = mkdtempSync(join(tmpdir(), "novapharm-static-integrity-"));
  try {
    const payload = join(root, "static"), nested = join(payload, "chunks");
    mkdirSync(nested, { recursive: true });
    const asset = join(nested, "a.js"), moved = join(nested, "b.js");
    writeFileSync(asset, "asset");
    const before = hashStaticTree(payload);
    assert.equal(before.files, 1);
    assert.deepEqual(hashStaticTree(payload), before);
    renameSync(asset, moved);
    assert.notDeepEqual(hashStaticTree(payload), before, "File names must be bound");
    renameSync(moved, asset);
    writeFileSync(join(nested, "extra.js"), "asset");
    assert.equal(hashStaticTree(payload).files, 2);
    rmSync(join(nested, "extra.js"));
    assert.deepEqual(hashStaticTree(payload), before);
    const outside = join(root, "outside.js");
    writeFileSync(outside, "asset");
    rmSync(asset);
    symlinkSync(outside, asset);
    assert.throws(() => hashStaticTree(payload), /ELOOP|symbolic link|no-follow/i);
    rmSync(asset);
    writeFileSync(asset, "asset");
    symlinkSync(nested, join(payload, "linked-directory"), "dir");
    assert.throws(() => hashStaticTree(payload), /ELOOP|symbolic link|no-follow/i);
    rmSync(join(payload, "linked-directory"));
    symlinkSync(payload, join(root, "linked-root"), "dir");
    assert.throws(() => hashStaticTree(join(root, "linked-root")), /ELOOP|ENOTDIR|symbolic link|no-follow/i);
    assert.deepEqual(hashStaticTree(payload), before);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("build receipt reads the checked descriptor and does not reopen a checked file path", () => {
  const source = readFileSync(new URL("./portal-ci-build-reuse.mjs", import.meta.url), "utf8");
  assert.match(source, /openSync\(path, flags\)/);
  assert.match(source, /fstatSync\(fd, \{ bigint: true \}\)/);
  assert.match(source, /readFileSync\(childFd\)/);
  assert.match(source, /constants\.O_NOFOLLOW/);
  assert.match(source, /constants\.O_NONBLOCK/);
  assert.match(source, /closeSync\(fd\)/);
  assert.doesNotMatch(source, /lstatSync\(|readFileSync\(absolute\)/);
});

test("receipt identity is bound to the Actions job and Node runtime as well as run and attempt", () => {
  const env = { GITHUB_RUN_ID: "1", GITHUB_RUN_ATTEMPT: "1", GITHUB_JOB: "secure-portal" };
  const identity = checkedBuildExecutionIdentity(env);
  assert.equal(identity.job, "secure-portal");
  assert.equal(identity.runtime.node, process.version);
  assert.equal(identity.runtime.abi, process.versions.modules);
  assert.equal(identity.runtime.platform, process.platform);
  assert.equal(identity.runtime.arch, process.arch);
  assert.throws(() => checkedBuildExecutionIdentity({ ...env, GITHUB_JOB: "" }), /job identity/);
  assert.throws(() => checkedBuildExecutionIdentity({ ...env, GITHUB_JOB: "../other" }), /job identity/);
  assert.throws(() => assertSameBuild(identity, checkedBuildExecutionIdentity({ ...env, GITHUB_JOB: "portal-lighthouse" })), /identity changed/);
  assert.throws(() => assertSameBuild(identity, { ...identity, runtime: { ...identity.runtime, node: "other" } }), /identity changed/);
});
