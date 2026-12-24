import assert from "node:assert/strict";

const imagePath = /^assets\/media\/oncology\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:avif|jpe?g|png|webp)$/;
const sha256 = /^[a-f0-9]{64}$/;
const protectedPages = ["index.html", "technology/index.html", "oncology/index.html"];

function index(rows, label) {
  assert.ok(Array.isArray(rows), label + " must be an array");
  const map = new Map();
  for (const x of rows) {
    const p = x?.path;
    assert.ok(typeof p === "string" && p.length > 0 && !p.startsWith("/") &&
      !/[\\\r\n\0]/.test(p) && p.split("/").every(s => s && s !== "." && s !== ".."),
      "Invalid " + label + " path");
    assert.ok(!map.has(p), "Duplicate " + label + " path");
    assert.ok(sha256.test(x.sha256 ?? "") && Number.isSafeInteger(x.bytes) && x.bytes >= 0,
      "Invalid " + label + " file identity");
    map.set(p, x);
  }
  return map;
}

// Pure preflight only. A protected caller must get the baseline manifest and
// public reference scan from the exact currently deployed archive, and the
// signed image identities and review-only evidence from verified source.
export function planOncologyReviewRemoval({before, approved, reviewOnly, referenced}) {
  const original = index(before, "baseline");
  const keep = index(approved, "approved");
  const candidates = index(reviewOnly, "review-only");
  assert.ok(referenced instanceof Set, "Verified public references required");
  for (const p of protectedPages) assert.ok(original.has(p), "Protected page missing");
  assert.equal(keep.size, 25, "Exactly 25 accepted Oncology images required");
  for (const [p, x] of keep) {
    assert.ok(imagePath.test(p), "Invalid approved Oncology image path");
    const live = original.get(p);
    assert.ok(live && live.sha256 === x.sha256 && live.bytes === x.bytes,
      "Approved Oncology image does not match the deployed archive");
  }

  const removed = [];
  for (const [p, x] of candidates) {
    assert.ok(imagePath.test(p), "Removal must be an Oncology image");
    assert.ok(!keep.has(p), "Removal includes an accepted Oncology image");
    const live = original.get(p);
    if (!live) continue;
    assert.ok(!referenced.has(p), "Removal includes an image referenced by public content");
    assert.ok(live.sha256 === x.sha256 && live.bytes === x.bytes,
      "Review-only evidence does not match the deployed archive");
    removed.push(live);
  }
  assert.ok(removed.length > 0, "No review-only images in the deployed archive");
  const removal = new Set(removed.map(x => x.path));
  return { removed, retained: before.filter(x => !removal.has(x.path)) };
}

export function assertOncologyRemovalOnly({before, after, approved, reviewOnly, referenced}) {
  const plan = planOncologyReviewRemoval({before, approved, reviewOnly, referenced});
  const actual = index(after, "candidate");
  assert.equal(actual.size, plan.retained.length, "Unexpected additions or deletions");
  for (const x of plan.retained) {
    const y = actual.get(x.path);
    assert.ok(y && y.sha256 === x.sha256 && y.bytes === x.bytes, "Retained public file differs");
  }
  return plan;
}
