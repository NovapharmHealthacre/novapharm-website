# Architecture 4.2 — WebKit work-conserving scheduler candidate

Base 507a34a9cfd7d0a28da9cc2755b78efaf56b6c61 (merged #1601). #1603 benchmark PR continues independently. No test assertions, viewport selection, browser count, role boundaries, synthetic API, screenshot/Axe evidence, interaction sequence, required contexts, deployment settings or permissions removed. Preserve #1467/#495. No paid runner or extra runner allocation requested.

Existing scheduler drains pairs of ordinary viewports before launching the next pair, leaving a worker idle when paired viewport durations differ. New optional work-conserving mode uses two workers within contiguous ordinary viewport segments. Start order is preserved; desktop-1440 and mobile-390 remain exclusive barriers; authentication occurs before, interactions after the full matrix. Failed viewport stops scheduling new work once observed, drains in-flight sibling and rejects; no retries or false pass introduced. Local and Chromium defaults remain batch; only existing WebKit job opts in. One-worker mode remains serial.

Tests assert overlap without using timing tolerances, exclusive barriers, failure draining, serial ordering, default and invalid settings. Existing Portal test suite executes them. Rollback: reviewed revert or restore WebKit scheduler env to batch; do not disable gates.

Measure full WebKit job and per-viewport elapsed timings on representative first-attempt cohorts; inspect failure/retry rates, complete screenshots/Axe counts and all assertion coverage. No performance improvement claimed yet. Existing job step summaries do not expose step timestamps through current connector. A synthetic uneven workload demonstrates removal of a scheduling barrier but is not real CI latency evidence.

Duplicate contact-release-routing tests remain intact. They consume shared publisher and dispatcher definitions, and independent manual dispatch and runtime scopes differ. Centralisation requires a reviewed semantic equivalence map, independent dispatch coverage, and fail-closed aggregation. Do not narrow trigger paths or remove those tests based on identical command text alone.
