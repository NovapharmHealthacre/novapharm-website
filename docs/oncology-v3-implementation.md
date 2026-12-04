# Owner-approved Oncology V3 — implementation candidate
Owner approved the exact V3 review HTML on 4 December 2026. The untouched review artifact is registered in src/content/oncology-v3/approved-review.html.txt. It contains all 13 main sections, 28 interactive photographic cards, five research stages and four Intelligence workspaces. The previous footer says V2 review; this is retained only in the archival source and must be corrected in production integration.
## Source implementation
- `node scripts/test-oncology-v3-source.mjs`: structural and script-syntax verification.
- `node scripts/render-oncology-v3-candidate.mjs`: generates only artifacts/oncology-v3/preview.html; unapproved external image requests are suppressed.
- `node scripts/render-oncology-v3-candidate.mjs --verify`: fails closed until every registered media URL has a locally stored, hash-verified, independently approved replacement and rights evidence.
## Outstanding release requirements
- Independently clear or replace all review imagery and verify actual rendering, crop, mobile resolution, rights and lack of implied endorsement. Use existing brand registry assets rather than embedded review logos in production.
- Integrate the V3 body into both the static canonical generator and managed corporate component with existing navigation/footer, CSP-compatible external CSS/JS, canonical metadata, scope and FAQ/schema parity; preserve old deep links and current contact routing. No new authority, inventory, clinical or licence claims.
- Validate sources, statistics and illustrative scenario disclosures independently; maintain no patient advice/no wholesale supply claims. Run exact-head public-only build, Chromium/WebKit keyboard/mobile acceptance, existing claims, security and publication gates. Do not weaken old design tests merely to green CI; replace with independently reviewed semantic acceptance.
- Production unchanged. No release authorization inferred from source design approval; preserve #1467 and #495 and all existing financial/regulatory safeguards.

The exact source archive now has an inert .html.txt extension (same Git blob) to distinguish it from deployable HTML; the global media inventory continues to count all archived source references. The current production HTML guard is unchanged. Warehouse reference reconciliation: 11 usage files and 29 occurrences, not evidence of Oncology rights or deployment.
