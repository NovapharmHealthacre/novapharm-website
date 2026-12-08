# CI Architecture 4.0 — controlled first candidate

Base: 8595ab6796af6dafa7d8022a06324bbdcc640bce. Tracker #1154; protect #1467 and #495. Source-only, no deployment, emails, paid capacity or rule changes.

## Evidence and first changes
At this base there were 251 workflow files. Main ruleset 27825634 requires the two unconditional unified checks with strict freshness; gh-pages ruleset 27826027 protects deletion/non-fast-forward. The unified coverage registry has 12 domains and 60 distinct tests (60 references); there are no duplicate registry entries to delete. PR #1585's nine apparent irrelevant workflows all explicitly reference the shared AWS publisher; retain their trigger and unique assertions. No test or workflow is disabled.

Five read-only research suites now use existing PR-number/run-ID concurrency convention: main and manual evidence cannot be cancelled by later invocations. Mobile Expo npm cache is locked to the committed nested lockfile, retaining locked installation, lifecycle-script denial, registry integrity, vulnerability audit, and both bundle exports. Add read-only inventory JSON to existing weekly/manual telemetry artifact, not another PR-triggered workflow. Regression tests execute in existing required policy job.

## 12 work packages and gates
1. Inventory: 251 filenames observed; lexical inventory and digests now proposed in recurring telemetry. Full effective trigger, dependency and required-context audit outstanding.
2. Duplicate checks: 60/60 unique registered tests; repeated command candidates require environment, fixture and assertion equivalence.
3. Trigger relevance: publisher dependencies retained; dependency proof before narrowing.
4. Dependency graph: existing shadow-only classifier preserved; transitive coverage pending.
5. Build consolidation: prior #1320 and #1342 same-job reuse preserved; cross-job equivalence pending.
6. Artifact/cache: mobile lockfile cache candidate; immutable cross-job reuse pending.
7. Parallel execution: prior #1321, #1327, #1340 retained; benchmark and further sharding pending.
8. Supersession: five new safe scopes; verify exact-head acceptance.
9. Full regression: existing mandatory unconditional suite preserved; no replacement with scheduled-only testing.
10. Shadow comparison: no test-selection activation. Same-risk, exact-head matched cohorts required.
11. Migration: protected PR review, fresh exact-head checks, no production promotion. Rollback by reviewed revert of this candidate; never disable status contexts or bypass review.
12. Control centre: existing weekly/manual latency summary plus inventory artifact; persistent comparative performance dashboard pending.

## Baseline limitation
Latest 50 completed workflow runs sampled on 6 Dec: workflow elapsed p50 2.52m, p95 14.57m (created_at to updated_at; mixed workflows, not PR critical path). No claim of 50% or 70% actual reduction. Acceptance requires representative same-risk PR cohorts with all applicable checks complete; median >50% reduction, target 70%, p95, flaky/retry rate and coverage-equivalence evidence. No release or scientific approval inferred from CI.
