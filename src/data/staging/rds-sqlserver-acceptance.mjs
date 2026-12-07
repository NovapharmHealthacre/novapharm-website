import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { AzureSqlProvider } from "../providers/azure-sql.mjs";

export const database = "novapharm_rds_acceptance";
const pilot = "novapharm-staging-enterprise-database-pilot-v2";
const restore = "novapharm-staging-enterprise-database-restore-v2";
const migrator = "np_acceptance_migrator";
const runtime = "np_acceptance_runtime";
const caPath = "/app/trust/eu-north-1-bundle.pem";
const caSha = "8d8dc42958c7b9351846609d552b4b38f3b19c92c9d4816b2f814fd148fe18be";
const fixtureId = "aws-rds-acceptance-v1";
const username = "rds-acceptance@example.invalid";
const time = new Date("2026-12-01T00:00:00.000Z");
const expiry = new Date("2026-12-02T00:00:00.000Z");
const digest = input => createHash("sha256").update(input).digest("hex");
const replayHash = digest(fixtureId);
const stages = new Set(["bootstrap", "migrate", "seed", "readback", "restore"]);
const stageMinutes = { bootstrap: 75, migrate: 65, seed: 55, readback: 10, restore: 10 };

export function target(mode, env, now = Date.now()) {
  assert.ok(stages.has(mode), "Unrecognised acceptance stage");
  assert.equal(env.NP_RDS_ACCEPTANCE_SCOPE, "eu-north-1/synthetic-only");
  assert.match(env.NP_RDS_SOURCE_SHA ?? "", /^[a-f0-9]{40}$/);
  const deadline = Date.parse(env.NP_RDS_STOP_BEFORE_UTC);
  assert.ok(Number.isFinite(deadline) && deadline - now >= stageMinutes[mode] * 60_000 &&
    deadline - now <= 6 * 60 * 60_000, "Acceptance deadline is outside the bounded pilot window");
  const name = mode === "restore" ? restore : pilot;
  const prefix = new RegExp("^" + name + "\\.[a-z0-9]+\\.eu-north-1\\.rds\\.amazonaws\\.com$");
  assert.match(env.NP_RDS_SQL_HOST ?? "", prefix);
  return env.NP_RDS_SQL_HOST;
}

export function sqlOptions(host, user, password, ca, dbName = database) {
  return {
    server: host, port: 1433, database: dbName, user, password,
    options: { encrypt: true, trustServerCertificate: false, serverName: host,
      cryptoCredentialsDetails: { ca, minVersion: "TLSv1.2" }, abortTransactionOnError: true },
    pool: { max: 1, min: 0 },
    connectionTimeout: 12_000, requestTimeout: 90_000,
  };
}

function generated(value) {
  assert.ok(typeof value === "string" && /^[A-Za-z0-9]{40,64}$/.test(value) &&
    /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value), "Unexpected generated credential format");
  return value;
}

export async function migrationManifest({ disposableCiWmsMigration = false } = {}) {
  const names = (await readdir("database/azure")).filter(f => /^\d+.*\.sql$/i.test(f)).sort();
  // Existing cloud pilot/recovery scope remains pinned to its original 11.
  // The additional draft migration is exercised only in disposable hosted CI.
  if (disposableCiWmsMigration) {
    assert.equal(process.env.GITHUB_ACTIONS, "true");
    assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
    assert.equal(names.length, 12);
    assert.equal(names[11], "012_wms_commerce_drafts.sql");
  } else {
    assert.equal(names.length, 11);
  }
  return Promise.all(names.map(async (file, i) => {
    assert.match(file, new RegExp("^" + String(i + 1).padStart(3, "0") + "_[a-z0-9_]+\\.sql$"));
    return [file, digest(await readFile("database/azure/" + file))];
  }));
}

export async function bootstrap(sql, adminOptions, env) {
  const migrationPassword = generated(env.NP_RDS_MIGRATOR_PASSWORD);
  const runtimePassword = generated(env.NP_RDS_RUNTIME_PASSWORD);
  assert.ok(migrationPassword !== runtimePassword, "Independent database credentials required");
  assert.equal(adminOptions.database, "master");
  const master = await new sql.ConnectionPool(adminOptions).connect();
  try {
    const check = await master.request().query(`
      SELECT CASE WHEN DB_ID(N'${database}') IS NULL AND SUSER_ID(N'${migrator}') IS NULL
        AND SUSER_ID(N'${runtime}') IS NULL THEN 1 ELSE 0 END AS clean;
    `);
    assert.equal(check.recordset[0].clean, 1, "Existing acceptance resources require investigation");
    await master.request().batch("CREATE DATABASE [" + database + "]");
    // These values are bounded alphanumeric Secrets Manager output, never arbitrary SQL.
    await master.request().batch(`
      CREATE LOGIN [${migrator}] WITH PASSWORD = '${migrationPassword}', CHECK_POLICY = ON, DEFAULT_DATABASE = [${database}];
      CREATE LOGIN [${runtime}] WITH PASSWORD = '${runtimePassword}', CHECK_POLICY = ON, DEFAULT_DATABASE = [${database}];
      USE [${database}];
      CREATE USER [${migrator}] FOR LOGIN [${migrator}];
      CREATE USER [${runtime}] FOR LOGIN [${runtime}];
      ALTER ROLE db_owner ADD MEMBER [${migrator}];
    `);
  } finally { await master.close(); }
}

