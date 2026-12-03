import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Offline source candidate for authenticated JSON mutations only.
// The caller supplies the active workforce handle from its trusted session boundary.
// No production routes, session adapter, credentials, or configuration are installed.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const MUTATIONS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const hash = value => createHash("sha256").update(value).digest("hex");

export function issueWorkforceCsrfCandidate() {
  const token = randomBytes(32).toString("base64url");
  return Object.freeze({ token, digest: hash(token) });
}

export function createWorkforceMutationGuard({ origin, readActiveCsrfDigest } = {}) {
  let url;
  try { url = new URL(origin); } catch { throw new TypeError("Pinned HTTPS origin required"); }
  if (typeof origin !== "string" || url.protocol !== "https:" || url.origin !== origin ||
      typeof readActiveCsrfDigest !== "function") throw new TypeError("Pinned HTTPS origin and trusted active-session adapter required");
  return async function verifyMutation(request, activeWorkforceHandle) {
    try {
      if (!MUTATIONS.has(request?.method) || typeof activeWorkforceHandle !== "string" ||
          !TOKEN.test(activeWorkforceHandle) || typeof request?.headers?.get !== "function") return false;
      const headers = request.headers;
      if (headers.get("origin") !== origin) return false;
      const site = headers.get("sec-fetch-site");
      if (site !== null && site !== "same-origin") return false;
      const type = headers.get("content-type");
      if (typeof type !== "string" || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type)) return false;
      const token = headers.get("x-np-workforce-csrf");
      if (typeof token !== "string" || !TOKEN.test(token)) return false;
      // Adapter must return a digest only for a currently valid, unrevoked workforce
      // session and must fail closed on expiry, role loss, or storage errors.
      const expected = await readActiveCsrfDigest(activeWorkforceHandle);
      if (typeof expected !== "string" || !DIGEST.test(expected)) return false;
      return timingSafeEqual(Buffer.from(hash(token), "hex"), Buffer.from(expected, "hex"));
    } catch { return false; }
  };
}
