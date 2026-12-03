# Workforce mutation boundary — source candidate only

Stacked on the exact #1507 revision. Adds a fail-closed, origin-pinned guard for authenticated JSON mutations, per-session CSRF token issuance and constant-time digest checks. Ten offline test cases cover positive and negative behavior. No live routes, session storage changes, AWS resources, permissions, administrator assignments or deployment are included.

The trusted runtime adapter must resolve current, unrevoked workforce session state and a server-held CSRF digest; token rotation and session renewal must invalidate predecessor credentials. A real integration requires independent review, exact-head CI, approved SQL Server session storage, trusted OAuth/MFA/current entitlement adapters, secure route wiring, module authorisation, and end-to-end browser tests. The unauthenticated OAuth callback uses separate state/nonce/PKCE controls. Do not merge or activate this draft solely because isolated tests pass.
