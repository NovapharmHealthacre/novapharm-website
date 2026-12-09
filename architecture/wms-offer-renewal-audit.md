# WMS offer renewal evidence audit

Run `node scripts/audit-wms-offer-renewal.mjs --self-test` or pass a private normalized JSON file. The input requires `coverageComplete: true`, explicit Unix seconds `asOf`, `horizonSeconds` (1–2678400), a unique `expectedGtins` array from an independently reconciled manifest, and `offers` with GTIN, SKU, expiry, orderingEnabled, fulfilmentVerified and stockVerified booleans. The producer must establish full source coverage independently. No credentials or private customer/order data are needed.

The audit flags expiry, renewal due, missing expected references and unexpected observed references. It does not amend an offer, extend expiry, verify a supplier, establish physical stock, authorise renewal or publish. Reported flags are ledger assertions only. Independently reviewed current supplier-backed and regulatory evidence is still required before any renewal or admission. A missing or incomplete source snapshot fails closed.
