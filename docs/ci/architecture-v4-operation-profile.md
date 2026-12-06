# CI Architecture 4.6: granular operations and dependency evidence

Base 7941cdaca4822a276141e62d15c9401c0738ceb2, merged #1604. Existing WebKit results: 715s and 1169s, identical 680 screenshots / 115 Axe checks / 13 viewports / 54 governed modules (48 visible). Variability prevents a claimed reduction. No added runners, no changed triggers, no deployment authorization, preserve #1467/#495.

- Aggregate fixed-name operation timings in the existing browser process; includes page lifecycle, navigation, rendered layout, screenshots including retry attempts, Axe, canonical customer navigation, authentication and interaction scope. Counts and failure propagation retained. Operations overlap; totals are not wall time. No protected content, URLs, credentials or artifacts in public log summary. Existing artifact policy unchanged.
- Combine six canonical link count/aria-current pairs into one read-only DOM snapshot after existing readiness gates. Preserve exact six destination count, route multiplicity and aria-current semantics; no screenshot, keyboard, resource, auth, role, route or Axe assertion removed. Regression cases for missing, duplicate, wrong route and incorrect current state.
- Harden same-job build receipt to bind sorted static-file paths and SHA-256 contents; reject symlinks and non-regular files. This is integrity strengthening of existing reuse, not cross-job or cross-run reuse. Static hashing introduces small overhead, not a performance claim.
- Extend shadow planner with transitive registered-scope overlap graph. All original mandatory domains/workflows remain active; unknown/shared paths still force full estate. This is not a proven import graph.
- Six repeated release-routing occurrences in nine publisher-dependent workflows remain intact: Node22 vs Node24, manual vs main-push, and combined vs separate invocations differ. No central replacement until independently reviewed equivalence and trigger coverage established.

Rollback by protected revert; no change to mandatory checks. Fresh full exact-head acceptance and comparative measured profiling required. No >50% or 70% claim.
