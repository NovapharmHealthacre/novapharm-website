import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { compileOncologyV3, writeOncologyV3Assets } from "../../../scripts/lib/oncology-v3.mjs";
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

const applicationRoot = process.cwd();
const repositoryRoot = path.resolve(applicationRoot, "../..");
const sourceRoot = path.join(repositoryRoot, "assets");
const publicRoot = path.join(applicationRoot, "public", "assets");
const copyGovernedAsset = (source, destination) => cp(source, destination, {
  recursive: true,
  filter: (entry) => path.basename(entry) !== ".DS_Store",
});

await rm(publicRoot, { recursive: true, force: true });
await mkdir(publicRoot, { recursive: true });
await Promise.all([
  copyGovernedAsset(path.join(sourceRoot, "brand"), path.join(publicRoot, "brand")),
  copyGovernedAsset(path.join(sourceRoot, "media"), path.join(publicRoot, "media")),
]);

// The approved photographic crops live in the governed media tree and are
// copied verbatim above. Do not re-create them from retired SVG drawings.
const approvedMedia = ["approved-vial-photo-800.webp", "approved-earth-horizon-crest.webp"];
for (const file of approvedMedia) {
  const image = await readFile(path.join(publicRoot, "media", "capabilities", file));
  assert.ok(image.length > 500, `Approved photographic Capabilities image missing: ${file}`);
}

const logo = await readFile(path.join(publicRoot, "brand", "novapharm-healthcare-logo.svg"), "utf8");
assert.match(logo, /#9D1B32/i, "Official corporate logo does not use the approved identity red");
assert.doesNotMatch(logo, /<text\b/i, "Official corporate logo must remain path-based");
console.log("Corporate public media synchronised from the approved repository asset register.");

const oncologyV3 = compileOncologyV3(repositoryRoot);
if (oncologyV3.enabled) writeOncologyV3Assets(repositoryRoot, oncologyV3, publicRoot);
await writeFile(path.join(applicationRoot, "data", "oncology-v3.generated.json"), JSON.stringify({enabled: oncologyV3.enabled, body: oncologyV3.body})+"\n");
