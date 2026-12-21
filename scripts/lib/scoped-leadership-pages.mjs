import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const repository = "NovapharmHealthacre/novapharm-website";
export const origin = "https://novapharmhealthcare.com";
export const workflow = ".github/workflows/leadership-1679-pages-release.yml";
export const pages = Object.freeze([
  "about/company/index.html",
  "about/governance/index.html",
  "leadership/index.html",
  "leadership/nishita-trivedi/index.html",
]);
const portraitBase = "assets/media/leadership/nishita-trivedi";
export const portraitPaths = Object.freeze([480, 768, 960].flatMap(width =>
  ["avif", "jpg", "webp"].map(format => `${portraitBase}-${width}.${format}`)
));
export const contactFiles = Object.freeze([
  "contact/index.html", "account-application/index.html", "legal/privacy/index.html",
  "assets/js/contact-production.js", "assets/js/account-request-production.js",
  "assets/css/novapharm-unified-20261107.css",
]);
export const hash = bytes => createHash("sha256").update(bytes).digest("hex");
export const sha40 = /^[a-f0-9]{40}$/;
const sha64 = /^[a-f0-9]{64}$/;

export function plan() {
  return JSON.parse(readFileSync(new URL("../../config/releases/leadership-1679-static.json", import.meta.url), "utf8"));
}

export function validatePlan(config) {
  assert.equal(config.schema, "novapharm.pages.scoped-leadership.v1");
  assert.equal(config.owner, "NovapharmHealthacre");
  assert.equal(config.pr, 1679);
  assert.match(config.approvedSource, sha40);
  assert.match(config.baseline.source, sha40);
  assert.match(config.baseline.originalDesignDigest, sha64);
  assert.ok(Number.isSafeInteger(config.baseline.deploymentId) && config.baseline.deploymentId > 0);
  assert.deepEqual(Object.keys(config.pages).sort(), [...pages]);
  for (const path of pages) assert.match(config.pages[path].templateSha256, sha64);
  assert.equal(config.baseline.verifiedFileCount, 1814);
  assert.equal(config.files.length, config.baseline.verifiedFileCount);
  const files = new Map();
  let totalBytes = 0;
  let previousPath = "";
  for (const [path, size, digest] of config.files) {
    assert.match(path, /^[A-Za-z0-9._/-]+$/);
    assert.ok(path.split("/").every(part => part && part !== "." && part !== ".."));
    assert.ok(path > previousPath && !files.has(path), "unordered or duplicate snapshot path");
    assert.ok(Number.isSafeInteger(size) && size >= 0 && size <= 8_000_000);
    assert.match(digest, sha64);
    files.set(path, {size, digest});
    totalBytes += size;
    previousPath = path;
  }
  assert.equal(totalBytes, 57_539_080);
  for (const required of ["index.html", "technology/index.html", "oncology/index.html", ...pages, ...contactFiles]) {
    assert.ok(files.has(required), "snapshot has no " + required);
  }
  return files;
}

export function validatePortraitAssets(config, baseline) {
  assert.deepEqual(config.portraitAssets.map(([path]) => path), portraitPaths);
  const assets = new Map();
  for (const [path, size, digest] of config.portraitAssets) {
    assert.ok(!baseline.has(path), "portrait path already exists in the live baseline");
    assert.ok(Number.isSafeInteger(size) && size > 0 && size <= 307_200);
    assert.match(digest, sha64);
    assets.set(path, {size, digest});
  }
  return assets;
}

export function gh(endpoint) {
  return JSON.parse(execFileSync("gh", ["api", "--method", "GET", `repos/${repository}/${endpoint}`], {
    encoding: "utf8", timeout: 30_000, maxBuffer: 6 * 1024 * 1024,
  }));
}

export function successfulPagesDeployment(api = gh) {
  const entries = api("deployments?environment=github-pages&per_page=12");
  for (const deployment of entries) {
    assert.ok(Number.isSafeInteger(deployment.id));
    assert.match(deployment.sha, sha40);
    const status = api(`deployments/${deployment.id}/statuses?per_page=20`).find(item => item.state === "success");
    if (status) return {deployment, status};
  }
  throw new Error("No successful Pages deployment could be resolved");
}

export function scopedDeploymentSha(deployment, status, api = gh, requireTrace = false) {
  if (deployment?.environment !== "github-pages" || status?.state !== "success") return null;
  const url = status.log_url || status.target_url || "";
  const pattern = new RegExp(`^https://github\\.com/${repository}/actions/runs/(\\d+)(?:/job/\\d+)?$`);
  const match = url.match(pattern);
  if (!match) {
    assert.ok(!requireTrace, "Pages deployment has no verifiable GitHub Actions trace");
    return null;
  }
  const run = api(`actions/runs/${match[1]}`);
  if (run.path !== workflow) return null;
  const config = plan();
  assert.equal(run.repository?.full_name, repository);
  assert.equal(run.head_repository?.full_name, repository);
  assert.equal(run.head_sha, deployment.sha);
  assert.match(run.head_sha, sha40);
  assert.equal(run.head_branch, "main");
  assert.equal(run.event, "workflow_dispatch");
  assert.equal(run.actor?.login, config.owner);
  assert.equal(run.triggering_actor?.login, config.owner);
  return run.head_sha;
}

export function publicPath(path) {
  if (path === "index.html") return "/";
  return "/" + (path.endsWith("/index.html") ? path.slice(0,-10) : path);
}

export async function readPublicStatic(path, limit, fetcher = fetch) {
  assert.match(path, /^[A-Za-z0-9._/-]+$/);
  assert.ok(path.split("/").every(part => part && part !== "." && part !== ".."));
  const url = origin + publicPath(path);
  const response = await fetcher(url, {
    redirect: "error", headers: {"Accept-Encoding":"identity", "Cache-Control":"no-cache"},
    signal: AbortSignal.timeout(20_000),
  });
  assert.equal(response.status, 200, url);
  const chunks = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    assert.ok(size <= limit, path + " exceeded the reviewed byte limit");
    chunks.push(part);
  }
  return Buffer.concat(chunks, size);
}

export async function verifyLiveBaseline(files, selected, load = readPublicStatic) {
  for (const path of selected) {
    const entry = files.get(path);
    assert.ok(entry, "unreviewed live path: " + path);
    const contents = await load(path, entry.size);
    assert.equal(contents.length, entry.size, path + " byte count changed");
    assert.equal(hash(contents), entry.digest, path + " differs from the recovered deployment");
  }
}

export function normalizeTitlePage(contents, sha, pathname) {
  const html = contents.toString("utf8");
  const sourceTag = `<meta name="novapharm-source-sha" content="${sha}">`;
  assert.equal(html.split(sourceTag).length, 2, pathname + " needs one exact source stamp");
  assert.ok(!html.includes("not a statutory director"), pathname + " contains the superseded label");
  if (pathname === "leadership/index.html") {
    assert.ok(html.includes("<span>Statutory Director</span><h3>Dr Nishita Trivedi</h3>"));
  }
  if (pathname === "leadership/nishita-trivedi/index.html") {
    assert.ok(html.includes('class="governance-badge">Statutory Director<'));
  }
  if (pathname.startsWith("leadership/")) {
    assert.ok(html.includes('src="/' + portraitBase + '-960.jpg"'), pathname + " missing the approved portrait");
    assert.ok(html.includes('alt="Portrait of Dr Nishita Trivedi"'), pathname + " missing the portrait description");
  }
  return hash(html.replace(sourceTag, '<meta name="novapharm-source-sha" content="REVIEWED_SOURCE_SHA">'));
}