async function verifyLedger(db, expected) {
  const applied = await db.all("SELECT version FROM dbo.schema_migrations ORDER BY version");
  const attested = await db.all("SELECT version, sha256 FROM dbo.np_acceptance_migration_hashes ORDER BY version");
  assert.deepEqual(applied.map(row => row.version), expected.map(([name]) => name));
  assert.deepEqual(attested.map(row => [row.version, row.sha256]), expected);
}

export async function migrate(sql, options, expected) {
  assert.equal(options.database, database);
  assert.equal(options.user, migrator);
  // Stop on any existing user table; never resume or adopt unknown migration history.
  const cleanCheck = await new sql.ConnectionPool(options).connect();
  try {
    const row = (await cleanCheck.request().query("SELECT COUNT_BIG(*) AS n FROM sys.tables WHERE is_ms_shipped = 0")).recordset[0];
    assert.equal(Number(row.n), 0);
  } finally { await cleanCheck.close(); }
  const db = new AzureSqlProvider({ AZURE_SQL_RUN_MIGRATIONS: "true" }, { connectionOptions: options });
  try {
    await db.initialize();
    await db.transaction(async tx => {
      await tx.run("CREATE TABLE dbo.np_acceptance_migration_hashes (version nvarchar(128) NOT NULL PRIMARY KEY, sha256 char(64) NOT NULL)");
      for (const [version, sha256] of expected) {
        await tx.run("INSERT INTO dbo.np_acceptance_migration_hashes(version, sha256) VALUES(?, ?)", [version, sha256]);
      }
      for (const table of ["schema_migrations", "np_acceptance_migration_hashes"]) {
        await tx.run("GRANT SELECT ON OBJECT::dbo." + table + " TO " + runtime);
      }
      for (const table of ["users", "auth_sessions", "security_replay_tokens", "audit_logs"]) {
        await tx.run("GRANT SELECT, INSERT ON OBJECT::dbo." + table + " TO " + runtime);
      }
      await tx.run("GRANT UPDATE ON OBJECT::dbo.auth_sessions (revoked_at) TO " + runtime);
    });
    await verifyLedger(db, expected);
  } finally { await db.close(); }
}

async function assertRuntime(db) {
  const roles = await db.one("SELECT IS_SRVROLEMEMBER('sysadmin') AS srv, IS_ROLEMEMBER('db_owner') AS own, IS_ROLEMEMBER('db_ddladmin') AS ddl, HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE TABLE') AS ct, HAS_PERMS_BY_NAME('dbo.account_applications', 'OBJECT', 'SELECT') AS app, HAS_PERMS_BY_NAME('dbo.audit_logs', 'OBJECT', 'UPDATE') AS au, HAS_PERMS_BY_NAME('dbo.audit_logs', 'OBJECT', 'DELETE') AS ad, HAS_PERMS_BY_NAME('dbo.schema_migrations', 'OBJECT', 'INSERT') AS mi");
  for (const key of ["srv", "own", "ddl", "ct", "au", "ad", "mi"]) assert.equal(roles[key], 0);
  assert.ok(roles.app === 0 || roles.app === null, "Runtime can read an unrelated customer table");
}

async function seed(db) {
  await db.transaction(async tx => {
    await tx.run("INSERT INTO users(id, username, display_name, role, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?)",
      [fixtureId, username, "Synthetic Workforce", "employee", time, time]);
    for (const id of ["active", "revoked"]) {
      await tx.run("INSERT INTO auth_sessions(id, username, access_type, created_at, expires_at, last_seen_at, revoked_at) VALUES(?, ?, ?, ?, ?, ?, NULL)",
        [fixtureId + "-" + id, username, "employee", time, expiry, time]);
    }
    await tx.run("UPDATE auth_sessions SET revoked_at = ? WHERE id = ?", [time, fixtureId + "-revoked"]);
    await tx.run("INSERT INTO security_replay_tokens(token_hash, purpose, expires_at, consumed_at) VALUES(?, ?, ?, ?)",
      [replayHash, "synthetic-acceptance", expiry, time]);
    await tx.run("INSERT INTO audit_logs(id, actor, action, entity_type, entity_id, correlation_id, occurred_at) VALUES(?, ?, ?, ?, ?, ?, ?)",
      [fixtureId, username, "session-revoked", "session", fixtureId + "-revoked", fixtureId, time]);
  });
  await assert.rejects(db.transaction(async tx => {
    await tx.run("UPDATE auth_sessions SET revoked_at = NULL WHERE id = ?", [fixtureId + "-revoked"]);
    throw new Error("acceptance-rollback");
  }), /^Error: acceptance-rollback$/);
  const again = await db.insertIgnore("security_replay_tokens", {
    token_hash: replayHash, purpose: "synthetic-acceptance", expires_at: expiry, consumed_at: expiry,
  }, ["token_hash"]);
  assert.equal(again.changes, 0);
}

