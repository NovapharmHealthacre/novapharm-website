export type ApiRuntimeConfig = Readonly<{
  environment: "development" | "production";
  host: string;
  publicOrigin: string;
  apiOrigin: string;
  portalOrigin: string;
  allowedOrigins: readonly string[];
}>;

function origin(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is required.`);
  const parsed = new URL(value);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) throw new Error(`${name} must be an HTTP(S) origin without credentials, a path, query or fragment.`);
  return parsed.origin;
}

export function createApiRuntimeConfig(environment: NodeJS.ProcessEnv): ApiRuntimeConfig {
  const production = environment["NODE_ENV"] === "production";
  const pilotFlag = environment["NPI_PRIVATE_API_PILOT"];
  if (pilotFlag !== undefined && pilotFlag !== "true" && pilotFlag !== "false") throw new Error("NPI_PRIVATE_API_PILOT must be true or false.");
  const privatePilot = pilotFlag === "true";
  if (privatePilot && !production) throw new Error("Private Intelligence pilot requires production-mode security configuration.");
  const publicOrigin = origin(environment["PUBLIC_ORIGIN"] ?? (production ? undefined : "http://127.0.0.1:4300"), "PUBLIC_ORIGIN");
  const apiOrigin = origin(environment["PUBLIC_API_ORIGIN"] ?? (production ? undefined : "http://127.0.0.1:4173"), "PUBLIC_API_ORIGIN");
  const portalOrigin = origin(environment["PORTAL_ORIGIN"] ?? (production ? undefined : "http://127.0.0.1:4303"), "PORTAL_ORIGIN");
  const extraOrigins = String(environment["ALLOWED_ORIGINS"] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => origin(value, "ALLOWED_ORIGINS entry"));
  const allowedOrigins = [...new Set([publicOrigin, portalOrigin, ...extraOrigins])];

  if (environment["PORTAL_PASSWORD"]) throw new Error("PORTAL_PASSWORD is prohibited; configure only a protected hash and salt.");
  if (allowedOrigins.some((value) => value.includes("*"))) throw new Error("Wildcard origins are prohibited.");
  if (production) {
    for (const [name, value] of [["PUBLIC_ORIGIN", publicOrigin], ["PUBLIC_API_ORIGIN", apiOrigin], ["PORTAL_ORIGIN", portalOrigin]] as const) {
      if (!value.startsWith("https://")) throw new Error(`${name} must use HTTPS in production.`);
    }
    if (allowedOrigins.some((value) => !value.startsWith("https://"))) throw new Error("All allowed origins must use HTTPS in production.");
    if ((environment["HOST"] ?? "") !== "0.0.0.0") throw new Error("HOST must be 0.0.0.0 in production.");
    if (new Set([publicOrigin, apiOrigin, portalOrigin]).size !== 3) throw new Error("Public, API and portal production origins must be isolated.");
  }

  // Optional additional constraints for a separately approved private pilot.
  // This flag is not authority to deploy, grant a role, migrate or admit data.
  // Runs before importing server.mjs and its database initialization.
  if (privatePilot) {
    const approved = origin(environment["APPROVED_INTELLIGENCE_API_ORIGIN"], "APPROVED_INTELLIGENCE_API_ORIGIN");
    const backend = new URL(apiOrigin);
    if (approved !== apiOrigin || backend.port || !backend.hostname.endsWith(".novapharmhealthcare.com") ||
        ["intelligence.novapharmhealthcare.com", "portal.novapharmhealthcare.com", "www.novapharmhealthcare.com"].includes(backend.hostname) ||
        /(?:^|[.-])(?:staging|stage|stg|preview|sandbox|test|nutraxin)(?:[.-]|$)/i.test(backend.hostname)) {
      throw new Error("Private Intelligence pilot requires its exact separately approved isolated HTTPS API origin.");
    }
    if (portalOrigin !== "https://intelligence.novapharmhealthcare.com" || publicOrigin !== "https://novapharmhealthcare.com" || extraOrigins.length !== 0) {
      throw new Error("Private Intelligence pilot origins must match the dedicated portal and corporate boundary without additional origins.");
    }
    // Existing durable managed-identity provider only; no SQLite, raw connection
    // strings or automatic schema writes. AWS SQL Server is a separate unresolved
    // architecture decision, not silently enabled using the Azure driver.
    if (environment["DATABASE_PROVIDER"] !== "azure-sql" ||
        !environment["AZURE_SQL_SERVER"] || !environment["AZURE_SQL_DATABASE"] ||
        environment["AZURE_SQL_CONNECTION_STRING"] || environment["AZURE_SQL_RUN_MIGRATIONS"] !== "false") {
      throw new Error("Private Intelligence pilot requires an explicitly configured durable managed-identity database with migrations disabled.");
    }
    for (const key of ["PREVIEW_MODE", "LOCAL_PORTAL_MODE", "BROWSER_VALIDATION_MODE", "PORTAL_VALIDATION_MODE"]) {
      if (environment[key] !== undefined && environment[key] !== "false") throw new Error("Private Intelligence pilot forbids validation and preview modes.");
    }
    for (const key of ["BOOTSTRAP_ADMIN_PASSWORD", "PORTAL_USERS_JSON", "PORTAL_PASSWORD_HASH", "PORTAL_PASSWORD_SALT", "PORTAL_USERNAME"]) {
      if (environment[key]) throw new Error("Private Intelligence pilot forbids startup account provisioning.");
    }
  }

  return Object.freeze({
    environment: production ? "production" : "development",
    host: environment["HOST"] ?? "127.0.0.1",
    publicOrigin,
    apiOrigin,
    portalOrigin,
    allowedOrigins: Object.freeze(allowedOrigins),
  });
}
