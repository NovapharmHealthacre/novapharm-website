import assert from "node:assert/strict";

const candidatePath = /^assets\/media\/oncology\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:avif|jpe?g|png|webp)$/;

export function oncologyReviewMediaExclusions(register) {
  assert.ok(Array.isArray(register?.assets) && register.assets.length > 0, "Oncology media register is required");
  const excluded = new Set();
  const active = new Set();
  for (const asset of register.assets) {
    if (typeof asset.localPath === "string") active.add(asset.localPath.replace(/^\//, ""));
    // The base candidate and optional detail evidence are both review-only.
    const queue = [asset.candidateEvidence];
    while (queue.length) {
      const node = queue.pop();
      if (!node || typeof node !== "object") continue;
      for (const [key, entry] of Object.entries(node)) {
        if (key !== "repositoryBinaryCandidate") {
          if (entry && typeof entry === "object") queue.push(entry);
          continue;
        }
        assert.ok(typeof entry?.path === "string" && candidatePath.test(entry.path), "Invalid Oncology review media path");
        excluded.add(entry.path);
      }
    }
  }
  for (const path of excluded) {
    assert.ok(!active.has(path), "Oncology review file conflicts with an active public media path");
  }
  return excluded;
}
