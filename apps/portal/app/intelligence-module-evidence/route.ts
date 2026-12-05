import type { NextRequest } from "next/server";
import { loadModuleEvidenceStatus } from "../../lib/module-evidence-service.mjs";
import { verifiedPortalSession } from "../../lib/server-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: NextRequest): Promise<Response> {
  const outcome = await loadModuleEvidenceStatus({
    slug: request.nextUrl.searchParams.get("module") ?? "",
    cookieValue: request.cookies.get("np_session")?.value ?? "",
    apiOrigin: process.env["INTERNAL_API_ORIGIN"] ?? process.env["PUBLIC_API_ORIGIN"],
    production: process.env["NODE_ENV"] === "production",
    validationMode: process.env["PORTAL_VALIDATION_MODE"] === "true",
    enabled: process.env["NPI_MODULE_EVIDENCE_STATUS_ENABLED"] === "true",
    verifySession: (cookieValue) => verifiedPortalSession({ cookieValue }),
  });
  return Response.json(outcome.body, { status: outcome.status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive", "Vary": "Cookie" } });
}
