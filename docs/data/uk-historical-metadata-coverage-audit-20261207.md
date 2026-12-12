# UK historical metadata coverage audit — 7 December 2026

Read-only audit of actual successful GitHub Actions artifacts from run 47815850239, head 08327befae8119a9a01be76328d8e6b9748ccdad, subsequently merged as #1646 (cf9c4db89e90f05d011f2aab3ee6484f30afa928). Both ZIP digests independently matched GitHub artifact metadata before reading summary.json. This is publisher metadata evidence only, not a medicine archive or source-rights grant.

| Artifact | ID | SHA-256 |
|---|---:|---|
| uk-history-metadata-review | 16057958023 | e09e09e63cb8b58172db465208469a9f4d175dcca1f5a3ecdd019d4c882b3d72 |
| uk-wales-index-review | 16056794661 | 4167b0145e7bcc1c36b18a996be0eccb5d32a86d34132209feb9949356e9deb4 |

## Actual results

EPD combined legacy/current: 153 distinct calendar months January 2014–September 2026, none missing within that range, 96 candidate-only, 56 overlap-requires-reconciliation, one quality-held month (September 2026), zero accepted periods. These are mutually exclusive states, not ingested files.

| CKAN source | Distinct listed periods | Calendar gaps reported | Unclassified resources |
|---|---:|---:|---:|
| nhsbsa.epd-legacy | 138 | 0 | 0 |
| nhsbsa.epd | 71 | 0 | 0 |
| nhsbsa.scmd-legacy | 41 | 7 | 0 |
| nhsbsa.scmd-provisional | 66 | 0 | 0 |
| nhsbsa.scmd-final | 84 | 0 | 0 |
| nhsbsa.pca | 69 | 0 | 0 |
| nhsbsa.pharmacy-activity | 149 | 0 | 0 |
| nhsbsa.practice-dispensing | 140 | 0 | 0 |
| nhsbsa.hospital-community | 118 | 0 | 0 |
| phs.prescribed-dispensed | 1 | 0 | 11 |
| bso.dispensing-contractor | 103 | 0 | 0 |
| phs.prescriptions-community | 131 | 0 | 6 |
| bso.gp-prescribing | 163 | 0 | 0 |

1274 source-period combinations (not unique calendar months), 1383 first-snapshot pending review events, 17 unclassified resources. A reported zero gap does not certify coverage of periods outside observed bounds; the Scottish quarterly series particularly requires resource classification review. Pharmacy activity August 2026 is quality-held. Seven legacy SCMD calendar gaps require publisher reconciliation.

| Welsh index | Pages | Listings | Distinct periods | First | Last | Unresolved calendar months within observed span |
|---|---:|---:|---:|---|---|---:|
| GP | 6 | 103 | 102 | 2018-04 | 2026-09 | 0 |
| Hospital | 6 | 115 | 114 | 2017-04 | 2026-09 | 0 |
| Dental | 4 | 52 | 52 | 2021-04 | 2026-09 | 14 |
| Independent pharmacist | 4 | 66 | 65 | 2021-04 | 2026-09 | 1 |

Welsh dental unresolved months in the original receipt: 2022-06, 2023-05, 2023-11, 2024-01 through 2024-08 inclusive, 2024-10, 2024-11, 2024-12. Independent pharmacist: 2024-01. Official publisher indexes confirm naming variation, including Dental Prescribing Extract, Dental Prescriber Extracts, Dental Prescriber Data, and 2020s two-digit years. These are parser gaps requiring correction, not proof of missing archives. Source pages:
- https://nwssp.nhs.wales/ourservices/primary-care-services/primary-care-services-documents/dental-prescriber-extracts/?startRow=21
- https://nwssp.nhs.wales/ourservices/primary-care-services/primary-care-services-documents/dental-prescriber-extracts/?startRow=41
- https://nwssp.nhs.wales/ourservices/primary-care-services/primary-care-services-documents/ip-pharmacist-data-extracts/?startRow=21

## Reproducibility

Download both artifacts from https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/47815850239 before expiration; verify ZIP SHA-256 above. Python standard library SQLite in-memory queries were executed against the actual summaries, loading EPD rows at unique period grain and Welsh rows at unique source/listing identity grain. Executed SQL:

```sql
SELECT state, COUNT(*), SUM(accepted) FROM epd GROUP BY state;
SELECT source, COUNT(*), COUNT(DISTINCT period), MIN(period), MAX(period)
FROM listing GROUP BY source;
```

EPD accepted is derived from acceptedResourceId != null (all false). Welsh listings are loaded from source_id, period, listing_id; duplicate primary keys cause failure. Calendar gap calculations use first through last observed month per series. No queries were sent to AWS, no archive bytes were accessed, no medicine records transformed, no rights granted. Parquet/Athena/Atlas/NOVA production remain separately gated. The new parser candidate accepts narrowly bounded documented year variants and reports gaps, but its latest live results require CI confirmation. Historical publisher denominator remains unverified.
