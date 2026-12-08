# UK all-period historical synchronisation (Priority 01)

Advances #1027, #1034, #1082 and #454. Complements #1030, #1059, #1111 and #1274; does not replace the archive integrity, independent rights, cross-border or transactional admission gates. Preserve #1467 and #495. Coordinate authenticated serving with #1632 and native clients.

## Scope and historical boundary

The owner baseline is UK01–UK80 (55 P0, 24 P1, 1 P2) in 12 workstreams; see uk-all-periods-requirements-20261207.json. Thirteen fixed CKAN metadata sources link to eleven requirements, not thirteen approved feeds. Wales page/workbook discovery, ODS and terminology access, remaining source contracts, commercial feeds and non-CKAN sources remain separate work. No data rows are requested.

Official NHSBSA documentation reviewed 7 December 2026:
- Legacy EPD: https://opendata.nhsbsa.net/dataset/english-prescribing-data-epd (Jan 2014–Jun 2025 per successor dataset).
- Current EPD: https://opendata.nhsbsa.net/dataset/english-prescribing-dataset-epd-with-snomed-code (monthly, roughly two-month lag; Sep 2026 latest listed). Jan 2014–Sep 2026 gives 153 calendar months to reconcile, not 153 accepted files. Transitional overlap is not additive. Sep 2026 has an unresolved publisher quality notice dated Nov 27: hold until resource-specific correction and independent Quality clearance.
- Finalised SCMD: https://opendata.nhsbsa.net/dataset/finalised-secondary-care-medicines-data-scmd-with-indicative-price (Apr 2019 onward, generally annual refresh, month-level data).
- Provisional SCMD: https://opendata.nhsbsa.net/dataset/secondary-care-medicines-data-indicative-price (Apr 2021 onward, monthly). Both are indicative prices, not actual acquisition costs. Preserve both releases, select accepted finalised values when available for comparable scopes; never add them.
- CKAN API: https://opendata.nhsbsa.net/pages/api. Source-specific third-party rights remain independent.
- Aug 2026 pharmacy contractor dispensing remains on conservative review hold per owner-supplied programme; confirm publisher notice and release before lifting.

- Legacy SCMD: https://opendata.nhsbsa.net/dataset/secondary-care-medicines-data (Jan 2019–Dec 2022). Preserve independently from finalised and provisional releases. Never infer equivalent measures or add overlapping observations.

## Candidate implementation

The inventory preserves every returned resource ID, even if undated or not an accepted archive format. Calendar gaps are reported for monthly sources only; quarter/fiscal-quarter precision stays distinct. All results are metadata-only, nonpublishable and not rights grants. Resource fingerprints are metadata fingerprints, not independently verified file checksums. New, changed and missing resource IDs generate review events. Missing resources are possible withdrawals, never proof of deletion or zero demand. Full response integrity and all publisher release completeness still require verification. A source error does not replace its last successful local snapshot. EPD legacy/current overlap remains unresolved until independent selection of a comparable release; quality holds never auto-clear.

Persistent operator host candidate (Node 24):
```sh
node --experimental-transform-types scripts/run-uk-history-metadata-sync.mjs "$HOME/.novapharm/private/uk-history"
```
Use a private owner-controlled directory on a persistent host. Runner retains immutable local observation files and atomically renames a single review-checkpoint.json containing the latest inventory and unresolved review events; the exclusive lock prevents concurrent runs. Stale locks after abnormal termination require operator investigation; do not remove automatically. A failure before checkpoint commit retains the prior snapshot. An uncertain commit is flagged for operator review; do not interpret either as a withdrawal. Configure private backup and retention before production. A daily CI metadata-only probe is gated by NOVAPHARM_UK_METADATA_POLL_APPROVED=true, not enabled by this PR. CI runner state is ephemeral; its seven-day summary artifact is not the durable reconciliation store. Schedule the persistent runner separately after runtime and cost acceptance. No new cloud resources, paid queries, credentials, application writes or deployment here.

## Production sequence (not yet active)

