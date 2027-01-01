import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const source = (name: string) => readFileSync(path.join(process.cwd(), name), "utf8");

test("approved V7 secure entry uses the exact monochrome mark and cinematic artwork", () => {
  const view = source("components/intelligence-sign-in.tsx");
  const styles = source("components/intelligence-sign-in.module.css");
  assert.match(view, /novapharm-intelligence-logo-reverse\.svg/);
  assert.match(view, /width=\{1950\}[\s\S]*height=\{337\}/);
  assert.doesNotMatch(view, /wordmark-white\.svg/);
  const reverse = readFileSync("../../assets/brand/novapharm-intelligence-logo-reverse.svg");
  assert.equal(createHash("sha256").update(reverse).digest("hex"), "0fc0272d8ab5c441193959f4afa3bac7939a5ca02ab706d5fb67c78cd6c62e1f");
  assert.match(view, /Intelligence\.<br \/>Within reach\./);
  assert.match(view, /Welcome back\./);
  assert.match(styles, /earth\.webp/);
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(styles, /max-width:760px/);
  const image = readFileSync("../../assets/media/intelligence-v7/earth.webp");
  assert.equal(image.length, 117180);
  assert.equal(createHash("sha256").update(image).digest("hex"), "8b12e01ffa636820faebfba04443aa2d34afe191dc8d1eee7203d98b4c479f65");
  assert.match(view, /phase === "email" \|\| phase === "choice"/);
  assert.match(view, /Not yet enabled/);
  assert.match(view, /Continue with Google/);
  assert.match(view, /Sign in with a passkey/);
  assert.match(view, /phase !== "password" && phase !== "mfa"/);
  assert.match(view, /IntelligencePublicPreview/);
});

test("visual redesign preserves Cognito and customer security boundaries", () => {
  const view = source("components/intelligence-sign-in.tsx");
  const sync = source("scripts/sync-public-assets.mjs");
  assert.match(view, /href="\/auth\/customer\/start"/);
  assert.match(view, /href="\/auth\/customer\/start\?mode=reset"/);
  assert.match(view, /href="\/auth\/customer\/register"/);
  assert.match(view, /fetch\("\/customer\/session"/);
  assert.match(view, /fetch\("\/customer\/logout"/);
  assert.match(view, /response\.ok/);
  assert.match(view, /autoComplete="current-password"/);
  assert.match(view, /completeCognitoCardSignIn/);
  assert.match(view, /beginCognitoCardSignIn/);
  assert.doesNotMatch(view, /localStorage|sessionStorage/);
  assert.doesNotMatch(view, /fetch\("\/auth\/customer\/login"|bypass|mock-user/);
  assert.match(sync, /assets\/media\/intelligence-v7/);
});

test("customer registration binds enumerated GBP plan and cycle to the signed identity transaction only", () => {
  const route = source("app/auth/customer/register/route.ts");
  const core = source("../../src/core/intelligence-customer-oidc.mjs");
  assert.match(route, /request\?\.nextUrl\.searchParams\.get\("plan"\)/);
  assert.match(route, /request\?\.nextUrl\.searchParams\.get\("cycle"\)/);
  assert.match(route, /requestedPlan,/);
  assert.match(route, /requestedCycle,/);
  assert.match(core, /requestedBillingSelection/);
  assert.match(core, /requestedPlanBoundToSignedCookie/);
  assert.doesNotMatch(route, /checkout\.stripe\.com|createIntelligenceSubscriptionCheckout|billingGrant|grantAccess/);
});

test("workspace preview uses native accessible button grouping", () => {
  const preview = source("components/intelligence-public-preview.tsx");
  assert.match(preview, /<fieldset className=\{styles\["previewTabs"\]\}>/);
  assert.match(preview, /<legend className=\{styles\["srOnly"\]\}>Workspace preview<\/legend>/);
  assert.match(preview, /aria-pressed=\{view === "terminal"\}/);
});
