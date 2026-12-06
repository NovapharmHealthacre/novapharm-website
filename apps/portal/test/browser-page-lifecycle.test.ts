import assert from "node:assert/strict";
import test from "node:test";
import { canReuseModulePage, pageReuseMode, runModulePageSequence } from "./browser-page-lifecycle";

const module = {
  code: "customer.invoices", area: "customer", writeCapability: "none_read_only",
  releaseClassification: "informational_only", validationDataState: "synthetic_non_confidential_only",
};

test("reuse defaults to fresh and is bounded to explicit synthetic read-only WebKit scopes", () => {
  assert.equal(pageReuseMode({}), "fresh");
  assert.throws(() => pageReuseMode({ PORTAL_BROWSER_PAGE_REUSE: "unsafe" }));
  assert.equal(canReuseModulePage("bounded", "webkit", "tablet-834", "customer", module), true);
  for (const viewport of ["desktop-1280", "desktop-1440", "mobile-390", "mobile-320"]) {
    assert.equal(canReuseModulePage("bounded", "webkit", viewport, "customer", module), false);
  }
  assert.equal(canReuseModulePage("fresh", "webkit", "tablet-834", "customer", module), false);
  assert.equal(canReuseModulePage("bounded", "chromium", "tablet-834", "customer", module), false);
  assert.equal(canReuseModulePage("bounded", "webkit", "tablet-834", "employee", module), false);
  for (const change of [
    { code: "customer.account" }, { code: "customer.new-module" }, { area: "admin" },
    { writeCapability: "write" }, { validationDataState: "production" }, { releaseClassification: "activated" },
  ]) {
    assert.equal(canReuseModulePage("bounded", "webkit", "tablet-834", "customer", { ...module, ...change }), false);
  }
});

test("lease preserves order, closes at three uses and isolates ineligible modules", async () => {
  let next = 0;
  const closed: number[] = [];
  const visits: string[] = [];
  await runModulePageSequence([1, 2, 3, 4, 0, 5, 6], {
    eligible: (value) => value !== 0,
    open: async () => ({ id: ++next }),
    inspect: async (page, value) => { visits.push(`${page.id}:${value}`); },
    clean: async () => true,
    close: async (page) => { closed.push(page.id); },
  });
  assert.deepEqual(visits, ["1:1", "1:2", "1:3", "2:4", "3:0", "4:5", "4:6"]);
  assert.deepEqual(closed, [1, 2, 3, 4]);
});

test("dirty page is replaced; a failed inspection is propagated and its page closed", async () => {
  let next = 0;
  const closed: number[] = [];
  const visits: number[] = [];
  await assert.rejects(runModulePageSequence([1, 2, 3], {
    eligible: () => true,
    open: async () => ({ id: ++next }),
    inspect: async (page, value) => {
      visits.push(page.id);
      if (value === 2) throw new Error("synthetic assertion failure");
    },
    clean: async () => false,
    close: async (page) => { closed.push(page.id); },
  }), /synthetic assertion failure/);
  assert.deepEqual(visits, [1, 2]);
  assert.deepEqual(closed, [1, 2]);
});

test("fresh mode creates one new page for every module", async () => {
  let next = 0;
  const closed: number[] = [];
  await runModulePageSequence([1, 2, 3], {
    eligible: () => false,
    open: async () => ({ id: ++next }),
    inspect: async (page, value) => { assert.equal(page.id, value); },
    clean: async () => { throw new Error("fresh page must not be reused"); },
    close: async (page) => { closed.push(page.id); },
  });
  assert.deepEqual(closed, [1, 2, 3]);
});
