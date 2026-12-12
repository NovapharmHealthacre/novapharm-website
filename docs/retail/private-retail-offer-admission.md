# Connective Pharma: private retail offer activation

This importer is the **payment-offer** release gate, not permission to publish a supplier photograph. All eligible SKUs remain in scope regardless of commercial margin. Evidence must be factual; owner-wide rollout approval does not prove individual tax treatment, stock quantities, pack labels, seller dispatch or commercial image rights.

## Required order

1. Promote exact-pack authorised photography and complete, reviewed UK product information via \`scripts/compile-connective-approved-catalogue.mjs\` to \`src/content/approved-consumer-catalogue.json\`. Publish and verify these exact images; do not place supplier trade workbooks in Git.
2. In a private directory **outside** the repository, create an input JSON with \`{"records":[...]}\`. Each item must have:
   - \`gtin\`, \`sku\` (\`NP-CP-<GTIN>\`), \`name\`, \`brand\`, \`pack\`, \`category\`, \`productClass\`, \`image\`, \`imageSha256\` matching the approved public catalogue and local image.
   - \`netMinor\`, \`vatBasisPoints\` (0/500/2000), \`grossMinor\` calculated using per-unit VAT rounding, \`availableQuantity\` (1–10,000), and \`expiresAt\` (future Unix seconds, no more than 31 days ahead).
   - \`evidence\` with keys \`retailAuthority\`, \`retailPrice\`, \`vat\`, \`stock\`, \`fulfilment\`, \`sellerDelivery\`, \`ordering\`. Every key contains \`confirmed:true\`, a real \`reference\`, \`reviewedBy\` and \`observedAt\` UTC timestamp of the format \`YYYY-MM-DDTHH:MM:SSZ\`. Stock must have been checked within 48 hours, and the offer must expire no later than 48 hours after that stock observation; other evidence must be within 30 days. Refresh or remove expired offers before accepting orders. A quote is not a live availability report.
3. Run dry-run:
   \`\`\`
   node scripts/prepare-connective-retail-offers.mjs --root . \
     --catalogue src/content/approved-consumer-catalogue.json \
     --input /private/novapharm/offers.json
   \`\`\`
4. After documented review of each evidence record, internal commercial release approval and checkout acceptance, commit a batch **of at most 25 products** atomically using an authorised CloudShell/account:
   \`\`\`
   node scripts/prepare-connective-retail-offers.mjs --root . \
     --catalogue src/content/approved-consumer-catalogue.json \
     --input /private/novapharm/offers.json --commit \
     --table novapharm-production-nutraxin-payment-ledger \
     --expected-account <YOUR_12_DIGIT_AWS_ACCOUNT_ID>
   \`\`\`
   This uses \`sts get-caller-identity\` and DynamoDB \`TransactWriteItems\` with conditional create-only writes. An existing offer cannot be overwritten by this path.
5. Confirm \`RETAIL#APPROVED\` records were admitted by the production offer verifier. Perform guest/account mixed basket, VAT reconciliation, safe stock failure, stripe sandbox/production-controlled acceptance, webhook, order status, refunds and transactional email checks. Finally enable \`MULTIBRAND_ENABLED\` in a reviewed release change; do **not** change \`SHOP_ENABLED\`.
6. Verify public product URLs, canonical metadata, sitemap, Google Search Console and Merchant Center before listing these SKUs for advertising.

## Safeguards

- The importer projects only customer-safe \`offerJson\` fields. It never writes supplier quotes, margin thresholds, source references or wholesale costs into the public API response.
- Stock is bounded and expires; no unverified assumption of unlimited stock. Product class cannot be a medicine.
- For the initial seven Vitabiotics records, proposed prices exist privately; no SKU has documented full evidence. The \`src/content/approved-consumer-catalogue.json\` file is present as an empty, fail-closed array until real image rights, UK pack labels and per-SKU tax and offer evidence are approved. The 395 GTIN source identities and 126 research leads are tracked separately in `src/content/connective-consumer-research.json`, including seven manufacturer-online information records (not pack-certified). Dry-run fails closed until the public catalogue and evidence exist.
- The importer writes only \`RETAIL#APPROVED\` items; it neither opens Stripe sessions nor changes Lambda flags.
- Immediate feature rollback: restore \`MULTIBRAND_ENABLED=false\` while keeping original order and payment records intact.

## Supplier-backed ordering without a dated stock snapshot

The owner has selected supplier-assisted fulfilment. Set `supplyModel: "supplier_backed"` on a private offer only where the owner has expressly attested the supplier-backed arrangement and a maximum order-acceptance capacity. `availableQuantity` is an order-cap ceiling, **not** a claim of physically held or reserved stock. `evidence.stock` still requires `confirmed: true`, a named reviewer and a real reference, but no warehouse stock observation timestamp. The normal 48-hour rule remains mandatory for `stock_verified` offers.

The supplier-backed model projects `stockVerified:false`, `orderingCapacityOnly:true`, `supplierBackedOrdering:true`, and `supplyModel:"supplier_backed"`. The AWS offer verifier accepts this distinct model only when the remaining requirements are met. Public product controls disclose that availability is confirmed after purchase and refunds are issued if the seller cannot fulfil.

This change does **not** waive accurate retail pricing and VAT, complete mandatory online product information, product eligibility, permission to use manufacturer images, documented seller delivery support or the expiry of a consumer offer. It does not activate `MULTIBRAND_ENABLED`, insert a ledger record, enable medicine sales or change the existing Nutraxin checkout.


## Exact-GTIN private Trade price import

The original supplier workbooks and derived price schedule remain outside the repository. The private price draft has schema `novapharm-private-connective-price-draft-v1`, currency `GBP`, and records keyed by GTIN/SKU, with `pricingStatus` and `proposedNetMinor` (integer pence or null). The draft is not a public offer. For Trade-column matches the selected net selling price is copied exactly. On 26 November 2026 the owner expressly selected a 15% markup for unit-price-only quotes: `UNIT_PRICE_MARKUP_APPROVED` records include the original `quotedUnitMinor`, `markupBasisPoints:1500`, and `proposedNetMinor = floor((quotedUnitMinor * 11500 + 5000) / 10000)`. This rounds half-up to a penny before applying verified VAT. The importer independently recomputes the markup. Missing-quote rows remain unpriced until a genuine price is provided. The private quote and markup basis never enter the public offer.

The same authoritative offer admission command accepts an optional private draft:

```bash
node scripts/prepare-connective-retail-offers.mjs --root . \
  --catalogue src/content/approved-consumer-catalogue.json \
  --input /private/novapharm/offers.json \
  --price-draft /private/novapharm/checkout-price-draft.json
