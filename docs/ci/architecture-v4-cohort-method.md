# CI Architecture 4.1 — comparable exact-head cohorts

Source-only follow-up to #1601 and #1154. No workflow triggers, test exclusions, required contexts or production gates changed. Keep #1467/#495.

## Actual benchmark evidence (6 Dec)
PR #1599 exact heads 62312f8644839ad90fc4eb42c0f5268b084dc756 and 7474dd64f2bdd80fa0730278ca4c45b28ccca0fe both have seven first-attempt successful workflows and 18 successful check contexts with identical names. Their observed workflow spans were 13m01s and 17m53s (37.4% longer), respectively. These are two revisions of one PR, not a causal pre/post optimisation experiment. PR #1600 head 7f428a43c3edf058a8b835b934d6f3808bea5123 had a browser retry (attempt 2) and must not be admitted to the first-attempt cohort. 
- https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/47648421465
- https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/47651235518
- https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/47651600587

Historical Portal parallelisation #1340: 1,160 seconds WebKit, 353 Chromium, 188 Lighthouse. #1599 WebKit 1,061 seconds; #1600 WebKit 726 seconds. Browser wall-clock remains the major bottleneck; do not confuse aggregate runner time with critical path. No 50% end-to-end claim.

## Duplicate review
The routing test scripts/aws/contact-release-routing.test.mjs reads both shared publisher and dispatcher definitions, with explicit deny-path assertions, and is repeated across country, NHSBSA, global API, sparse-circuit, mobile and CLIP workflows. The publisher trigger is intentional; suite-specific assertions and runtime/toolchain conditions differ. No removal until equivalent fail-closed central coverage and protected context review. The 60 registered cross-estate entries remain distinct.

## Tool
Run `node --test scripts/test-ci-cohort-benchmark.mjs`. Supply a reviewed manifest with schemaVersion: 1, pairs array of objects with before/after exact 40-character SHA, riskClass, rationale, and expected object containing complete workflow name and check name arrays identical for the two heads. Use `node scripts/ci/compare-ci-cohorts.mjs manifest.json evidence.json > report.json`. The comparator has no network client, subprocess or credential access. Evidence schema: `schemaVersion: 1`, `snapshots` array of objects containing `sha`, `workflows` (complete GitHub Actions runs API response for that exact PR head) and `checks` (complete check-runs API response). Collect those read-only responses separately with an authenticated GitHub client, retaining the source URLs and original receipts; independently verify provenance. The tool never asserts that local evidence is authentic. Incomplete API exports or missing/failed/pending/retried/skipped evidence rejects a pair; report includes rejected pairs. Do not cherry-pick away rejected samples. Minimum 25 independent matched pairs before a timing threshold may be reported. Equal names do not establish semantic coverage. Separate failure/retry comparison, reviewer-confirmed dependency/coverage equivalence, risk strata, runner conditions and change-impact analysis remain required; a timing threshold cannot authorize migration or deployment.

A later consolidated pipeline with deliberately different check names requires a separately reviewed assertion-to-check equivalence mapping; this strict first version refuses it. Rollback via reviewed revert, no rule or release changes.
