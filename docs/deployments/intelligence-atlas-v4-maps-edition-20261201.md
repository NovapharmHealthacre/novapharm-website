# Atlas V4 Maps Edition implementation

Design basis: owner-reviewed NovaPharm_Atlas_Maps_Edition.html prototype. Production uses the existing approved catalogue (250 markets, 51 therapeutic scopes, eight layers) and existing independent Natural Earth geography. No illustrative market scores, forecasts, routes, confidence intervals or synthetic coverage are shipped.

Web: responsive three-column map desk, layer descriptions, reference/Google basemap controls, night and overlay controls, market detail, evidence-only summary, workflow review bars, proposed lineage, selected-market comparison and PANDORA objective/Frame/Investigate/Decide/export. Existing authenticated geography boundary, API binding and no-store policy remain unchanged.

Native: iOS and Android independent maps retain geometry and layer markers; add night/overlay and market zoom plus explicit external Google Maps navigation. Expo adds external Google navigation and scoped in-memory decision notes/checklist. iOS and Android reset research notes when market, therapy or layer changes; no automatic persistence. All platforms preserve evidence gaps. Native Google Maps SDK embedding is not implemented: the existing web key is website-restricted and cannot authenticate SDKs; Android signing certificate and iOS bundle-specific restrictions and separate keys must be configured before SDK enablement. No new network permission or background location.

Release gates: exact-head CI, immutable AWS build, image scan, private runtime checks and real authenticated browser acceptance. Backend readiness, billable map quota/billing verification and admitted source observations remain outstanding. No actual pharmaceutical forecasts or facility records are asserted.