```

The join rejects duplicates, unmatched identities, conflicting reviewed prices and invalid VAT arithmetic. Gross pence is calculated only from the record's confirmed VAT evidence, including valid zero-rated exceptions. Price evidence, approved listing/label and image, delivery, eligibility and supply commitment still must pass the existing admission checks. No private workbook prices, source paths, or supplier costs are inserted into public HTML or static offer schema. The existing live retail offer endpoint remains the single authority for customer price and purchasing controls. No separate shopping bag is created.

## Sole-owner commercial release policy (restricted scope)

The company owner requested one internal commercial decision point on 8 December 2026. For this Connective consumer retail process only, the authorised sole owner (Vishal Chakravarty, repository principal `NovapharmHealthacre`) may perform the internal commercial review instead of a second internal employee, where no law, contract or separate regulated approval requires independent review. This is not independent third-party review. Record the actual reviewer, role, reference, date and exact intake digest. The owner may approve only evidence that is genuinely supported. An owner statement about a supplier call is recorded as owner-reported information, not as a supplier-authenticated document. Unverified pack, VAT, class, label, image rights, supplier fulfilment, or checkout evidence remains blocked. No changes to the importer, its evidence validation, protected release process, or any regulated or external approval are made by this documentation. The offline replacement compiler requires the explicitly trusted sole-owner policy and an authenticated supplier signature. Production execution still requires a separately approved executor and real acceptance evidence.

## Standing sole-owner commercial instruction, 8 December 2026

The owner explicitly instructed: “consider my word as final commitment”. For the Connective retail programme, the owner has granted standing internal commercial authority to progress the entire catalogue, determine and publish supported retail prices, restore eligible offers and activate eligible checkout through the established release process. Do not repeatedly request blanket commercial approval already granted. A further employee, internal commercial co-signature, or replacement master agreement is not required merely to repeat this commercial decision. Record the owner's specific instructions and apply their latest explicit decision within the authorised scope; retain the evidence of the decision in the relevant private batch or release record.

This standing instruction is not a supplier approval, signature, evidence of a current quantity, product-level verification, confirmation of an unprovided price, or proof that a technical test has passed. The signed Master Agreement V1.1 and Schedule E distinguish internal decisions from authenticated supplier evidence; preserve their requirements and all mandatory legal, licence, regulatory, security, capacity, tax, revocation, expiry, audit and protected release controls. The authenticated exact-batch owner record required by Schedule B.7 records application of the owner's standing decision to verified rows, rather than requesting the same blanket decision again. Do not fabricate or backdate any record. The existing executor and trust configuration remain unchanged. Do not send emails or incur unauthorised expenditure. Never represent a guide price as an active checkout offer or an expired offer as live. No production change is made by this policy clarification.

## Owner activation form, 9 December 2026

The owner reaffirmed standing approval of the eligible 395-reference programme, approved the proposed retail prices, attested supplier commitment and commercial image rights, specified a maximum supplier-backed ordering capacity of 1,000 per SKU and a three-working-day dispatch target, standard VAT where applicable with verified statutory exceptions, full refunds if unfulfillable, and exclusion of regulated medicines. The contractual maximum expiry remains 1 December 2028 at 23:59:59 GMT. The supplier confirmation reference supplied was "All done", an owner attestation rather than an authenticated supplier batch or a per-SKU evidence reference.

The policy module and admission gates now distinguish that contractual maximum from the shorter operational validity windows. The maximum capacity is not an assertion of availability; authenticated confirmed units may impose a lower limit. No fresh stock, price, rights, tax, supplier credential, or checkout evidence is created by this record. No production permission, ledger mutation or payment activation follows from the form alone. Maintain the existing replacement executor and signed evidence requirements.
