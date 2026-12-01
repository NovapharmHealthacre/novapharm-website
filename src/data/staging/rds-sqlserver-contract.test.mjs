import assert from "node:assert/strict";
import { test } from "node:test";
import { database, sqlOptions, target } from "./rds-sqlserver-acceptance.mjs";
import { stagingTemplate } from "./rds-sqlserver-stack.mjs";

const now = Date.parse("2026-12-01T15:00:00Z");
const stem = "novapharm-staging-enterprise-database-";
const suffix = ".example.eu-north-1.rds.amazonaws.com";
const baseline = {
  NP_RDS_ACCEPTANCE_SCOPE: "eu-north-1/synthetic-only",
  NP_RDS_SOURCE_SHA: "a".repeat(40),
  NP_RDS_STOP_BEFORE_UTC: "2026-12-01T18:00:00Z",
  NP_RDS_SQL_HOST: stem + "pilot" + suffix,
};

test("only an unexpired synthetic pilot can mutate, and restore is a different endpoint", () => {
  assert.equal(target("migrate", baseline, now), baseline.NP_RDS_SQL_HOST);
  assert.throws(() => target("restore", baseline, now));
  const clone = { ...baseline, NP_RDS_SQL_HOST: stem + "restore" + suffix };
  assert.equal(target("restore", clone, now), clone.NP_RDS_SQL_HOST);
  for (const mode of ["bootstrap", "migrate", "seed"]) assert.throws(() => target(mode, clone, now));
  for (const changes of [
    { NP_RDS_STOP_BEFORE_UTC: "2026-12-01T15:09:59Z" },
    { NP_RDS_STOP_BEFORE_UTC: "2026-12-01T21:00:01Z" },
    { NP_RDS_ACCEPTANCE_SCOPE: "production" },
    { NP_RDS_SOURCE_SHA: "main" },
    { NP_RDS_SQL_HOST: "127.0.0.1" },
    { NP_RDS_SQL_HOST: stem + "pilot" + suffix + ".invalid" },
    { NP_RDS_SQL_HOST: "customer-production" + suffix },
  ]) assert.throws(() => target("migrate", { ...baseline, ...changes }, now));
});

test("client configuration requires hostname and CA verification rather than trusting any certificate", () => {
  const host = baseline.NP_RDS_SQL_HOST;
  const options = sqlOptions(host, "fixture", "synthetic", "expected-ca");
  assert.equal(options.server, host);
  assert.equal(options.options.serverName, host);
  assert.equal(options.options.encrypt, true);
  assert.equal(options.options.trustServerCertificate, false);
  assert.deepEqual(options.options.cryptoCredentialsDetails, { ca: "expected-ca", minVersion: "TLSv1.2" });
  assert.equal(options.database, database);
  assert.equal(options.pool.max, 1);
});

test("template binds exact image, distinct secrets, constrained KMS and no always-on resources", () => {
  const { Resources, Conditions } = stagingTemplate();
  assert.ok(Conditions.HasRestore);
  assert.equal(Object.values(Resources).filter(r => r.Type === "AWS::SecretsManager::Secret").length, 2);
  const stages = { Bootstrap: 3, Migration: 1, Seed: 1, Readback: 1, Restore: 1 };
  for (const [stage, secretCount] of Object.entries(stages)) {
    const properties = Resources[stage + "Task"].Properties;
    const container = properties.ContainerDefinitions[0];
    assert.equal(properties.TaskRoleArn, undefined);
    assert.equal(properties.Cpu, "256");
    assert.equal(properties.Memory, "512");
    assert.equal(container.ReadonlyRootFilesystem, true);
    assert.equal(container.Secrets.length, secretCount);
    assert.match(container.Image["Fn::Sub"], /staging\/api@\${ImageDigest}$/);
    const executionRole = properties.ExecutionRoleArn["Fn::GetAtt"][0];
    const policies = Resources[executionRole].Properties.Policies[0].PolicyDocument.Statement;
    const get = policies.find(s => s.Action === "secretsmanager:GetSecretValue");
    assert.deepEqual(get.Resource.map(x => x.Ref), container.Secrets.map(s => s.ValueFrom.Ref));
    assert.equal(policies.some(s => s.Action === "kms:Decrypt"), stage === "Bootstrap");
  }
  assert.equal(Resources.RestoreTask.Condition, "HasRestore");
  assert.equal(Object.values(Resources).some(r => /^(AWS::RDS|AWS::EC2|AWS::ECS::Service)/.test(r.Type)), false);
});
