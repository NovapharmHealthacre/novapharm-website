-- Read-only UK publisher inventory reconciliation, Athena engine 3.
-- No medicine facts; resource counts do not measure complete historical coverage.
-- Use existing enforced novapharm-intelligence-analytics-review workgroup (25 MiB scan limit).
-- Exact source/period/resource equality only; no guessed aliases or additive revisions.
WITH publisher AS (
 SELECT source_id, reporting_period, resource_id,
        COUNT(*) AS publisher_metadata_rows,
        COUNT(DISTINCT publisher_advertised_sha256) AS distinct_advertised_hashes,
        SUM(CASE WHEN publisher_hash_independently_verified = TRUE THEN 1 ELSE 0 END) AS hash_verified_rows,
        SUM(CASE WHEN source_file_downloaded = TRUE THEN 1 ELSE 0 END) AS downloaded_rows
 FROM "novapharm_intelligence_analytics_review"."publisher_resource_metadata_v1"
 WHERE dataset_slug IN (
   'english-prescribing-data-epd', 'english-prescribing-dataset-epd-with-snomed-code',
   'secondary-care-medicines-data','secondary-care-medicines-data-indicative-price',
   'finalised-secondary-care-medicines-data-scmd-with-indicative-price',
   'prescription-cost-analysis-pca-monthly-data',
   'pharmacy-and-appliance-contractor-dispensing-data',
   'dispensing-practices-dispensing-data','hospital-prescribing-dispensed-in-the-community')
   AND source_id IS NOT NULL AND reporting_period IS NOT NULL AND resource_id IS NOT NULL
 GROUP BY source_id, reporting_period, resource_id
), review AS (
 SELECT source_id, reporting_period, resource_id,
        COUNT(*) AS review_rows,
        COUNT(DISTINCT independent_sha256) AS distinct_review_hashes,
        SUM(CASE WHEN snapshot_verified = TRUE THEN 1 ELSE 0 END) AS snapshot_verified_rows,
        SUM(CASE WHEN accepted_observation_count > 0 THEN 1 ELSE 0 END) AS rows_claiming_accepted_observations
 FROM "novapharm_intelligence_analytics_review"."source_review_candidates_v1"
 GROUP BY source_id, reporting_period, resource_id
)
SELECT p.source_id, p.reporting_period, p.resource_id,
       p.publisher_metadata_rows, p.distinct_advertised_hashes,
       p.hash_verified_rows, p.downloaded_rows,
       COALESCE(r.review_rows,0) AS review_rows,
       COALESCE(r.snapshot_verified_rows,0) AS snapshot_verified_rows,
       COALESCE(r.rows_claiming_accepted_observations,0) AS rows_claiming_accepted_observations,
       CASE WHEN p.distinct_advertised_hashes > 1 OR COALESCE(r.distinct_review_hashes,0) > 1
            THEN 'conflicting-revision-evidence'
            WHEN r.review_rows IS NULL THEN 'no-exact-review-match'
            ELSE 'review-evidence-present-not-admission' END AS reconciliation_state
FROM publisher p
LEFT JOIN review r ON p.source_id = r.source_id AND p.reporting_period = r.reporting_period
                  AND p.resource_id = r.resource_id
ORDER BY p.source_id, p.reporting_period, p.resource_id;
