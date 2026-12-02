import { pathToFileURL } from "node:url";

const ref = Ref => ({ Ref });
const sub = text => ({ "Fn::Sub": text });
const arnPrefix = "arn:aws";
const region = "eu-north-1";
const logGroup = "/aws/ecs/novapharm-staging-enterprise-db-pilot";
const tags = [{ Key: "Environment", Value: "staging" }, { Key: "DataClassification", Value: "synthetic-only" }];
const statement = (Action, Resource) => ({ Effect: "Allow", Action, Resource });
export const acceptanceStackName = "novapharm-staging-enterprise-rds-acceptance-20261202";
export const acceptanceSecretNames = {
  MigratorPassword: acceptanceStackName + "-migrator",
  RuntimePassword: acceptanceStackName + "-runtime",
};
export const acceptanceRoleNames = {
  BootstrapRole: acceptanceStackName + "-bootstrap",
  MigrationRole: acceptanceStackName + "-migration",
  RuntimeRole: acceptanceStackName + "-runtime",
};

const password = Name => ({
  Type: "AWS::SecretsManager::Secret",
  Properties: {
    Name,
    GenerateSecretString: {
      PasswordLength: 48, ExcludePunctuation: true, RequireEachIncludedType: true,
    },
    Tags: tags,
  },
});

