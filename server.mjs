import "dotenv/config";
import { observabilityStatus } from "./src/observability/azure-monitor.mjs";
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, isAbsolute, join, normalize, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { constants as zlibConstants, createBrotliCompress, createGzip } from "node:zlib";
import {
  activateCustomer,
  applicationDetail,
  applicationDocumentContext,
  applicationNotificationContext,
  createLead,
  createOrder,
  createPurchaseOrder,
  createProduct,
  createSupplier,
  listApplications,
  listAudit,
  listCustomers,
  leadDetail,
  leadNotificationContext,
  listLeads,
  listOrders,
  listProducts,
  listPurchaseOrders,
  listSuppliers,
  operationalDashboard,
  markApplicationDocumentsSubmitted,
  setApplicationStatus,
  submitCustomerApplication,
  syncStatus
} from "./src/core/domain-service.mjs";
import { storeDocument } from "./src/core/document-service.mjs";
import {
  applicationUploadState,
  completeApplicationUploads,
  createApplicationUploadAuthorisations,
  refreshApplicationUploadAuthorisations,
  releaseApplicationUploadReservation,
  reserveApplicationUpload
} from "./src/core/application-upload-service.mjs";
import { previewAccessAllowed } from "./src/core/preview-auth.mjs";
import {
  advanceWorkflow,
  authorisedEnterpriseSearch,
  createCustomerQualityComplaint,
  createCustomerReturn,
  createCustomerSupport,
  enterpriseModuleSnapshot,
  transitionProductLifecycle
} from "./src/core/enterprise-domain-service.mjs";
import { medicineIdentityDetail, nearbyHealthcareOrganisations, queryMedicineAnalytics, searchMedicines } from "./src/core/medicines-intelligence-service.mjs";
import { inspectWmsPrice, publishWmsPrice } from "./src/core/wms-price-bridge.mjs";
import { listCommerceProducts, saveCommerceDraft } from "./src/core/wms-commerce-editor.mjs";
import { listWmsPilotFeedback, submitWmsPilotFeedback, summariseWmsPilotFeedback } from "./src/core/wms-pilot-feedback.mjs";
import { inspectNhsbsaEpdPrivateApi } from "./src/core/intelligence-nhsbsa-epd-private-api.mjs";
import { probeOfficialPublicPharmaSource, OFFICIAL_LIVE_PROBE_PLANS } from "./src/core/intelligence-official-live-pharma-probes.mjs";
import { CA_DPD_SOURCE, probeCanadianDpdPublicSource } from "./src/core/intelligence-canada-dpd-public-live-probe.mjs";
import { ES_CIMA_PROBE, probeCimaPublicMedicine } from "./src/core/intelligence-es-cima-public-live-probe.mjs";
import { intelligenceReleaseReadiness } from "./src/core/intelligence-release-readiness.mjs";
import { discoverUkTenderNotices } from "./src/core/intelligence-uk-tender-discovery.mjs";
import { searchOpenFdaLabels } from "./src/core/regulatory/openfda-labels.mjs";
import { searchFdaEvidence } from "./src/core/regulatory/openfda-evidence.mjs";
import { searchClinicalTrialsStudies } from "./src/core/regulatory/clinicaltrials-studies.mjs";
import {
  changePassword,
  consumeRateLimit,
  countActiveSessions,
  createPersistentSession,
  getPersistentSession,
  hasPortalAdministrator,
  portalUsersFromEnvironment,
  provisionBootstrapAdmin,
  provisionAuthUsers,
  recordSecurityEvent,
  revokePersistentSession,
  revokeUserSessions,
  verifyCredentials
} from "./src/core/auth-service.mjs";
import { databaseProvider, databaseReady } from "./src/data/database.mjs";
import { processSharePointEvents, sharePointFolderPlan } from "./src/integrations/sharepoint/sync-engine.mjs";
import { processPolarSpeedEvents } from "./src/integrations/polar-speed/sync-engine.mjs";
import { processDocumentScanEvents } from "./src/integrations/azure-storage/scan-engine.mjs";
import { emailIntegrationStatus, emailNotificationPreview, emailQueueStatus, processEmailRetries, replayEmailNotification, sendApplicationNotifications, sendLeadNotifications } from "./src/integrations/email/client.mjs";
import { documentStorageStatus } from "./src/storage/document-store.mjs";
import { appServicePrincipalFromHeaders, provisionFederatedIdentity } from "./src/core/entra-identity.mjs";
import { verifyPortalGatewayIdentity } from "./src/core/portal-gateway-identity.mjs";
import { isResolvedSecret, isUnresolvedSecretReference } from "./src/core/secret-value.mjs";
import { hasSharePointCredentials } from "./src/integrations/sharepoint/graph-client.mjs";
import { executeInternalAiReview, internalAiGatewayStatus } from "./src/core/ai/ai-gateway.mjs";
import { safeJsonStringify } from "./src/security/safe-json.mjs";
import { probeVisualSearchReadiness, searchApprovedVisualCatalogue } from "./src/core/intelligence-visual-search.mjs";

const root = resolve(process.cwd());
const applicationVersion = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const secureContentRoot = resolve(process.env.SECURE_CONTENT_ROOT || join(root, "_secure"));

const isProduction = process.env.NODE_ENV === "production";
const isPreview = process.env.PREVIEW_MODE === "true";
const isLocalPortal = process.env.LOCAL_PORTAL_MODE === "true";
const isBrowserValidation = process.env.BROWSER_VALIDATION_MODE === "true";
const serverMode = String(process.env.NOVAPHARM_SERVER_MODE || "unified").toLowerCase();
if (!["unified", "api-only"].includes(serverMode)) throw new Error("NOVAPHARM_SERVER_MODE must be unified or api-only.");
const isApiOnly = serverMode === "api-only";
const loginRateLimit = isBrowserValidation ? 16 : 8;
const previewUsername = String(process.env.PREVIEW_ACCESS_USERNAME || "");
const previewPassword = String(process.env.PREVIEW_ACCESS_PASSWORD || "");
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const sessionSecret = process.env.SESSION_SECRET || (isProduction ? "" : "local-dev-session-secret-change-me");
const sessionTtlMs = Number(process.env.SESSION_TTL_MS || 8 * 60 * 60 * 1000);
const sessionIdleTimeoutMs = Number(process.env.SESSION_IDLE_TIMEOUT_MS || 30 * 60 * 1000);
const publicOrigin = new URL(process.env.PUBLIC_ORIGIN || process.env.SITE_URL || `http://${host}:${port}`).origin;
const apiOrigin = new URL(process.env.PUBLIC_API_ORIGIN || publicOrigin).origin;
const portalOrigin = new URL(process.env.PORTAL_ORIGIN || publicOrigin).origin;
const allowedOrigins = new Set([
  publicOrigin,
  portalOrigin,
  ...String(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => new URL(value).origin),
]);
const accessRedirects = {
  customer: "/portal/dashboard/",
  employee: "/employee/dashboard/",
  board: "/portal/executive-platform/",
  admin: "/admin/dashboard/"
};
const configuredPortalUsers = portalUsersFromEnvironment(process.env, { isProduction });

