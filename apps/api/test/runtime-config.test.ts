import assert from "node:assert/strict";
import test from "node:test";
import { createApiRuntimeConfig } from "../src/runtime-config";

test("development config isolates the three application origins", () => {
  const config = createApiRuntimeConfig({
    PUBLIC_ORIGIN: "http://127.0.0.1:4300",
    PUBLIC_API_ORIGIN: "http://127.0.0.1:4173",
    PORTAL_ORIGIN: "http://127.0.0.1:4303",
  });
  assert.deepEqual(config.allowedOrigins, ["http://127.0.0.1:4300", "http://127.0.0.1:4303"]);
  assert.equal(config.apiOrigin, "http://127.0.0.1:4173");
});

test("production requires HTTPS, isolated origins and the managed host binding", () => {
  const valid = createApiRuntimeConfig({
    NODE_ENV: "production",
    HOST: "0.0.0.0",
    PUBLIC_ORIGIN: "https://novapharmhealthcare.com",
    PUBLIC_API_ORIGIN: "https://api.novapharmhealthcare.com",
    PORTAL_ORIGIN: "https://portal.novapharmhealthcare.com",
  });
  assert.equal(valid.environment, "production");

  assert.throws(() => createApiRuntimeConfig({
    NODE_ENV: "production",
    HOST: "0.0.0.0",
    PUBLIC_ORIGIN: "https://novapharmhealthcare.com",
    PUBLIC_API_ORIGIN: "https://novapharmhealthcare.com",
    PORTAL_ORIGIN: "https://portal.novapharmhealthcare.com",
  }), /must be isolated/);
});

test("plaintext passwords and wildcard origins fail closed", () => {
  assert.throws(() => createApiRuntimeConfig({ PORTAL_PASSWORD: "never-allowed" }), /PORTAL_PASSWORD is prohibited/);
  assert.throws(() => createApiRuntimeConfig({ ALLOWED_ORIGINS: "https://*.example.com" }), /Invalid URL|Wildcard origins/);
});

const pilot = {
  NODE_ENV: "production",
  HOST: "0.0.0.0",
  PUBLIC_ORIGIN: "https://novapharmhealthcare.com",
  PORTAL_ORIGIN: "https://intelligence.novapharmhealthcare.com",
  PUBLIC_API_ORIGIN: "https://api-intelligence.novapharmhealthcare.com",
  APPROVED_INTELLIGENCE_API_ORIGIN: "https://api-intelligence.novapharmhealthcare.com",
  NPI_PRIVATE_API_PILOT: "true",
  DATABASE_PROVIDER: "azure-sql",
  AZURE_SQL_SERVER: "fixture.database.windows.net",
  AZURE_SQL_DATABASE: "fixture_only",
  AZURE_SQL_RUN_MIGRATIONS: "false",
};

test("reject credential-bearing, non-HTTP and insecure extra origins", () => {
  for (const value of ["https://user:pass@example.invalid", "file://example.invalid/", "ftp://example.invalid/"]) {
    assert.throws(() => createApiRuntimeConfig({ PUBLIC_API_ORIGIN: value }));
  }
  assert.throws(() => createApiRuntimeConfig({ ...pilot, NPI_PRIVATE_API_PILOT: "false", ALLOWED_ORIGINS: "http://extra.example.invalid" }), /HTTPS/);
});

test("private pilot requires exact origin and existing durable provider with no bootstrap or migrations", () => {
  assert.equal(createApiRuntimeConfig(pilot).apiOrigin, pilot.PUBLIC_API_ORIGIN);
  for (const patch of [
    { NPI_PRIVATE_API_PILOT: "yes" }, { NODE_ENV: "test" },
    { APPROVED_INTELLIGENCE_API_ORIGIN: undefined },
    { APPROVED_INTELLIGENCE_API_ORIGIN: "https://another.novapharmhealthcare.com" },
    { PUBLIC_API_ORIGIN: "https://staging.novapharmhealthcare.com", APPROVED_INTELLIGENCE_API_ORIGIN: "https://staging.novapharmhealthcare.com" },
    { PUBLIC_API_ORIGIN: "https://api.example.invalid", APPROVED_INTELLIGENCE_API_ORIGIN: "https://api.example.invalid" },
    { PUBLIC_API_ORIGIN: "https://api-intelligence.novapharmhealthcare.com:444", APPROVED_INTELLIGENCE_API_ORIGIN: "https://api-intelligence.novapharmhealthcare.com:444" },
    { PORTAL_ORIGIN: "https://portal.novapharmhealthcare.com" },
    { ALLOWED_ORIGINS: "https://extra.example.invalid" },
    { DATABASE_PROVIDER: undefined }, { DATABASE_PROVIDER: "sqlite" },
    { AZURE_SQL_SERVER: undefined }, { AZURE_SQL_DATABASE: undefined },
    { AZURE_SQL_CONNECTION_STRING: "fixture-not-a-real-secret" },
    { AZURE_SQL_RUN_MIGRATIONS: "true" }, { AZURE_SQL_RUN_MIGRATIONS: undefined },
    { PREVIEW_MODE: "true" }, { PORTAL_VALIDATION_MODE: "true" },
    { BOOTSTRAP_ADMIN_PASSWORD: "fixture" }, { PORTAL_USERS_JSON: "[]" },
    { PORTAL_PASSWORD_HASH: "fixture" }, { PORTAL_USERNAME: "fixture" },
  ]) assert.throws(() => createApiRuntimeConfig({ ...pilot, ...patch }));
});
