# Google Maps web candidate for Atlas

Maps JavaScript API is the initial scope; native SDKs and Places/Routes are separate.
The browser key must be restricted to the Intelligence HTTPS origin and Maps JavaScript API only. Rotate any key exposed in a conversation before production configuration. Keep the value in owner-controlled build configuration, never commit it. Next.js requires NEXT_PUBLIC_GOOGLE_MAPS_API_KEY at build time; the current AWS build project does not yet supply it. A browser key is not a server secret or a customer session credential.

The map is optional, loaded only on an explicit action. The existing independent Natural Earth map, country/therapy filters, evidence gates and PANDORA workspace remain intact. The reference rings are not metrics. No device geolocation, Places calls, patient information or exported Google data. Preserve Google attribution and controls. Set an appropriate quota and billing alerts before live use.

CSP changes are limited to the protected Intelligence geography route when configured. No unsafe-eval relaxation is introduced; Google documentation's example contains unsafe-eval, so browser compatibility requires explicit production-origin testing before enabling the candidate. If unavailable, the independent map remains accessible.

Before release, check actual account billing, restrictions, approved quotas, route authorization, browser CSP, asset delivery and authentic board sessions. No paid API requests or deployment are initiated by this code change. The existing private API and database deployment blocker remains.
