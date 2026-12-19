// Server-side only: never derive a backend destination from browser headers.
const intelligencePortal = "https://intelligence.novapharmhealthcare.com";

type OriginOptions = Readonly<{
  production: boolean;
  validationMode: boolean;
  environment: Readonly<Record<string, string | undefined>>;
}>;

function parseOrigin(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
        !["https:", "http:"].includes(url.protocol)) return null;
    return url;
  } catch {
    return null;
  }
}

/** One common boundary for BFF forwarding and server-side session verification. */
export function trustedPortalApiOrigin(value: string | undefined, { production, validationMode, environment }: OriginOptions): string | null {
  const target = parseOrigin(value);
  if (!target) return null;
  const flag = environment["NPI_PRIVATE_API_PILOT"];
  if (flag !== undefined && flag !== "true" && flag !== "false") return null;
  const configuredPortal = parseOrigin(environment["PORTAL_ORIGIN"]);
  const dedicated = flag === "true" || (production && !validationMode && configuredPortal?.origin === intelligencePortal);
  if (dedicated) {
    if (!production || validationMode || environment["PORTAL_ORIGIN"] !== intelligencePortal) return null;
    const approved = parseOrigin(environment["APPROVED_INTELLIGENCE_API_ORIGIN"]);
    const internal = parseOrigin(environment["INTERNAL_API_ORIGIN"]);
    if (!approved || !internal || target.origin !== approved.origin || internal.origin !== approved.origin ||
        target.protocol !== "https:" || target.port || !target.hostname.endsWith(".novapharmhealthcare.com") ||
        ["intelligence.novapharmhealthcare.com", "portal.novapharmhealthcare.com", "www.novapharmhealthcare.com"].includes(target.hostname) ||
        /(?:^|[.-])(?:staging|stage|stg|preview|sandbox|test|nutraxin)(?:[.-]|$)/i.test(target.hostname)) return null;
    return target.origin;
  }
  const loopback = ["127.0.0.1", "localhost"].includes(target.hostname);
  if (validationMode) return target.protocol === "http:" && loopback ? target.origin : null;
  if (target.protocol === "https:") return target.origin;
  return !production && loopback ? target.origin : null;
}
