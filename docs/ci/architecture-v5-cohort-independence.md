# Architecture 5.1: distinct-PR cohort evidence and checked runtime payloads

Base 7ac3d30f75e0f3656f9f743ac8f97ffc8e09d1ff (merged #1607). #1607 final mandatory run retained fresh pages and passed 680 screenshots/115 Axe/663 navigations per engine. WebKit 896s, Chromium 497s. Experimental bounded reuse remains manual, off by default. No independent approval of mandatory reuse claimed.

## Observed comparison, not causal or median proof

#1603 head fba23fb928b109e170290c19a98a0645643a0751 and #1608 head 0acba22359283cd9a17cd664234a5c63c8c0c3fa have identical 7 workflow and 18 check-name multisets, all success and first-attempt workflows. Earliest workflow creation through last workflow/check completion: 1544s versus 948s (38.6% observed). Different PRs, changed scope and uncontrolled runners; no assertion of risk or semantic equivalence. Actual runs 47661242853 and 47678588980 (browser). GitHub workflow run pull_requests arrays are empty; independent exact-head PR metadata exports are needed for the new offline association requirement. Existing strict comparator continues to reject advisory failures and skipped checks.

## Implementation

- Offline comparator validates optional exact-head pull-request metadata, base repository, positive number, and distinct PR numbers within/across pairs. Missing associations remain descriptive; threshold flags cannot be true without complete distinct-PR evidence. Offline authenticity, comparable risk/runner conditions and coverage still need independent verification. No network or credentials added.
- Existing same-job receipt also binds the Next standalone server tree and public asset tree, using the existing descriptor-based hash with path/byte integrity and symlink rejection. Retain static tree, server entry, lock, SHA/job/runtime identity. This covers these named payloads, not every dependency or runtime input; no cross-job transfer or caching enabled. Hashing may introduce overhead; fresh CI must establish viability.
- Six routing-test repetitions remain active: distinct runtime/checkout/environment/trigger scopes; no semantic consolidation is yet approved. Registered dependency planner remains advisory. No workflow changed, no new runners, no trigger removal, no production activation. Preserve #1467/#495, no emails or unauthorized expenditure.
