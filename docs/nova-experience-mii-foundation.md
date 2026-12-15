# NOVA Experience Intelligence: MII phase 1 review candidate

## Implemented
- Deterministic ranking of all 22 canonical public workspace metadata records using explicit per-request search terms, selected groups, exclusions, and directory order. No private content, clinical recommendations, dwell time, click optimisation, user profiles, telemetry or training.
- Explainable matches, stable ordering, bounded inputs and explicit gated-roadmap labels. Existing read-only metadata never grants an entitlement or guarantees accepted facts.
- POST /api/v1/intelligence/experience/directory, existing board-session boundary, default-off NPI_EXPERIENCE_DIRECTORY_ENABLED, existing CSRF and rate limit, 4 KiB JSON maximum, no-store.
- Catalogue parity, ranking, negative input and route-boundary tests including anonymous HTTP denial.
- No added dependencies, external calls, AWS resources, model calls or persistence.

## Request example
```json
{"query":"forecasting","topics":["Market intelligence"],"exclude":["signals"],"limit":4}
```
Example only. Browser and native client wiring are outstanding. The response links to public directory metadata, not protected clinical or market facts.

## Required next work, not accepted by this PR
1. Reconcile this shared-server change against protected #1632 and #1467, preserve #495, obtain independent source and security review, verify exact-head CI and authenticated test environment. No flag activation or production rollout before approval.
2. Establish rights-qualified server-owned candidate inventory from the actual warehouse; evidence provenance, time validity, access controls, tenant isolation, non-sample acceptance, source quality and clinical safety overrides. Never rank patient or private commercial records for engagement.
3. Implement hybrid lexical and vector retrieval and governed graph, with offline recall/NDCG evaluation. Add learned multi-objective ranking only after sufficient lawful labels; no optimisation for session duration or compulsive use.
4. Implement explicit preferences, exclusions, chronological views, personalisation disable/reset, watchlists, saved research, retention/deletion and isolated feedback store; purpose limitation and access audit. No automatic use of private conversations for training.
5. Connect NOVA Today, Explore, Terminal, Atlas, Research, Watchlists, Alerts, Connect and Ask NOVA via shared authenticated API; web, Swift and Kotlin parity; accessibility and data freshness.
6. Governed feedback and offline experiments: task success, time saved, usefulness, diversity, factual accuracy, latency, cost, zero cross-tenant exposure; approved shadow/canary/rollback. Clinical and regulatory notices have independent eligibility and delivery.
7. Separate training track: real data extraction, silver/gold tables, rights-cleared corpora, reproducible train/eval splits, ERGO licence/recipe/quota/cost qualification, alignment and scientific benchmarks, independent release gate. No weights changed by phase 1.
8. Respect existing AWS budget and no unapproved GPU or production deployment. V7.4 acquisition and its checkpoints remain unchanged.

Public engineering references: Meta News Feed Ranking (https://engineering.fb.com/2021/01/26/core-infra/news-feed-ranking/), Instagram Explore (https://engineering.fb.com/2023/08/09/ml-applications/scaling-instagram-explore-recommendations-system/), X recommendation source (https://github.com/xai-org/x-algorithm), Anthropic Constitutional AI (https://www.anthropic.com/research/constitutional-ai-harmlessness-from-ai-feedback). Design references only, no proprietary algorithms copied.
