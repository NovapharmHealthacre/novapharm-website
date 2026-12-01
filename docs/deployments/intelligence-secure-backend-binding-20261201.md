# Intelligence secure backend binding — Atlas Phase 2

Current AWS observation (1 December 2026): private terminal candidate version 48 is healthy, with the existing live aliases unchanged. Direct anonymous gateway readiness requests to versions 43, 46 and 48 all returned HTTP 503. The portal Lambda has no INTERNAL_API_ORIGIN or PUBLIC_API_ORIGIN. The only private enterprise API image observed in ECS is an isolated staging acceptance task, with no running production API service. The existing customer identity and public research APIs are not replacements for the unified private API. Do not bind to them or to the frontend itself.

## Correct release sequence

1. Reuse the existing private enterprise API artifact pipeline and establish a dedicated production HTTPS API origin. Do not activate a synthetic SQLite database, share a retail database, start outbound email processing without approval, or provision chargeable infrastructure outside the approved budget. Complete durable database, migration, secret, restricted service identity and board-session acceptance first. The enterprise database acceptance track remains independent.
2. Set APPROVED_INTELLIGENCE_API_ORIGIN for the read-only preflight command `node scripts/verify-intelligence-backend-binding.mjs`. It checks a distinct TLS origin, actual API service identity, production database/migration readiness and explicit no-store anonymous denials on the three Intelligence routes. Run only against an independently approved owner-controlled backend. This is not a deployment, source-rights or authenticated acceptance claim.
3. Independently verify the API image SHA/digest, route and session compatibility, least privilege, credentialed board identity and negative tenant isolation. Only then set INTERNAL_API_ORIGIN on an isolated Lambda revision using the existing approved secret/configuration mechanism. Preserve all existing variables, access flags and aliases. Never paste credentials into source or logs.
4. Verify credentialed Atlas access, authenticated gateway readiness, asset delivery, public ingress denials, rollback and monitoring before promoting production aliases. A pass of the preflight alone does not authorize customer activation.

No new cloud resources, credentials, origin bindings, production alias changes or production database migrations are made by this change.
