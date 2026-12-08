# Reviewed expired-offer replacement compiler

Separate from current-offer renewal (#1547/#1550) and new-offer admission. Depends on the merged expired-offer preflight (#1644). No AWS execution CLI is provided.

Use `prepareExpiredReplacementReview` with a fresh, complete private snapshot tied to the exact account, region and table, reviewed intake and real approved pack images. The review binds the exact source commit, request ID, snapshot time, intake digest and old/new offer digests. `compileExpiredReplacement` requires independent trusted Ed25519 supplier-fulfilment and release signatures over that binding. Trust must be established outside this module; caller-supplied keys alone are not independent verification.

The output is a private candidate, not permission to execute. In a separately reviewed executor, verify account, source head, trusted signers, actual current ledger bytes, evidence truth and execution deadline; apply the transaction atomically before the deadline only after checkout acceptance. It conditionally updates only the exact previous offerJson value, creates an immutable archived copy of the old bytes and a create-only audit receipt. Never delete the previous row or alter order/payment history. Reject changed price, VAT, pack, product class, unresolved product eligibility, stale evidence, changed bytes, reused request IDs and unverified supply. Do not commit private intake, ledger snapshots, signatures, keys or transaction output. No expiry or other production record is changed by this PR.

Run `node --test scripts/test-preflight-expired-connective-offers.mjs`. Synthetic fixtures are not commercial evidence.
