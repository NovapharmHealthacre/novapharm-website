# Project 912 — Vitamin D3 120 tablets (NUT-UK-VD3-T120)
Audit date: 2026-12-02. GTIN 8680512613152; source evidence only, not regulatory or warehouse release approval.

## Corroborated identity
- Supplied catalogue page 3: 120 tablets, cholecalciferol 1000 IU per tablet (25 micrograms).
- UK publisher: https://nutraxin.uk.com/product/vitamin-d3-k2-tablet/ — titled Vitamin D3 Tablets despite URL slug; formulation and strength.
- Turkish manufacturer: https://nutraxin.com.tr/urunler/vitamin-d3-tablet — formulation and strength.
- Exact GTIN corroboration: https://www.niller.com/nutraxin-vitamin-d3-120-tablet-1016 and https://www.faire.com/en-gb/product/p_pxmg7qq36t — 120 tablets, EAN.
- UK and Turkish publisher list lactose monohydrate; the Faire exact-GTIN listing describes lactose-free. Do not copy dietary suitability, allergy-free, certification, or disease claims. Obtain the actual UK label and importer declaration. The inspected public page did not establish all mandatory pre-purchase food information. If not otherwise made available before purchase, pause sale pending compliance review. See https://www.gov.uk/food-labelling-and-packaging/nutrition-health-claims-and-supplement-labelling and https://science.food.gov.uk/article/162217-retail-surveillance-survey-sampling-programme-2025-26.
- No change to mandatory label information until verified: obtain actual pack photographs (front/back/GTIN), full ingredients, allergens, daily portion, warnings, operator/importer details, batch/expiry and storage conditions. No new health claims.

## Commercial evidence
- Public crawl 2026-11-30: £9.49 including VAT, £4.49 standard delivery, ordering advertised.
- Merchant account read 2026-12-02: eligible, IN_STOCK, £9.49; padded GTIN 08680512613152; image and landing URL match main.
- Search Console filtered SKU path, 23–30 November: no returned rows. Not indexing evidence.
- Owner confirms 1,000 units in warehouse; 48 target allocation, not actual reservation or independently verified ATP. Source checkout currently accepts up to 10,000 per SKU and does not reserve Nutraxin physical stock; reconcile verified ATP before adding a quantity limit or changing availability.
- Direct production Lambda non-charging /readiness and /quote acceptance on 2 Dec: revision nutraxin-retail-2026-11-27; one unit £13.98 delivered, three units £32.96 delivered; delivery £4.49 once. No order, payment, stock or customer mutation.
- Quote taxMinor 158 for one, 474 for three, matching product tax only; £4.49 delivery appears excluded. If 20% VAT applies to delivery, incremental tax is approximately 75p per order. Review VAT registration, delivery tax treatment, accounting/invoice and payment reconciliation end-to-end under #1429 before any change. https://www.gov.uk/guidance/vat-on-postage-delivery-and-direct-marketing-notice-70024
- Prior Stripe historical complete checkout review did not establish a paid Vitamin D3 standalone line; distinguish D3+K2.

## Release scope
Clarify only the already-corroborated composition strength in search-intent source and matching generated landing page and TSV. Do not change price, availability, stock, GTIN, claims about health outcomes, or runtime. Draft review and exact-head CI required. Because approved feed blob changes, obtain separate exact release authorisation and verify actual public publication; do not reuse prior pricing approval. No paid advertising. Project #1449, #929, #273, #1429.
