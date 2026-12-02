# Google Maps web candidate for Atlas

Maps JavaScript API is the initial scope; native SDKs and Places/Routes are separate.
The browser key must be restricted to the Intelligence HTTPS origin and Maps JavaScript API only. Rotate any key exposed in a conversation before production configuration. Keep the value in owner-controlled build configuration, never commit it. Next.js requires NEXT_PUBLIC_GOOGLE_MAPS_API_KEY at build time; the current AWS build project does not yet supply it. A browser key is not a server secret or a customer session credential.

The map is optional, loaded only on an explicit action. The existing independent Natural Earth map, country/therapy filters, evidence gates and PANDORA workspace remain intact. The reference rings are not metrics. No device geolocation, Places calls, patient information or exported Google data. Preserve Google attribution and controls. Set an appropriate quota and billing alerts before live use.

CSP changes are limited to the protected Intelligence geography route when configured. No unsafe-eval relaxation is introduced; Google documentation's example contains unsafe-eval, so browser compatibility requires explicit production-origin testing before enabling the candidate. If unavailable, the independent map remains accessible.

Before release, check actual account billing, restrictions, approved quotas, route authorization, browser CSP, asset delivery and authentic board sessions. No paid API requests or deployment are initiated by this code change. The existing private API and database deployment blocker remains.

## AWS build configuration

Use the owner-approved existing restricted web key. Store its value as a Standard SecureString parameter named `/novapharm/intelligence/production/google-maps-web-key` in eu-north-1. Direct credential submission was not available in the connected workflow; owner enters the value in the AWS console. Do not record its value here.

The existing CodeBuild role needs only ssm:GetParameters on the exact parameter ARN (and decrypt permission if a customer-managed KMS key is selected). Supply a PARAMETER_STORE environment override named NEXT_PUBLIC_GOOGLE_MAPS_API_KEY whose value is the parameter name. On the reviewed build invocation, use DOCKER_BUILDKIT=1 and add `--secret id=atlas_maps_web_key,env=NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` to the existing Docker build command. Preserve the source SHA and candidate release-gate assertions. Force a fresh build stage when key configuration changes because a BuildKit secret value does not invalidate layer caches.

The key is deliberately compiled into the browser bundle and is visible to web clients; security depends on the existing origin and API restrictions, quotas and monitoring. BuildKit avoids putting the value in Docker ARG/ENV metadata or source history. Do not use this key for native SDKs or server APIs.
