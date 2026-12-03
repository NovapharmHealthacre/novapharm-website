import { createGlobalResearchMetadataGateway } from "./intelligence-global-data-api.mjs";

const prefix = "/api/v1/intelligence";
const routes = new Set([prefix + "/geography/countries", prefix + "/atlas/layers"]);
const countryRoute = /^\/api\/v1\/intelligence\/geography\/[A-Z]{2}\/(?:overview|coverage)$/;
export function isGlobalResearchMetadataRoute(pathname) {
  return typeof pathname === "string" && (routes.has(pathname) || countryRoute.test(pathname));
}

// Called only after the actual server's host, origin and preview guards.
// The trusted server supplies auth and rate-limiting closures, never client values.
export async function dispatchGlobalResearchMetadata({request, pathname, enabled, authorizeBoard, allowRate, send}) {
  if (!isGlobalResearchMetadataRoute(pathname)) return false;
  const deny = (status, error, extra = {}) => send(status, {error, productionAccepted:false}, {"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff", ...extra});
  if (enabled !== true) { deny(404, "Not found."); return true; }
  if (request?.method !== "GET") { deny(405, "Method not allowed.", {Allow:"GET"}); return true; }
  // Ensure the same parsed path is passed to the metadata gateway, not another route.
  let url;
  try {
    if (typeof request.url !== "string" || request.url.length > 2048 || !request.url.startsWith("/") || request.url.startsWith("//")) throw new Error();
    url = new URL(request.url, "https://internal.invalid");
    if (url.pathname !== pathname || url.origin !== "https://internal.invalid" || url.hash) throw new Error();
  } catch { deny(400, "Invalid request."); return true; }
  if (await allowRate() !== true) { deny(429, "Too many research metadata requests."); return true; }
  // Existing scopedAuthentication emits its own 401/403 denial. Never send metadata on failure.
  if (await authorizeBoard() !== true) return true;
  const gateway = createGlobalResearchMetadataGateway({authorizeBoardRequest: candidate => candidate === request});
  const result = await gateway(request);
  send(result.status, result.body, result.headers);
  return true;
}
