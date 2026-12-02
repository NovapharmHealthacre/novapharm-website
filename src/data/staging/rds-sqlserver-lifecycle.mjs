import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { acceptanceRoleNames, acceptanceSecretNames, acceptanceStackName } from "./rds-sqlserver-stack.mjs";

const account = "250675045172";
const region = "eu-north-1";
const restoreInstance = "novapharm-staging-enterprise-database-restore-v2";
const pilotInstance = "novapharm-staging-enterprise-database-pilot-v2";
export const privateAccessStackName = "novapharm-staging-enterprise-database-private-access-v2";
const group = "novapharm-staging-enterprise-rds-expiry-20261202";
const arn = service => "arn:aws:" + service + ":" + region + ":" + account + ":";
const iam = "arn:aws:iam::" + account + ":role/";
const secret = arn("secretsmanager") + "secret:";
const cfStack = arn("cloudformation") + "stack/" + acceptanceStackName + "/*";
const ref = Ref => ({ Ref });
const get = (name, attribute) => ({ "Fn::GetAtt": [name, attribute] });
const statement = (Action, Resource, Condition) => ({ Effect: "Allow", Action, Resource, Condition });
const minute = 60_000;

function instant(value) {
  assert.ok(typeof value === "string" && /^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value), "Expected UTC seconds");
  const epoch = Date.parse(value);
  assert.ok(Number.isFinite(epoch) && iso(epoch) === value, "Invalid UTC datetime");
  return epoch;
}

const iso = time => new Date(time).toISOString().replace(".000Z", "Z");

export function lease(pilotCleanupStartUtc, now = Date.now()) {
  const start = instant(pilotCleanupStartUtc);
  assert.ok(start - now >= 90 * minute && start - now <= 6 * 60 * minute,
    "Require 90 minutes for migration and restore before the existing cleanup schedule");
  return { cleanupStartUtc: pilotCleanupStartUtc, stopBeforeUtc: iso(start - 15 * minute), endUtc: iso(start + 90 * minute) };
}

function exactSecret(value, name) {
  assert.equal(value?.slice(0, -7), secret + name);
  assert.match(value?.slice(-7) ?? "", /^-[A-Za-z0-9]{6}$/);
  return value;
}

