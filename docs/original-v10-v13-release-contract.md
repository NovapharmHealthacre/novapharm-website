# Original V10 / V13 canonical design restoration

Owner supplied the original homepage and public Intelligence HTML, exact SHA-256 values already pinned in src/content/approved-v10-v13.json. The previously deployed a3f9d657 candidate used the old homepage hero and V7 canonical shell. Heading-only checks did not test visual or interactive equivalence.

This change builds canonical-shaped candidates at / and /technology/ directly from the exact original design markup, CSS and local demonstration scripts, externalising executable scripts and styles for CSP and retaining original inline scientific graphs in the isolated candidate. It is not a new production publisher and is not a release approval. Existing production checks, customer authentication, commerce, rights and #1467/#495 remain untouched. Original fixture controls are illustrative only.

The dedicated browser workflow compares every top-level section of each source to the compiled candidate at desktop and mobile widths in Chromium and WebKit, uploads image pairs and pixel differences and checks representative original controls for identical outputs. It fails on pixel differences above 1.5% (RGB channel tolerance 12), browser errors or output mismatch. Photo requests are blocked symmetrically if no exact local asset is available. This is a diagnostic visual gate, not a claim of full photographic parity. The report deliberately keeps releaseReady false.

Before switching production:
* Acquire and hash exact referenced third-party photo bytes with verified source rights, and compare both pages with actual assets and independently accepted captions. No new remote browser requests.
* Review the scoped scientific SVG/chart and typography rules. The current production validator explicitly prohibits inline SVG and requires the obsolete heroes; do not weaken it globally.
* Integrate the existing consent/analytics, RTL, approved branding/SEO metadata, live pricing authority and authenticated research entry boundaries into the source-driven canonical pages. Candidate preserves secure links and current consent choice implementation but is deliberately network-isolated. Original V13 plan table is a review snapshot, not current billing authority.
* Independently accept complete visual and interaction evidence, then explicitly switch the existing staging/publisher pipeline and migrate old-hero tests to source-driven tests. Verify exact staged and live source SHA and both rendered routes. Preserve #1467 and #495. No emails or unauthorized expenditure.
