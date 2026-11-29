# Connective Pharma — remaining 320 retail catalogue reviews
_Review snapshot: 29 November 2026; read-only research; **not** payment admission._

## Scope and cross-check
- 395 supplier GTINs reconciled to `src/content/connective-source-references.json`.
- 65 products already in the approved catalogue and AWS checkout; 10 separate medicine-review holds.
- **320** non-medicine research records with **320 positive payable prices** in the owner's private activation queue, matched on exact GTIN (fingerprint `FNV32:567c9d57`).
- Price basis: **319** owner-selected former site amounts and **1** Robbie Trade amount (Floradix St John's Wort, GTIN `4004148013157`). No private amounts or trade workbooks are added to this public repository.
- Owner attestation: 1,000-unit order capacity per product and delivery within 2–3 working days through the business's own fulfilment operation. This is owner-supplied commercial evidence, **not** an independent physical stock audit.

## Review lanes (mutually exclusive)
| Lane | Products | Meaning |
| --- | ---: | --- |
| Independent exact GTIN/pack reference found | 44 | Seven UK manufacturer-plus-pack reviews, and 37 Vitabiotics cross-references; current UK labels, image rights and VAT are not certified |
| Research work already in open PRs | 60 | 58 Sebamed/Skin Doctors in #1348 and 2 Vitabiotics in #1326; do not duplicate |
| Manufacturer-family source available | 23 | Official family link available from supplier register; independently confirm exact formulation, pack, ingredients, warnings and VAT |
| Official manufacturer product-family pages discovered | 99 | Manufacturer product-family reference found; exact current UK pack and label still require review |
| Official manufacturer range/category discovered | 94 | Brand category/range found; exact variant and current GTIN still require matching |
| **Total** | **320** | None admitted to checkout by this review |

The underlying 320 supplier items span 16 brands; 77 contain a manufacturer-family URL in the current source register. A manufacturer link is not the same as manufacturer label validation.

## Owner decision — final GTIN authority (29 November 2026)

**Robbie/Connective Pharma's supplier GTIN is the final catalogue identifier for every product in the 395-GTIN source register.** The owner's uploaded price/activation queue has the same supplier GTINs for the 320 outstanding non-medicine items. All 65 already active GTINs and the 10 separate regulatory-hold identities are unchanged. A manufacturer's alternative GTIN, product-family barcode or packaging description must **not** automatically replace the supplier GTIN or create a second SKU.

**Valupak: the three findings concern pack descriptions, not disputed GTIN digits.** The owner chose Robbie's GTIN as final; the proposed customer pack description also remains sourced from Robbie's record:

| Final supplier GTIN | Supplier customer-pack proposal | Manufacturer reference discrepancy | Decision |
| --- | --- | --- | --- |
| `5024874015040` | Multi Vitamin & Iron, 50 tablets | Manufacturer source lists 60 tablets | **Keep supplier GTIN**; confirm physical consumer pack count before enabling payment |
| `5024874015354` | Multi Vitamin and Minerals, 25 tablets | Manufacturer source lists 30 tablets | **Keep supplier GTIN**; confirm physical consumer pack count before enabling payment |
| `5024874016207` | Pregnancy, 30 tablets, carton | Manufacturer source lists blister pack | **Keep supplier GTIN**; confirm carton/blister presentation before enabling payment |

This owner choice **settles which GTIN NovaPharm uses**; it does not independently prove the physical pack size, current label, image rights, VAT or legal eligibility. All remaining regulatory and payment-admission checks stay in place. Do not ask again for a preferred GTIN or replace Robbie's GTIN from manufacturer sources. The explicit per-item `canonicalGtinSource` / `canonicalGtinStatus` fields in the JSON register encode this decision.

## Official manufacturer discovery — completed for the former 193 source-only records

Every one of these **193 GTINs now has an identified official brand site**. Research found an official manufacturer product-family page for **99**, and an official brand category or range page for the other **94**. None remains at brand-homepage-only discovery. Each link, disposition and GTIN is tracked under `officialManufacturerDiscovery` in the JSON register. These sources establish where to conduct manufacturer review; an official category page is **not** proof of a current exact SKU.

| Official brand | Supplier GTINs | Product-family page | Official category/range | Brand catalogue |
| --- | ---: | ---: | ---: | --- |
| BIOGAIA | 2 | 2 | 0 | https://uk.biogaia.com/shop |
| BIOGLAN | 28 | 10 | 18 | https://bioglan.co.uk/shop/ |
| CENTRUM | 11 | 10 | 1 | https://centrum.co.uk/products |
| EFAMOL | 2 | 2 | 0 | https://www.efamol.com/shop |
| HALIBORANGE | 20 | 10 | 10 | https://www.haliborange.com/shop/ |
| HEALTHBIOTICS | 10 | 0 | 10 | https://www.healthbiotics.co.uk/ |
| PROMENSIL | 4 | 3 | 1 | https://promensil.co.uk/store/ |
| SALUS | 21 | 9 | 12 | https://floradix.co.uk/products/ |
| SAMBUCOL | 9 | 6 | 3 | https://sambucol.co.uk/shop/ |
| SEVEN SEAS | 31 | 17 | 14 | https://seven-seas.co.uk/products |
| SFI HEALTH | 9 | 9 | 0 | https://www.equazen.co.uk/products/ |
| VALUPAK | 42 | 11 | 31 | https://valupak.co.uk/ |
| WASSEN | 4 | 4 | 0 | https://wassen.com/collections/all |
| **Total** | **193** | **99** | **94** | 13 official brand websites |

### Manufacturer barcode and supplier pack-size findings

Manufacturer pages yielded eight **matching exact GTIN plus supplier unit-size combinations** on Valupak's official website. This is strong product-identity evidence, but does not independently certify the current physical UK labels, image licensing, VAT or payment eligibility.

| Valupak GTIN | Manufacturer product link |
| --- | --- |
| `5024874015064` | https://valupak.co.uk/product/vp064/ |
| `5024874015347` | https://valupak.co.uk/product/vp347/ |
| `5024874015422` | https://valupak.co.uk/product/vp422/ |
| `5024874016535` | https://valupak.co.uk/product/vp535/ |
| `5024874016740` | https://valupak.co.uk/product/vp740/ |
| `5024874017051` | https://valupak.co.uk/product/vp051/ |
| `5024874030579` | https://valupak.co.uk/product/vp579/ |
| `5024874032221` | https://valupak.co.uk/product/vp221/ |

**The following supplier GTINs are final under the owner's decision. The manufacturer references still differ on the pack size or presentation; keep the supplier GTIN and resolve only the physical-pack description before payment admission:**

| GTIN | Supplier pack | Manufacturer pack | Official product |
| --- | --- | --- | --- |
| `5024874015040` | 50 tablets | 60 tablets | https://valupak.co.uk/product/vp040/ |
| `5024874015354` | 25 tablets | 30 tablets | https://valupak.co.uk/product/vp354/ |
| `5024874016207` | Pregnancy Carton 30 tablets | Pregnancy (Blister) 30 tablets | https://valupak.co.uk/product/vp207/ |

The [Promensil manufacturer](https://promensil.co.uk/faqs/) explicitly describes its Cooling Spray as a **medical device**, not simply an ordinary cosmetic or food supplement. Its supplier GTIN `5060216562643` requires a device-specific classification check. Salus St John's Wort GTINs `4004148013157` and `4006309024231` also remain flagged for category and interaction/warnings review.

### Additional six official Valupak barcode reconciliations

The manufacturer's own UK product pages independently show the exact Robbie GTINs below. Five also match the declared unit size and form, while one requires final packaging-presentation verification. Ingredient signals are recorded in the structured register; the source pages do not independently certify all directions, warnings or the current warehouse pack.

| Final Robbie GTIN | Manufacturer product and count | Official source | Review |
| --- | --- | --- | --- |
| `5024874015057` | Vitamin C Chewable 80mg, 60 | https://valupak.co.uk/product/vp057/ | Barcode/count match; aspartame warning wording to check |
| `5024874015071` | Vitamin E 100IU, 30 | https://valupak.co.uk/product/vp071/ | Barcode/count match |
| `5024874015088` | Selenium & ACE, 30 | https://valupak.co.uk/product/vp088/ | Barcode/count match |
| `5024874015101` | Calcium & Vitamin D, 30 | https://valupak.co.uk/product/vp101/ | Barcode/count match |
| `5024874016771` | Vitamin C Chewable 500mg, 30 | https://valupak.co.uk/product/vp771/ | Barcode/count match |
| `5024874017242` | Glucosamine & Vitamin C 1500mg, 30 blister tablets | https://valupak.co.uk/product/vp242/ | Barcode and count match; blister packaging and crustacean allergen labelling require review |

**Current official barcode evidence:** 13 exact barcode and supplier pack matches, one barcode/quantity match awaiting presentation confirmation, three known manufacturer/supplier pack-description conflicts. The owner's rule to retain Robbie's GTIN remains in force for every item.

### Remaining work after manufacturer source discovery

- **99** product-family matches: check exact current GTIN-to-pack consistency, label ingredients/allergens/directions/warnings, UK class/VAT and rights to use images.
- **94** range-level matches: identify the precise current manufacturer product variation, or record an unavailable/discontinued exact pack, before the same label review.
- **17** Valupak manufacturer barcode checks now recorded: 13 exact GTIN/pack matches, one exact barcode and tablet quantity pending presentation confirmation, and three pack-description mismatches. **Do not promote a mismatch into payment admission.**
- Existing 44 corroborations, 60 open-PR research records, and 23 other manufacturer-family candidates retain their independent review lanes.

The output is research evidence, not a blanket manufacturer approval, a warehouse stock audit, a tax ruling or a new `RETAIL#APPROVED` offer. No private trade prices are published in this report.

## Seven UK manufacturer and exact-pack source reconciliations
| GTIN | Product / pack | Manufacturer source | Independent exact-pack source |
| --- | --- | --- | --- |
| `5000309008108` | CENTRUM Centrum Advance 100 — 100 | https://centrum.co.uk/products/multivitamins/centrum-advance | https://openprescribing.net/dmd/ampp/7587511000001108/ |
| `5000309008146` | CENTRUM Centrum Advance — 30 | https://centrum.co.uk/products/multivitamins/centrum-advance | https://openprescribing.net/dmd/ampp/7587311000001102/ |
| `5000309008160` | CENTRUM Centrum Advance — 60 | https://centrum.co.uk/products/multivitamins/centrum-advance | https://openprescribing.net/dmd/ampp/7587411000001109/ |
| `4004148017179` | SALUS Floradix Floravital Liquid — 250 ML | https://floradix.co.uk/product/floravital-liquid-iron/ | https://www.stockmymedicine.co.uk/products/floradix-floravital-iron-vit-liquid |
| `4004148017186` | SALUS Floradix Floravital Liquid — 500 ML | https://floradix.co.uk/product/floravital-liquid-iron/ | https://kennedyspharmacy.com/collections/floradix/products/floradix-floravital-liquid-iron-and-vitamin-formula-500ml |
| `4004148047503` | SALUS Floradix Iron Formula — 500 ML | https://floradix.co.uk/product/floradix-liquid-iron/ | https://kennedyspharmacy.com/collections/floradix-iron-supplements/products/floradix-liquid-iron-and-vitamin-formula-500ml |
| `4004148057076` | SALUS Floradix Iron Formula — 250 ML | https://floradix.co.uk/product/floradix-liquid-iron/ | https://kennedyspharmacy.com/products/floradix-liquid-iron-and-vitamin-formula-250ml |

For Centrum Advance, the UK manufacturer's page discusses the product family, and UK dm+d/OpenPrescribing entries independently identify the 30, 60 and 100 tablet GTINs. For Floradix and Floravital, the UK manufacturer describes both 250ml and 500ml variants and provides formulation/directions; individual UK sellers corroborate the GTIN-to-bottle-size combinations. These are useful research advances, **not** confirmation that physical warehouse packs have been inspected or that artwork can be republished.

## Additional 37 Vitabiotics GTIN-to-pack source matches

These additional independent sources link exact supplier GTINs to their listed pack sizes. All 37 have an official manufacturer-family link in the supplier register; eight of those official product pages were separately opened during this review. Secondary references are research only and are **not** evidence of inspected UK stock or current product-label compliance. 33 are UK-oriented retailer/reference URLs and 4 are international or marketplace sources requiring further UK corroboration.

| GTIN | Product and supplier pack | Exact-GTIN public reference |
| --- | --- | --- |
| `5021265220250` | Osteocare Liquid, 200ml | https://openprescribing.net/dmd/ampp/16413911000001104/ |
| `5021265221707` | Jointace Gel, 75 ml | https://navera.co.uk/products/vitabiotics-jointace-gel-75ml |
| `5021265222391` | Jointace Patch, 8 Patches | https://supplyclub.co.uk/products/vitabiotics-jointace-patches-8s |
| `5021265222407` | Jointace Original, 30 Tablets | https://www.iwonderwhatsnext.co.uk/health-beauty/vitamins-supplements/vitabiotics-jointace-original-30-tablets/ |
| `5021265222476` | Jointace Collagen, 30 Tablets | https://www.superdrug.com/health/vitamins-supplements/joint-support/vitabiotics-jointace-collagen-tablets-30s/p/334367 |
| `5021265222513` | Jointace Rose Hip, 30 Tablets | https://www.chemist.net/vitabiotics-jointace-rose-hip-30s-pd-12205 |
| `5021265222544` | Jointace Max, 84 Tablets/Capsules | https://openprescribing.net/dmd/ampp/17445811000001103/ |
| `5021265223350` | Perfectil Platinum Radiance, 60 Tablets | https://www.chemist.net/vitabiotics-perfectil-platinum-tablets-60s-pd-12195 |
| `5021265223398` | Perfectil Skin, 56 Tablets/Capsules | https://silverlinepharm.com/product/vitabiotics-perfectil-skin-extra-support-56-tablets/ |
| `5021265223527` | Wellman Sport, 30 Tablets | https://www.superdrug.com/health/vitamins-supplements/vitamins-for-men/vitabiotics-wellman-sport-tablets-30s/p/601829 |
| `5021265223855` | Wellbaby Multi-vitamin Liquid, 150ml | https://www.superdrug.com/Health/c/health/vitamins-supplements/childrens-vitamins/vitabiotics-wellbaby-natural-orange-flavour-syrup-150ml/p/232954 |
| `5021265232062` | Pregnacare Breastfeeding, 84 Tablets | https://www.superdrug.com/health/conception/pregnancy-support/vitabiotics-pregnacare-breast-feed-84-tablets/p/285367 |
| `5021265242252` | Diabetone Original, 30 Tablets | https://www.superdrug.com/Health/Vitamins-%2526-Supplements/Minerals/Diabetone%25C2%25AE-Original-30-Tablets/p/366801 |
| `5021265242337` | Liverel Original, 60 Tablets | https://openprescribing.net/dmd/ampp/16252611000001109/ |
| `5021265243396` | Menopace Night, 30 Tablets | https://www.chemist.net/vitabiotics-menopace-night-30s-pd-12199 |
| `5021265243792` | Wellwoman Plus Omega 3-6-9, 56 Tablets/Capsules | https://www.superdrug.com/health/vitamins-supplements/womens-vitamins/vitabiotics-wellwoman-omega-3-6-9-56-tablets/p/296360 |
| `5021265244164` | Wellman Plus Omega 3-6-9, 56 Tablets/Capsules | https://www.ebay.co.uk/p/21020021652 |
| `5021265244423` | Feroglobin Liquid Plus, 200ml | https://kennedyspharmacy.com/products/vitabiotics-feroglobin-liquid-plus-200ml |
| `5021265244843` | Pregnacare Max, 84 Tablets/Capsules | https://www.marksteypharmacy.co.uk/products/pregnacare-max-56-tablets-28-omega-3-capsules-84-tablets |
| `5021265244850` | Pregnacare New Mum, 56 Tablets | https://www.superdrug.com/health/vitamins-supplements/womens-vitamins/vitabiotics-pregnacare-new-mum-x56/p/515550 |
| `5021265245284` | Perfectil Max, 84 Tablets/Capsules | https://www.iwonderwhatsnext.co.uk/health-beauty/vitamins-supplements/perfectil-max-triple-active-support-84-tablets/ |
| `5021265245949` | Menopace Max, 84 Tablets/Capsules | https://www.iwonderwhatsnext.co.uk/health-beauty/vitamins-supplements/vitabiotics-menopace-max-84-tablets-capsules/ |
| `5021265246298` | Wellwoman Max, 84 Tablets/Capsules | https://www.superdrug.com/health/vitamins-supplements/womens-vitamins/vitabiotics-wellwoman-max-84-tablets-capsules/p/471316 |
| `5021265246342` | Wellbaby Vitamin D Drops, 30ml | https://www.superdrug.com/health/vitamins-supplements/childrens-vitamins/wellbaby-vit-d-drops/p/471312 |
| `5021265246359` | Cardioace Max, 84 Capsules | https://www.chemist.net/vitabiotics-cardioace-max-capsules-84s-pd-20654 |
| `5021265246441` | Wellkid Immune Chewable, 30 Chewable Tablets | https://psalmonica.com/vitabiotics-wellkid-immune-chewable-30-tablets/ |
| `5021265246694` | Pregnacare Liquid, 200ml | https://lirpharmacy.com/products/vitabiotics-pregnacare-liquid-200ml |
| `5021265247318` | Wellteen Her, 30 Tablets | https://www.superdrug.com/health/vitamins-supplements/childrens-vitamins/vitabiotics-wellteen-her-30-tablets/p/762271 |
| `5021265247325` | Wellteen Him, 30 Tablets | https://www.superdrug.com/health/vitamins-supplements/childrens-vitamins/vitabiotics-wellteen-him-30-tablets/p/762274 |
| `5021265247332` | Wellteen Her Plus, 56 Tablets/Capsules | https://navera.co.uk/products/vitabiotics-wellteen-her-plus-56-tablets |
| `5021265247349` | Wellteen Him Plus, 56 Tablets/Capsules | https://www.iwonderwhatsnext.co.uk/health-beauty/vitamins-supplements/vitabiotics-wellteen-him-plus-56-tablets-capsules/ |
| `5021265247394` | Wellkid Soft Jelly Pastilles, 30 Jelly Pastilles / Orange | https://www.ebay.co.uk/p/28030001579 |
| `5021265250592` | Pregnacare Conception, 30 Tablets | https://www.savers.co.uk/health-wellbeing/vitamins-supplements/womens-vitamins/vitabiotics-pregnacare-conception-30s/p/492191 |
| `5021265251117` | Neuromind Plus, 56 Tablets/Capsules | https://www.ebay.com/p/14045540227 |
| `5021265251292` | Pregnacare Conception Max, 84 Tablets/capsules | https://sianwholesale.com/vitabiotics-pregnacare-conception-max-tablets-capsules-84.html |
| `5021265251858` | Feroglobin Baby Drops, 30ml | https://www.chemist.net/vitabiotics-feroglobin-natural-flavour-strawberry-4-24-months-baby-drops |
| `5021265252480` | Perfectil Biotherapy Body Oil, 125ml | https://mysupplementshop.co.uk/collections/perfectil/products/vitabiotics-perfectil-biotherapy-body-oil-type-women |

**Targeted historical batch review:** A [22 January 2024 Lithuanian food-safety notice](https://vmvt.lrv.lt/media/viesa/saugykla/2024/3/vhq-NiksAHo.pdf) identifies Pregnacare Before Conception GTIN `5021265250592`, batch `159380` (expiry 31 January 2025) and titanium dioxide E171. It does **not** establish a current UK recall; confirm current UK formulation and stock batch before admitting this item.

## Admission blockers remain product-specific
1. Verify current UK pack/label against each GTIN and collect required ingredients/allergens, directions and warnings.
2. Confirm each product's legal class and correct UK VAT treatment, including food/supplement exceptions; **do not assume a blanket 20%**.
3. Verify image licensing/provenance, or substitute approved first-party photographs and update the image checksum.
4. Convert reviewed products into the existing public approved catalogue and exact GTIN release manifest, then use the existing private AWS offer-admission gate in batches, preserving current approved offers.
5. Verify public Add to Bag, mixed checkout quote, VAT, webhook and Stripe flow without charging a customer.
6. Retain separate review for the 10 Vicks regulated products.

Source priority: manufacturer's official product information and exact GTIN/pack record; independent retailer or UK dm+d to corroborate identity. The [GOV.UK guidance on prepacked food sold online](https://www.gov.uk/guidance/food-labelling-giving-food-information-to-consumers) requires required product information to be available before purchase. Sources are candidates, and their presence never automatically sets `ukLabelCompleteVerified`, `imageRightsVerified`, `vatVerified` or `awsPaymentOfferAdmitted` true.

## Integration and ownership
- Existing issue: #1311
- Existing concurrent research: PRs #1348 and #1326
- Machine-readable exact-GTIN register: `docs/retail/connective-remaining-320-review-20261129.json`
- Nonpayment, nonpublishing, non-email change only.