export function privateAccessTemplate(masterArn) {
  assert.match(masterArn, /^arn:aws:secretsmanager:eu-north-1:250675045172:secret:rds!db-[a-f0-9-]+-[A-Za-z0-9]{6}$/);
  const template = {
  "AWSTemplateFormatVersion": "2010-09-09",
  "Description": "Isolated replacement private synthetic RDS endpoints; exact managed master secret and staging repository only.",
  "Resources": {
    "EndpointSecurity": {
      "Type": "AWS::EC2::SecurityGroup",
      "Properties": {
        "GroupDescription": "Private staging endpoints only; HTTPS from enterprise workload",
        "VpcId": "vpc-096c5fbb6bb915237",
        "SecurityGroupIngress": [
          {
            "IpProtocol": "tcp",
            "FromPort": 443,
            "ToPort": 443,
            "SourceSecurityGroupId": "sg-057bb04aa4427d44a"
          }
        ],
        "SecurityGroupEgress": [
          {
            "IpProtocol": "tcp",
            "FromPort": 443,
            "ToPort": 443,
            "CidrIp": "10.81.0.0/24"
          }
        ],
        "Tags": [
          {
            "Key": "Project",
            "Value": "NovaPharmEnterprise"
          },
          {
            "Key": "Environment",
            "Value": "staging"
          },
          {
            "Key": "Purpose",
            "Value": "novapharm-staging-enterprise-rds-acceptance-20261202"
          }
        ]
      }
    },
    "WorkloadHttpsEgress": {
      "Type": "AWS::EC2::SecurityGroupEgress",
      "Properties": {
        "GroupId": "sg-057bb04aa4427d44a",
        "IpProtocol": "tcp",
        "FromPort": 443,
        "ToPort": 443,
        "DestinationSecurityGroupId": {
          "Fn::GetAtt": [
            "EndpointSecurity",
            "GroupId"
          ]
        }
      }
    },
    "EcrApi": {
      "Type": "AWS::EC2::VPCEndpoint",
      "Properties": {
        "VpcId": "vpc-096c5fbb6bb915237",
        "VpcEndpointType": "Interface",
        "ServiceName": "com.amazonaws.eu-north-1.ecr.api",
        "SubnetIds": [
          "subnet-0e9c42fdd697e8f9d"
        ],
        "SecurityGroupIds": [
          {
            "Fn::GetAtt": [
              "EndpointSecurity",
              "GroupId"
            ]
          }
        ],
        "PrivateDnsEnabled": true,
        "PolicyDocument": {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Effect": "Allow",
              "Principal": "*",
              "Action": [
                "ecr:BatchGetImage",
                "ecr:GetDownloadUrlForLayer",
                "ecr:BatchCheckLayerAvailability"
              ],
              "Resource": "arn:aws:ecr:eu-north-1:250675045172:repository/novapharm/staging/api"
            },
            {
              "Effect": "Allow",
              "Principal": "*",
              "Action": "ecr:GetAuthorizationToken",
              "Resource": "*"
            }
          ]
        },
        "Tags": [
          {
            "Key": "Project",
            "Value": "NovaPharmEnterprise"
          },
          {
            "Key": "Environment",
            "Value": "staging"
          },
          {
            "Key": "Purpose",
            "Value": "novapharm-staging-enterprise-rds-acceptance-20261202"
          }
        ]
      }
    },
    "EcrDocker": {
      "Type": "AWS::EC2::VPCEndpoint",
      "Properties": {
        "VpcId": "vpc-096c5fbb6bb915237",
        "VpcEndpointType": "Interface",
        "ServiceName": "com.amazonaws.eu-north-1.ecr.dkr",
        "SubnetIds": [
          "subnet-0e9c42fdd697e8f9d"
        ],
        "SecurityGroupIds": [
          {
            "Fn::GetAtt": [
              "EndpointSecurity",
              "GroupId"
            ]
          }
        ],
        "PrivateDnsEnabled": true,
        "PolicyDocument": {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Effect": "Allow",
              "Principal": "*",
              "Action": [
                "ecr:BatchGetImage",
                "ecr:GetDownloadUrlForLayer",
                "ecr:BatchCheckLayerAvailability"
              ],
              "Resource": "arn:aws:ecr:eu-north-1:250675045172:repository/novapharm/staging/api"
            },
            {
              "Effect": "Allow",
              "Principal": "*",
              "Action": "ecr:GetAuthorizationToken",
              "Resource": "*"
            }
          ]
        },
        "Tags": [
          {
            "Key": "Project",
            "Value": "NovaPharmEnterprise"
          },
          {
            "Key": "Environment",
            "Value": "staging"
          },
          {
            "Key": "Purpose",
            "Value": "novapharm-staging-enterprise-rds-acceptance-20261202"
          }
        ]
      }
    },
    "Logs": {
      "Type": "AWS::EC2::VPCEndpoint",
      "Properties": {
        "VpcId": "vpc-096c5fbb6bb915237",
        "VpcEndpointType": "Interface",
        "ServiceName": "com.amazonaws.eu-north-1.logs",
        "SubnetIds": [
          "subnet-0e9c42fdd697e8f9d"
        ],
        "SecurityGroupIds": [
          {
            "Fn::GetAtt": [
              "EndpointSecurity",
              "GroupId"
            ]
          }
        ],
        "PrivateDnsEnabled": true,
        "PolicyDocument": {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Effect": "Allow",
              "Principal": "*",
              "Action": [
                "logs:CreateLogStream",
                "logs:PutLogEvents"
              ],
              "Resource": "arn:aws:logs:eu-north-1:250675045172:log-group:/aws/ecs/novapharm-staging-enterprise-db-pilot:*"
            }
          ]
        },
        "Tags": [
          {
            "Key": "Project",
            "Value": "NovaPharmEnterprise"
          },
          {
            "Key": "Environment",
            "Value": "staging"
          },
          {
            "Key": "Purpose",
            "Value": "novapharm-staging-enterprise-rds-acceptance-20261202"
          }
        ]
      }
    },
    "Secrets": {
      "Type": "AWS::EC2::VPCEndpoint",
      "Properties": {
        "VpcId": "vpc-096c5fbb6bb915237",
        "VpcEndpointType": "Interface",
        "ServiceName": "com.amazonaws.eu-north-1.secretsmanager",
        "SubnetIds": [
          "subnet-0e9c42fdd697e8f9d"
        ],
        "SecurityGroupIds": [
          {
            "Fn::GetAtt": [
              "EndpointSecurity",
              "GroupId"
            ]
          }
        ],
        "PrivateDnsEnabled": true,
        "PolicyDocument": {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Effect": "Allow",
              "Principal": "*",
              "Action": [
                "secretsmanager:GetSecretValue"
              ],
              "Resource": "MASTER_SECRET_ARN"
            }
          ]
        },
        "Tags": [
          {
            "Key": "Project",
            "Value": "NovaPharmEnterprise"
          },
          {
            "Key": "Environment",
            "Value": "staging"
          },
          {
            "Key": "Purpose",
            "Value": "novapharm-staging-enterprise-rds-acceptance-20261202"
          }
        ]
      }
    }
  }
};
  template.Resources.Secrets.Properties.PolicyDocument.Statement[0].Resource = masterArn;
  return template;
}

