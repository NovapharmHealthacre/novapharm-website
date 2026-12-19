# Workforce session and administrator contract — source-only candidate

Advances the enterprise identity milestones without changing the live identity-only proof or any AWS resource, Entra assignment, database, IAM, deployment, or customer route.

## Existing evidence and limits
The staging identity-only proof succeeded on 3 December 2026. Owner-provided Entra evidence shows a successful MFA-satisfied staging sign-in, manually matched to the AWS event by time and application; no shared correlation ID is established. The owner has created the NovaPharm.Admin app role and selected it in Edit Assignment. The saved assignment and live role claim are not independently verified. The existing Cognito provider maps email, name and sub, not roles. No email, generic group or unverified claim may grant access. Do not store screenshots, personal identifiers or tokens in this repository.

## Candidate contract
The separate module has no live callers. It accepts only server-controlled verification and entitlement adapters; the verification adapter must cryptographically validate upstream Entra and broker claims, nonce/PKCE and link immutable tenant/object/provider/broker subjects, with authoritative MFA and current application role. This adapter is NOT implemented here. Never trust browser assertions, email, x-ms-client-principal on AWS, or manually supplied screenshots as runtime proof. Reject missing, unknown and ambiguous roles. Admin grants workforce scopes only; no customer-account access. An independent active subject-specific approval with version and expiry is required at issuance and every lookup. The synthetic storage contract models atomic one-time exchange use, opaque hashed session handles, bounded idle/absolute expiry, rotation and revocation. The in-memory test double is NOT a durable production store. No credentials or real identity values. The cookie helper is separate; route-level CSRF, origin, duplicate-cookie and logout enforcement must be implemented and tested before use.

## Holds before activation
- Independently verify the saved Entra role assignment and authentic role/MFA claims with authorized read-only evidence; a trusted live claim bridge and any mapping changes require separate review and approval.
- Implement and independently validate verifier and approval adapters, durable transactional storage with replay retention and atomic rotation/revocation (including cross-process races and failure behavior); use existing approved SQL architecture only under separately approved runtime work.
- Integrate workforce-only session routes, secure cookie handling, CSRF/origin controls, revocation on privilege changes, and module authorization with customer isolation. Verify live login, refresh, browser restart, expiry, logout, negative access and immutable identity binding.
- Separate independent security review, exact-head CI and operational acceptance. Keep this PR draft; no AWS provisioning, permission changes, live database modifications, or deployment authorized by this source change.

## Rotation and logout concurrency requirement
The storage adapter must retain predecessor handle-to-family associations through absolute expiry and serialize family revocation with rotation. A rotated handle may revoke its family but must never authenticate. Current upstream assignment/role status and approval version must be confirmed by the trusted approval adapter on every access; unavailable or changed evidence denies. Test doubles establish only contract behavior, not durable or distributed acceptance.
