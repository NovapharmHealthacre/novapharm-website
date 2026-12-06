import assert from "node:assert/strict";
import test from "node:test";
import {assertOncologyRemovalOnly, planOncologyReviewRemoval} from "./lib/oncology-review-removal-plan.mjs";

const entry = (path, byte = "a") => ({path, bytes: 4, sha256: byte.repeat(64)});
const approved = Array.from({length: 25}, (_, i) => entry("assets/media/oncology/photo-" + i + ".webp"));
const unused = entry("assets/media/oncology/retired-review.webp", "b");
const before = ["index.html", "technology/index.html", "oncology/index.html", "products/index.html"].map(path => entry(path)).concat(approved, unused);
const base = {before, approved, reviewOnly: [unused], referenced: new Set(approved.map(x => x.path))};

test("allows only exact, unlinked, unaccepted media removal", () => {
  const plan = planOncologyReviewRemoval(base);
  assert.deepEqual(plan.removed, [unused]);
  assert.deepEqual(plan.retained, before.slice(0, -1));
  assert.deepEqual(assertOncologyRemovalOnly({...base, after: plan.retained}), plan);
});

test("rejects removal of approved, linked, or mismatched files", () => {
  assert.throws(() => planOncologyReviewRemoval({...base, reviewOnly: [approved[0]]}), /accepted Oncology/);
  assert.throws(() => planOncologyReviewRemoval({...base, referenced: new Set([unused.path])}), /referenced/);
  assert.throws(() => planOncologyReviewRemoval({...base, reviewOnly: [entry(unused.path, "c")]}), /evidence does not match/);
  assert.throws(() => planOncologyReviewRemoval({...base, approved: approved.slice(1)}), /Exactly 25/);
  assert.throws(() => planOncologyReviewRemoval({...base, reviewOnly: [entry("assets/media/oncology/../retired.webp")]}), /Invalid/);
});

test("rejects substitution or changes to unrelated or approved bytes", () => {
  const after = before.slice(0, -1);
  assert.throws(() => assertOncologyRemovalOnly({...base, after: after.slice(1).concat(entry("surprise.html"))}), /Retained public file differs/);
  assert.throws(() => assertOncologyRemovalOnly({...base, after: after.map((x, i) => i === 4 ? entry(x.path, "c") : x)}), /Retained public file differs/);
  assert.throws(() => assertOncologyRemovalOnly({...base, after: before}), /Unexpected additions or deletions/);
  assert.throws(() => planOncologyReviewRemoval({...base, before: before.concat(before[0])}), /Duplicate/);
});
