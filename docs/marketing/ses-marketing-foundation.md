# NovaPharm Marketing — release boundary

AWS support case 179396962000658 is awaiting marketing approval; existing transactional access is not authorisation to send marketing. Region eu-north-1. Shared quota reported by owner: 50,000/day. Owner's proposed monthly target: 15,000–30,000. Clarify ramp beyond 500/day before scaling.

## Foundation
The administrator-only portal route /admin/marketing/ supports an in-memory draft editor, plain-text preview and non-authoritative JSON review package. It uses the existing independently verified np_session and does not alter the 54-module contract. It is not a production campaign manager, does not store PII and has no send endpoint or SES credentials.

## Required before live marketing
- Persist campaign versions, independent approval events, schedules and idempotent recipient jobs in an accepted durable authority. Require distinct author/reviewer roles, immutable content hash and revoke approval upon edit.
- Explicit unchecked separate website opt-in: newsletter, registration, checkout, preferences. Persist append-only consent evidence (identity, source, wording version, privacy version, UTC time, withdrawal). Verify email ownership before treating anonymous signup as eligible. No imported or purchase-derived opt-ins; no health inference or medical segmentation.
- Provide signed, scoped, unauthenticated unsubscribe with POST one-click support and immediate suppression; prevent replay from resubscribing. Recheck consent and suppression at the point of delivery. No tracking without appropriate privacy review and consent where required.
- Connect catalogue only to exact current UK consumer product eligibility and prices. Restrict campaigns to approved consumer products; independently verify claims and active coupon terms.
- Attribute paid revenue to reconciled Stripe events; handle refunds, discounts, currency and duplicate events. Do not imply observed ROI absent data.
- Dedicated SES configuration set, verified sender, DKIM/SPF/DMARC, separate sending worker and IAM role, bounce/complaint events with authenticated ingestion, durable suppression and monitoring. Do not change transactional infrastructure.
- Implement daily/monthly budgets, regional quota headroom for transactions, rate control, kill switch, durable scheduling and duplicate-delivery recovery. Do not silently enable sending on approval alone.
- AWS written marketing approval plus independent staging acceptance, authorization/CSRF tests, unsubscribe and suppression race tests, event replay tests, retention and deletion review, recovery test, and owner signoff are mandatory. No production marketing send until all are satisfied.

## Current state
Draft tools: Campaign Manager, Email Studio, Approval Centre. All other workspaces are explicitly integration-required; no real customer audiences, approvals, scheduling, promotions, analytics or payment attribution are exposed. This change introduces no AWS resources or paid services.
