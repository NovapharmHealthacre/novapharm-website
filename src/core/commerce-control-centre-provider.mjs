import { reconcilePaymentEvidence } from "./commerce-control-centre-payment-evidence.mjs";

// Only compose independently authenticated, paginated, server-owned readers.
// No credentials, live requests, request-supplied adapters, permissions or writes.
export function createCommerceEvidenceReader({readCatalogue, readOffers, readPaymentSnapshot, readFulfilment} = {}) {
  const readers = [
    ["catalogue", readCatalogue, value => value],
    ["offers", readOffers, value => value],
    ["payments", readPaymentSnapshot, reconcilePaymentEvidence],
    ["fulfilment", readFulfilment, value => value]
  ];
  return async function readCommerceEvidence() {
    const results = await Promise.all(readers.map(async ([name, read, normalize]) => {
      try {
        if (typeof read !== "function") return [name, null];
        return [name, normalize(await read()) ?? null];
      } catch {
        // A failed authority must not mask other sources or leak provider details.
        return [name, null];
      }
    }));
    return Object.fromEntries(results);
  };
}