if (!isResolvedSecret(sessionSecret, { minimumBytes: 32 })) {
  throw new Error("SESSION_SECRET must resolve to at least 32 bytes.");
}
if (!Number.isFinite(sessionTtlMs) || sessionTtlMs <= 0 || !Number.isFinite(sessionIdleTimeoutMs) || sessionIdleTimeoutMs <= 0 || sessionIdleTimeoutMs > sessionTtlMs) {
  throw new Error("Session lifetimes must be positive and SESSION_IDLE_TIMEOUT_MS must not exceed SESSION_TTL_MS.");
}
if (isPreview && (!previewUsername || isUnresolvedSecretReference(previewUsername) || !isResolvedSecret(previewPassword, { minimumBytes: 16 }))) {
  throw new Error("PREVIEW_ACCESS_USERNAME and a resolved PREVIEW_ACCESS_PASSWORD of at least 16 bytes are required when PREVIEW_MODE=true.");
}
if (isLocalPortal) {
  const localRuntimeRoot = resolve(dirname(process.env.DATABASE_PATH || ""));
  if (isProduction || isPreview || host !== "127.0.0.1" || port !== 4173 || publicOrigin !== "http://127.0.0.1:4173") {
    throw new Error("LOCAL_PORTAL_MODE must run only at http://127.0.0.1:4173 in a non-production, non-preview process.");
  }
  if (databaseProvider !== "sqlite" || process.env.DOCUMENT_STORAGE_PROVIDER !== "local-validation" || process.env.EMAIL_PROVIDER !== "local-capture") {
    throw new Error("The local owner portal requires SQLite, local-validation document storage and local-capture email.");
  }
  for (const path of [process.env.DATABASE_PATH, process.env.DOCUMENT_STORAGE_ROOT]) {
    if (!path || !isWithinDirectory(localRuntimeRoot, resolve(path))) throw new Error("Local portal data must remain inside its protected runtime root.");
  }
  for (const variable of ["RESEND_API_KEY", "MICROSOFT_CLIENT_SECRET", "MICROSOFT_CERTIFICATE_PRIVATE_KEY", "AZURE_STORAGE_CONNECTION_STRING", "SHAREPOINT_DRIVE_ID"]) {
    if (process.env[variable]) throw new Error(`${variable} must not be supplied to the local owner portal.`);
  }
}
if (isBrowserValidation) {
  if (isProduction || isPreview || host !== "127.0.0.1" || publicOrigin !== "http://127.0.0.1:4178") {
    throw new Error("BROWSER_VALIDATION_MODE must run only at http://127.0.0.1:4178 in a non-production process.");
  }
  if (databaseProvider !== "sqlite" || process.env.DOCUMENT_STORAGE_PROVIDER !== "local-validation" || process.env.EMAIL_PROVIDER !== "local-capture") {
    throw new Error("Browser validation requires SQLite, local-validation document storage and local-capture email.");
  }
  for (const variable of ["RESEND_API_KEY", "MICROSOFT_CLIENT_SECRET", "MICROSOFT_CERTIFICATE_PRIVATE_KEY", "AZURE_STORAGE_CONNECTION_STRING", "SHAREPOINT_DRIVE_ID"]) {
    if (process.env[variable]) throw new Error(`${variable} must not be supplied to browser validation.`);
  }
}

if (isProduction) {
  const requiredProductionVariables = ["SECURE_CONTENT_ROOT", "PUBLIC_ORIGIN", "PUBLIC_API_ORIGIN", "SITE_URL"];
  if (isApiOnly) requiredProductionVariables.push("PORTAL_ORIGIN");
  for (const variable of requiredProductionVariables) {
    if (!process.env[variable]) throw new Error(`${variable} is required in production.`);
  }
  if (databaseProvider === "sqlite" && !process.env.DATABASE_PATH) throw new Error("DATABASE_PATH is required for the SQLite production provider.");
  if (databaseProvider === "azure-sql" && (!process.env.AZURE_SQL_SERVER || !process.env.AZURE_SQL_DATABASE)) {
    throw new Error("AZURE_SQL_SERVER and AZURE_SQL_DATABASE are required for the Azure SQL production provider.");
  }
  if (host !== "0.0.0.0") throw new Error("HOST must be 0.0.0.0 in production.");
  for (const [variable, value] of [["PUBLIC_ORIGIN", publicOrigin], ["PUBLIC_API_ORIGIN", apiOrigin], ["PORTAL_ORIGIN", portalOrigin]]) {
    if (!value.startsWith("https://")) throw new Error(`${variable} must use HTTPS in production.`);
  }
  if (new URL(process.env.SITE_URL).origin !== publicOrigin) throw new Error("SITE_URL must match PUBLIC_ORIGIN.");
}

await provisionBootstrapAdmin(process.env, { requireCompromiseCheck: isProduction, fetchImplementation: isProduction ? globalThis.fetch : null });
if (configuredPortalUsers.length) await provisionAuthUsers(configuredPortalUsers);
if (!await hasPortalAdministrator() && process.env.ENTRA_AUTH_ENABLED !== "true") {
  if (isProduction) throw new Error("A persistent portal administrator must be configured in production.");
  console.warn("Portal login is not configured. Set the initial admin variables or PORTAL_USERS_JSON with hashed credentials.");
}

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf"
};

const blockedPublicTopLevel = new Set([
  "_secure",
  "architecture",
  "audit",
  "compliance",
  "data",
  "database",
  "deployment",
  "final-report",
  "geo",
  "integrations",
  "node_modules",
  "performance",
  "private-content",
  "public",
  "scripts",
  "security",
  "seo",
  "sharepoint",
  "src"
]);
const blockedPublicRootFiles = new Set([
  "Dockerfile",
  "package.json",
  "package-lock.json",
  "README.md",
  "render.yaml",
  "server.mjs"
]);

function securityHeaders(extra = {}, { allowPrivateInline = false } = {}) {
  const productionUpgrade = isProduction ? ["upgrade-insecure-requests"] : [];
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": [
      "default-src 'self'",
      `script-src 'self'${allowPrivateInline ? " 'unsafe-inline'" : ""}`,
      `style-src 'self'${allowPrivateInline ? " 'unsafe-inline'" : ""}`,
      "font-src 'self'",
      "img-src 'self' data: https:",
      "connect-src 'self'",
      "frame-src 'none'",
      "object-src 'none'",
      "worker-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      ...productionUpgrade
    ].join("; "),
    ...extra
  };
  if (isPreview || isLocalPortal || isBrowserValidation || isApiOnly) headers["X-Robots-Tag"] = "noindex, nofollow, noarchive";
  if (isProduction) headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  return headers;
}

const corsHeadersByResponse = new WeakMap();

function responseSecurityHeaders(response, extra = {}, options = {}) {
  const corsHeaders = corsHeadersByResponse.get(response) || {};
  corsHeadersByResponse.delete(response);
  return securityHeaders({ ...corsHeaders, ...extra }, options);
}

function json(response, status, payload, headers = {}) {
  response.writeHead(status, responseSecurityHeaders(response, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }));
  response.end(safeJsonStringify(payload));
}

function parseCookies(request) {
  return Object.fromEntries((request.headers.cookie || "").split(";").filter(Boolean).map((cookie) => {
    const [key, ...rest] = cookie.trim().split("=");
    return [key, decodeURIComponent(rest.join("="))];
  }));
}

function cookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "SameSite=Lax"];
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (isProduction) parts.push("Secure");
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  return parts.join("; ");
}

function csrfToken(request) {
  const cookies = parseCookies(request);
  return cookies.np_csrf || "";
}

function requireCsrf(request) {
  const sent = request.headers["x-csrf-token"];
  const stored = csrfToken(request);
  return Boolean(sent && stored && sent === stored);
}

function hasAllowedOrigin(request) {
  if (!isProduction && !isLocalPortal && !isBrowserValidation && !isApiOnly) return true;
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    return allowedOrigins.has(new URL(origin).origin);
  } catch {
    return false;
  }
}

function applyCorsHeaders(request, response) {
  const origin = request.headers.origin;
  if (!origin || !hasAllowedOrigin(request)) return;
  const normalisedOrigin = new URL(origin).origin;
  corsHeadersByResponse.set(response, {
    "Access-Control-Allow-Origin": normalisedOrigin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-CSRF-Token, X-Application-Upload-Token",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin"
  });
}

function hasAllowedHost(request) {
  if (!isProduction && !isLocalPortal && !isBrowserValidation && !isApiOnly) return true;
  const received = String(request.headers.host || "").toLowerCase();
  const allowed = new Set([
    new URL(publicOrigin).host.toLowerCase(),
    new URL(apiOrigin).host.toLowerCase(),
    new URL(portalOrigin).host.toLowerCase(),
    String(process.env.WEBSITE_HOSTNAME || "").toLowerCase()
  ].filter(Boolean));
  return allowed.has(received);
}

function networkFingerprint(request) {
  const forwardedAddress = process.env.WEBSITE_INSTANCE_ID
    ? request.headers["x-forwarded-for"]?.split(",")[0]?.trim()
    : "";
  const address = forwardedAddress || request.socket.remoteAddress || "local";
  return createHmac("sha256", sessionSecret).update(address).digest("hex");
}

async function rateLimit(request, key, limit, windowMs) {
  return (await consumeRateLimit(`${key}:${networkFingerprint(request)}`, limit, windowMs)).allowed;
}

function normalizeAccessType(value) {
  return accessRedirects[String(value || "").toLowerCase()] ? String(value).toLowerCase() : "customer";
}

function signSession(sessionId) {
  return createHmac("sha256", sessionSecret).update(sessionId).digest("hex");
}

