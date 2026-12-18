import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { PortalUser } from "../lib/gateway";
import { initialDraft, marketingAccess, marketingModules, marketingReleaseState, reviewPackage, validateDraft } from "../lib/marketing-foundation";

const admin: PortalUser = { username: "test-admin", displayName: "Test Admin", role: "admin", accessType: "admin", accessScopes: ["admin"], mustChangePassword: false };
test("marketing is admin-only and requires the existing verified session", () => {
  assert.equal(marketingAccess(null), "deny");
  assert.equal(marketingAccess({ ...admin, accessType: "employee", accessScopes: ["employee"] }), "deny");
  assert.equal(marketingAccess({ ...admin, accessType: "customer" }), "deny");
  assert.equal(marketingAccess({ ...admin, mustChangePassword: true }), "change-password");
  assert.equal(marketingAccess(admin), "allow");
  const page = readFileSync("app/admin/marketing/page.tsx", "utf8");
  assert.match(page, /await verifiedPortalSession/);
  assert.match(page, /decision !== "allow"/);
});
test("all twelve workspaces are represented; review export never authorises delivery", () => {
  assert.equal(marketingModules.length, 12);
  assert.deepEqual(validateDraft(initialDraft), []);
  const result = reviewPackage(initialDraft);
  assert.equal(result.liveSendingEnabled, false);
  assert.equal(result.status, "draft_not_approved");
  assert.equal(marketingReleaseState().allowed, false);
});
test("invalid campaign drafts cannot be exported", () => {
  for (const draft of [
    { ...initialDraft, title: "" },
    { ...initialDraft, subject: "Subject\r\nBcc: unexpected" },
    { ...initialDraft, scheduledUtc: "next Friday" },
    { ...initialDraft, body: "" },
  ]) {
    assert.ok(validateDraft(draft).length);
    assert.throws(() => reviewPackage(draft));
  }
});
