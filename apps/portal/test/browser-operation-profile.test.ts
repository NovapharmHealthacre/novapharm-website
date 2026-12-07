import assert from "node:assert/strict";
import test from "node:test";
import { createOperationProfile, verifyNavigationSnapshot } from "./browser-operation-profile";

test("profiles successful and failed operations without swallowing failures or recording content", async () => {
  let now = 0;
  const profile = createOperationProfile(() => now);
  assert.equal(await profile.measure("navigation", async () => { now += 12; return 7; }), 7);
  await assert.rejects(profile.measure("navigation", async () => { now += 8; throw new Error("private synthetic fixture"); }), /private synthetic fixture/);
  assert.deepEqual(profile.summary(), [{ operation: "navigation", calls: 2, failures: 1, totalMs: 20, maxMs: 12 }]);
});

test("navigation snapshot retains exact route multiplicity and current-state assertions", () => {
  const expected = [{ route: "/one/", current: "page" }, { route: "/two/", current: null }];
  const links = [{ href: "/one/", current: "page" }, { href: "/two/", current: null }];
  assert.doesNotThrow(() => verifyNavigationSnapshot(links, expected, "fixture"));
  for (const invalid of [
    [links[0]],
    [links[0], links[0]],
    [{ href: "/wrong/", current: "page" }, links[1]],
    [{ href: "/one/", current: null }, links[1]],
    [links[0], { href: "/two/", current: "page" }],
  ]) {
    assert.throws(() => verifyNavigationSnapshot(invalid.filter((link) => link !== undefined), expected, "fixture"));
  }
});