function validSessionSignature(id, signature) {
  if (!id || !signature) return false;
  const expected = Buffer.from(signSession(id), "hex");
  const actual = Buffer.from(String(signature), "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function createSession(user, accessType = "customer") {
  const { id } = await createPersistentSession(user, accessType, sessionTtlMs);
  return `${id}.${signSession(id)}`;
}

function referrerDomain(request) {
  try { return request.headers.referer ? new URL(request.headers.referer).hostname : ""; }
  catch { return ""; }
}

function getSession(request) {
  const value = parseCookies(request).np_session;
  if (!value) return null;
  const [id, signature] = value.split(".");
  if (!validSessionSignature(id, signature)) return null;
  return getPersistentSession(id, { idleTimeoutMs: sessionIdleTimeoutMs });
}

function protectedPath(pathname) {
  return (pathname.startsWith("/portal/") && pathname !== "/portal/") ||
    pathname.startsWith("/employee/") ||
    pathname.startsWith("/board/") ||
    pathname.startsWith("/admin/") ||
    /^\/NP_[A-Za-z0-9_]+\.html$/.test(pathname) ||
    pathname.startsWith("/docs/");
}

function requiredScope(pathname) {
  if (pathname.startsWith("/admin/")) return "admin";
  if (pathname.startsWith("/employee/")) return "employee";
  if (pathname.startsWith("/board/") || pathname.startsWith("/portal/executive-platform/") || pathname.startsWith("/portal/ceo-dashboard/") || /^\/NP_[A-Za-z0-9_]+\.html$/.test(pathname) || pathname.startsWith("/docs/")) return "board";
  if (pathname.startsWith("/portal/")) return "customer";
  return null;
}

function canAccessPath(session, pathname) {
  if (pathname === "/portal/change-password" || pathname === "/portal/change-password/") return Boolean(session);
  const scope = requiredScope(pathname);
  if (!scope) return true;
  return session?.accessScopes?.includes(scope) || session?.accessScopes?.includes("admin");
}

function hasScope(session, scopes) {
  return Boolean(session && scopes.some((scope) => session.accessScopes?.includes(scope) || session.accessScopes?.includes("admin")));
}

function enterpriseContext(session) {
  const localOwnerCustomer = (isLocalPortal || isBrowserValidation) && session.accessType === "customer" && hasScope(session, ["admin"])
    ? "demo-customer-001"
    : null;
  return {
    username: session.username,
    displayName: session.displayName,
    role: session.role,
    accessType: session.accessType,
    accessScopes: session.accessScopes,
    customerId: session.customerId || localOwnerCustomer,
    userId: session.userId || null
  };
}

function isWithinDirectory(directory, filePath) {
  const pathFromDirectory = relative(directory, filePath);
  return pathFromDirectory === "" || (!pathFromDirectory.startsWith("..") && !isAbsolute(pathFromDirectory));
}

async function readBody(request) {
  const raw = await readRawBody(request, 512 * 1024);
  if (!raw.length) return {};
  try {
    return JSON.parse(raw.toString("utf8"));
  } catch {
    throw Object.assign(new Error("Request body must be valid JSON."), { statusCode: 400 });
  }
}

async function readRawBody(request, maxBytes = 10 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error("Request body is too large."), { statusCode: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function safeFilePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const normalized = normalize(decoded).replace(/^(\.\.[/\\])+/, "");
  const pathSegments = normalized.split("/").filter(Boolean);
  if (pathSegments.some((segment) => segment.startsWith("."))) return null;
  if (blockedPublicTopLevel.has(pathSegments[0])) return null;
  if (pathSegments.length === 1 && blockedPublicRootFiles.has(pathSegments[0])) return null;
  const executivePrefix = "/portal/executive-platform";
  const rootExecutiveMatch = normalized.match(/^\/(NP_[A-Za-z0-9_]+\.html)$/);
  let filePath;

  const secureFile = (path) => {
    const candidate = resolve(secureContentRoot, path);
    return isWithinDirectory(secureContentRoot, candidate) ? candidate : null;
  };
  const publicFile = (path) => {
    const candidate = resolve(root, `.${path}`);
    return isWithinDirectory(root, candidate) ? candidate : null;
  };

  if (normalized === "/") {
    filePath = publicFile("/index.html");
  } else if (normalized === "/portal/ceo-dashboard" || normalized === "/portal/ceo-dashboard/") {
    filePath = secureFile("executive-platform/NP_CEO.html");
  } else if (normalized === executivePrefix || normalized === `${executivePrefix}/`) {
    filePath = secureFile("executive-platform/index.html");
  } else if (normalized.startsWith(`${executivePrefix}/`)) {
    filePath = secureFile(`executive-platform/${normalized.slice(`${executivePrefix}/`.length)}`);
  } else if (rootExecutiveMatch) {
    filePath = secureFile(`executive-platform/${rootExecutiveMatch[1]}`);
  } else if (normalized.startsWith("/docs/")) {
    filePath = secureFile(`executive-platform/docs/${normalized.slice("/docs/".length)}`);
  } else if ((normalized.startsWith("/portal/") && normalized !== "/portal/") || normalized.startsWith("/employee/") || normalized.startsWith("/admin/") || normalized.startsWith("/board/")) {
    filePath = secureFile(normalized.slice(1));
  } else if (normalized.startsWith("/vendor/")) {
    filePath = publicFile(`/public${normalized}`);
  } else {
    filePath = publicFile(normalized);
  }
  if (!filePath) return null;

  const contentRoot = isWithinDirectory(secureContentRoot, filePath) ? secureContentRoot : root;
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = resolve(join(filePath, "index.html"));
  }
  if (!existsSync(filePath) && !extname(filePath)) {
    const withIndex = resolve(join(filePath, "index.html"));
    if (isWithinDirectory(contentRoot, withIndex)) filePath = withIndex;
  }
  return isWithinDirectory(contentRoot, filePath) ? filePath : null;
}

async function portalData(session) {
  if (session.accessType === "customer") {
    const context = enterpriseContext(session);
    if (!context.customerId) throw Object.assign(new Error("A customer account is not linked to this identity."), { statusCode: 403 });
    return {
      dashboard: await operationalDashboard(context.customerId),
      dataPolicy: "Customer values are restricted to the authenticated customer account and come from the canonical database."
    };
  }
  return {
    dashboard: await operationalDashboard(),
    integrations: await syncStatus(),
    sharePointFolders: sharePointFolderPlan(),
    dataPolicy: "Operational values come from the canonical database. External source states are shown explicitly when credentials or contracts are not configured."
  };
}

async function adminSummary() {
  const dashboard = await operationalDashboard();
  const leads = await listLeads(20);
  const emailQueue = await emailQueueStatus();
  return {
    metrics: {
      leads: leads.length,
      activeSessions: await countActiveSessions(),
      customers: dashboard.customers,
      products: dashboard.products,
      openOrders: dashboard.openOrders,
      pendingSyncEvents: dashboard.pendingSyncEvents,
      emailDeliveryAttention: emailQueue.states
        .filter((state) => state.status === "retrying" || state.status === "blocked")
        .reduce((total, state) => total + Number(state.count || 0), 0)
    },
    leads,
    applications: await listApplications(20),
    integrations: await syncStatus(),
    emailQueue,
    audit: await listAudit(30),
    sourceStatus: dashboard.sourceStatus,
    dataFreshness: dashboard.dataFreshness
  };
}

async function healthSnapshot() {
  const databaseIsReady = await databaseReady();
  const identity = process.env.ENTRA_AUTH_ENABLED === "true"
    ? "entra_configured"
    : await hasPortalAdministrator() ? "local_validation_identity_configured" : "unavailable";
  const email = emailIntegrationStatus();
  const storage = documentStorageStatus();
  const ready = databaseIsReady && identity !== "unavailable" && email.startsWith("configured:") && Boolean(storage);
  return {
    status: ready ? "ready" : databaseIsReady ? "degraded" : "unavailable",
    service: isApiOnly ? "novapharm-api" : "novapharm-web",
    version: applicationVersion,
    environment: isLocalPortal ? "local_validation" : isBrowserValidation ? "browser_validation" : isPreview ? "validation" : isProduction ? "production" : "development",
    timestamp: new Date().toISOString(),
    application: "live",
    database: databaseIsReady ? "ready" : "unavailable",
    migration: databaseIsReady ? "current" : "unavailable",
    email,
    documentStorage: storage,
    identity: isLocalPortal && identity !== "unavailable" ? "local_owner_validation_identity_configured" : identity,
    entra: isLocalPortal ? "disabled_local_validation" : process.env.ENTRA_AUTH_ENABLED === "true" ? "configured" : "owner_configuration_required",
    sharePoint: isLocalPortal ? "disabled_local_validation" : hasSharePointCredentials() ? "configured" : "owner_configuration_required",
    observability: isLocalPortal ? "disabled_local_validation" : observabilityStatus,
    ready
  };
}

async function authenticated(request, response, roles = []) {
  const session = await getSession(request);
  if (!session) {
    json(response, 401, { error: "Authentication required." });
    return null;
  }
  if (roles.length && !roles.includes(session.role)) {
    json(response, 403, { error: "You do not have permission for this action." });
    return null;
  }
  if (session.mustChangePassword) {
    json(response, 403, { error: "A password change is required before this action.", code: "password_change_required", redirectTo: "/portal/change-password/" });
    return null;
  }
  return session;
}

async function scopedAuthentication(request, response, scopes, roles = []) {
  const session = await authenticated(request, response, roles);
  if (!session) return null;
  if (!hasScope(session, scopes)) {
    json(response, 403, { error: "You do not have permission for this portal area." });
    return null;
  }
  return session;
}

export async function handleRequest(request, response, { novaPrivateHost } = {}) {
  try {
    if (!hasAllowedHost(request)) return json(response, 421, { error: "The requested host is not available." });
    const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    const pathname = url.pathname;

    if (isApiOnly && pathname === "/robots.txt" && request.method === "GET") {
      response.writeHead(200, responseSecurityHeaders(response, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }));
      response.end("User-agent: *\nDisallow: /\n");
      return;
    }
    if (isApiOnly && !pathname.startsWith("/api/")) {
      return json(response, 404, { error: "Not found." });
    }

    if (pathname.startsWith("/api/")) {
      if (!hasAllowedOrigin(request)) {
        await recordSecurityEvent({ eventType: "request.origin_rejected", networkFingerprint: networkFingerprint(request), outcome: "denied", details: { pathname } });
        return json(response, 403, { error: "Request origin is not permitted.", code: "origin_rejected" });
      }
      applyCorsHeaders(request, response);
      if (request.method === "OPTIONS") {
        response.writeHead(204, responseSecurityHeaders(response, { "Cache-Control": "no-store" }));
        response.end();
        return;
      }
    }

    if (isPreview && !["/api/health", "/api/health/live", "/api/health/ready", "/api/live", "/api/ready", "/robots.txt"].includes(pathname) && !previewAccessAllowed(request.headers.authorization, previewUsername, previewPassword)) {
      response.writeHead(401, responseSecurityHeaders(response, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "WWW-Authenticate": 'Basic realm="NovaPharm private preview", charset="UTF-8"'
      }));
      response.end("Preview authentication required.");
      return;
    }

    if (pathname === "/api/security/csrf" && request.method === "GET") {
      const token = csrfToken(request) || randomBytes(24).toString("hex");
      json(response, 200, { csrfToken: token }, { "Set-Cookie": cookie("np_csrf", token, { httpOnly: false, maxAge: 3600 }) });
      return;
    }

    if (pathname === "/robots.txt" && request.method === "GET" && (isPreview || isLocalPortal)) {
      response.writeHead(200, responseSecurityHeaders(response, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }));
      response.end("User-agent: *\nDisallow: /\n");
      return;
    }

    if (pathname === "/api/auth/login" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "login", loginRateLimit, 15 * 60 * 1000)) return json(response, 429, { error: "Too many login attempts. Try again later." });
      const body = await readBody(request);
      const user = await verifyCredentials(String(body.username || ""), String(body.password || ""), networkFingerprint(request));
      if (!user) {
        return json(response, 401, { error: "Invalid username or password." });
      }
      const accessType = normalizeAccessType(body.accessType);
      if (!hasScope(user, [accessType])) {
        return json(response, 403, { error: "This account is not authorised for the selected portal area." });
      }
      const sessionCookie = await createSession(user, accessType);
      const redirectTo = user.mustChangePassword ? "/portal/change-password/" : accessRedirects[accessType];
      json(response, 200, { ok: true, accessType, mustChangePassword: user.mustChangePassword, redirectTo }, { "Set-Cookie": cookie("np_session", sessionCookie, { maxAge: Math.floor(sessionTtlMs / 1000) }) });
      return;
    }

    if (pathname === "/api/auth/federated" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "federated-login", 12, 15 * 60 * 1000)) return json(response, 429, { error: "Too many sign-in attempts. Try again later." });
      const gatewayIdentity = await verifyPortalGatewayIdentity(request);
      const identity = gatewayIdentity
        ? appServicePrincipalFromHeaders({ "x-ms-client-principal": gatewayIdentity.principalHeader }, process.env, { trustedGateway: true })
        : null;
      if (!identity) return json(response, 401, { error: "Microsoft sign-in could not be verified." });
      const body = await readBody(request);
      const accessType = normalizeAccessType(body.accessType);
      if (accessType !== gatewayIdentity.accessType) return json(response, 403, { error: "The selected portal area could not be verified." });
      const user = await provisionFederatedIdentity(identity);
      if (!user) return json(response, 403, { error: "This Microsoft identity is not approved for a NovaPharm portal." });
      if (!hasScope(user, [accessType])) return json(response, 403, { error: "This identity is not authorised for the selected portal area." });
      const sessionCookie = await createSession(user, accessType);
      json(response, 200, { ok: true, accessType, redirectTo: accessRedirects[accessType] }, { "Set-Cookie": cookie("np_session", sessionCookie, { maxAge: Math.floor(sessionTtlMs / 1000) }) });
      return;
    }

    if (pathname === "/api/auth/change-password" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "password-change", 6, 15 * 60 * 1000)) return json(response, 429, { error: "Too many password-change attempts. Try again later." });
      const existingSession = await getSession(request);
      if (!existingSession) return json(response, 401, { error: "Authentication required." });
      const body = await readBody(request);
      const user = await changePassword({
        username: existingSession.username,
        currentPassword: String(body.currentPassword || ""),
        newPassword: String(body.newPassword || ""),
        confirmation: String(body.confirmation || ""),
        networkFingerprint: networkFingerprint(request),
        requireCompromiseCheck: isProduction,
        fetchImplementation: isProduction ? globalThis.fetch : null
      });
      const sessionCookie = await createSession(user, existingSession.accessType);
      json(response, 200, { ok: true, accessType: existingSession.accessType, redirectTo: accessRedirects[existingSession.accessType] }, { "Set-Cookie": cookie("np_session", sessionCookie, { maxAge: Math.floor(sessionTtlMs / 1000) }) });
      return;
    }

    if (pathname === "/api/auth/logout" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await getSession(request);
      if (session) await revokePersistentSession(session.id);
      json(response, 200, { ok: true, federatedLogout: Boolean(session?.identityProvider?.startsWith("entra-")) }, { "Set-Cookie": cookie("np_session", "", { maxAge: 0 }) });
      return;
    }

    if (pathname === "/api/contact" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "contact", 12, 60 * 60 * 1000)) return json(response, 429, { error: "Too many submissions. Try again later." });
      const body = await readBody(request);
      const lead = await createLead({ ...body, referrerDomain: referrerDomain(request) }, "public_website", { networkFingerprint: networkFingerprint(request) });
      if (lead.id) {
        try {
          await sendLeadNotifications(await leadNotificationContext(lead.id));
        } catch (error) {
          console.error("Contact notification delivery failed.", { status: error.providerStatus || "unavailable" });
        }
      }
      json(response, 201, { ok: true, lead });
      return;
    }

    if (pathname === "/api/account-applications" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "account-application", 5, 60 * 60 * 1000)) return json(response, 429, { error: "Too many applications. Try again later." });
      const application = await submitCustomerApplication(await readBody(request));
      const uploadAuthorisations = await createApplicationUploadAuthorisations(application.id, application.expectedDocumentCount);
      try {
        await sendApplicationNotifications(await applicationNotificationContext(application.id));
      } catch (error) {
        console.error("Account application notification delivery failed.", { status: error.providerStatus || "unavailable" });
      }
      json(response, application.duplicate ? 200 : 201, { ok: true, application: { ...application, ...uploadAuthorisations } });
      return;
    }

    const applicationDocumentMatch = pathname.match(/^\/api\/account-applications\/([^/]+)\/documents$/);
    if (applicationDocumentMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      if (!await rateLimit(request, "application-document", 30, 60 * 60 * 1000)) return json(response, 429, { error: "Too many document uploads." });
      const context = await applicationDocumentContext(applicationDocumentMatch[1]);
      if (!["documents_pending", "submitted", "information_requested"].includes(context.status)) {
        return json(response, 409, { error: "This application is not accepting supporting documents." });
      }
      const documentClass = url.searchParams.get("documentClass") || "customer_onboarding";
      if (!["licence", "company_due_diligence", "agreement"].includes(documentClass)) {
        return json(response, 400, { error: "Unsupported application document class." });
      }
      const reservation = await reserveApplicationUpload(context.id, request.headers["x-application-upload-token"]);
      try {
        const document = await storeDocument({
          bytes: await readRawBody(request),
          fileName: url.searchParams.get("fileName"),
          contentType: String(request.headers["content-type"] || "application/octet-stream").split(";")[0],
          documentClass,
          entityType: "account_application",
          entityId: context.id,
          businessNumber: context.applicationNumber,
          displayName: context.companyName,
          actor: "public_applicant"
        });
        if (document.duplicate) await releaseApplicationUploadReservation(reservation.grantId);
        json(response, document.duplicate ? 200 : 201, { document });
      } catch (error) {
        await releaseApplicationUploadReservation(reservation.grantId);
        throw error;
      }
      return;
    }

    const uploadRefreshMatch = pathname.match(/^\/api\/account-applications\/([^/]+)\/upload-authorisation$/);
    if (uploadRefreshMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      if (!await rateLimit(request, "application-upload-refresh", 6, 60 * 60 * 1000)) return json(response, 429, { error: "Too many upload recovery requests." });
      const body = await readBody(request);
      const authorisations = await refreshApplicationUploadAuthorisations(uploadRefreshMatch[1], body.resumeToken);
      json(response, 200, { ok: true, authorisations });
      return;
    }

    const uploadCompleteMatch = pathname.match(/^\/api\/account-applications\/([^/]+)\/documents\/complete$/);
    if (uploadCompleteMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const completion = await completeApplicationUploads(uploadCompleteMatch[1], request.headers["x-application-upload-token"]);
      const application = await markApplicationDocumentsSubmitted(uploadCompleteMatch[1]);
      try {
        await sendApplicationNotifications(await applicationNotificationContext(uploadCompleteMatch[1]));
      } catch (error) {
        console.error("Completed application notification delivery failed.", { status: error.providerStatus || "unavailable" });
      }
      json(response, 200, { ok: true, application, completion, uploadState: await applicationUploadState(uploadCompleteMatch[1]) });
      return;
    }

    const activationMatch = pathname.match(/^\/api\/account-applications\/([^/]+)\/activate$/);
    if (activationMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await authenticated(request, response, ["admin"]);
      if (!session) return;
      const customer = await activateCustomer(activationMatch[1], session.username);
      json(response, 200, { ok: true, customer });
      return;
    }

    if (pathname === "/api/portal/session" && request.method === "GET") {
      const session = await getSession(request);
      if (!session) return json(response, 401, { error: "Authentication required." });
      json(response, 200, { user: { username: session.username, displayName: session.displayName, role: session.role, accessType: session.accessType, accessScopes: session.accessScopes, mustChangePassword: session.mustChangePassword,
        // Server-owned canonical account association; never trust a browser-provided customer id.
        customerAccountLinked: session.accessType === "customer" && Boolean(enterpriseContext(session).customerId) } });
      return;
    }

    if (pathname === "/api/portal/data" && request.method === "GET") {
      const session = await scopedAuthentication(request, response, ["customer", "employee", "board"]);
      if (!session) return;
      json(response, 200, await portalData(session));
      return;
    }

    // Candidate private route. The ordinary server supplies no NOVA host.
    // A reviewed server bootstrap must inject a trusted MFA/session binding
    // and runtime configuration; environment flags alone cannot activate it.
    if (pathname === "/api/v1/intelligence/nova/question") {
      const headers = { "Cache-Control": "no-store, private", "X-Robots-Tag": "noindex, nofollow, noarchive" };
      const unavailable = () => json(response, 503, { error: "Private NOVA is not activated." }, headers);
      if (request.method !== "POST") return json(response, 405, { error: "POST required." }, { ...headers, Allow: "POST" });
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      if (session.accessType !== "board" || !request.headers.origin || !hasAllowedOrigin(request) || !requireCsrf(request))
        return json(response, 403, { error: "Private NOVA request denied." }, headers);
      if (process.env.NPI_NOVA_PRIVATE_ROUTE_ENABLED !== "true" ||
          novaPrivateHost?.enabled !== true || typeof novaPrivateHost.resolveMfaIdentity !== "function" ||
          !novaPrivateHost.runtimeConfig) return unavailable();
      if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/iu.test(request.headers["content-type"] || "") ||
          !["", "identity"].includes(request.headers["content-encoding"] || ""))
        return json(response, 415, { error: "JSON required." }, headers);
      if (!await rateLimit(request, "private-nova-question", 3, 60 * 1000))
        return json(response, 429, { error: "Private NOVA rate limit reached." }, headers);
      const currentSession = async () => {
        const live = await getSession(request);
        if (!live || live.id !== session.id || live.username !== session.username ||
            live.credentialVersion !== session.credentialVersion || live.mustChangePassword ||
            live.accessType !== "board" || !hasScope(live, ["board"])) return null;
        return live;
      };
      try {
        const raw = await readRawBody(request, 4096);
        const { createNovaExternallyBoundQuestionHandler } = await import("./src/core/ai/nova-external-authority.mjs");
        const handler = createNovaExternallyBoundQuestionHandler({
          enabled: true, runtimeConfig: novaPrivateHost.runtimeConfig,
          authorizeRequest: async () => !response.destroyed && Boolean(await currentSession()),
          resolveSession: async () => {
            const live = await currentSession();
            if (!live) return null;
            const claim = await novaPrivateHost.resolveMfaIdentity(Object.freeze({
              portalSessionId: live.id, username: live.username, credentialVersion: live.credentialVersion
            }));
            if (claim?.portalSessionId !== live.id || claim?.username !== live.username ||
                claim?.credentialVersion !== live.credentialVersion || claim?.verified !== true ||
                claim?.mfaVerified !== true || !await currentSession()) return null;
            // The independent identity service, not the local login or client,
            // supplies the canonical principal, workspace and session revision.
            return { verified: claim.verified, mfaVerified: claim.mfaVerified,
              principalId: claim.principalId, workspaceId: claim.workspaceId,
              sessionRevision: claim.sessionRevision, accessScopes: live.accessScopes };
          }
        });
        const result = await handler(new Request("https://private.novapharm.invalid/api/v1/intelligence/nova/question", {
          method: "POST", headers: { "content-type": request.headers["content-type"] },
          body: raw
        }));
        return json(response, result.status, await result.json(), headers);
      } catch (error) {
        if (error?.statusCode === 413) return json(response, 413, { error: "Request body is too large." }, headers);
        return json(response, 403, { error: "Private NOVA request denied." }, headers);
      }
    }

    if (pathname === "/api/ai/internal/status" && request.method === "GET") {
      const session = await scopedAuthentication(request, response, ["employee", "board"]);
      if (!session) return;
      json(response, 200, internalAiGatewayStatus());
      return;
    }

    if (pathname === "/api/ai/internal/query" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      if (!await rateLimit(request, "internal-ai", 20, 15 * 60 * 1000)) return json(response, 429, { error: "Too many AI review requests. Try again later." });
      const session = await scopedAuthentication(request, response, ["employee", "board"]);
      if (!session) return;
      const body = await readBody(request);
      try {
        const review = await executeInternalAiReview({
          useCaseId: body.useCaseId,
          input: body.input,
          records: body.records,
          options: body.options,
          actor: session.username,
          scopes: session.accessScopes
        });
        json(response, 200, review);
      } catch (error) {
        json(response, Number(error.statusCode || 400), { error: error.message || "The controlled AI review could not be completed.", code: error.code || "ai_review_failed" });
      }
      return;
    }

    if (pathname === "/api/dashboard" && request.method === "GET") {
      const session = await scopedAuthentication(request, response, ["customer", "employee"]);
      if (!session) return;
      const context = enterpriseContext(session);
      if (session.accessType === "customer" && !context.customerId) return json(response, 403, { error: "A customer account is not linked to this identity." });
      const customerId = session.accessType === "customer" ? context.customerId : null;
      json(response, 200, await operationalDashboard(customerId));
      return;
    }

    if (pathname === "/api/catalog/products" && request.method === "GET") {
      const session = await scopedAuthentication(request, response, ["customer", "employee"]);
      if (!session) return;
      const context = enterpriseContext(session);
      if (session.accessType === "customer" && !context.customerId) return json(response, 403, { error: "A customer account is not linked to this identity." });
      json(response, 200, { products: await listProducts(url.searchParams.get("q") || "", { customerVisibleOnly: session.accessType === "customer" }), dataFreshness: new Date().toISOString() });
      return;
    }

    if (pathname === "/api/customers" && request.method === "GET") {
      if (!await scopedAuthentication(request, response, ["employee"])) return;
      json(response, 200, { customers: await listCustomers(url.searchParams.get("q") || "") });
      return;
    }

    if (pathname === "/api/suppliers" && request.method === "GET") {
      if (!await scopedAuthentication(request, response, ["employee"])) return;
      json(response, 200, { suppliers: await listSuppliers(url.searchParams.get("q") || "") });
      return;
    }

    if (pathname === "/api/suppliers" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      json(response, 201, { supplier: await createSupplier(await readBody(request), session.username) });
      return;
    }

    if (pathname === "/api/products" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      json(response, 201, { product: await createProduct(await readBody(request), session.username) });
      return;
    }

    if (pathname === "/api/orders" && request.method === "GET") {
      const session = await scopedAuthentication(request, response, ["customer", "employee"]);
      if (!session) return;
      const context = enterpriseContext(session);
      if (session.accessType === "customer" && !context.customerId) return json(response, 403, { error: "A customer account is not linked to this identity." });
      json(response, 200, { orders: await listOrders({ customerId: session.accessType === "customer" ? context.customerId : null }) });
      return;
    }

    if (pathname === "/api/orders" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await scopedAuthentication(request, response, ["customer", "employee"]);
      if (!session) return;
      const context = enterpriseContext(session);
      if (session.accessType === "customer" && !context.customerId) return json(response, 403, { error: "A customer account is not linked to this identity." });
      const scopedCustomerId = session.accessType === "customer" ? context.customerId : null;
      json(response, 201, { order: await createOrder(await readBody(request), session.username, scopedCustomerId) });
      return;
    }

    if (pathname === "/api/purchase-orders" && request.method === "GET") {
      if (!await scopedAuthentication(request, response, ["employee"])) return;
      json(response, 200, { purchaseOrders: await listPurchaseOrders() });
      return;
    }

    if (pathname === "/api/purchase-orders" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      json(response, 201, { purchaseOrder: await createPurchaseOrder(await readBody(request), session.username) });
      return;
    }

    if (pathname === "/api/documents/upload" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await scopedAuthentication(request, response, ["customer", "employee", "board"]);
      if (!session) return;
      const requestedEntityType = url.searchParams.get("entityType");
      const requestedEntityId = url.searchParams.get("entityId");
      const context = enterpriseContext(session);
      if (session.accessType === "customer" && (!context.customerId || requestedEntityType !== "customer" || requestedEntityId !== context.customerId)) {
        return json(response, 403, { error: "Customer documents must be linked to the authenticated customer account." });
      }
      const bytes = await readRawBody(request);
      const document = await storeDocument({
        bytes,
        fileName: url.searchParams.get("fileName"),
        contentType: String(request.headers["content-type"] || "application/octet-stream").split(";")[0],
        documentClass: url.searchParams.get("documentClass") || "general",
        entityType: requestedEntityType,
        entityId: requestedEntityId,
        businessNumber: url.searchParams.get("businessNumber"),
        displayName: url.searchParams.get("displayName"),
        actor: session.username
      });
      json(response, 201, { document });
      return;
    }

    const enterpriseModuleMatch = pathname.match(/^\/api\/enterprise\/modules\/([a-z0-9.-]+)$/);
    if (enterpriseModuleMatch && request.method === "GET") {
      const session = await authenticated(request, response);
      if (!session) return;
      json(response, 200, await enterpriseModuleSnapshot(enterpriseModuleMatch[1], enterpriseContext(session)));
      return;
    }

    if (pathname === "/api/v1/intelligence/tenders/uk/discovery" && request.method === "GET") {
      if (!await rateLimit(request, "intelligence-uk-tender-discovery", 10, 60 * 1000)) return json(response, 429, { error: "Too many procurement source queries. Try again shortly." });
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      json(response, 200, await discoverUkTenderNotices(url.searchParams.get("q") || "", enterpriseContext(session)));
      return;
    }

    if (pathname === "/api/v1/intelligence/regulatory/us/fda-labels" && request.method === "GET") {
      if (!await rateLimit(request, "openfda-label-discovery", 10, 60 * 1000)) return json(response, 429, { error: "Too many FDA source queries. Try again shortly." });
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      json(response, 200, await searchOpenFdaLabels(url.searchParams.get("drug") || "", enterpriseContext(session)));
      return;
    }

    if (pathname === "/api/v1/intelligence/regulatory/us/fda-evidence" && request.method === "GET") {
      // Strictly research-only and disabled by default. Session precedes quota and outbound data.
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      if (process.env.NPI_OPENFDA_EVIDENCE_ENABLED !== "true") {
        return json(response, 503, { error: "FDA extended evidence research has not been activated." });
      }
      if (!await rateLimit(request, "openfda-extended-evidence", 5, 60 * 1000)) {
        return json(response, 429, { error: "FDA research rate limit reached." });
      }
      json(response, 200, await searchFdaEvidence(
        url.searchParams.get("kind") || "", url.searchParams.get("drug") || "", enterpriseContext(session)
      ));
      return;
    }

    if (pathname === "/api/v1/intelligence/evidence/us/clinical-trials" && request.method === "GET") {
      if (!await rateLimit(request, "clinical-trials-registry-discovery", 10, 60 * 1000)) return json(response, 429, { error: "Too many clinical registry queries. Try again shortly." });
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      json(response, 200, await searchClinicalTrialsStudies(url.searchParams.get("intervention") || "", enterpriseContext(session)));
      return;
    }

    if (pathname === "/api/v1/intelligence/sources/official/public-live-probe" && request.method === "GET") {
      // Real official upstream HTTP is BOARD-ONLY, rate limited, and default-OFF.
      // The result contains only a hash/time/schema receipt, never medicine rows.
      // Reject unauthenticated/disabled requests BEFORE consuming the scarce
      // publisher-call quota; unauthenticated traffic must not throttle board review.
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      if (process.env.NPI_OFFICIAL_PUBLIC_SOURCE_PROBE_ENABLED !== "true") {
        return json(response, 503, { error: "Official source live review has not been activated." });
      }
      const sourceId = url.searchParams.get("sourceId");
      if (!sourceId || (!Object.hasOwn(OFFICIAL_LIVE_PROBE_PLANS, sourceId) &&
          sourceId !== CA_DPD_SOURCE.sourceId && sourceId !== ES_CIMA_PROBE.sourceId)) {
        return json(response, 400, { error: "Unsupported official pharmaceutical source." });
      }
      // Authorised requests remain bounded BEFORE any publisher transport.
      if (!await rateLimit(request, "official-public-live-source-probe", 2, 60 * 1000)) {
        return json(response, 429, { error: "Official source probe rate limit reached." });
      }
      try {
        const receipt = Object.hasOwn(OFFICIAL_LIVE_PROBE_PLANS, sourceId)
          ? await probeOfficialPublicPharmaSource(sourceId)
          : sourceId === CA_DPD_SOURCE.sourceId
            ? await probeCanadianDpdPublicSource()
            : await probeCimaPublicMedicine();
        return json(response, 200, receipt);
      } catch {
        return json(response, 503, { error: "Official publisher is not available for bounded live review." });
      }
    }

    if (pathname === "/api/v1/intelligence/sources/nhsbsa/epd/private-probe" && request.method === "GET") {
      if (!await rateLimit(request, "nhsbsa-private-source-probe", 4, 60 * 1000)) {
        return json(response, 429, { error: "Publisher source-review rate limit reached." });
      }
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      if (process.env.NPI_NHSBSA_PRIVATE_API_PROBE_ENABLED !== "true") {
        return json(response, 503, { error: "Private official-source review has not been activated." });
      }
      json(response, 200, await inspectNhsbsaEpdPrivateApi({
        period: url.searchParams.get("period"),
        presentationCode: url.searchParams.get("presentationCode"),
        limit: Number(url.searchParams.get("limit") || 2),
        serverVerifiedBoardSession: true,
        privateReviewEnabled: true,
      }));
      return;
    }

    // Non-clinical, board-only research candidate. Separate approved deployment required.
    if (pathname === "/api/v1/intelligence/visual/readiness" && request.method === "GET") {
      if (!await rateLimit(request, "clip-visual-readiness", 20, 60 * 1000)) return json(response, 429, { error: "Too many requests." });
      if (!await scopedAuthentication(request, response, ["board"])) return;
      return json(response, 200, await probeVisualSearchReadiness());
    }

    if (pathname === "/api/v1/intelligence/visual/search" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "clip-visual-search", 5, 60 * 1000)) return json(response, 429, { error: "Visual retrieval rate limit reached." });
      if (!await scopedAuthentication(request, response, ["board"])) return;
      let body;
      try { body = JSON.parse((await readRawBody(request, 4096)).toString("utf8")); }
      catch (error) {
        if (error.statusCode === 413) throw error;
        return json(response, 400, { error: "A bounded JSON search request is required." });
      }
      return json(response, 200, await searchApprovedVisualCatalogue(body));
    }

    if (pathname === "/api/v1/intelligence/readiness" && request.method === "GET") {
      if (!await rateLimit(request, "intelligence-readiness", 30, 60 * 1000)) return json(response, 429, { error: "Too many readiness requests. Try again shortly." });
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      json(response, 200, await intelligenceReleaseReadiness(enterpriseContext(session)));
      return;
    }

    if (["/api/enterprise/medicines/search", "/api/v1/pharmascope/medicines/search", "/api/v1/intelligence/medicines/search"].includes(pathname) && request.method === "GET") {
      if (!await rateLimit(request, "medicine-search", 120, 60 * 1000)) return json(response, 429, { error: "Too many medicine searches. Try again shortly." });
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      json(response, 200, await searchMedicines(
        url.searchParams.get("q") || "",
        enterpriseContext(session),
        Number(url.searchParams.get("limit") || 30),
        Number(url.searchParams.get("page") || 1),
      ));
      return;
    }

    if (["/api/enterprise/medicines/analytics", "/api/v1/pharmascope/analytics", "/api/v1/intelligence/markets/observations"].includes(pathname) && request.method === "GET") {
      if (!await rateLimit(request, "medicine-analytics", 120, 60 * 1000)) return json(response, 429, { error: "Too many analytical requests. Try again shortly." });
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      json(response, 200, await queryMedicineAnalytics(url.searchParams, enterpriseContext(session)));
      return;
    }

    if (["/api/enterprise/medicines/nearby", "/api/v1/pharmascope/geography/nearby", "/api/v1/intelligence/geographies/nearby"].includes(pathname) && request.method === "GET") {
      if (!await rateLimit(request, "medicine-geography", 120, 60 * 1000)) return json(response, 429, { error: "Too many geography requests. Try again shortly." });
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      json(response, 200, await nearbyHealthcareOrganisations(url.searchParams, enterpriseContext(session)));
      return;
    }

    const medicineIdentityMatch = pathname.match(/^\/api\/(?:enterprise\/medicines|v1\/pharmascope\/medicines|v1\/intelligence\/medicines)\/(medicine-[a-f0-9]{32})$/);
    if (medicineIdentityMatch && request.method === "GET") {
      const session = await scopedAuthentication(request, response, ["board"]);
      if (!session) return;
      json(response, 200, await medicineIdentityDetail(medicineIdentityMatch[1], enterpriseContext(session)));
      return;
    }

    if (pathname === "/api/enterprise/search" && request.method === "GET") {
      const session = await authenticated(request, response);
      if (!session) return;
      json(response, 200, await authorisedEnterpriseSearch(url.searchParams.get("q") || "", enterpriseContext(session)));
      return;
    }

    if (["/api/enterprise/wms/commerce-price-preview", "/api/enterprise/wms/commerce-price-publish"].includes(pathname) && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "wms-commerce-price", 20, 60 * 1000)) return json(response, 429, { error: "Too many price requests." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      const handler = pathname.endsWith("-preview") ? inspectWmsPrice : publishWmsPrice;
      json(response, 200, await handler(enterpriseContext(session), await readBody(request)));
      return;
    }
    if (pathname === "/api/enterprise/wms/commerce-products" && request.method === "GET") {
      if (!await rateLimit(request, "wms-commerce-products-read", 120, 60 * 1000)) return json(response, 429, { error: "Too many catalogue requests." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      json(response, 200, await listCommerceProducts(enterpriseContext(session), url.searchParams));
      return;
    }
    if (pathname === "/api/enterprise/wms/commerce-products" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "wms-commerce-products-write", 40, 60 * 1000)) return json(response, 429, { error: "Too many draft updates." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      json(response, 200, await saveCommerceDraft(enterpriseContext(session), await readBody(request)));
      return;
    }
    if (pathname === "/api/enterprise/wms/pilot-feedback-summary" && request.method === "GET") {
      const session = await scopedAuthentication(request, response, ["admin"]);
      if (!session) return;
      json(response, 200, await summariseWmsPilotFeedback(enterpriseContext(session)));
      return;
    }
    if (pathname === "/api/enterprise/wms/pilot-feedback" && request.method === "GET") {
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      json(response, 200, await listWmsPilotFeedback(enterpriseContext(session)));
      return;
    }
    if (pathname === "/api/enterprise/wms/pilot-feedback" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "wms-pilot-feedback", 20, 60 * 60 * 1000)) return json(response, 429, { error: "Too many feedback updates. Try again later." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      json(response, 201, { feedback: await submitWmsPilotFeedback(await readBody(request), enterpriseContext(session)) });
      return;
    }
    if (pathname === "/api/enterprise/customer/support" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "customer-support", 20, 60 * 60 * 1000)) return json(response, 429, { error: "Too many support requests. Try again later." });
      const session = await scopedAuthentication(request, response, ["customer"]);
      if (!session) return;
      json(response, 201, { ticket: await createCustomerSupport(await readBody(request), enterpriseContext(session)) });
      return;
    }

    if (pathname === "/api/enterprise/customer/returns" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "customer-return", 12, 60 * 60 * 1000)) return json(response, 429, { error: "Too many return requests. Try again later." });
      const session = await scopedAuthentication(request, response, ["customer"]);
      if (!session) return;
      json(response, 201, { returnRequest: await createCustomerReturn(await readBody(request), enterpriseContext(session)) });
      return;
    }

    if (pathname === "/api/enterprise/customer/quality-complaints" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      if (!await rateLimit(request, "customer-quality", 12, 60 * 60 * 1000)) return json(response, 429, { error: "Too many quality requests. Try again later." });
      const session = await scopedAuthentication(request, response, ["customer"]);
      if (!session) return;
      json(response, 201, { complaint: await createCustomerQualityComplaint(await readBody(request), enterpriseContext(session)) });
      return;
    }

    const workflowAdvanceMatch = pathname.match(/^\/api\/enterprise\/workflows\/([^/]+)\/advance$/);
    if (workflowAdvanceMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      json(response, 200, { workflow: await advanceWorkflow(workflowAdvanceMatch[1], session.username) });
      return;
    }

    const productTransitionMatch = pathname.match(/^\/api\/enterprise\/products\/([^/]+)\/status$/);
    if (productTransitionMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired. Refresh and try again." });
      const session = await scopedAuthentication(request, response, ["employee"]);
      if (!session) return;
      const body = await readBody(request);
      json(response, 200, { product: await transitionProductLifecycle(productTransitionMatch[1], body.status, session.username) });
      return;
    }

    if (pathname === "/api/integrations/status" && request.method === "GET") {
      if (!await authenticated(request, response, ["admin"])) return;
      json(response, 200, { integrations: await syncStatus(), emailQueue: await emailQueueStatus(), sharePointFolders: sharePointFolderPlan() });
      return;
    }

    if (pathname === "/api/integrations/sharepoint/sync" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      if (!await authenticated(request, response, ["admin"])) return;
      json(response, 200, await processSharePointEvents({ limit: 50 }));
      return;
    }

    if (pathname === "/api/integrations/polar-speed/sync" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      if (!await authenticated(request, response, ["admin"])) return;
      json(response, 200, await processPolarSpeedEvents({ limit: 50 }));
      return;
    }

    if (pathname === "/api/integrations/storage/scans" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      if (!await authenticated(request, response, ["admin"])) return;
      json(response, 200, await processDocumentScanEvents({ limit: 50 }));
      return;
    }

    if (pathname === "/api/integrations/email/retries" && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      if (!await authenticated(request, response, ["admin"])) return;
      json(response, 200, await processEmailRetries({ limit: 50 }));
      return;
    }

    if (["/api/health/live", "/api/live"].includes(pathname) && request.method === "GET") {
      json(response, 200, { status: "live", service: isApiOnly ? "novapharm-api" : "novapharm-web", version: applicationVersion, timestamp: new Date().toISOString() });
      return;
    }

    if (["/api/health/ready", "/api/ready"].includes(pathname) && request.method === "GET") {
      const health = await healthSnapshot();
      json(response, health.ready ? 200 : 503, health);
      return;
    }

    if (pathname === "/api/health" && request.method === "GET") {
      const health = await healthSnapshot();
      json(response, health.database === "ready" ? 200 : 503, {
        ...health,
        status: health.database === "ready" ? "ok" : "degraded",
        readinessStatus: health.status,
        polarSpeed: process.env.POLAR_SPEED_API_BASE_URL ? "configured" : "api_contract_required"
      });
      return;
    }

    if (pathname === "/api/admin/summary" && request.method === "GET") {
      const session = await authenticated(request, response, ["admin"]);
      if (!session) return;
      json(response, 200, await adminSummary());
      return;
    }

    const adminLeadMatch = pathname.match(/^\/api\/admin\/leads\/([^/]+)$/);
    if (adminLeadMatch && request.method === "GET") {
      if (!await authenticated(request, response, ["admin"])) return;
      json(response, 200, { lead: await leadDetail(adminLeadMatch[1]) });
      return;
    }

    const adminApplicationMatch = pathname.match(/^\/api\/admin\/applications\/([^/]+)$/);
    if (adminApplicationMatch && request.method === "GET") {
      if (!await authenticated(request, response, ["admin"])) return;
      json(response, 200, { application: await applicationDetail(adminApplicationMatch[1]) });
      return;
    }

    const adminApplicationStatusMatch = pathname.match(/^\/api\/admin\/applications\/([^/]+)\/status$/);
    if (adminApplicationStatusMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await authenticated(request, response, ["admin"]);
      if (!session) return;
      const body = await readBody(request);
      json(response, 200, { ok: true, application: await setApplicationStatus(adminApplicationStatusMatch[1], body.status, session.username, body.reason) });
      return;
    }

    const adminActivationMatch = pathname.match(/^\/api\/admin\/applications\/([^/]+)\/activate$/);
    if (adminActivationMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await authenticated(request, response, ["admin"]);
      if (!session) return;
      json(response, 200, { ok: true, customer: await activateCustomer(adminActivationMatch[1], session.username) });
      return;
    }

    const adminEmailReplayMatch = pathname.match(/^\/api\/admin\/notifications\/([^/]+)\/replay$/);
    if (adminEmailReplayMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await authenticated(request, response, ["admin"]);
      if (!session) return;
      json(response, 200, { ok: true, delivery: await replayEmailNotification(adminEmailReplayMatch[1], session.username) });
      return;
    }

    const adminEmailPreviewMatch = pathname.match(/^\/api\/admin\/notifications\/([^/]+)\/preview$/);
    if (adminEmailPreviewMatch && request.method === "GET") {
      if (!await authenticated(request, response, ["admin"])) return;
      json(response, 200, { preview: await emailNotificationPreview(adminEmailPreviewMatch[1]) });
      return;
    }

    const adminSessionRevokeMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/sessions\/revoke$/);
    if (adminSessionRevokeMatch && request.method === "POST") {
      if (!requireCsrf(request)) return json(response, 403, { error: "Security token expired." });
      const session = await authenticated(request, response, ["admin"]);
      if (!session) return;
      json(response, 200, { ok: true, result: await revokeUserSessions(decodeURIComponent(adminSessionRevokeMatch[1]), session.username) });
      return;
    }

    const pathSession = protectedPath(pathname) ? await getSession(request) : null;
    if (protectedPath(pathname) && !pathSession) {
      response.writeHead(302, securityHeaders({ Location: "/portal/" }));
      response.end();
      return;
    }
    if (pathSession?.mustChangePassword && pathname !== "/portal/change-password" && pathname !== "/portal/change-password/") {
      response.writeHead(302, securityHeaders({ Location: "/portal/change-password/" }));
      response.end();
      return;
    }
    if (protectedPath(pathname) && !canAccessPath(pathSession, pathname)) {
      response.writeHead(302, securityHeaders({ Location: "/portal/" }));
      response.end();
      return;
    }

    const filePath = safeFilePath(pathname);
    if (!filePath || !existsSync(filePath) || !statSync(filePath).isFile()) {
      const notFoundPage = join(root, "404.html");
      const acceptsHtml = String(request.headers.accept || "").includes("text/html");
      if (acceptsHtml && existsSync(notFoundPage)) {
        response.writeHead(404, securityHeaders({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }));
        createReadStream(notFoundPage).pipe(response);
      } else {
        response.writeHead(404, responseSecurityHeaders(response, { "Content-Type": "text/plain; charset=utf-8" }));
        response.end("Not found");
      }
      return;
    }

    const type = mime[extname(filePath).toLowerCase()] || "application/octet-stream";
    const privateContent = isWithinDirectory(secureContentRoot, filePath);
    // Crawl-control files change with the approved public catalogue. Do not
    // retain them under the long-lived asset cache policy after a release.
    const crawlerControl = ["/robots.txt", "/sitemap.xml", "/sitemap-insights.xml", "/sitemap-images.xml"].includes(pathname);
    const cacheControl = privateContent
      ? "no-store"
      : crawlerControl
        ? "public, max-age=0, s-maxage=300, must-revalidate"
        : type.startsWith("text/html")
          ? "public, max-age=0, must-revalidate, s-maxage=300, stale-while-revalidate=86400"
          : "public, max-age=3600, s-maxage=604800, stale-while-revalidate=2592000";
    const staticHeaders = securityHeaders({ "Content-Type": type, "Cache-Control": cacheControl }, { allowPrivateInline: privateContent });
    if (privateContent || pathname === "/portal" || pathname.startsWith("/portal/") || pathname.startsWith("/employee/") || pathname.startsWith("/admin/") || pathname.startsWith("/board/") || pathname.startsWith("/docs/")) {
      staticHeaders["X-Robots-Tag"] = "noindex, nofollow, noarchive";
    }
    const acceptedEncoding = String(request.headers["accept-encoding"] || "");
    const canCompress = /^(?:text\/|application\/(?:javascript|json|manifest\+json|xml))|image\/svg\+xml/.test(type);
    if (canCompress && acceptedEncoding.includes("br")) Object.assign(staticHeaders, { "Content-Encoding": "br", Vary: "Accept-Encoding" });
    else if (canCompress && acceptedEncoding.includes("gzip")) Object.assign(staticHeaders, { "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
    response.writeHead(200, staticHeaders);
    if (canCompress && acceptedEncoding.includes("br")) createReadStream(filePath).pipe(createBrotliCompress({ params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 } })).pipe(response);
    else if (canCompress && acceptedEncoding.includes("gzip")) createReadStream(filePath).pipe(createGzip({ level: 6 })).pipe(response);
    else createReadStream(filePath).pipe(response);
  } catch (error) {
    const status = Number(error.statusCode || (String(error.code || "").startsWith("SQLITE_CONSTRAINT") ? 409 : 500));
    if (status >= 500) console.error(error);
    const acceptsHtml = String(request.headers.accept || "").includes("text/html");
    if (status >= 500 && acceptsHtml && !String(request.url || "").startsWith("/api/") && !response.headersSent) {
      const errorPage = join(root, "500.html");
      if (existsSync(errorPage)) {
        response.writeHead(status, securityHeaders({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }));
        createReadStream(errorPage).pipe(response);
        return;
      }
    }
    json(response, status, { error: status >= 500 ? "Server error." : error.message });
  }
}

