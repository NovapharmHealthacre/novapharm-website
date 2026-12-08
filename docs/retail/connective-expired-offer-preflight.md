# Expired Connective offer re-admission preflight

Use this offline check after a previously enabled supplier-backed offer has expired. It is distinct from the open expiry-only renewal candidate for offers that are still current. It does not modify the existing create-only admission tooling.

```sh
node scripts/preflight-expired-connective-offers.mjs . /private/ledger-snapshot.json /private/reviewed-offer-intake.json
node --test scripts/test-preflight-expired-connective-offers.mjs
```

- Use a private, independently sourced, strongly consistent snapshot with `{coverageComplete: true, capturedAt: "<UTC timestamp>", rows: [...]}`. Rows are DynamoDB AttributeValue records from the Connective approved-offer partition. The tool checks format and freshness; the supplied boolean does not prove actual coverage or authenticity.
- Use a reviewed intake with `{records: [...]}` and 1–25 records, as described in [private retail offer admission](private-retail-offer-admission.md). For supplier-backed re-admission the stock commitment, fulfilment, seller delivery and ordering evidence all need UTC timestamps after expiry and within the previous 48 hours. Do not turn a historical cap into a fresh warehouse count.
- The original offer must have been enabled and already expired at capture. The current approved catalogue, image, VAT, amount and private admission evidence are checked again. Pack, product class, supply model, net, gross and VAT must match the previous offer. A changed price or pack requires separate adjudication.
- Output is limited to GTINs, blocked reasons and SHA-256 pins for exact old and projected candidate bytes. It does not output prices, raw records, evidence, a mutation request or a storefront release.
- This preflight is not a deployment authority. Independently verify the source data, signer and exact production context before any separately reviewed atomic replacement. Preserve the expired record and original order/payment evidence. Do not delete existing offers to use the create-only path.
