# Workforce Entra identity proof — 1 December 2026

Live AWS readback: existing single-tenant EntraP1 OIDC federation is configured, client secret present, code-only flow, token revocation enabled, only localhost callback. The generic EntraP1 group is not an employee/admin entitlement. No production callback, session or role is enabled here.

Recover the independent cryptographic verifier from closed unmerged PR #126 with mandatory nonce, fresh auth_time, pinned JWKS with no redirects, required email and exact provider identity checks. The verifier establishes identity only. It is not wired to any production route, grants no role, and does not prove upstream MFA. The current Intelligence /auth/callback/ is a separate application and must be preserved.

Before production: establish distinct workforce HTTPS ingress and callback; confirm Entra enterprise application assignment required and exact assigned pilot identity, MFA Conditional Access evidence and correct claims in Entra admin center. Implement separate workforce start/callback with PKCE, signed transaction state, protected server-to-server exchange, one-time replay ledger, immutable subject approvals, revocable sessions and persistent database; test actual user and negative cases. Never infer administrator from the federated group or email domain. No secrets or customer data in this PR.
