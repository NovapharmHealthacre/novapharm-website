import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
verifyV7Canonical((await get("technology/index.html")).toString("utf8"), sha, hash(read(css)));
const legacy = (await get("technology/legacy/index.html")).toString("utf8");
assert.ok(legacy.includes('id="npi-exp-shell"') && legacy.includes('id="intelligence-workspace-directory"'));
assert.equal((legacy.match(/data-npi-workspace="/g)||[]).length, 22);
assert.ok(legacy.includes('name="robots" content="noindex, follow"'));
const media = "assets/media/intelligence-v7/";
const files = [css, "assets/js/intelligence-v7.js", "assets/js/intelligence-v7-research.js", "assets/js/intelligence-live-research.js",
  ...["earth.webp","sun.webp","galaxy.webp","map-uk.webp","map-world.webp","wordmark-white.svg"].map(name => media + name)];
for (const file of files) {
  const bytes = await get(file);
  assert.ok(bytes.length > 0, file);
  assert.equal(hash(bytes), hash(read(file)), "V7 released bytes differ: " + file);
}
console.log("Verified V7 canonical design, exact source receipt, asset bytes and retained 22-workspace experience.");