async function verifyFixtures(db) {
  const rows = await db.all("SELECT id, revoked_at FROM auth_sessions WHERE username = ? ORDER BY id", [username]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, fixtureId + "-active");
  assert.equal(rows[0].revoked_at, null);
  assert.equal(rows[1].id, fixtureId + "-revoked");
  assert.equal(new Date(rows[1].revoked_at).toISOString(), time.toISOString());
  const replay = await db.one("SELECT consumed_at FROM security_replay_tokens WHERE token_hash = ?", [replayHash]);
  assert.equal(new Date(replay.consumed_at).toISOString(), time.toISOString());
  const audit = await db.one("SELECT entity_id FROM audit_logs WHERE id = ?", [fixtureId]);
  assert.equal(audit.entity_id, fixtureId + "-revoked");
}

export async function runtimeStage(mode, options, manifest) {
  assert.ok(["seed", "readback", "restore"].includes(mode));
  assert.equal(options.database, database);
  assert.equal(options.user, runtime);
  const db = new AzureSqlProvider({}, { connectionOptions: options });
  try {
    await db.initialize();
    await assertRuntime(db);
    await verifyLedger(db, manifest);
    if (mode === "seed") await seed(db);
    await verifyFixtures(db);
  } finally { await db.close(); }
}

async function run(mode, env) {
  const host = target(mode, env);
  assert.equal((await readFile("/app/trust/source-sha", "utf8")).trim(), env.NP_RDS_SOURCE_SHA);
  const accepted = new Set(mode === "bootstrap" ? ["NP_RDS_MASTER_JSON", "NP_RDS_MIGRATOR_PASSWORD", "NP_RDS_RUNTIME_PASSWORD"] :
    [mode === "migrate" ? "NP_RDS_MIGRATOR_PASSWORD" : "NP_RDS_RUNTIME_PASSWORD"]);
  for (const name of ["NP_RDS_MASTER_JSON", "NP_RDS_MIGRATOR_PASSWORD", "NP_RDS_RUNTIME_PASSWORD"]) {
    assert.equal(Object.hasOwn(env, name), accepted.has(name), "Unexpected acceptance secret wiring");
  }
  const ca = await readFile(caPath, "utf8");
  assert.equal(digest(ca), caSha, "Unexpected AWS RDS CA bundle");
  const sql = (await import("mssql")).default;
  let manifest;
  if (mode === "bootstrap") {
    const admin = JSON.parse(env.NP_RDS_MASTER_JSON ?? "{}");
    assert.ok(typeof admin.username === "string" && typeof admin.password === "string" &&
      admin.username.length && admin.password.length, "RDS managed credentials missing");
    await bootstrap(sql, sqlOptions(host, admin.username, admin.password, ca, "master"), env);
  }
  else {
    manifest = await migrationManifest();
    if (mode === "migrate") {
      await migrate(sql, sqlOptions(host, migrator, generated(env.NP_RDS_MIGRATOR_PASSWORD), ca), manifest);
    } else {
      await runtimeStage(mode, sqlOptions(host, runtime, generated(env.NP_RDS_RUNTIME_PASSWORD), ca), manifest);
    }
  }
  console.log(JSON.stringify({ status: "passed", stage: mode, source: env.NP_RDS_SOURCE_SHA,
    verifiedTls: true, syntheticOnly: true, migrationManifest: manifest ? digest(JSON.stringify(manifest)) : null,
    migrations: manifest?.length ?? 0 }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  const timer = setTimeout(() => {
    console.error("RDS acceptance stopped at hard workload timeout");
    process.exit(1);
  }, 8 * 60_000);
  try { await run(mode, process.env); }
  catch (error) {
    // Driver errors and assertions can contain endpoint or credential values.
    const code = String(error?.code || "");
    const safeCode = /^(ELOGIN|ETIMEOUT|ESOCKET|EREQUEST|ECONNCLOSED|EINSTLOOKUP|ERR_ASSERTION|ENOENT)$/.test(code) ? code : "UNCLASSIFIED";
    console.error(JSON.stringify({ status: "failed", stage: stages.has(mode) ? mode : "invalid", code: safeCode }));
    process.exitCode = 1;
  } finally { clearTimeout(timer); }
}
