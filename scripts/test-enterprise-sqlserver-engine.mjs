import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import sql from "mssql";
import { AzureSqlProvider } from "../src/data/providers/azure-sql.mjs";
import { bootstrap as acceptanceBootstrap, database as acceptanceDatabase, migrate as acceptanceMigrate,
  migrationManifest, runtimeStage } from "../src/data/staging/rds-sqlserver-acceptance.mjs";

// Disposable real-engine test. Never accept external DB hosts, credentials or data.
assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
const image = "mcr.microsoft.com/mssql/server:2022-CU27-GDR1-ubuntu-22.04@sha256:cf8f0ab2ebe61feec2eed2629061a07d247f791c2a8ddda74a4ac9f06a291718";
const name = "np-sql-acceptance-" + randomUUID();
const database = "novapharm_ci_synthetic";
const adminPassword = "Np9!" + randomBytes(24).toString("hex");
const runtimePassword = "Np8!" + randomBytes(24).toString("hex");
const username = "workforce-ci@example.invalid";
const time = new Date("2026-12-01T00:00:00.000Z");
const expiry = new Date("2026-12-02T00:00:00.000Z");
const hash = createHash("sha256").update("synthetic-replay").digest("hex");
let master, migrate, runtime, reopened, port;

function docker(args, extraEnv = {}) {
  const result = spawnSync("docker", args, {
    encoding: "utf8", timeout: 180000, env: { ...process.env, ...extraEnv },
  });
  if (result.status !== 0) throw new Error("Disposable SQL container command failed: " + args[0]);
  return result.stdout.trim();
}

function provider(user, password, migrations = false) {
  return new AzureSqlProvider({
    AZURE_SQL_CONNECTION_STRING: `Server=127.0.0.1,${port};Database=${database};User Id=${user};Password=${password};Encrypt=true;TrustServerCertificate=true;`,
    AZURE_SQL_RUN_MIGRATIONS: String(migrations),
  });
}

