# Global Data Programme V1.0 — 2026-12-07

Independent data-only workstream. No application changes, new cloud resources, paid requests, emails, data admissions, model invocation or deployment.

## Reproducible baseline

The upstream research register is in PR #1445, exact head bbf41b43487addb38c591b668ec48df8d46c0996. It is not yet an accepted main-branch dependency. Use a local read-only copy:

```sh
git fetch origin feat/intelligence-global-data-masterplan-20261202
git show bbf41b43487addb38c591b668ec48df8d46c0996:docs/intelligence/global-data-masterplan-20261202.json > /tmp/novapharm-global-register.json
node scripts/audit-global-data-coverage.mjs /tmp/novapharm-global-register.json --self-test > /tmp/novapharm-coverage-audit.json
```

Audit result: 250 geographical entities (249 ISO entries plus separately coded Kosovo), 160 source candidates including one private tenant source S160, 30 domains, 7,500 logical requirements, 97 markets with national candidates, 153 without. Zero production-verified markets in this register. Candidate national scope is NOT evidence of domain-specific data coverage. Territories may rely on a parent jurisdiction or regional publisher; never imply sovereignty from a registry entry. No approved source rights or external model use inferred. Seven baseline/negative cases passed on the audit function in the authoring JavaScript runtime; Node CLI and exact-head repository CI remain pending.

## Work packages (sequenced; independent approvals stay independent)

1. Reconcile #1445 (register), #1447 (18 API contracts), #1448 (WHO/WDI adapters), #1461 (UN qualification), #1273 (national candidates / Poland NFZ), #1274 (private Atlas migration). Preserve #1467/#495; coordinate #1620 normalized evidence boundary with application workstream.
2. Resolve the 153 national candidate gaps by recording official jurisdiction, publisher, stable resource URL, resource-specific terms, available delivery mode, and domain applicability. No speculative endpoints or fake coverage.
3. Qualify global data contracts, starting with World Bank, WHO and UN indicators and then clinical trials and regulatory sources. Capture exact indicators, units, geography, time period, schema, null semantics, revision, licence, quotas, and timestamps. Public availability does not grant all downstream uses.
4. Qualify UK first-country ingestion: verify existing NHSBSA archive evidence, dataset-specific attribution, third-party exclusions, independent authorization and private migration controls before any new admission.
5. AWS target: reuse existing private evidence and quarantine storage only after bucket controls and authorization are verified. Keep immutable raw version, checksum, source URL, retrieval time and licence decision; produce normalized, versioned observations only after validation. Reject incomplete metadata, revoked rights and unsupported territories. No scheduled network or cloud workload enabled here.
6. Atlas is the structured evidence serving layer. An approved normalized read model (not raw private collections) is the only proposed model-retrieval boundary. Keep public, commercial, tenant-only and restricted datasets separated. Separate permissions for storage, normalization, commercial display, external model retrieval, embedding and model training; no implication between these grants.
7. Bedrock/Ergo: use the existing visible global.amazon.ergo-1.0 inference profile only after invocation, routing/residency, data rights and budget acceptance. AWS account read showed zero knowledge bases in eu-north-1. Compare direct bounded retrieval versus managed knowledge base before provisioning. No fine-tuning, GPU or vector resources by default. Preserve $30/month AWS ceiling; require reviewed estimates and independent cost authorization before new billable services.
8. Acceptance: per-resource rights evidence, transport verification, schema & quality tests, checksum/provenance, independently authorized admission, normalized read model, authenticated runtime, model retrieval eligibility, and client parity. Release gates cannot be satisfied by metadata presence alone.

## Verification boundaries

This PR is deliberately offline and data-only. It does not claim live providers, permissions, production records, cloud deployment, model access or completion of any upstream PR. No application files are modified. The script uses the pinned research-only schema and counts; changes to these baselines require explicit review rather than silent promotion.
