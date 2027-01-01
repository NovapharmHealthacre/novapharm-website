import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { verifyOriginalHtml } from "./lib/original-v10-v13-production-contract.mjs";
import { verifyV7Canonical } from "./promote-intelligence-v7.mjs";
const args = process.argv.slice(2);
const staged = args[0] === "--artifact";
assert.ok(staged || args[0] === "--live");
const root = staged ? resolve(args[1]) : process.cwd();
const sha = staged ? args[2] : args[1];
assert.match(sha, /^[0-9a-f]{40}$/);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const read = file => readFileSync(resolve(root, file));
async function live(file) {
  const route = file.endsWith("/index.html") ? file.slice(0,-"index.html".length) : file;
  const response = await fetch("https://novapharmhealthcare.com/" + route + "?v7=" + sha,
    { redirect:"manual", cache:"no-store", signal:AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, route);
  return Buffer.from(await response.arrayBuffer());
}
const get = staged ? async file => read(file) : live;
const css = "assets/css/intelligence-v7.css";
const canonical = (await get("technology/index.html")).toString("utf8");
const liveOriginal = !staged && canonical.includes('data-original-design-release="intelligence-v13"');
if (liveOriginal) {
  // The production V13 page has its own reviewed HTML and content-addressed
  // scripts. Pin the expected source, never infer it from the network response.
  verifyOriginalHtml(canonical, "intelligence-v13", sha);
  for (const tag of ["main", "h1", "header", "footer"]) {
    assert.equal(canonical.match(new RegExp("<" + tag + "\\b", "g"))?.length, 1, tag);
  }
  assert.equal(canonical.match(/<section\b/g)?.length, 11);
  const expected = ["intelligence-v13.css", "services.css", "shared-chrome.css",
    "intelligence-v13-1.js", "intelligence-v13-2.js", "intelligence-v13-3.js",
    "intelligence-v13-4.js", "intelligence-v13-media.js", "shared-chrome.js"];
  const assets = [...canonical.matchAll(/(?:src|href)="\/assets\/original-design\/([a-z0-9-]+\.(?:js|css))\?v=([a-f0-9]{16})"/g)];
  assert.deepEqual(assets.map(m => m[1]).sort(), expected.slice().sort());
  for (const name of expected) {
    const version = assets.find(m => m[1] === name)[2];
    assert.equal(hash(await get("assets/original-design/" + name)).slice(0,16), version, name);
  }
} else {
  verifyV7Canonical(canonical, sha, hash(read(css)));
}
const legacy = (await get("technology/legacy/index.html")).toString("utf8");
assert.ok(legacy.includes('id="npi-exp-shell"') && legacy.includes('id="intelligence-workspace-directory"'));
assert.equal((legacy.match(/data-npi-workspace="/g)||[]).length, 22);
assert.ok(legacy.includes('name="robots" content="noindex, follow"'));
const media = "assets/media/intelligence-v7/";
const files = [css, "assets/brand/novapharm-intelligence-logo.svg", "assets/brand/novapharm-intelligence-logo-reverse.svg", "assets/brand/novapharm-intelligence-favicon.svg", "assets/js/intelligence-v7.js", "assets/js/intelligence-v7-research.js", "assets/js/intelligence-live-research.js",
  ...["earth.webp","sun.webp","galaxy.webp","map-uk.webp","map-world.webp","wordmark-white.svg"].map(name => media + name)];
for (const file of files) {
  const bytes = await get(file);
  assert.ok(bytes.length > 0, file);
  assert.equal(hash(bytes), hash(read(file)), "V7 released bytes differ: " + file);
}
console.log("Verified", liveOriginal ? "V13" : "V7", "canonical design, exact source, asset bytes and retained 22-workspace experience.");
