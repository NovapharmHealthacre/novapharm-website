import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import {
  contactFiles, gh, hash, normalizeTitlePage, pages, plan, readPublicStatic, repository, sha40,
  successfulPagesDeployment, validatePlan, validatePortraitAssets, verifyLiveBaseline,
} from "./lib/scoped-leadership-pages.mjs";
import { REVIEWED_CONTACT_BLOBS, gitBlobSha } from "./verify-public-branding-only-release.mjs";

const config = plan();
const files = validatePlan(config);
const scope = new Set(pages);
const portraits = validatePortraitAssets(config, files);
const critical = ["index.html","technology/index.html","oncology/index.html","products/index.html",...contactFiles];
const git = (...args) => execFileSync("git", args, {encoding:"utf8", timeout:20_000}).trim();

function requireReleaseAuthority() {
  const settings = JSON.parse(readFileSync("config/intelligence/owner-production-constraints.json"));
  assert.equal(settings.productionSignoff, "not_granted");
  assert.equal(settings.publicBrandingRelease.scope, "public-static-with-preserved-contact");
  assert.equal(settings.publicBrandingRelease.enabled, true);
  assert.equal(settings.publicBrandingRelease.signoff, "granted");
  assert.equal(Object.keys(settings.productionPermissions).length, 11);
  assert.ok(Object.values(settings.productionPermissions).every(value => value === false));
  for (const [path, digest] of Object.entries(REVIEWED_CONTACT_BLOBS)) {
    assert.equal(gitBlobSha(readFileSync(path)), digest, "reviewed Contact source changed");
  }

  const {GITHUB_ACTOR, GITHUB_TRIGGERING_ACTOR, GITHUB_EVENT_NAME, GITHUB_REPOSITORY,
    GITHUB_REF, GITHUB_SHA, EXPECTED_SHA, APPROVED_SNAPSHOT_DIGEST} = process.env;
  assert.equal(GITHUB_ACTOR, config.owner);
  assert.equal(GITHUB_TRIGGERING_ACTOR, config.owner);
  assert.equal(GITHUB_EVENT_NAME, "workflow_dispatch");
  assert.equal(GITHUB_REPOSITORY, repository);
  assert.equal(GITHUB_REF, "refs/heads/main");
  assert.match(EXPECTED_SHA ?? "", sha40);
  assert.equal(EXPECTED_SHA, GITHUB_SHA);
  assert.equal(git("rev-parse", "HEAD"), EXPECTED_SHA);
  assert.equal(gh("git/ref/heads/main").object.sha, EXPECTED_SHA);
  assert.equal(hash(readFileSync("config/releases/leadership-1679-static.json")), APPROVED_SNAPSHOT_DIGEST);
  const pr = gh(`pulls/${config.pr}`);
  assert.equal(pr.merged, true);
  assert.equal(pr.merge_commit_sha, config.approvedSource);
  assert.equal(pr.base.ref, "main");
  git("merge-base", "--is-ancestor", config.approvedSource, EXPECTED_SHA);
  git("merge-base", "--is-ancestor", config.baseline.source, EXPECTED_SHA);
  const pagesSettings = gh("pages");
  assert.equal(pagesSettings.build_type, "workflow");
  assert.equal(pagesSettings.cname, "novapharmhealthcare.com");
  assert.equal(pagesSettings.https_enforced, true);
  return EXPECTED_SHA;
}

function requireCurrentBaseline() {
  const {deployment} = successfulPagesDeployment();
  assert.equal(deployment.id, config.baseline.deploymentId, "live Pages deployment advanced");
  assert.equal(deployment.sha, config.baseline.source, "live Pages source changed");
}

function allFiles(root, relative = "") {
  return readdirSync(join(root, relative), {withFileTypes:true}).flatMap(item => {
    const path = relative ? relative + "/" + item.name : item.name;
    assert.ok(item.isDirectory() || item.isFile(), "candidate has a link or special entry");
    return item.isDirectory() ? allFiles(root, path) : [path];
  });
}

function verifyArtifact(root, sha) {
  assert.deepEqual(allFiles(root).sort(), [...files.keys(), ...portraits.keys()].sort());
  for (const [path, entry] of [...files, ...portraits]) {
    const contents = readFileSync(join(root, path));
    if (scope.has(path)) {
      assert.equal(normalizeTitlePage(contents, sha, path), config.pages[path].templateSha256, path + " was not reviewed");
    } else {
      assert.equal(contents.length, entry.size, path + " size changed");
      assert.equal(hash(contents), entry.digest, path + " does not match the reviewed bytes");
    }
  }
}

async function assemble(site, rendered, sha) {
  requireCurrentBaseline();
  mkdirSync(site);
  const entries = [...files];
  const queue = entries.entries();
  await Promise.all(Array.from({length:8}, async () => {
    for (const [, [path, entry]] of queue) {
      const bytes = await readPublicStatic(path, entry.size);
      assert.equal(bytes.length, entry.size, path + " live size changed");
      assert.equal(hash(bytes), entry.digest, path + " live bytes changed");
      const target = join(site, path);
      mkdirSync(dirname(target), {recursive:true});
      const replacement = scope.has(path) ? readFileSync(join(rendered, path)) : bytes;
      writeFileSync(target, replacement, {flag:"wx"});
    }
  }));
  for (const path of portraits.keys()) {
    // Read the reviewed derivatives from Git. A local build may encode different bytes on another platform.
    const approvedBytes = execFileSync("git", ["show", `${sha}:${path}`], {timeout:20_000, maxBuffer:307_200});
    const target = join(site, path);
    mkdirSync(dirname(target), {recursive:true});
    writeFileSync(target, approvedBytes, {flag:"wx"});
  }
  verifyArtifact(site, sha);
  requireCurrentBaseline();
  console.log("Verified 1,810 unchanged files, four reviewed pages and nine reviewed portrait variants.");
}

const [action, directory, rendered] = process.argv.slice(2);
assert.ok(["assemble", "before-deploy", "after-deploy"].includes(action));
const sha = requireReleaseAuthority();
assert.ok(directory && lstatSync(dirname(resolve(directory))).isDirectory());
const site = resolve(directory);
if (action === "assemble") {
  assert.equal(basename(directory), "leadership-site");
  await assemble(site, resolve(rendered), sha);
} else if (action === "before-deploy") {
  verifyArtifact(site, sha);
  requireCurrentBaseline();
  await verifyLiveBaseline(files, [...critical, ...pages]);
  console.log("Verified staged Pages bytes and rechecked the live baseline immediately before deployment.");
} else {
  const live = new Map(files);
  for (const page of pages) {
    const contents = readFileSync(join(site, page));
    live.set(page, {size:contents.length, digest:hash(contents)});
  }
  for (let attempt = 0;; attempt++) {
    try {
      await verifyLiveBaseline(new Map([...live, ...portraits]), [...pages, ...portraits.keys(), ...critical]);
      console.log("Four leadership title pages, nine portrait variants and the unchanged critical pages verified live.");
      break;
    } catch (error) {
      if (attempt === 11) throw error;
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}
