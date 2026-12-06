# CI Architecture 4.9 — build identity and measured step evidence

Base 9274dbd1d038c42207b2f4a4e6d7b10f0b0f9148. Independent follow-up to #1607; no browser, production or workflow triggers changed.

Measured #1607 exact head 2f2db6ac5b8e3e1a2eb9355d4c1f1b507dd25180: WebKit 950s vs #1606 1154s (17.7% observed); 528 vs 663 page creations; 663 navigations, 680 screenshots and 115 Axe scans per engine retained. Chromium 341s vs 496s, so uncontrolled runner differences remain. Run 47675280073, WebKit job 146163530666: queue 3s, container initialization 25s, locked install 24s, Portal/API boundary validation 25s, full browser step 858s. No causal or median threshold claimed.

- Preserve valid execution times when GitHub lacks job creation timestamps; separate denominator for queue observations. Add completed step duration report, exclude skipped or invalid timing evidence, retain failure samples. Existing weekly/manual read-only audit only.
- Strengthen same-job immutable receipt with Actions job identity and Node version, ABI, platform and architecture. Existing SHA/run/attempt/static-tree/server/lock/descriptor integrity unchanged. Job identifier is not a matrix-instance identifier; same-job isolation still depends on isolated runner temp/workspace. No artifact transport or cross-job execution enabled; independent Lighthouse stays intact.
- Routing equivalence remains unresolved: secondary API workflow has standalone Node24 invocation and ordinary checkout; NHSBSA uses proxy environment and nonpersistent checkout plus independent metadata probe. Do not consolidate these on the strength of matching command text. #1607 already adds shadow routing occurrence evidence.
- Fresh protected CI required. No changed workflows or coverage gates, no deployment, no emails or unauthorized expenditure. Preserve #1467/#495. >50% comparable median reduction remains unverified.
