import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { createPortalGatewaySignature, validPortalGatewaySecret } from "../../../../../src/core/portal-gateway-signature.mjs";
import { trustedPortalApiOrigin } from "../../../lib/api-origin";

export const dynamic = "force-dynamic";

const permittedPaths = [
  /^security\/csrf$/,
  /^auth\/(?:login|federated|change-password|logout)$/,
  /^portal\/(?:session|data)$/,
  /^dashboard$/,
  /^catalog\/products$/,
  /^enterprise\/modules\/[a-z0-9.-]+$/,
  /^enterprise\/medicines\/search$/,
  /^enterprise\/medicines\/(?:analytics|nearby)$/,
  /^enterprise\/medicines\/medicine-[a-f0-9]{32}$/,
  /^v1\/intelligence\/regulatory\/us\/fda-labels$/,
  /^v1\/intelligence\/regulatory\/us\/fda-evidence$/,
  /^v1\/intelligence\/tenders\/uk\/discovery$/,
  /^v1\/intelligence\/evidence\/us\/clinical-trials$/,
  /^v1\/intelligence\/readiness$/,
  /^v1\/intelligence\/visual\/(?:readiness|search)$/,
  /^v1\/intelligence\/sources\/official\/public-live-probe$/,
  /^enterprise\/search$/,
  /^enterprise\/customer\/(?:support|returns|quality-complaints)$/,
  /^enterprise\/wms\/commerce-products$/,
  /^enterprise\/wms\/commerce-price-(?:preview|publish)$/,
  /^enterprise\/wms\/pilot-feedback$/,
  /^enterprise\/wms\/pilot-feedback-summary$/,
  /^enterprise\/workflows\/[a-z0-9._-]+\/advance$/,
  /^enterprise\/products\/[a-z0-9._-]+\/status$/,
  /^admin\/(?:summary|leads\/[a-z0-9._-]+|applications\/[a-z0-9._-]+(?:\/(?:status|activate))?|notifications\/[a-z0-9._-]+\/(?:replay|preview)|users\/[a-z0-9._%~-]+\/sessions\/revoke)$/,
  /^integrations\/status$/,
];

function apiOrigin(): string {
  const configured = process.env["INTERNAL_API_ORIGIN"] ?? process.env["PUBLIC_API_ORIGIN"];
  if (!configured) throw new Error("The secure API origin is not configured.");
  const parsed = new URL(configured);
  const validationMode = process.env["PORTAL_VALIDATION_MODE"] === "true";
  const loopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (validationMode && (!loopback || parsed.protocol !== "http:")) throw new Error("Portal validation may use HTTP only on a loopback API origin.");
  if (process.env["NODE_ENV"] === "production" && parsed.protocol !== "https:" && !validationMode) throw new Error("The production API origin must use HTTPS.");
  const trusted = trustedPortalApiOrigin(configured, { production: process.env["NODE_ENV"] === "production", validationMode, environment: process.env });
  if (!trusted) throw new Error("The secure API origin is not approved.");
  return trusted;
}

function portalOrigin(request: NextRequest): string {
  const configured = process.env["PORTAL_ORIGIN"];
  return configured ? new URL(configured).origin : request.nextUrl.origin;
}

function isPermitted(path: string): boolean {
  return /^[A-Za-z0-9._~%/-]+$/.test(path) && !path.includes("..") && permittedPaths.some((pattern) => pattern.test(path));
}