export function stagingTemplate() {
  const t = {
    AWSTemplateFormatVersion: "2010-09-09",
    Description: "One-off synthetic RDS acceptance only; no service, load balancer, database or network resources.",
    Parameters: {
      ImageDigest: { Type: "String", AllowedPattern: "^sha256:[0-9a-f]{64}$" },
      SourceSha: { Type: "String", AllowedPattern: "^[0-9a-f]{40}$" },
      StopBeforeUtc: { Type: "String", AllowedPattern: "^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$" },
      SecretsEndpointId: { Type: "String", AllowedPattern: "^vpce-[a-f0-9]+$" },
      PilotHost: { Type: "String", AllowedPattern: "^novapharm-staging-enterprise-database-pilot-v2[.][a-z0-9]+[.]eu-north-1[.]rds[.]amazonaws[.]com$" },
      RestoreHost: { Type: "String", Default: "", AllowedPattern: "^$|^novapharm-staging-enterprise-database-restore-v2[.][a-z0-9]+[.]eu-north-1[.]rds[.]amazonaws[.]com$" },
      MasterSecretArn: { Type: "String", AllowedPattern: "^arn:aws:secretsmanager:eu-north-1:250675045172:secret:rds!db-[a-f0-9-]+-[A-Za-z0-9]+$" },
      MasterKeyArn: { Type: "String", AllowedPattern: "^arn:aws:kms:eu-north-1:250675045172:key/[a-f0-9-]+$" },
    },
    Conditions: { HasRestore: { "Fn::Not": [{ "Fn::Equals": [ref("RestoreHost"), ""] }] } },
    Resources: {
      MigratorPassword: password(acceptanceSecretNames.MigratorPassword),
      RuntimePassword: password(acceptanceSecretNames.RuntimePassword),
    },
    Outputs: {
      MigratorSecretArn: { Value: ref("MigratorPassword") },
      RuntimeSecretArn: { Value: ref("RuntimePassword") },
      WorkloadStopsAtUtc: { Value: ref("StopBeforeUtc") },
    },
  };

  function phase(name, mode, role, secretNames, host, condition) {
    const task = name + "Task";
    t.Resources[task] = {
      Type: "AWS::ECS::TaskDefinition",
      ...(condition && { Condition: condition }),
      Properties: {
        Family: "novapharm-staging-enterprise-rds-" + mode,
        Cpu: "256", Memory: "512", NetworkMode: "awsvpc", RequiresCompatibilities: ["FARGATE"],
        RuntimePlatform: { OperatingSystemFamily: "LINUX", CpuArchitecture: "X86_64" },
        ExecutionRoleArn: { "Fn::GetAtt": [role, "Arn"] },
        ContainerDefinitions: [{
          Name: "acceptance", Essential: true, User: "node", ReadonlyRootFilesystem: true,
          Image: sub("250675045172.dkr.ecr.eu-north-1.amazonaws.com/novapharm/staging/api@${ImageDigest}"),
          EntryPoint: ["node", "src/data/staging/rds-sqlserver-acceptance.mjs"], Command: [mode],
          Environment: [
            { Name: "NP_RDS_ACCEPTANCE_SCOPE", Value: region + "/synthetic-only" },
            { Name: "NP_RDS_SOURCE_SHA", Value: ref("SourceSha") },
            { Name: "NP_RDS_STOP_BEFORE_UTC", Value: ref("StopBeforeUtc") },
            { Name: "NP_RDS_SQL_HOST", Value: ref(host) },
          ],
          Secrets: Object.entries(secretNames).map(([Name, key]) => ({ Name, ValueFrom: ref(key) })),
          LogConfiguration: { LogDriver: "awslogs", Options: {
            "awslogs-group": logGroup, "awslogs-region": region, "awslogs-stream-prefix": mode,
          } },
        }],
        Tags: tags,
      },
    };
    t.Outputs[task] = { Value: ref(task), ...(condition && { Condition: condition }) };
  }

  const a = arnPrefix + ":";
  const dbRole = (id, secrets, hasKms = false) => {
    t.Resources[id] = {
      Type: "AWS::IAM::Role",
      Properties: {
        RoleName: acceptanceRoleNames[id],
        AssumeRolePolicyDocument: { Version: "2012-10-17", Statement: [{
          Effect: "Allow", Principal: { Service: "ecs-tasks.amazonaws.com" }, Action: "sts:AssumeRole",
          Condition: { StringEquals: { "aws:SourceAccount": "250675045172" } },
        }] },
        Policies: [{ PolicyName: "AcceptanceImageLogsAndSpecificSecrets", PolicyDocument: {
          Version: "2012-10-17", Statement: [
            statement("ecr:GetAuthorizationToken", "*"),
            statement(["ecr:GetDownloadUrlForLayer", "ecr:BatchGetImage", "ecr:BatchCheckLayerAvailability"],
              a + "ecr:eu-north-1:250675045172:repository/novapharm/staging/api"),
            statement(["logs:CreateLogStream", "logs:PutLogEvents"],
              a + "logs:eu-north-1:250675045172:log-group:" + logGroup + ":log-stream:*"),
            {
              ...statement("secretsmanager:GetSecretValue", secrets.map(ref)),
              Condition: {
                StringEquals: { "aws:SourceVpce": ref("SecretsEndpointId") },
                DateLessThan: { "aws:CurrentTime": ref("StopBeforeUtc") },
              },
            },
            ...(hasKms ? [{
              ...statement("kms:Decrypt", ref("MasterKeyArn")),
              Condition: { StringEquals: { "kms:ViaService": "secretsmanager.eu-north-1.amazonaws.com",
                "kms:EncryptionContext:SecretARN": ref("MasterSecretArn") },
                DateLessThan: { "aws:CurrentTime": ref("StopBeforeUtc") },
              },
            }] : []),
          ],
        } }],
        Tags: tags,
      },
    };
    t.Outputs[id + "Arn"] = { Value: { "Fn::GetAtt": [id, "Arn"] } };
  };

  dbRole("BootstrapRole", ["MasterSecretArn", "MigratorPassword", "RuntimePassword"], true);
  dbRole("MigrationRole", ["MigratorPassword"]);
  dbRole("RuntimeRole", ["RuntimePassword"]);
  phase("Bootstrap", "bootstrap", "BootstrapRole", {
    NP_RDS_MASTER_JSON: "MasterSecretArn", NP_RDS_MIGRATOR_PASSWORD: "MigratorPassword", NP_RDS_RUNTIME_PASSWORD: "RuntimePassword",
  }, "PilotHost");
  phase("Migration", "migrate", "MigrationRole", { NP_RDS_MIGRATOR_PASSWORD: "MigratorPassword" }, "PilotHost");
  for (const [name, mode] of [["Seed", "seed"], ["Readback", "readback"], ["Restore", "restore"]]) {
    phase(name, mode, "RuntimeRole", { NP_RDS_RUNTIME_PASSWORD: "RuntimePassword" },
      mode === "restore" ? "RestoreHost" : "PilotHost", mode === "restore" ? "HasRestore" : undefined);
  }
  return t;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(stagingTemplate(), null, 2));
}
