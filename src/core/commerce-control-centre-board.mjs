import { buildCommerceControlCentre } from "./commerce-control-centre-evidence.mjs";

// Call only from the existing server-authenticated enterprise module service.
// This is not a session verifier, public route or permission grant.
export async function readBoardCommerceEvidence(code, context, readEvidence, now) {
  const role = context?.accessType;
  if (code !== "executive.command-centre" ||
      !["board", "admin"].includes(role) ||
      !Array.isArray(context?.accessScopes) ||
      !context.accessScopes.includes(role) ||
      typeof context?.userId !== "string" || !context.userId.trim()) {
    throw Object.assign(new Error("Commerce evidence access denied."), { statusCode: 403 });
  }
  let input = null;
  try {
    if (typeof readEvidence === "function") input = await readEvidence();
  } catch {
    // Do not expose provider error text, credentials or customer identifiers.
  }
  return buildCommerceControlCentre(input, now);
}