try {
  docker(["run", "--rm", "-d", "--name", name, "--publish", "127.0.0.1::1433",
    "--memory", "4g", "--cpus", "2", "--env", "ACCEPT_EULA=Y", "--env", "MSSQL_PID=Express",
    "--env", "MSSQL_SA_PASSWORD", image], { MSSQL_SA_PASSWORD: adminPassword });
  const mapping = docker(["port", name, "1433/tcp"]);
  assert.match(mapping, /^127\.0\.0\.1:\d+$/);
  port = Number(mapping.split(":")[1]);
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      master = await new sql.ConnectionPool({
        server: "127.0.0.1", port, user: "sa", password: adminPassword, database: "master",
        connectionTimeout: 3000, requestTimeout: 10000,
        options: { encrypt: true, trustServerCertificate: true },
      }).connect();
      break;
    } catch { await delay(2000); }
  }
  assert.ok(master, "Disposable SQL Server did not become ready.");
  const edition = (await master.request().query("SELECT CAST(SERVERPROPERTY('Edition') AS nvarchar(128)) AS edition")).recordset[0].edition;
  assert.match(edition, /Express/i);
  await master.request().query("CREATE DATABASE " + database);
  // Password is random test-only hex plus a fixed prefix, never printed or persisted.
  await master.request().query("CREATE LOGIN np_ci_runtime WITH PASSWORD = '" + runtimePassword + "'");
  migrate = provider("sa", adminPassword, true);
  await migrate.initialize();
  const expected = (await readdir("database/azure")).filter(f => /^\d{3}_[a-z0-9_]+\.sql$/i.test(f)).sort();
  const applied = await migrate.all("SELECT version FROM schema_migrations ORDER BY version");
  assert.deepEqual(applied.map(x => x.version), expected);
  // Exercise actual trigger semantics with the migration principal, not just permission denial.
  await migrate.run("INSERT INTO account_applications(id, application_number, status, company_json, submitted_by_email, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?)",
    ["ci-application", "CI-APP-001", "submitted", "{}", username, time, time]);
  await migrate.run("INSERT INTO application_status_history(id, application_id, to_status, actor, occurred_at) VALUES(?, ?, ?, ?, ?)",
    ["ci-history", "ci-application", "submitted", username, time]);
  for (const [statement, id] of [
    ["UPDATE application_status_history SET to_status = 'approved' WHERE id = ?", "ci-history"],
    ["DELETE FROM application_status_history WHERE id = ?", "ci-history"],
    ["DELETE FROM account_applications WHERE id = ?", "ci-application"],
  ]) {
    await assert.rejects(migrate.run(statement, [id]), /Application status history is immutable/i);
    assert.equal((await migrate.one("SELECT to_status FROM application_status_history WHERE id = ?", ["ci-history"]))?.to_status, "submitted");
    assert.equal((await migrate.one("SELECT id FROM account_applications WHERE id = ?", ["ci-application"]))?.id, "ci-application");
  }
  await migrate.run("CREATE USER np_ci_runtime FOR LOGIN np_ci_runtime");
  await migrate.run("GRANT SELECT ON dbo.schema_migrations TO np_ci_runtime");
  for (const table of ["users", "auth_sessions", "security_replay_tokens", "audit_logs"]) {
    await migrate.run("GRANT SELECT, INSERT ON dbo." + table + " TO np_ci_runtime");
  }
  await migrate.run("GRANT UPDATE ON dbo.auth_sessions TO np_ci_runtime");
  await migrate.close(); migrate = null;
  runtime = provider("np_ci_runtime", runtimePassword);
  await runtime.initialize();
  assert.equal(await runtime.ready(), true);
  await assert.rejects(runtime.run("CREATE TABLE dbo.np_ci_forbidden_ddl(id int)"), /permission|denied/i);
  await runtime.transaction(async tx => {
    await tx.run("INSERT INTO users(id, username, display_name, role, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?)",
      ["ci-user", username, "TEST Workforce", "employee", time, time]);
    for (const [id, revoked] of [["ci-active", null], ["ci-revoked", time]]) {
      await tx.run("INSERT INTO auth_sessions(id, username, access_type, created_at, expires_at, last_seen_at, revoked_at) VALUES(?, ?, ?, ?, ?, ?, ?)",
        [id, username, "employee", time, expiry, time, revoked]);
    }
    await tx.run("INSERT INTO security_replay_tokens(token_hash, purpose, expires_at, consumed_at) VALUES(?, ?, ?, ?)",
      [hash, "synthetic", expiry, time]);
    await tx.run("INSERT INTO audit_logs(id, actor, action, entity_type, entity_id, correlation_id, occurred_at) VALUES(?, ?, ?, ?, ?, ?, ?)",
      ["ci-audit", username, "session-revoked", "session", "ci-revoked", "ci-correlation", time]);
  });
  await assert.rejects(runtime.transaction(async tx => {
    await tx.run("UPDATE auth_sessions SET revoked_at = NULL WHERE id = ?", ["ci-revoked"]);
    throw new Error("synthetic rollback");
  }), /synthetic rollback/);
  await runtime.close(); runtime = null;
  reopened = new AzureSqlProvider({}, { connectionOptions: {
    server: "127.0.0.1", port, database, user: "np_ci_runtime", password: runtimePassword,
    options: { encrypt: true, trustServerCertificate: true },
  } });
  await reopened.initialize();
  const sessions = await reopened.all("SELECT id, revoked_at FROM auth_sessions WHERE username = ? ORDER BY id", [username]);
  assert.equal(sessions.length, 2);
  assert.equal(sessions[0].id, "ci-active");
  assert.equal(sessions[0].revoked_at, null);
  assert.equal(sessions[1].id, "ci-revoked");
  assert.equal(new Date(sessions[1].revoked_at).toISOString(), time.toISOString());
  const repeated = await reopened.insertIgnore("security_replay_tokens", {
    token_hash: hash, purpose: "synthetic", expires_at: expiry, consumed_at: expiry,
  }, ["token_hash"]);
  assert.equal(repeated.changes, 0);
  const replay = await reopened.one("SELECT consumed_at FROM security_replay_tokens WHERE token_hash = ?", [hash]);
  assert.equal(new Date(replay.consumed_at).toISOString(), time.toISOString());
  assert.equal((await reopened.one("SELECT entity_id FROM audit_logs WHERE id = ?", ["ci-audit"])).entity_id, "ci-revoked");
  const acceptanceEnv = {
    NP_RDS_MIGRATOR_PASSWORD: "Test9" + randomBytes(24).toString("hex"),
    NP_RDS_RUNTIME_PASSWORD: "Test8" + randomBytes(24).toString("hex"),
  };
  const loopback = (user, password, dbName = acceptanceDatabase) => ({
    server: "127.0.0.1", port, user, password, database: dbName,
    options: { encrypt: true, trustServerCertificate: true, abortTransactionOnError: true },
  });
  await acceptanceBootstrap(sql, loopback("sa", adminPassword, "master"), acceptanceEnv);
  const manifest = await migrationManifest({ disposableCiWmsMigration: true });
  assert.deepEqual(manifest.map(([name]) => name), expected);
  await assert.rejects(migrationManifest(), { code: "ERR_ASSERTION" });
  const migrationOptions = loopback("np_acceptance_migrator", acceptanceEnv.NP_RDS_MIGRATOR_PASSWORD);
  await acceptanceMigrate(sql, migrationOptions, manifest);
  await assert.rejects(acceptanceMigrate(sql, migrationOptions, manifest), { code: "ERR_ASSERTION" });
  const runtimeOptions = loopback("np_acceptance_runtime", acceptanceEnv.NP_RDS_RUNTIME_PASSWORD);
  await runtimeStage("seed", runtimeOptions, manifest);
  await runtimeStage("readback", runtimeOptions, manifest);
  console.log(JSON.stringify({ status: "passed", engine: edition, migrations: expected.length, sessionPersistence: true,
    replayUniqueness: true, rollback: true, auditPersistence: true, runtimeDdlDenied: true, applicationHistoryImmutable: true,
    stagingSqlWorkflowOnLoopback: true, productionConnected: false }));
} finally {
  for (const connection of [reopened, runtime, migrate, master]) {
    try { await connection?.close(); } catch { /* Disposable container is removed below. */ }
  }
  // Only this run's uniquely named container is removed.
  spawnSync("docker", ["rm", "-f", name], { encoding: "utf8", timeout: 15000 });
}
