-- Research review only. Do not treat review rows as accepted country observations.
-- Use the enforced novapharm-intelligence-analytics-review workgroup, engine v3.
-- 25 MiB per-query cutoff verified 2026-12-07. No queries executed by this change.
-- Query 1: publisher metadata state, aggregate only; counts are resource rows, not countries.
SELECT source_id,
       count(*) AS metadata_rows,
       count_if(publisher_hash_independently_verified = true) AS hash_verified_rows,
       count_if(source_file_downloaded = true) AS downloaded_rows,
       count_if(terminology_rights_approved = true) AS terminology_approved_rows,
       count_if(production_observations_accepted > 0) AS rows_reporting_accepted_observations
FROM "novapharm_intelligence_analytics_review"."publisher_resource_metadata_v1"
GROUP BY source_id
ORDER BY source_id;

-- Query 2: review-state reconciliation. Do not infer approved rights from a status string.
SELECT source_id, rights_status, identity_status, data_status,
       count(*) AS candidate_rows,
       count_if(snapshot_verified = true) AS snapshot_verified_rows,
       count_if(accepted_observation_count > 0) AS rows_reporting_accepted_observations
FROM "novapharm_intelligence_analytics_review"."source_review_candidates_v1"
GROUP BY source_id, rights_status, identity_status, data_status
ORDER BY source_id, rights_status, identity_status, data_status;
