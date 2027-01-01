# NovaPharm unified estate continuation — 1 January 2027

Source-only candidate based on PR #1685 exact head `a6339767997f75c2347829947c313e26dd4416cc`. This branch is not a production deployment. Preserve the existing PR and its verified design; do not merge it automatically.

## Design direction
- One NovaPharm account entry, with a common verified customer identifier and dedicated audience-scoped sessions, separate role and tenant grants; no cross-domain cookie copying or automatic workforce/customer grants.
- NovaBeauty and Healthcare (health and wellbeing, reviewed Connective Pharma references) and qualified ESCO / Distribution catalogues belong to one customer product/order experience. Keep historic Nutraxin records but deny new ordering and remove stale portal storefront promotions.
- One basket review and GBP indicative subtotal, with independently revalidated seller, eligibility, exact tax, fulfilment and stock legs. Never use browser totals as money authority. A shared payment is not authorized by this code.
- Future server service: persistent tenant-scoped baskets and orders, idempotent orchestrator, reservations, approved merchant settlement, signed webhook and reconciliation, refunds, tracking, invoices, returns and distribution records. Preserve verified existing orders and payment routes until explicit reversible migration approval.

## Observed AWS evidence / blockers
The intended target account and current application runtime must be independently reconciled; historical infrastructure documentation or CI results do not establish deployment. No account-specific inventory, identifiers, or access data are included in this public repository. No AWS resources or external hosts were altered. The deployment identity and route ownership require separate verification.
Owner production constraints currently deny additional spend, public customer access, billing, new subscription launch, DNS/API cutover and external email. The Nutraxin owner withdrawal is still effective. Do not weaken either constraint file or reuse former credentials.

## Release order (each before enabling production)
1. Pass exact-source tests in GitHub Actions; verify public web design and current logo; do not claim that unit or fixture tests demonstrate live operation.
2. Confirm account and target region, inventory former origin/DNS mappings, deployment role and authority, exact budget and existing-service ownership. Provide signed change/cost/rollback record before creation of chargeable resources or IAM changes.
3. Provision an isolated approved staging environment via reviewed infrastructure as code, least-privilege GitHub OIDC, encrypted durable storage, API/session controls; demonstrate backups, restore and lifecycle/tenant tests.
4. Link verified consumer / business identities by authoritative subject, retain prior histories, exercise login/recovery/revocation/MFA/CSRF and wrong-role/cross-tenant denial; owner personally accepts real MFA.
5. Approve only seller/offer/payment/fulfilment authority; test mixed basket, inventory reservations, signed webhook, partial failure, replay, refunds and tracking with sandbox payments and synthetic orders. No withdrawn or regulated items admitted by default.
6. Require exact head production workflow and reviewed approval for public access and payment. Test the actual customer, employee, Board, admin and Intelligence hosted routes; perform a reversible DNS/API migration only after owner approval. 
