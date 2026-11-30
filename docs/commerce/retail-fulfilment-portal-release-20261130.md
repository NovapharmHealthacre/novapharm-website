# Retail fulfilment portal release — candidate, not live

## Verified state — 30 November 2026

- PR #1379 merged as 86910a7c9127982679704f23a9c9854f8720841e. Production webhook CloudFormation update completed and Lambda is Active.
- The retail queue is on the existing DynamoDB ledger partition FULFILMENT#RETAIL. A consistent count query returned zero records. No historical replay was performed.
- PR #1383 read-model regression checks passed on 110017510e71c0c8ac8a2753419dc7754f63bfe4 before adding this candidate policy.
- The private staging ECS service has zero desired/running tasks. Its smoke task has no task role and no configured application API origin or database secrets. Starting it is not an operational portal release.
- The Next portal gateway forwards authenticated enterprise module requests to the separate application API. The server.mjs enterprise module dispatcher owns the session context. Do not grant database permissions to the browser or frontend-only task.

## Least-privilege transport contract

The candidate inline identity policy allows only DynamoDB Query against the single payment-ledger table and exactly FULFILMENT#RETAIL, requiring a non-null leading key. It must be attached only to a dedicated, authenticated API workload identity after verifying its complete effective policy and trust relationship. Use AWS SDK workload credentials (no long-lived IAM access keys), region eu-north-1, no public browser AWS credentials, and inject the query adapter into the already employee-authorised module dispatcher. No wildcard table, scans, writes, generic query proxy or client-controlled partition.

AWS IAM SimulateCustomPolicy (candidate policy alone, 30 November 2026) allowed Query for FULFILMENT#RETAIL and implicitly denied Query for ORDER#synthetic, CONSUMER#synthetic and an absent leading-key context. Scan, PutItem, UpdateItem and GetItem were implicitly denied in all four simulations. This does not prove effective permissions of a deployed identity; other attached policies and permission boundaries must be reviewed.

## Deployment gates

1. Identify and verify the actual API workload, authenticated session authority and durable database configuration. Use a dedicated role with a trust relationship scoped to that workload, including verified workload federation if outside AWS.
2. Install and lock the official AWS SDK DynamoDB client in the server artifact, wire a fixed Query adapter with bounded timeouts into the existing dispatcher, and keep the adapter OFF by default. Never deploy a code-only projection as a live connector.
3. Verify role, network, authenticated employee/admin access, customer/anonymous denial, revoked session denial, no-store response, projection validation, bounded result/truncation, and outage behaviour. Confirm no ability to read other partitions or write to the ledger.
4. Obtain scoped production release approval and deploy the exact approved API and portal artifacts. Verify with synthetic data in isolated environment first; do not replay historical production orders or generate paid test transactions without separate authorisation.
5. Keep physical stock, warehouse QA, dispatch and carrier evidence independent. No inferred allocation, ATP, dispatch, delivery, or refund authority.

No new AWS resources were provisioned and no IAM permissions were attached by this draft.

The shared server.mjs is deliberately unchanged: its separately reviewed private research release has an exact-blob guard. The existing enterprise module dispatcher selects the opt-in AWS transport only after base employee module authentication and authorization. Do not weaken or update the independent research pin to ship this warehouse integration.
