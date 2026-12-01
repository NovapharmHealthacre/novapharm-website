import { pathToFileURL } from "node:url";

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
      !hostname.includes(".") || /^[0-9.]+$/.test(hostname) || hostname.includes(":") ||
      /(?:^|[.-])(?:staging|stage|stg|preview|sandbox|test|nutraxin)(?:[.-]|$)/i.test(hostname)) {
    throw new Error("Backend must be isolated from the frontend, corporate, retail, local and staging origins.");
  }
  return parsed.origin;
}

const protectedPaths = [
  "/api/v1/intelligence/readiness",
  "/api/v1/intelligence/regulatory/us/fda-labels?drug=apixaban",
  "/api/v1/intelligence/evidence/us/clinical-trials?intervention=apixaban",
];

export async function verifyIntelligenceBackend(value, { fetchImplementation = globalThis.fetch } = {}) {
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
    const payload = await response.json();
    if (payload.service !== "novapharm-api") throw new Error(path + " is not the separate NovaPharm API.");
    if (path.endsWith("/live") && payload.status !== "live") throw new Error("Backend liveness not accepted.");
    if (path.endsWith("/ready") && (payload.status !== "ready" || payload.ready !== true || payload.database !== "ready" || payload.migration !== "current" || payload.environment !== "production")) {
      throw new Error("Backend production database, migration or application readiness not accepted.");
    }
    checks.push({ path, status: response.status });
  }
  for (const path of protectedPaths) {
    const response = await request(path, "application/json");
    if (![401, 403].includes(response.status)) throw new Error(path.split("?")[0] + " must explicitly deny anonymous access; HTTP " + response.status);
    if (!/\\bno-store\\b/i.test(response.headers.get("cache-control") ?? "")) throw new Error("Protected API must deny with no-store.");
    await response.body?.cancel();
    checks.push({ path: path.split("?")[0], status: response.status });
  }
  return { origin, checks, anonymousBindingPreflight: "passed", productionAcceptance: "not-established", authenticatedBoardSession: "required", immutableReleaseAndDatabaseEvidence: "required" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await verifyIntelligenceBackend(process.env.APPROVED_INTELLIGENCE_API_ORIGIN), null, 2));
  } catch (error) {
    console.error("Intelligence backend preflight blocked:", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  }
}
