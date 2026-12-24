# UK V3.1 source-specific OGL ingestion pilot

## Licensing scope

NHSBSA pharmacy and appliance contractor dispensing data, specifically DISPENSING_DATA_202512, resource a6f2ef38-3607-4d20-8d20-547079c07080. On 7 December 2026 the publisher dataset and resource pages identified OGL 3.0 and the attribution NHSBSA Copyright 2025-2026. The publisher expressly excludes third-party copyright material and allows AI use subject to dataset terms; publishing analysis requires the applicable attribution and disclosure, and the publisher requests contact before publication. This internal pilot does not publish data, call AI or create an email. Source pages:

- https://opendata.nhsbsa.net/dataset/pharmacy-and-appliance-contractor-dispensing-data
- https://opendata.nhsbsa.net/dataset/pharmacy-and-appliance-contractor-dispensing-data/resource/a6f2ef38-3607-4d20-8d20-547079c07080
- https://opendata.nhsbsa.net/pages/terms-and-conditions
- https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/

The source reports English contractor submission-month service information, not financial values, not wholesaler sales, and not UK-wide prescribing. Source definitions and headers can change. Use the modern-format December 2025 release as a narrow first validation. No general rights grant to BNF, dm+d, SNOMED, personal data or other publisher datasets is implied.

## Implementation

The single-resource pilot verifies exact CKAN package and resource identity and licence, checks attribution, downloads a bounded CSV into temporary storage, scans the actual records, retains only aggregate source-row/numeric-value-presence counts by approved broad account type, and writes a compressed Parquet aggregate plus provenance receipt. It never sums heterogeneous service values or presents row counts as medicine units. Readback must agree with SQLite totals. Python 3.12 Linux PyArrow wheel is SHA-256 pinned. No raw source data or names/addresses/identifiers are persisted in the artifact. Only the specified same-repository PR runs the live pilot; no automatic bulk downloads on other PRs or schedules.

This is a source-specific internal eligibility path, not a replacement of the protected G2 medicine admission policy. Existing production security, rights restrictions, independent review, #1467/#495, $30 ceiling and release gates remain. Existing S3/Glue/Athena/Atlas/Bedrock resources are not mutated. A bounded live CI run must pass before any claim of download or Parquet execution. Publisher revision identity is checked before/after processing; a locally calculated checksum is not an independent publisher checksum when one is absent. Future historical periods, raw retention and more useful service-specific metrics require exact source schema/terms and size/cost checks. No production application endpoint or NOVA inference is activated.
