import assert from "node:assert/strict";
import test from "node:test";
import { validateIntelligenceBackendOrigin, verifyIntelligenceBackend } from "./verify-intelligence-backend-binding.mjs";
const origin = "https://private-api.example.com";
function response(status, body, cache = "no-store") {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": cache } });
}
function fixture(url, init) {
  assert.equal(url.origin, origin);
  assert.equal(init.redirect, "manual");
  assert.equal(init.method, "GET");
  assert.equal(init.headers.origin, "https://intelligence.novapharmhealthcare.com");
  assert.equal(init.headers.cookie, undefined);
  assert.equal(init.headers.authorization, undefined);
  if (url.pathname === "/api/health/live") return response(200, { service: "novapharm-api", status: "live" });
  if (url.pathname === "/api/health/ready") return response(200, { service: "novapharm-api", status: "ready", ready: true, environment: "production", database: "ready", migration: "current" });
  return response(403, { error: "Forbidden" });
}
test("reject absent, non-isolated and insecure origins", () => {
  for (const value of [undefined, "", "http://private-api.example.com", "https://intelligence.novapharmhealthcare.com", "https://portal.novapharmhealthcare.com", "https://novapharmhealthcare.com", "https://staging-api.example.com", "https://nutraxin-api.example.com", "https://localhost", "https://127.0.0.1", "https://a:b@private-api.example.com", origin + "/api", origin + "?x=1"]) {
    assert.throws(() => validateIntelligenceBackendOrigin(value));
  }
  assert.equal(validateIntelligenceBackendOrigin(origin + "/"), origin);
});
test("require a distinct live and ready API plus explicit anonymous denials", async () => {
  const result = await verifyIntelligenceBackend(origin, { fetchImplementation: fixture });
  assert.equal(result.checks.length, 5);
  assert.equal(result.anonymousBindingPreflight, "passed");
  assert.equal(result.productionAcceptance, "not-established");
  assert.equal(result.authenticatedBoardSession, "required");
});
test("reject wrong service, degraded database, validation environment and unsafe access", async () => {
  for (const [path, value] of [
    ["/api/health/live", response(200, { service: "novapharm-web", status: "live" })],
    ["/api/health/ready", response(503, { status: "degraded" })],
    ["/api/health/ready", response(200, { service: "novapharm-api", status: "ready", ready: true, environment: "validation", database: "ready", migration: "current" })],
    ["/api/v1/intelligence/readiness", response(503, {})],
    ["/api/v1/intelligence/readiness", response(200, {})],
    ["/api/v1/intelligence/readiness", response(302, {})],
    ["/api/v1/intelligence/readiness", response(403, {}, "public")],
  ]) {
    await assert.rejects(verifyIntelligenceBackend(origin, { fetchImplementation: (url, init) => url.pathname === path ? value : fixture(url, init) }));
  }
});