export function endpointTemplate(baseline, outputs, masterArn, now = Date.now()) {
  assert.match(masterArn, /^arn:aws:secretsmanager:eu-north-1:250675045172:secret:rds!db-[a-f0-9-]+-[A-Za-z0-9]{6}$/);
  const existing = baseline?.Resources?.Secrets;
  assert.equal(existing?.Type, "AWS::EC2::VPCEndpoint");
  assert.equal(existing.Properties.ServiceName, "com.amazonaws.eu-north-1.secretsmanager");
  assert.equal(existing.Properties.VpcEndpointType, "Interface");
  assert.equal(existing.Properties.PrivateDnsEnabled, true);
  const current = existing.Properties.PolicyDocument;
  assert.deepEqual(current, { Version: "2012-10-17", Statement: [
    { Effect: "Allow", Principal: "*", Action: ["secretsmanager:GetSecretValue"], Resource: masterArn },
  ] });
  const deadline = instant(outputs.WorkloadStopsAtUtc);
  assert.ok(deadline - now >= 45 * minute && deadline - now <= 6 * 60 * minute,
    "Insufficient time to attach temporary grants and exercise recovery");
  const migrator = exactSecret(outputs.MigratorSecretArn, acceptanceSecretNames.MigratorPassword);
  const runtime = exactSecret(outputs.RuntimeSecretArn, acceptanceSecretNames.RuntimePassword);
  const additions = [
    ["Bootstrap", "BootstrapRole", [migrator, runtime]],
    ["Migration", "MigrationRole", [migrator]],
    ["Runtime", "RuntimeRole", [runtime]],
  ].map(([stage, role, resources]) => {
    const principal = iam + acceptanceRoleNames[role];
    assert.equal(outputs[role + "Arn"], principal);
    return {
      Sid: "TemporaryNovaPharm" + stage, Effect: "Allow", Principal: "*",
      Action: ["secretsmanager:GetSecretValue"], Resource: resources,
      Condition: {
        ArnEquals: { "aws:PrincipalArn": principal },
        DateLessThan: { "aws:CurrentTime": outputs.WorkloadStopsAtUtc },
      },
    };
  });
  const patched = structuredClone(baseline);
  patched.Resources.Secrets.Properties.PolicyDocument.Statement.push(...additions);
  return patched;
}

