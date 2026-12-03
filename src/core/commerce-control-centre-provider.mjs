import { reconcilePaymentEvidence } from "./commerce-control-centre-payment-evidence.mjs";

// Only compose independently authenticated, paginated, server-owned readers.
// No credentials, live requests, request-supplied adapters, permissions or writes.
export function createCommerceEvidenceReader({readCatalogue, readOffers, readPaymentSnapshot, readFulfilment} = {}, { readerTimeoutMs = 5000 } = {}) {
  if (!Number.isInteger(readerTimeoutMs) || readerTimeoutMs < 1 || readerTimeoutMs > 30000) {
    throw new RangeError("Invalid commerce evidence reader timeout.");
  }
  const readers = [
    ["catalogue", readCatalogue, value => value],
    ["offers", readOffers, value => value],
    ["payments", readPaymentSnapshot, reconcilePaymentEvidence],
    ["fulfilment", readFulfilment, value => value]
  ];
  return async function readCommerceEvidence() {
    const results = await Promise.all(readers.map(async ([name, read, normalize]) => {
      if (typeof read !== "function") return [name, null];
      const controller = new AbortController();
      let timer;
      try {
        const deadline = new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error("Commerce evidence source deadline exceeded."));
            controller.abort();
          }, readerTimeoutMs);
        });
        const source = Promise.resolve().then(() => read({ signal: controller.signal }));
        return [name, normalize(await Promise.race([source, deadline])) ?? null];
      } catch {
        // A failed or overdue authority must not mask other sources or leak details.
        return [name, null];
      } finally {
        clearTimeout(timer);
      }
    }));
    return Object.fromEntries(results);
  };
}
