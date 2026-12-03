import assert from "node:assert/strict";
import { test } from "node:test";
import { database, sqlOptions, target } from "./rds-sqlserver-acceptance.mjs";
import { acceptanceRoleNames, acceptanceSecretNames, acceptanceStackName, stagingTemplate } from "./rds-sqlserver-stack.mjs";
import { cleanupTemplate, endpointTemplate, lease, pilotRequest, privateAccessStackName, privateAccessTemplate, restoreRequest } from "./rds-sqlserver-lifecycle.mjs";

const now = Date.parse("2026-12-01T15:00:00Z");
const stem = "novapharm-staging-enterprise-database-";
const suffix = ".example.eu-north-1.rds.amazonaws.com";
const baseline = {
  NP_RDS_ACCEPTANCE_SCOPE: "eu-north-1/synthetic-only",
  NP_RDS_SOURCE_SHA: "a".repeat(40),
  NP_RDS_STOP_BEFORE_UTC: "2026-12-01T18:00:00Z",
  NP_RDS_SQL_HOST: stem + "pilot-v2" + suffix,
};

test("only an unexpired synthetic pilot can mutate, and restore is a different endpoint", () => {
  assert.equal(target("migrate", baseline, now), baseline.NP_RDS_SQL_HOST);
  assert.throws(() => target("restore", baseline, now));
  const clone = { ...baseline, NP_RDS_SQL_HOST: stem + "restore-v2" + suffix };
  assert.equal(target("restore", clone, now), clone.NP_RDS_SQL_HOST);
  for (const [mode, minutes] of [["bootstrap", 75], ["migrate", 65], ["seed", 55], ["readback", 10], ["restore", 10]]) {
    const env = mode === "restore" ? clone : baseline;
    const edge = Date.parse(env.NP_RDS_STOP_BEFORE_UTC) - minutes * 60_000;
    assert.equal(target(mode, env, edge), env.NP_RDS_SQL_HOST);
    assert.throws(() => target(mode, env, edge + 1000));
  }
  for (const mode of ["bootstrap", "migrate", "seed"]) assert.throws(() => target(mode, clone, now));
  for (const changes of [
    { NP_RDS_STOP_BEFORE_UTC: "2026-12-01T15:09:59Z" },
    { NP_RDS_STOP_BEFORE_UTC: "2026-12-01T21:00:01Z" },
    { NP_RDS_ACCEPTANCE_SCOPE: "production" },
    { NP_RDS_SOURCE_SHA: "main" },
    { NP_RDS_SQL_HOST: "127.0.0.1" },
    { NP_RDS_SQL_HOST: stem + "pilot-v2" + suffix + ".invalid" },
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
    assert.deepEqual(get.Condition.StringEquals["aws:SourceVpce"], { Ref: "SecretsEndpointId" });
    assert.deepEqual(get.Condition.DateLessThan["aws:CurrentTime"], { Ref: "StopBeforeUtc" });
    assert.equal(policies.some(s => s.Action === "kms:Decrypt"), stage === "Bootstrap");
  }
  assert.equal(Resources.RestoreTask.Condition, "HasRestore");
  assert.equal(Object.values(Resources).some(r => /^(AWS::RDS|AWS::EC2|AWS::ECS::Service)/.test(r.Type)), false);
});

const secretArn = "arn:aws:secretsmanager:eu-north-1:250675045172:secret:";
const masterArn = secretArn + "rds!db-0123-abcd-123abc";
const roleArn = "arn:aws:iam::250675045172:role/";
const cleanupStart = "2026-12-01T18:53:15Z";
const workloadDeadline = "2026-12-01T18:38:15Z";
const endpointOutputs = {
  WorkloadStopsAtUtc: workloadDeadline,
  MigratorSecretArn: secretArn + acceptanceSecretNames.MigratorPassword + "-AB123c",
  RuntimeSecretArn: secretArn + acceptanceSecretNames.RuntimePassword + "-CD456f",
  ...Object.fromEntries(Object.entries(acceptanceRoleNames).map(([id, name]) => [id + "Arn", roleArn + name])),
};

test("existing endpoint policy is changed only for exact temporary credentials and principals", () => {
  const initial = { Version: "2012-10-17", Statement: [
    { Effect: "Allow", Principal: "*", Action: ["secretsmanager:GetSecretValue"], Resource: masterArn },
  ] };
  const baselineTemplate = { Resources: { Secrets: { Type: "AWS::EC2::VPCEndpoint", Properties: {
    ServiceName: "com.amazonaws.eu-north-1.secretsmanager", VpcEndpointType: "Interface",
    PrivateDnsEnabled: true, PolicyDocument: initial,
  } }, Logs: { Type: "AWS::EC2::VPCEndpoint" } } };
  const updated = endpointTemplate(baselineTemplate, endpointOutputs, masterArn, now);
  const statements = updated.Resources.Secrets.Properties.PolicyDocument.Statement;
  assert.equal(initial.Statement.length, 1);
  assert.deepEqual(updated.Resources.Logs, baselineTemplate.Resources.Logs);
  assert.deepEqual(statements[0], initial.Statement[0]);
  assert.deepEqual(statements.slice(1).map(s => s.Resource), [
    [endpointOutputs.MigratorSecretArn, endpointOutputs.RuntimeSecretArn],
    [endpointOutputs.MigratorSecretArn], [endpointOutputs.RuntimeSecretArn],
  ]);
  assert.deepEqual(statements.slice(1).map(s => s.Condition.ArnEquals["aws:PrincipalArn"]), [
    endpointOutputs.BootstrapRoleArn, endpointOutputs.MigrationRoleArn, endpointOutputs.RuntimeRoleArn,
  ]);
  for (const grant of statements.slice(1)) {
    assert.deepEqual(grant.Action, ["secretsmanager:GetSecretValue"]);
    assert.equal(grant.Condition.DateLessThan["aws:CurrentTime"], workloadDeadline);
  }
  for (const change of [{ MigratorSecretArn: secretArn + "*" }, { RuntimeRoleArn: roleArn + "*" },
    { RuntimeSecretArn: masterArn }, { WorkloadStopsAtUtc: "2026-12-01T15:30:00Z" }]) {
    assert.throws(() => endpointTemplate(baselineTemplate, { ...endpointOutputs, ...change }, masterArn, now));
  }
  assert.throws(() => endpointTemplate(updated, endpointOutputs, masterArn, now));
});

test("independent guard is time-bounded to named acceptance and restore resources", () => {
  assert.equal(lease(cleanupStart, now).stopBeforeUtc, workloadDeadline);
  assert.throws(() => lease(cleanupStart, Date.parse("2026-12-01T17:25:00Z")));
  const { Resources } = cleanupTemplate(cleanupStart, now);
  for (const id of ["WorkloadDeletion", "RestoreDeletion", "PilotDeletion", "EndpointDeletion"]) {
    const p = Resources[id].Properties;
    assert.equal(p.StartDate, new Date(cleanupStart).toISOString());
    assert.equal(p.EndDate, "2026-12-01T20:23:15.000Z");
    assert.equal(p.State, "ENABLED");
  }
  assert.deepEqual(JSON.parse(Resources.WorkloadDeletion.Properties.Target.Input), { StackName: acceptanceStackName });
  assert.deepEqual(JSON.parse(Resources.RestoreDeletion.Properties.Target.Input), {
    DbInstanceIdentifier: "novapharm-staging-enterprise-database-restore-v2",
    SkipFinalSnapshot: true, DeleteAutomatedBackups: true,
  });
  const role = Resources.WorkloadDeletionRole.Properties.Policies[0].PolicyDocument.Statement;
  assert.equal(role[0].Action, "cloudformation:DeleteStack");
  assert.ok(role[0].Resource.endsWith("/" + acceptanceStackName + "/*"));
  assert.deepEqual(role.filter(s => s.Resource === "*").map(s => s.Action),
    [["ecs:DescribeTaskDefinition", "ecs:DeregisterTaskDefinition"]]);
  assert.deepEqual(role[3].Condition["ForAnyValue:StringEquals"], { "aws:CalledVia": "cloudformation.amazonaws.com" });
  assert.equal(role[3].Condition.DateLessThan["aws:CurrentTime"], "2026-12-01T20:23:15Z");
});

test("restore requires an observed post-fixture backup point and preserves private settings", () => {
  const input = { seedAtUtc: "2026-12-01T16:09:00Z", earliestUtc: "2026-12-01T13:30:00Z",
    restoreAtUtc: "2026-12-01T16:10:00Z", latestUtc: "2026-12-01T16:11:00Z", stopBeforeUtc: workloadDeadline };
  const point = Date.parse("2026-12-01T16:16:00Z");
  const req = restoreRequest(input, point);
  assert.equal(req.PubliclyAccessible, false);
  assert.equal(req.MultiAZ, false);
  assert.equal(req.CACertificateIdentifier, "rds-ca-rsa2048-g1");
  assert.notEqual(req.TargetDBInstanceIdentifier, req.SourceDBInstanceIdentifier);
  assert.throws(() => restoreRequest({ ...input, restoreAtUtc: input.seedAtUtc }, point));
  assert.throws(() => restoreRequest({ ...input, latestUtc: input.seedAtUtc }, point));
  assert.throws(() => restoreRequest(input, Date.parse("2026-12-01T18:00:00Z")));
});

test("replacement pilot cannot be targeted by the original deletion schedule", () => {
  const req = pilotRequest(cleanupStart, now);
  assert.equal(req.DBInstanceIdentifier, "novapharm-staging-enterprise-database-pilot-v2");
  assert.equal(req.PubliclyAccessible, false);
  assert.equal(req.StorageEncrypted, true);
  assert.equal(req.ManageMasterUserPassword, true);
  assert.equal(req.BackupRetentionPeriod, 1);
  assert.equal(req.MasterUserPassword, undefined);
  const { Resources } = cleanupTemplate(cleanupStart, now);
  const deletion = Resources.PilotDeletion.Properties;
  assert.equal(JSON.parse(deletion.Target.Input).DbInstanceIdentifier, req.DBInstanceIdentifier);
  assert.equal(Resources.PilotDeletionRole.Properties.Policies[0].PolicyDocument.Statement[0].Resource, "arn:aws:rds:eu-north-1:250675045172:db:" + req.DBInstanceIdentifier);
  assert.throws(() => pilotRequest(cleanupStart, Date.parse("2026-12-01T17:25:00Z")));
  assert.throws(() => target("migrate", {...baseline, NP_RDS_SQL_HOST: stem + "pilot" + suffix}, now));
  assert.throws(() => target("restore", {...baseline, NP_RDS_SQL_HOST: stem + "restore" + suffix}, now));
});

test("replacement private endpoints and cleanup are isolated from the previous pilot", () => {
  const template = privateAccessTemplate(masterArn);
  const resources = template.Resources;
  assert.equal(Object.values(resources).filter(x => x.Type === "AWS::EC2::VPCEndpoint").length, 4);
  assert.equal(resources.Secrets.Properties.PolicyDocument.Statement[0].Resource, masterArn);
  for (const item of Object.values(resources).filter(x => x.Properties.Tags)) {
    assert.equal(item.Properties.Tags.find(t => t.Key === "Purpose").Value, acceptanceStackName);
  }
  assert.throws(() => privateAccessTemplate(secretArn + "*"));
  assert.equal(endpointTemplate(template, endpointOutputs, masterArn, now).Resources.Secrets.Properties.PolicyDocument.Statement.length,4);
  const guard = cleanupTemplate(cleanupStart, now).Resources;
  assert.equal(JSON.parse(guard.EndpointDeletion.Properties.Target.Input).StackName, privateAccessStackName);
  assert.equal(privateAccessStackName, "novapharm-staging-enterprise-database-private-access-v2");
  const policy = guard.EndpointDeletionRole.Properties.Policies[0].PolicyDocument.Statement;
  assert.equal(policy[0].Resource, "arn:aws:cloudformation:eu-north-1:250675045172:stack/" + privateAccessStackName + "/*");
  for (const s of policy.filter(s => ["ec2:DeleteVpcEndpoints","ec2:DeleteSecurityGroup"].includes(s.Action))) {
    assert.equal(s.Condition.StringEquals["ec2:ResourceTag/Purpose"], acceptanceStackName);
    assert.equal(s.Condition.Bool["aws:ViaAWSService"],"true");
  }
});


test("recovery task remains read-only in mode and credential scope; no master fallback", () => {
  const { Resources } = stagingTemplate();
  const restore = Resources.RestoreTask.Properties;
  const container = restore.ContainerDefinitions[0];
  assert.equal(Resources.RestoreTask.Condition, "HasRestore");
  assert.deepEqual(container.EntryPoint, ["node", "src/data/staging/rds-sqlserver-acceptance.mjs"]);
  assert.deepEqual(container.Command, ["restore"]);
  assert.equal(restore.TaskRoleArn, undefined);
  assert.deepEqual(restore.ExecutionRoleArn, { "Fn::GetAtt": ["RuntimeRole", "Arn"] });
  assert.deepEqual(container.Secrets, [{ Name: "NP_RDS_RUNTIME_PASSWORD", ValueFrom: { Ref: "RuntimePassword" } }]);
  assert.deepEqual(container.Environment.find(e => e.Name === "NP_RDS_SQL_HOST").Value, { Ref: "RestoreHost" });
  assert.deepEqual(container.Environment.find(e => e.Name === "NP_RDS_STOP_BEFORE_UTC").Value, { Ref: "StopBeforeUtc" });
  const policy = Resources.RuntimeRole.Properties.Policies[0].PolicyDocument.Statement;
  assert.deepEqual(policy.find(s => s.Action === "secretsmanager:GetSecretValue").Resource, [{ Ref: "RuntimePassword" }]);
  assert.equal(policy.some(s => s.Action === "kms:Decrypt"), false);
});