export function cleanupTemplate(pilotCleanupStartUtc, now = Date.now()) {
  const { cleanupStartUtc, endUtc } = lease(pilotCleanupStartUtc, now);
  const time = {
    DateGreaterThanEquals: { "aws:CurrentTime": cleanupStartUtc },
    DateLessThan: { "aws:CurrentTime": endUtc },
  };
  const viaCloudFormation = {
    ...time, Bool: { "aws:ViaAWSService": "true" },
    "ForAnyValue:StringEquals": { "aws:CalledVia": "cloudformation.amazonaws.com" },
  };
  const role = statements => ({
    Type: "AWS::IAM::Role",
    Properties: {
      AssumeRolePolicyDocument: { Version: "2012-10-17", Statement: [{
        Effect: "Allow", Principal: { Service: "scheduler.amazonaws.com" }, Action: "sts:AssumeRole",
        Condition: {
          StringEquals: { "aws:SourceAccount": account },
          ArnEquals: { "aws:SourceArn": arn("scheduler") + "schedule-group/" + group },
        },
      }] },
      Policies: [{ PolicyName: "BoundedSyntheticAcceptanceDeletion",
        PolicyDocument: { Version: "2012-10-17", Statement: statements } }],
    },
  });
  const schedule = (name, roleName, target, input) => ({
    Type: "AWS::Scheduler::Schedule",
    Properties: {
      Name: name, GroupName: ref("Group"), State: "ENABLED",
      ScheduleExpression: "rate(5 minutes)", ScheduleExpressionTimezone: "UTC",
      StartDate: new Date(cleanupStartUtc).toISOString(), EndDate: new Date(endUtc).toISOString(), FlexibleTimeWindow: { Mode: "OFF" },
      Target: {
        Arn: "arn:aws:scheduler:::aws-sdk:" + target, RoleArn: get(roleName, "Arn"), Input: JSON.stringify(input),
        RetryPolicy: { MaximumEventAgeInSeconds: 600, MaximumRetryAttempts: 3 },
      },
    },
  });
  const namedSecrets = Object.values(acceptanceSecretNames).map(name => secret + name + "-??????");
  const namedRoles = Object.values(acceptanceRoleNames).map(name => iam + name);
  return {
    AWSTemplateFormatVersion: "2010-09-09",
    Description: "Independent finite cleanup for the disposable acceptance stack, private endpoints, and exact replacement pilot and restore instances.",
    Resources: {
      Group: { Type: "AWS::Scheduler::ScheduleGroup", Properties: { Name: group } },
      WorkloadDeletionRole: role([
        statement("cloudformation:DeleteStack", cfStack, time),
        statement(["secretsmanager:DescribeSecret", "secretsmanager:DeleteSecret"], namedSecrets, viaCloudFormation),
        statement(["iam:GetRole", "iam:ListRolePolicies", "iam:ListAttachedRolePolicies", "iam:DeleteRolePolicy", "iam:DeleteRole"],
          namedRoles, viaCloudFormation),
        // ECS does not offer resource-level IAM for these APIs. Only CloudFormation FAS
        // for the named stack can use this policy, and only within the deletion window.
        statement(["ecs:DescribeTaskDefinition", "ecs:DeregisterTaskDefinition"], "*", viaCloudFormation),
      ]),
      EndpointDeletionRole: role([
        statement("cloudformation:DeleteStack", arn("cloudformation") + "stack/" + privateAccessStackName + "/*", time),
        statement(["cloudformation:DescribeStacks", "cloudformation:DescribeStackResources", "cloudformation:ListStackResources"],
          arn("cloudformation") + "stack/" + privateAccessStackName + "/*", viaCloudFormation),
        statement(["ec2:DescribeVpcEndpoints", "ec2:DescribeSecurityGroups", "ec2:DescribeSecurityGroupRules", "ec2:DescribeVpcs", "ec2:DescribeSubnets"],
          "*", viaCloudFormation),
        statement("ec2:DeleteVpcEndpoints", arn("ec2") + "vpc-endpoint/*", {
          ...viaCloudFormation, StringEquals: {
            "ec2:ResourceTag/Project": "NovaPharmEnterprise", "ec2:ResourceTag/Environment": "staging",
            "ec2:ResourceTag/Purpose": acceptanceStackName,
          },
        }),
        statement("ec2:DeleteSecurityGroup", arn("ec2") + "security-group/*", {
          ...viaCloudFormation, StringEquals: {
            "ec2:ResourceTag/Project": "NovaPharmEnterprise", "ec2:ResourceTag/Environment": "staging",
            "ec2:ResourceTag/Purpose": acceptanceStackName,
          },
        }),
        statement("ec2:RevokeSecurityGroupEgress", arn("ec2") + "security-group/sg-057bb04aa4427d44a", viaCloudFormation),
      ]),
      EndpointDeletion: schedule("delete-synthetic-endpoints-v2", "EndpointDeletionRole", "cloudformation:deleteStack",
        { StackName: privateAccessStackName }),
      PilotDeletionRole: role([
        statement("rds:DeleteDBInstance", arn("rds") + "db:" + pilotInstance, {
          ...time, StringEquals: {
            "aws:ResourceTag/Environment": "staging", "aws:ResourceTag/DataClassification": "synthetic-only",
            "aws:ResourceTag/Purpose": acceptanceStackName,
          },
        }),
      ]),
      PilotDeletion: schedule("delete-synthetic-pilot-v2", "PilotDeletionRole", "rds:deleteDBInstance",
        { DbInstanceIdentifier: pilotInstance, SkipFinalSnapshot: true, DeleteAutomatedBackups: true }),
      RestoreDeletionRole: role([
        statement("rds:DeleteDBInstance", arn("rds") + "db:" + restoreInstance, {
          ...time, StringEquals: {
            "aws:ResourceTag/Environment": "staging", "aws:ResourceTag/DataClassification": "synthetic-only",
            "aws:ResourceTag/Purpose": acceptanceStackName,
          },
        }),
      ]),
      WorkloadDeletion: schedule("delete-synthetic-acceptance", "WorkloadDeletionRole",
        "cloudformation:deleteStack", { StackName: acceptanceStackName }),
      RestoreDeletion: schedule("delete-synthetic-restore", "RestoreDeletionRole", "rds:deleteDBInstance",
        { DbInstanceIdentifier: restoreInstance, SkipFinalSnapshot: true, DeleteAutomatedBackups: true }),
    },
    Outputs: { CleanupStartUtc: { Value: cleanupStartUtc }, CleanupEndUtc: { Value: endUtc } },
  };
}

