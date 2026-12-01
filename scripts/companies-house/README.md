# Companies House prospect ingestion

Official source: https://download.companieshouse.gov.uk/en_output.html

Python 3.11+ standard library only. Download the complete official company snapshot (one ZIP or all parts). Keep the input and output outside the public repository. Run:

```sh
cd scripts/companies-house
python -m unittest -v
python extract_companies.py --snapshot 2026-11-01 --output /private/prospects-2026-11-01.sqlite /private/BasicCompanyDataAsOneFile-2026-11-01.zip
```

The script streams CSV data and builds a separate local SQLite snapshot of active companies matching 15 candidate SIC codes. The company number is unique; sector membership may overlap. Broad SIC classifications need commercial qualification. Only town, postcode district and country are retained, not individual names, full addresses, telephone or email. Provenance records input file hashes, scan count and unique prospect count. Verify completeness of all source parts independently before import. Companies House prospect records are never marketing subscribers: the database enforces marketing_eligible=0. No upload, email, AWS spend or production database change is performed. Future production import requires a separate, private, authorised B2B collection and reconciliation with a validated full snapshot. Do not commit snapshot files or generated databases.

Status on 1 December 2026: the official source returned service unavailable. No live company records have been imported. Synthetic fixture checks exercise active/SIC filtering, duplicate rows, non-marketable status and malformed input rejection.
