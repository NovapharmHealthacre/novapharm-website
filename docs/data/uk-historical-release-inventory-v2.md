# UK historical release inventory V2
Tracks #1027, #1034, #454 and #1082. Source-only candidate; no production permission.

## Metadata command
`node --experimental-transform-types scripts/run-uk-four-nation-source-metadata.mjs --historical-inventory`
This invokes eight fixed official CKAN package metadata endpoints (current and legacy EPD, legacy and provisional SCMD, Scotland's two CKAN families, NI's two CKAN families). No downloads, row queries, database writes, or credentials. Each dated resource has its ID, period and metadata fingerprint; unresolved resources are counted. This is not proof of complete historical coverage. Existing response bounds are retained; exceeding them fails closed rather than truncating. Finalised SCMD annual archives, Wales publisher pages, PCA and terminology/reference datasets require additional source-specific inventory contracts.

## Backfill and refresh design
1. Independently verify each source's earliest available period, cadence, expected partitions and publisher release calendar. England EPD legacy Jan 2014–Jun 2025; current EPD overlaps and must not be summed. Legacy SCMD Jan 2019–Dec 2022; finalised indicative-price SCMD Apr 2019 onward; provisional indicative-price SCMD Apr 2021 onward. Keep separate units, methods and versions.
2. Persist complete successful metadata observations in an approved private ledger. Compare consecutive observations using planUkHistoricalReleaseDelta; multiple resources in one period remain distinct. Absent IDs are review candidates, not automatic deletion or withdrawal. Resolve unclassified files, combined periods, reporting gaps, replacement IDs and publisher alerts before counting coverage.
3. Historical ingestion: queue missing approved partitions, oldest first, with bounded batch bytes, resume checkpoints, immutable source bytes, publisher authenticity, exact-byte SHA-256, schema reconciliation, deduplication, source-specific row controls and independent rights/Quality gates. Retain historical as-of mappings; never sum overlapping source versions.
4. Incremental refresh: proposed daily metadata poll on existing approved runtime, more frequent only for urgent sources and within approved cost/rate limits. Compare fingerprints; metadata alone cannot detect unchanged metadata with changed bytes. Revalidate recent partitions and publisher notices. Do not enable recurring jobs or automatic data admission without approval of runtime, budget and source scope. A failed poll keeps the prior accepted snapshot; do not manufacture missing observations.
5. Promote only approved versions via atomic version pointer and durable audit/readback; keep prior versions and support revocation and rollback. Authenticated backend serves accepted data and freshness, historical gaps and revision status to web/iOS/Android. NOVA AI reads only rights-approved evidence. No app rebuild required for a data-only refresh.
6. Acceptance measures: expected periods, published periods, verified archived periods, accepted periods, unresolved gaps, revisions, last successful refresh and source-specific lag. Require complete source partition and historical coverage reconciliation before reporting 100%. Existing #1030/#1059/#1111/#1274/#1632 and independent approval gates remain.

Official references:
- https://opendata.nhsbsa.net/dataset/english-prescribing-data-epd
- https://opendata.nhsbsa.net/dataset/english-prescribing-dataset-epd-with-snomed-code
- https://opendata.nhsbsa.net/dataset/secondary-care-medicines-data
- https://opendata.nhsbsa.net/dataset/finalised-secondary-care-medicines-data-scmd-with-indicative-price
- https://opendata.nhsbsa.net/dataset/secondary-care-medicines-data-indicative-price

No approval, scheduler activation, data import, protected release changes, external AI or new AWS spend.
