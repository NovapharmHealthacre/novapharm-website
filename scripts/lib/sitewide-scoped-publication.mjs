import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export const oncologyScopedDescriptors = Object.freeze({
  "/": "text/html",
  "/oncology/": "text/html",
  "/assets/css/oncology-v3.css": "text/css",
  "/assets/js/oncology-v3.js": "javascript"
});
const sha = /^[0-9a-f]{40}$/;
const digest = /^[0-9a-f]{64}$/;

export function scopedOncologySource(receipt, siteSourceSha, { artifactMode = false, expectedSha } = {}) {
  assert.match(siteSourceSha, sha);
  if (artifactMode || expectedSha || siteSourceSha !== receipt.baselineSourceSha) return null;
  assert.match(receipt.oncologySourceSha, sha);
  assert.notEqual(receipt.oncologySourceSha, siteSourceSha);
  assert.match(receipt.approvedReceiptSha256, digest);
  assert.match(receipt.workflowRunId, /^\d+$/);
  assert.match(receipt.reviewArtifactId, /^\d+$/);
  assert.deepEqual(Object.keys(receipt.files).sort(), Object.keys(oncologyScopedDescriptors).sort(),
    "Unknown route in scoped Oncology readback");
  return receipt.oncologySourceSha;
}

export async function verifyScopedOncologyBytes(receipt, readBytes) {
  for (const [route, type] of Object.entries(oncologyScopedDescriptors)) {
    const expected = receipt.files[route];
    assert.match(expected.sha256, digest);
    assert.ok(Number.isSafeInteger(expected.bytes) && expected.bytes > 0 && expected.bytes < 1600000);
    const actual = await readBytes(route, type);
    assert.ok(Buffer.isBuffer(actual));
    assert.equal(actual.length, expected.bytes, "Scoped Oncology publication length differs: " + route);
    assert.equal(createHash("sha256").update(actual).digest("hex"), expected.sha256,
      "Scoped Oncology publication bytes differ: " + route);
  }
}
