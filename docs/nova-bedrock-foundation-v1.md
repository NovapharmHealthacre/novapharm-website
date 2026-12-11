# NOVA Bedrock foundation — source-only candidate

Advances programme #176 G0/G5/G7. Does not change existing OpenAI-only governed medicine-answer path, shared-server gate #1467 or PANDORA gate #495. No IAM, deployment, data movement, inference or training is authorized by this change.

## Deployment prerequisites
- Independent security, scientific, financial, source-rights, regional and production approvals; authenticated server-owned authority binding, no client-supplied grants.
- Stockholm Bedrock Converse adapter: operational GPT-OSS-120B and explicitly approved advanced Ergo global inference. Only approved public non-personal evidence initially. Global Ergo cannot be used for EU-only data; no patient, tenant or confidential records. No tool writes.
- Bind a reviewed AWS SDK runtime client with maxAttempts=1 and exact approved model IDs, no automatic fallback. Validate reasoning-block response shape and actual output/usage against provider-specific live contract before enabling. Adapter intentionally rejects non-text content and incomplete output.
- Bind an atomic durable reservation/settlement ledger (reuse existing storage after review). Reserve worst-case metered cost across concurrent requests, enforce stricter of approved ceiling and existing budget guard, include all AWS spend and billing lag, deny unknown prices or credit eligibility. Do not assume budget alarms are hard caps. Uncertain calls retain reservations pending reconciliation. No live invocation until separately authorized.
- Keep audit events metadata-only; recheck grants before egress and before releasing review-labelled drafts. Independent evidence retrieval, citation validation, and human review remain mandatory; adapter output alone is not a verified scientific answer.
- Reuse existing accepted evidence and MongoDB Atlas contracts; inspect capacity, vector indexes, tenancy and rights before any schema changes. Reuse existing S3 evidence storage only where authorized. Athena on demand with scan limits; no bucket or workgroup creation in this PR.
- SageMaker: offline dataset manifests, approved licence and lineage, split by study/source/time to prevent leakage, human-adjudicated ground truth, compare candidate models using existing NOVA research evaluation (accuracy, citation precision, unsupported assertions, abstention), record cost and latency. No jobs, endpoints or model weights provisioned. No synthetic results count as production evidence.
- Aurora: defer until an approved relational workload requires transactions, constraints, or SQL joins not met by current systems. Evaluate existing relational contracts, ownership, migration, backups and full cost. No duplicate database.
- Release: mock tests, current-head CI, independent approval, authenticated staging acceptance, separate capped live inference approval, regression/negative tests and production sign-off. Preserve #1467 and #495.

## Offline verification
Run `node --test scripts/test-nova-bedrock-candidate.mjs`. Mock receipts do not demonstrate durable budget enforcement or external model availability. No change to the production default provider.

## Ergo synthetic staging acceptance candidate

`createNovaErgoSmoke` is a separate trusted-process, default-off binding. It accepts no caller prompt, files, evidence or tools, requires independently verified MFA engineering identity, and signs a distinct global-processing subject for the exact fixed synthetic request and dedicated policy/audit identifiers. One attempt per instance; durable atomic ledger and audit are mandatory. A fixed response token is a connectivity check, not scientific validation or deployment certification. No fallback or medicine-route changes.

Before live testing, independent reviewers must accept exact-head CI, globally routed synthetic data scope, trusted identity and signing/revocation service, model-specific input-token bound, actual metering contract, least-privilege role and the dedicated staging tables `novapharm-nova-ergo-staging-budget` and `novapharm-nova-ergo-staging-audit` with string pk; independently publish a bounded, expiring `ergo-synthetic-staging` policy for `global.amazon.ergo-1.0`. Do not use commerce tables. Use a separately approved single capped inference budget accounting for existing spend. No tables, IAM, signed grants or live invocation are created by this source change. Preserve #1467/#495/#1632. Run `node --test scripts/test-nova-private-bindings.mjs` for mocked tests only.
