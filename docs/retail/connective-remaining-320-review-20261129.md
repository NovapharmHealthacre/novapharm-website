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
| Exact UK GTIN/pack independently corroborated | 7 | Manufacturer family/formula page and independent UK exact GTIN/pack reference found; current label and image rights not certified |
| Research work already in open PRs | 60 | 58 Sebamed/Skin Doctors in #1348 and 2 Vitabiotics in #1326; do not duplicate |
| Manufacturer-family source available | 60 | Official family link available from supplier register; independently confirm exact formulation, pack, ingredients, warnings and VAT |
| Supplier-only discovery | 193 | No manufacturer-family URL recorded; discover an official product source and exact pack first |
| **Total** | **320** | None admitted to checkout by this review |

The underlying 320 supplier items span 16 brands; 77 contain a manufacturer-family URL in the current source register. A manufacturer link is not the same as manufacturer label validation.

## Seven new exact-pack source reconciliations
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
