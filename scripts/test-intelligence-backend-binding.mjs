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
  for (const value of [undefined, "", "http://private-api.example.com", "https://intelligence.novapharmhealthcare.com", "https://portal.novapharmhealthcare.com", "https://novapharmhealthcare.com", "https://staging-api.example.com", "https://nutraxin-api.example.com", "https://localhost", "https://127.0.0.1", "https://a:b@private-api.example.com", origin + "/api", origin + "?x=1", "https://intelligence.novapharmhealthcare.com.", "https://127.1", "https://[::ffff:127.0.0.1]"]) {
    assert.throws(() => validateIntelligenceBackendOrigin(value));
  }
  assert.equal(validateIntelligenceBackendOrigin(origin + "/"), origin);
});
test("require a distinct live and ready API plus explicit anonymous denials", async () => {
  const result = await verifyIntelligenceBackend(origin, { fetchImplementation: fixture });
  assert.equal(result.checks.length, 9);
  assert.equal(result.metadataAnonymousDenials, "not-tested");
  for (const path of ["/api/v1/intelligence/medicines/search", "/api/v1/intelligence/medicines/medicine-00000000000000000000000000000000", "/api/v1/intelligence/markets/observations", "/api/v1/intelligence/geographies/nearby"]) assert.ok(result.checks.some(c => c.path === path && c.status === 403));
  assert.equal(result.atlasInstitutionalAcceptance, "required");
  assert.equal(result.sourceRightsAndEvidenceAcceptance, "required");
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

test("deny unprotected geographical and governed medicine endpoints, ambiguous caching and oversized health responses", async () => {
  for (const path of ["/api/v1/intelligence/medicines/search", "/api/v1/intelligence/medicines/medicine-00000000000000000000000000000000", "/api/v1/intelligence/markets/observations", "/api/v1/intelligence/geographies/nearby"]) {
    for (const [status, cache] of [[200, "no-store"], [302, "no-store"], [403, "public, no-store"], [403, "no-store, s-maxage=30"], [403, "x-no-store"]]) {
      await assert.rejects(verifyIntelligenceBackend(origin, { fetchImplementation: (url, init) => url.pathname === path ? response(status, {}, cache) : fixture(url, init) }));
    }
  }
  for (const body of [JSON.stringify({ service:"novapharm-api", status:"live", padding:"x".repeat(17000) }), "invalid-json", "[]"]) {
    await assert.rejects(verifyIntelligenceBackend(origin, { fetchImplementation: (url, init) => url.pathname === "/api/health/live" ? new Response(body, {headers:{"content-type":"application/json"}}) : fixture(url, init) }));
  }
});

const metadataPaths = ["/api/v1/intelligence/geography/countries", "/api/v1/intelligence/geography/GB/overview", "/api/v1/intelligence/geography/GB/coverage", "/api/v1/intelligence/atlas/layers"];
test("explicit metadata qualification adds four anonymous denials, preserves existing checks and never grants production acceptance", async () => {
  const result = await verifyIntelligenceBackend(origin, { fetchImplementation: fixture, requireMetadataDenials: true });
  assert.equal(result.checks.length, 13);
  for (const path of metadataPaths) assert.ok(result.checks.some(c => c.path === path && c.status === 403));
  assert.equal(result.metadataAnonymousDenials, "passed");
  assert.equal(result.productionAcceptance, "not-established");
  assert.equal(result.authenticatedBoardSession, "required");
  for (const flag of ["true", 1, null]) await assert.rejects(verifyIntelligenceBackend(origin, { fetchImplementation: () => assert.fail("network must not be used"), requireMetadataDenials: flag }));
});
test("metadata qualification rejects disabled routes, redirects, anonymous data and shared caching", async () => {
  for (const path of metadataPaths) {
    for (const [status, cache] of [[404,"no-store"],[200,"no-store"],[302,"no-store"],[503,"no-store"],[403,"public, no-store"],[401,"no-store, s-maxage=30"],[403,"private"]]) {
      await assert.rejects(verifyIntelligenceBackend(origin, { requireMetadataDenials: true, fetchImplementation: (url, init) => url.pathname === path ? response(status, {}, cache) : fixture(url, init) }));
    }
  }
});