1. Complete all listed package inventories and publisher calendar/period precision checks, including historic archive splits, multi-month files, fiscal quarters, snapshots and event streams. Add Wales workbook/link discovery and all remaining UK01–UK80 feed-specific adapters; explicitly register unavailable/restricted periods. Never fabricate older periods.
2. For each resource/revision, require independently approved dataset-specific rights, safe host/path, permitted operation, bounded download, independently calculated byte hash, archive and schema verification, geography and measure checks, row counts, provenance and quarantine receipt. Preserve previous immutable versions. Historical downloads only for missing/changed permitted partitions; no full archive re-download on every poll.
3. Stage raw versions in existing approved S3 with reviewed storage and scan budget; convert validated observations to typed partitioned Parquet/SQL and Atlas evidence as applicable. Use immutable version IDs and publication/observation/effective dates. Distinguish missing, withdrawn, provisional, finalised, quality-held, verified and accepted. Do not count multiple versions as independent activity.
4. Atomically promote a single independently accepted revision per comparable source/partition after migration and rights checks; keep audit lineage and superseded versions; revoke a withdrawn/invalid release through the existing governed publication boundary. Separate date and geography scopes; UK-wide sums cannot double-count cross-border dispensing.
5. Existing authenticated server serves accepted period range, source coverage, last successful refresh, data version and freshness. Web, iOS, Android, Medicines Terminal, WMS and NOVA consume the same versioned read model; invalidate cached aggregates only after accepted commit. No new public route or raw data exposure. AI retrieval separately approved and budgeted; training is a different permission.
6. Acceptance: prove historical inventory against publisher, zero unexplained gaps within declared available range, reconciliation of overlaps/revisions, first rights-approved real data admission, durable schedule checkpoint, failed-run recovery, exact-head CI and independent production acceptance. No automatic customer publishing merely because a new source file exists.

Budget: retain existing AWS $30 programme ceiling and $10 budget configuration; new spending not authorized. Protect independent review, regulatory gates, #1467 and #495.

## V2.1 owner-approved execution baseline

See `uk-infrastructure-execution-policy-20261207.json` for the 18 polling/audit targets, 15 logical schemas and 20 execution phases. Schedules are policy only, not active jobs. Do not run multiple competing pollers: #1636 remains an independently reviewed compatibility probe; #1638 is the persistent snapshot candidate, and their common contracts require parity review before production. Coverage is undefined until the complete publisher-confirmed denominator is known, and a period counts only when every required partition has passed independent acceptance and authenticated retrieval. No new database or cloud resource is provisioned.

## V2.2 persistent review checkpoint

Every initial, new, changed, deleted or absent resource is retained as a deterministic, source-scoped pending review event. Subsequent unchanged polls preserve the backlog. Reappearance does not clear withdrawal history. The metadata snapshot and pending queue are committed together after an immutable observation receipt; file and directory synchronization is attempted on the persistent private host. No queue item authorizes download, ingestion, publication or AI. A 20,000-event bound fails closed; the eventual independent review/acknowledgement and archival mechanism must be implemented before operational use. Legacy latest.json state requires reviewed migration, never silent reset. The checkpoint is not a live AWS ledger or an accepted dataset. #1636 remains a compatibility probe; #1638 owns persistent polling and review. No second scheduler is activated.

## V2.6 dispensing and SQL evidence reconciliation

The merged historical runner now has a follow-up candidate adding `nhsbsa.practice-dispensing` and `nhsbsa.hospital-community` to the same polling and checkpoint mechanism, linked to UK18 and UK19. Source documentation: https://opendata.nhsbsa.net/dataset/dispensing-practices-dispensing-data and https://opendata.nhsbsa.net/dataset/hospital-prescribing-dispensed-in-the-community. Preserve origin and dispensing geography separately. These are not SCMD hospital consumption, and neither may be added indiscriminately to EPD/PCA. No new scheduler or archive retrieval is activated. Existing private archive QA and source rights remain independently gated. SQL `docs/intelligence/sql/uk-historical-resource-reconciliation.sql` uses the two existing Glue review tables, preaggregates exact source-period-resource keys and detects conflicting hashes without implying rights or accepted observations. Synthetic SQLite regression is wired into CI; Athena execution and production analytical facts remain unverified. Existing Athena workgroup enforces a 25 MiB scan limit; no new paid SQL query is authorized by this change.

NWSSP GP prescribing is a separate archive publisher with its stated rolling current/two-complete-financial-year availability, three files per monthly archive and possible revisions: https://nwssp.nhs.wales/ourservices/primary-care-services/general-information/data-and-publications/prescribing-data-extracts/general-practice-prescribing-data-extract/. Older periods outside the public window require publisher archive discovery, not fabricated history. Its geography includes Wales-origin prescribing dispensed in Wales or England; rights and archive composition need independent qualification.
