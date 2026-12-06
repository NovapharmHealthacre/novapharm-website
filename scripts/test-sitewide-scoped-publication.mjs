import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { oncologyScopedDescriptors, scopedOncologySource, verifyScopedOncologyBytes } from "./lib/sitewide-scoped-publication.mjs";

const fixtures = Object.fromEntries(Object.keys(oncologyScopedDescriptors).map(route => [route, Buffer.from("fixture " + route)]));
const receipt = {
  workflowRunId: "123",
  reviewArtifactId: "456",
  approvedReceiptSha256: "a".repeat(64),
  baselineSourceSha: "b".repeat(40),
  oncologySourceSha: "c".repeat(40),
  files: Object.fromEntries(Object.entries(fixtures).map(([route, body]) => [
    route, { bytes: body.length, sha256: createHash("sha256").update(body).digest("hex") }
  ]))
};
const record = async route => fixtures[route];

test("the scoped source is restricted to the exact public baseline", () => {
  assert.equal(scopedOncologySource(receipt, receipt.baselineSourceSha), receipt.oncologySourceSha);
  assert.equal(scopedOncologySource(receipt, "d".repeat(40)), null);
  assert.equal(scopedOncologySource(receipt, receipt.baselineSourceSha, { artifactMode: true }), null);
  assert.equal(scopedOncologySource(receipt, receipt.baselineSourceSha, { expectedSha: receipt.baselineSourceSha }), null);
});

test("reject malformed or broadened scope records before authorising a distinct route", () => {
  assert.throws(() => scopedOncologySource({ ...receipt, oncologySourceSha: "not-a-sha" }, receipt.baselineSourceSha));
  assert.throws(() => scopedOncologySource({ ...receipt, files: { ...receipt.files, "/contact/": {} } }, receipt.baselineSourceSha), /Unknown route/);
});

test("an exact match requires the baseline and every expected route and asset", async () => {
  const read = [];
  await verifyScopedOncologyBytes(receipt, async (route, type) => {
    read.push(route);
    assert.equal(type, oncologyScopedDescriptors[route]);
    return record(route);
  });
  assert.deepEqual(read, Object.keys(oncologyScopedDescriptors));
  for (const changed of Object.keys(fixtures)) {
    await assert.rejects(verifyScopedOncologyBytes(receipt, async route =>
      route === changed ? Buffer.alloc(fixtures[route].length, 0) : record(route)), /publication bytes differ/);
  }
});
