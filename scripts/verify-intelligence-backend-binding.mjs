import { pathToFileURL } from "node:url";
import { isIP } from "node:net";

const portalOrigin = "https://intelligence.novapharmhealthcare.com";
const corporateOrigin = "https://novapharmhealthcare.com";
const separateCustomerOrigin = "https://portal.novapharmhealthcare.com";

export function validateIntelligenceBackendOrigin(value) {
  if (typeof value !== "string" || !value.trim()) throw new Error("A separately approved backend HTTPS origin is required.");
  const parsed = new URL(value);
  const hostname = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash || parsed.port) {
    throw new Error("Backend must be an HTTPS origin with no credentials, path, query, fragment or nonstandard port.");
  }
  if ([portalOrigin, corporateOrigin, separateCustomerOrigin].includes(parsed.origin) ||
      ["localhost", "127.0.0.1", "[::1]"].includes(hostname) ||
      !hostname.includes(".") || hostname.endsWith(".") || isIP(hostname) || /^[0-9.]+$/.test(hostname) || hostname.includes(":") ||
      /(?:^|[.-])(?:staging|stage|stg|preview|sandbox|test|nutraxin)(?:[.-]|$)/i.test(hostname)) {
    throw new Error("Backend must be isolated from the frontend, corporate, retail, local and staging origins.");
  }
  return parsed.origin;
}

const protectedPaths = [
  "/api/v1/intelligence/readiness",
  "/api/v1/intelligence/medicines/search?q=apixaban&limit=1",
  "/api/v1/intelligence/medicines/medicine-00000000000000000000000000000000",
  "/api/v1/intelligence/markets/observations",
  "/api/v1/intelligence/geographies/nearby",
  "/api/v1/intelligence/regulatory/us/fda-labels?drug=apixaban",
  "/api/v1/intelligence/evidence/us/clinical-trials?intervention=apixaban",
];

// These routes are disabled by default on the server. Require explicit anonymous
// denial (not 404) when qualifying an enabled metadata candidate.
const metadataProtectedPaths = Object.freeze([
  "/api/v1/intelligence/geography/countries?limit=1",
  "/api/v1/intelligence/geography/GB/overview",
  "/api/v1/intelligence/geography/GB/coverage",
  "/api/v1/intelligence/atlas/layers",
]);

// Bounded health evidence. Do not buffer an arbitrary reverse-proxy response.
async function readHealthJson(response) {
  const maxBytes = 16384;
  const length = response.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
    await response.body?.cancel();
    throw new Error("Backend health response exceeds the evidence limit.");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Backend health response missing.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Backend health response exceeds the evidence limit.");
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const result = JSON.parse(body);
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("Invalid health evidence.");
    return result;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
function privateDenialCache(value) {
  const directives = (value ?? "").split(",").map(v => v.trim().toLowerCase());
  return directives.includes("no-store") && !directives.some(v => /^(?:public|s-maxage)(?:\s*=|$)/.test(v));
}

export async function verifyIntelligenceBackend(value, { fetchImplementation = globalThis.fetch, requireMetadataDenials = false } = {}) {
  if (typeof requireMetadataDenials !== "boolean") throw new Error("Metadata denial acceptance must be explicitly boolean.");
  const origin = validateIntelligenceBackendOrigin(value);
  const checks = [];
  async function request(path, accept) {
    const response = await fetchImplementation(new URL(path, origin), {
      method: "GET", redirect: "manual", cache: "no-store",
      signal: AbortSignal.timeout(15000),
      headers: { accept, origin: portalOrigin },
    });
    return response;
  }
  for (const path of ["/api/health/live", "/api/health/ready"]) {
    const response = await request(path, "application/json");
    if (response.status !== 200) throw new Error(path + " failed with HTTP " + response.status);
    if (!(response.headers.get("content-type") ?? "").includes("application/json")) throw new Error(path + " did not return JSON.");
    const payload = await readHealthJson(response);
    if (payload.service !== "novapharm-api") throw new Error(path + " is not the separate NovaPharm API.");
    if (path.endsWith("/live") && payload.status !== "live") throw new Error("Backend liveness not accepted.");
    if (path.endsWith("/ready") && (payload.status !== "ready" || payload.ready !== true || payload.database !== "ready" || payload.migration !== "current" || payload.environment !== "production")) {
      throw new Error("Backend production database, migration or application readiness not accepted.");
    }
    checks.push({ path, status: response.status });
  }
  for (const path of [...protectedPaths, ...(requireMetadataDenials ? metadataProtectedPaths : [])]) {
    const response = await request(path, "application/json");
    if (![401, 403].includes(response.status)) throw new Error(path.split("?")[0] + " must explicitly deny anonymous access; HTTP " + response.status);
    await response.body?.cancel();
    if (!privateDenialCache(response.headers.get("cache-control"))) throw new Error("Protected API must deny with no-store and no shared-cache directives.");
    checks.push({ path: path.split("?")[0], status: response.status });
  }
  return { origin, checks, anonymousBindingPreflight: "passed", metadataAnonymousDenials: requireMetadataDenials ? "passed" : "not-tested", productionAcceptance: "not-established", authenticatedBoardSession: "required", atlasInstitutionalAcceptance: "required", sourceRightsAndEvidenceAcceptance: "required", immutableReleaseAndDatabaseEvidence: "required" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const metadata = process.env.NPI_PREFLIGHT_REQUIRE_METADATA_DENIALS;
    if (metadata !== undefined && metadata !== "true" && metadata !== "false") throw new Error("Invalid metadata preflight flag.");
    console.log(JSON.stringify(await verifyIntelligenceBackend(process.env.APPROVED_INTELLIGENCE_API_ORIGIN, { requireMetadataDenials: metadata === "true" }), null, 2));
  } catch (error) {
    console.error("Intelligence backend preflight blocked:", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  }
}