export function pilotRequest(cleanupStartUtc, now = Date.now()) {
  lease(cleanupStartUtc, now);
  return {
    DBInstanceIdentifier: pilotInstance, Engine: "sqlserver-ex", EngineVersion: "16.00.4305.5.v1",
    DBInstanceClass: "db.t3.micro", LicenseModel: "license-included", AllocatedStorage: 20,
    StorageType: "gp3", StorageEncrypted: true, PubliclyAccessible: false, MultiAZ: false,
    DBSubnetGroupName: "novapharm-staging-enterprise-database-network-databasesubnets-vqm72ju9l7oi",
    VpcSecurityGroupIds: ["sg-0dad6509290627250"],
    DBParameterGroupName: "novapharm-staging-enterprise-database-pilot-forcetls-s8atgc2sx1vm",
    MasterUsername: "np_pilot_admin", ManageMasterUserPassword: true, BackupRetentionPeriod: 1,
    CopyTagsToSnapshot: false, DeletionProtection: false, AutoMinorVersionUpgrade: true,
    CACertificateIdentifier: "rds-ca-rsa2048-g1", EnablePerformanceInsights: false, MonitoringInterval: 0,
    Tags: [
      { Key: "Project", Value: "NovaPharmEnterprise" }, { Key: "Environment", Value: "staging" },
      { Key: "DataClassification", Value: "synthetic-only" }, { Key: "Purpose", Value: acceptanceStackName },
    ],
  };
}

export function restoreRequest({ seedAtUtc, earliestUtc, restoreAtUtc, latestUtc, stopBeforeUtc }, now = Date.now()) {
  const seed = instant(seedAtUtc);
  const point = instant(restoreAtUtc);
  assert.ok(instant(earliestUtc) <= seed && seed < point && point <= instant(latestUtc), "Backup window must contain committed seed");
  assert.ok(instant(stopBeforeUtc) - now >= 45 * minute, "Insufficient time to restore and test");
  return {
    SourceDBInstanceIdentifier: pilotInstance, TargetDBInstanceIdentifier: restoreInstance,
    RestoreTime: restoreAtUtc, DBInstanceClass: "db.t3.micro", MultiAZ: false, PubliclyAccessible: false,
    DBSubnetGroupName: "novapharm-staging-enterprise-database-network-databasesubnets-vqm72ju9l7oi",
    VpcSecurityGroupIds: ["sg-0dad6509290627250"],
    DBParameterGroupName: "novapharm-staging-enterprise-database-pilot-forcetls-s8atgc2sx1vm",
    DeletionProtection: false, CACertificateIdentifier: "rds-ca-rsa2048-g1", BackupRetentionPeriod: 0,
    CopyTagsToSnapshot: false,
    Tags: [
      { Key: "Project", Value: "NovaPharmEnterprise" }, { Key: "Environment", Value: "staging" },
      { Key: "DataClassification", Value: "synthetic-only" }, { Key: "Purpose", Value: acceptanceStackName },
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, first, second, master] = process.argv.slice(2);
  const json = file => JSON.parse(readFileSync(file, "utf8"));
  assert.ok(["guard", "endpoint", "private-access", "lease", "pilot-request", "restore-request"].includes(mode), "Unrecognised render mode");
  const output = mode === "guard" ? cleanupTemplate(first) :
    mode === "lease" ? lease(first) :
      mode === "pilot-request" ? pilotRequest(first) :
      mode === "private-access" ? privateAccessTemplate(first) :
      mode === "endpoint" ? endpointTemplate(json(first), json(second), master) : restoreRequest(json(first));
  console.log(JSON.stringify(output, null, 2));
}