function signedFederatedIdentityHeaders(request: NextRequest, body: ArrayBuffer | undefined): Readonly<Record<string, string>> {
  if (!process.env["WEBSITE_INSTANCE_ID"] && !process.env["WEBSITE_SITE_NAME"]) return {};
  const principal = request.headers.get("x-ms-client-principal") ?? "";
  if (!principal) return {};
  const secret = process.env["PORTAL_GATEWAY_SECRET"] ?? "";
  if (!validPortalGatewaySecret(secret)) throw new Error("The private portal gateway is not configured.");
  let accessType = "";
  try {
    accessType = String(JSON.parse(Buffer.from(body ?? new ArrayBuffer(0)).toString("utf8")).accessType ?? "").toLowerCase();
  } catch {
    throw new Error("The Microsoft sign-in request is invalid.");
  }
  if (!["customer", "employee", "board", "admin"].includes(accessType)) throw new Error("The Microsoft sign-in portal selection is invalid.");
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = createPortalGatewaySignature({
    secret,
    timestamp,
    nonce,
    method: request.method,
    pathname: "/api/auth/federated",
    accessType: accessType as "customer" | "employee" | "board" | "admin",
    principal,
  });
  return {
    "x-ms-client-principal": principal,
    "x-novapharm-gateway-timestamp": timestamp,
    "x-novapharm-gateway-nonce": nonce,
    "x-novapharm-gateway-access": accessType,
    "x-novapharm-gateway-signature": signature,
  };
}

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path: segments } = await context.params;
  const path = segments.join("/");
  if (!isPermitted(path)) return Response.json({ error: "Portal gateway route is not available." }, { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" } });
  if ((path === "v1/intelligence/regulatory/us/fda-labels" || path === "v1/intelligence/regulatory/us/fda-evidence" || path === "v1/intelligence/tenders/uk/discovery" || path === "v1/intelligence/evidence/us/clinical-trials" || path === "v1/intelligence/readiness" || path === "v1/intelligence/sources/official/public-live-probe") && request.method !== "GET") return Response.json({ error: "The Intelligence evidence routes are read-only." }, { status: 405, headers: { "Allow": "GET", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" } });

  // CLIP is a board-only, CSRF-protected research candidate, never a public model endpoint.
  if (path === "v1/intelligence/visual/readiness" && request.method !== "GET")
    return Response.json({ error: "Readiness is read-only." }, { status: 405, headers: { "Cache-Control": "no-store", "Allow": "GET" } });
  if (path === "v1/intelligence/visual/search" && request.method !== "POST")
    return Response.json({ error: "Visual search accepts only protected POST requests." }, { status: 405, headers: { "Cache-Control": "no-store", "Allow": "POST" } });

  // Missing or invalid production API origins must deny safely instead of
  // crashing with an internal 500 or revealing server configuration details.
  let target: URL;
  try {
    target = new URL(`/api/${path}`, apiOrigin());
  } catch {
    return Response.json(
      { error: "The secure service is temporarily unavailable. Please try again shortly." },
      { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30", "X-Robots-Tag": "noindex, nofollow, noarchive" } },
    );
  }
  target.search = request.nextUrl.search;
  const body = ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer();
  const headers = new Headers();
  for (const name of ["accept", "content-type", "cookie", "x-csrf-token", "x-application-upload-token"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("origin", portalOrigin(request));

  try {
    if (path === "auth/federated") {
      for (const [name, value] of Object.entries(signedFederatedIdentityHeaders(request, body))) headers.set(name, value);
    }
  } catch {
    return Response.json(
      { error: "Microsoft sign-in is temporarily unavailable. Please use an approved alternative sign-in route or try again later." },
      { status: 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" } },
    );
  }

  let upstream: Response;
  try {
    const requestInit: RequestInit = {
      method: request.method,
      headers,
      redirect: "manual",
      cache: "no-store",
    };
    if (body) requestInit.body = body;
    upstream = await fetch(target, requestInit);
  } catch {
    return Response.json({ error: "The secure service is temporarily unavailable. Please try again shortly." }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30", "X-Robots-Tag": "noindex, nofollow, noarchive" } });
  }

  const responseHeaders = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" });
  for (const name of ["content-type", "retry-after"]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  const cookieHeaders = (upstream.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  if (cookieHeaders.length) for (const value of cookieHeaders) responseHeaders.append("Set-Cookie", value);
  else if (upstream.headers.get("set-cookie")) responseHeaders.append("Set-Cookie", upstream.headers.get("set-cookie") as string);

  return new Response(await upstream.arrayBuffer(), { status: upstream.status, headers: responseHeaders });
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = forward;
