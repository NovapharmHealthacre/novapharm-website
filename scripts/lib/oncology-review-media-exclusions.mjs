import assert from "node:assert/strict";

const candidatePath = /^assets\/media\/oncology\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:avif|jpe?g|png|webp)$/;
const retiredEvidenceKey = /^supersededRepositoryBinaryCandidate(?:V[1-9][0-9]*)?$/;

export function oncologyReviewMediaExclusions(register, oncologyMediaFiles) {
  assert.ok(Array.isArray(register?.assets) && register.assets.length > 0, "Oncology media register is required");
  const excluded = new Set();
  const active = new Set();
  for (const asset of register.assets) {
    if (typeof asset.localPath === "string") active.add(asset.localPath.replace(/^\//, ""));
    // Base, detail and superseded evidence are review-only, even when an
    // older candidate uses a filename without a numbered slot prefix.
    const queue = [asset.candidateEvidence];
    while (queue.length) {
      const node = queue.pop();
      if (!node || typeof node !== "object") continue;
      for (const [key, entry] of Object.entries(node)) {
        if (key !== "repositoryBinaryCandidate" && !retiredEvidenceKey.test(key)) {
          if (entry && typeof entry === "object") queue.push(entry);
          continue;
        }
        assert.ok(typeof entry?.path === "string" && candidatePath.test(entry.path), "Invalid Oncology review media path");
        excluded.add(entry.path);
      }
    }
  }
  // Superseded slot files can remain in Git for provenance after their
  // register entry points at a replacement. Only an active localPath can
  // admit a numbered slot file to the public package.
  assert.ok(Array.isArray(oncologyMediaFiles), "Oncology media directory inventory is required");
  for (const name of oncologyMediaFiles) {
    assert.ok(typeof name === "string" && !/[/\\]/.test(name), "Invalid Oncology media directory entry");
    if (!/^slot-[0-9]+-/i.test(name)) continue;
    const path = "assets/media/oncology/" + name;
    assert.ok(candidatePath.test(path), "Invalid numbered Oncology media filename");
    if (!active.has(path)) excluded.add(path);
  }
  for (const path of excluded) {
    assert.ok(!active.has(path), "Oncology review file conflicts with an active public media path");
  }
  return excluded;
}