export const server = createServer(handleRequest);

server.on("error", (error) => {
  console.error(`NovaPharm Healthcare website failed to start on ${host}:${port}.`, error);
  process.exitCode = 1;
});

const startedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
export function startNovaPharmServer() {
  if (server.listening) return server;
  server.listen(port, host, () => {
    console.log(`NovaPharm Healthcare ${isApiOnly ? "API" : "website"} running at http://${host}:${port}/`);
  });
  const processQueuedEmails = async () => {
    try {
      await processEmailRetries({ limit: 20 });
    } catch (error) {
      console.error("Queued email processing failed.", { status: error.providerStatus || "unavailable" });
    }
  };
  const emailRetryTimer = isLocalPortal ? null : setInterval(processQueuedEmails, 60_000);
  emailRetryTimer?.unref();
  if (!isLocalPortal) void processQueuedEmails();
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (emailRetryTimer) clearInterval(emailRetryTimer);
    console.log(`Received ${signal}; completing active requests before shutdown.`);
    const forceTimer = setTimeout(() => {
      server.closeAllConnections();
      process.exitCode = 1;
    }, 25000);
    forceTimer.unref();
    server.close(() => {
      clearTimeout(forceTimer);
      console.log("NovaPharm Healthcare website stopped cleanly.");
    });
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
  return server;
}

if (startedDirectly) startNovaPharmServer();
