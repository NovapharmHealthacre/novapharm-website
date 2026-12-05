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

  // Containment feasibility only, on this disposable loopback SQL Express engine.
  // No RDS connection, real credentials, existing v2 mutation or production acceptance.
  const containedSource = "np_ci_contained_source";
  const containedClone = "np_ci_contained_clone";
  const containedUser = "np_ci_contained_reader";
  const containedPassword = "Np7!" + randomBytes(24).toString("hex");
  const backupFile = "/var/opt/mssql/data/np_ci_contained.bak";
  const connectContained = (dbName, password = containedPassword) =>
    new sql.ConnectionPool({ ...loopback(containedUser, password, dbName), connectionTimeout: 5000 });
  async function checkContained(dbName) {
    const pool = connectContained(dbName);
    try {
      await pool.connect();
      const row = (await pool.request().query(`
        SELECT DB_NAME() AS db, USER_NAME() AS principal,
          (SELECT authentication_type_desc FROM sys.database_principals WHERE name = USER_NAME()) AS auth,
          HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'ALTER ANY USER') AS alterUsers,
          HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'ALTER ANY ROLE') AS alterRoles,
          HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CONTROL') AS dbControl,
          HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE TABLE') AS createTable;
      `)).recordset[0];
      assert.deepEqual(row, { db: dbName, principal: containedUser, auth: "DATABASE",
        alterUsers: 0, alterRoles: 0, dbControl: 0, createTable: 0 });
      assert.equal((await pool.request().query("SELECT payload FROM dbo.np_recovery_fixture WHERE id = 1")).recordset[0].payload, "synthetic-contained-fixture");
      await assert.rejects(pool.request().query("INSERT INTO dbo.np_recovery_fixture(id,payload) VALUES(2,N'forbidden')"), /permission|denied/i);
      await assert.rejects(pool.request().query("CREATE TABLE dbo.np_forbidden_ddl(id int)"), /permission|denied/i);
    } finally { await pool.close(); }
  }
  async function rejectedContained(dbName, password) {
    const pool = connectContained(dbName, password);
    try { await assert.rejects(pool.connect(), error => error?.code === "ELOGIN"); }
    finally { await pool.close(); }
  }
  try {
    await master.request().batch("EXEC sp_configure 'contained database authentication', 1; RECONFIGURE;");
    await master.request().batch("CREATE DATABASE [" + containedSource + "] CONTAINMENT = PARTIAL;");
    await master.request().batch(`
      USE [${containedSource}];
      CREATE USER [${containedUser}] WITH PASSWORD = '${containedPassword}';
      CREATE TABLE dbo.np_recovery_fixture(id int PRIMARY KEY, payload nvarchar(80) NOT NULL);
      INSERT INTO dbo.np_recovery_fixture VALUES(1,N'synthetic-contained-fixture');
      GRANT SELECT ON dbo.np_recovery_fixture TO [${containedUser}];
    `);
    const noLogin = async () => {
      const row = (await master.request().query("SELECT SUSER_ID(N'" + containedUser + "') AS loginId")).recordset[0];
      assert.equal(row.loginId, null);
    };
    await noLogin();
    await checkContained(containedSource);
    await rejectedContained("master", containedPassword);
    await rejectedContained(containedSource, "wrong-" + randomBytes(24).toString("hex"));
    const files = (await master.request().query("SELECT name,type FROM sys.master_files WHERE database_id = DB_ID(N'" + containedSource + "') ORDER BY type")).recordset;
    assert.equal(files.length, 2);
    assert.deepEqual(files.map(f => f.type), [0,1]);
    // Logical names originate only from this uniquely named CI database.
    for (const f of files) assert.match(f.name, /^[A-Za-z0-9_]+$/);
    await master.request().batch("BACKUP DATABASE [" + containedSource + "] TO DISK = N'" + backupFile + "' WITH COPY_ONLY, INIT, CHECKSUM;");
    await master.request().batch("RESTORE DATABASE [" + containedClone + "] FROM DISK = N'" + backupFile
      + "' WITH CHECKSUM, MOVE N'" + files[0].name + "' TO N'/var/opt/mssql/data/np_ci_contained_clone.mdf', MOVE N'"
      + files[1].name + "' TO N'/var/opt/mssql/data/np_ci_contained_clone_log.ldf';");
    // Admin is used only to provision this disposable CI database, never to read recovered records.
    await noLogin();
    await checkContained(containedClone);
    await rejectedContained("master", containedPassword);
    await rejectedContained(containedClone, "wrong-" + randomBytes(24).toString("hex"));
    console.log(JSON.stringify({ status: "passed", containedBackupRestore: true,
      databaseLocalAuthentication: true, serverLoginAbsent: true, runtimeWriteDenied: true,
      wrongCatalogDenied: true, wrongPasswordDenied: true, sameDisposableEngine: true,
      awsPitrVerified: false, productionConnected: false }));
  } catch {
    // Suppress driver exceptions that could contain generated credentials.
    throw new Error("Contained database backup/restore feasibility failed on disposable CI engine");
  }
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
