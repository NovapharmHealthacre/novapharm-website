# Enterprise database deployment acceptance (AWS staging)

Status: candidate only; no database migration or production cutover authorised by this document.

The current repository implements SQLite and Azure SQL providers. DynamoDB fulfilment queues and Atlas intelligence collections remain separate; neither is a drop-in replacement for the SQL-backed 54-module portal. AWS RDS PostgreSQL would require a new provider, SQL portability review, schema migration and real-engine testing. AWS RDS SQL Server would require verification of the existing Azure-specific authentication and SQL migration assumptions; compatibility is not established.

## Release evidence and boundaries

- Run `npm run test:enterprise-migrations` against a clean synthetic SQLite file. This includes restart persistence of active and revoked sessions, replay-token uniqueness, audit retention, transaction rollback, migration checksum and foreign-key checks.
- Run `npm run test:enterprise-portal` and `npm run test:backup-restore`. Synthetic results do not establish cloud durability.
- Before selecting cloud storage, price the full regional configuration: compute, volume, backup, networking, logs and taxes. Respect the owner-approved USD 30 spending ceiling and existing usage. Do not create an always-on resource without a bounded estimate.
- Do not use SQLite WAL on a shared network filesystem or ephemeral ECS container storage as a durable multi-replica database. A single-writer block-volume pilot is not a production HA database.
- Require a real isolated engine, encryption in transit and at rest, separate migration/runtime roles, durable session revocation and replay state after process/task replacement, tested restore, explicit customer isolation, and authenticated module acceptance before production approval.
- Do not migrate production data, credentials or sessions, modify customer or Intelligence sign-in, grant entitlements, or change DNS. Preserve the separate production signoff gate.
- Workforce HTTPS authentication is independently blocked by the regional Lambda concurrency quota. Do not remove reserved concurrency or bypass Microsoft MFA.

## Real-engine candidate

The dedicated GitHub-hosted SQL Server Express acceptance job starts a disposable digest-pinned Microsoft SQL Server 2022 container bound only to loopback. It uses newly generated test-only credentials, a synthetic empty database, the existing provider and all eleven SQL migrations, then checks restricted runtime DDL access, restart of the provider connection, rollback, replay uniqueness and audit retention. No cloud credentials or production records enter the job. The self-signed certificate exception is limited to this loopback test; actual AWS connectivity requires verified TLS. CI success would establish engine-level compatibility for tested paths only, not RDS deployment, database task-replacement durability, production access or all module operations. The job has a ten-minute limit; no AWS resources are created.

The initial real-engine run exposed SQL Server error 2113 in migration 003: an INSTEAD OF UPDATE/DELETE trigger cannot coexist with a cascading foreign key. The candidate changes this to an AFTER trigger that throws when existing history rows are affected, and explicitly tests direct update, direct delete and cascaded parent delete under the migration principal. This is a correction to a previously non-executable clean-install migration, not an instruction to rerun or alter any existing deployed database. Existing database provenance must be checked before any upgrade.

Second engine run reached migration 009 and exposed SQL Server error 111: CREATE VIEW must start a batch. Added explicit GO boundaries before both authoritative observation views, retaining their definitions and source governance. Revalidate the entire clean install and security fixtures on the new head before merge.
