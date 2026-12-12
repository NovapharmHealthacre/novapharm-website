// Offline compiler only. Never invokes AWS or treats a candidate as production authority.
import assert from "node:assert/strict";
import { createHash, createPublicKey, verify } from "node:crypto";
import { preflightExpiredOffers } from "./preflight-expired-connective-offers.mjs";
import { prepareOffers } from "./prepare-connective-retail-offers.mjs";

const TABLE = "novapharm-production-nutraxin-payment-ledger", REGION = "eu-north-1";
const hash = value => createHash("sha256").update(value).digest("hex");
const json = JSON.stringify;
const seconds = n => Number.isSafeInteger(n) && n > 0;
const uuid = s => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
const stamp = s => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(s)) return NaN;
  const ms = Date.parse(s);
  return Number.isFinite(ms) && new Date(ms).toISOString() === s.replace("Z", ".000Z") ? ms / 1000 : NaN;
};
const keys = ["retailAuthority", "retailPrice", "vat", "stock", "fulfilment", "sellerDelivery", "ordering"];
const fresh = new Set(["stock", "fulfilment", "sellerDelivery", "ordering"]);
const LEGACY = "independent_release_v1", OWNER = "sole_owner_release_v1";
const OWNER_PRINCIPAL = "NovapharmHealthacre";

function compute(input, now) {
  const { scope, snapshot, intake, catalogue, root } = input;
  assert(seconds(now) && scope?.region === REGION && scope.table === TABLE &&
    /^\d{12}$/.test(scope.account ?? "") && /^[a-f0-9]{40}$/.test(scope.sourceHead ?? "") &&
    uuid(scope.requestId), "Invalid replacement scope");
  const approvalPolicy = scope.approvalPolicy ?? LEGACY;
  assert([LEGACY, OWNER].includes(approvalPolicy), "Unknown commercial release policy");
  assert(approvalPolicy === OWNER ? scope.ownerPrincipal === OWNER_PRINCIPAL : scope.ownerPrincipal === undefined,
    "Invalid owner principal for approval policy");
  assert(snapshot?.account === scope.account && snapshot.region === REGION && snapshot.table === TABLE,
    "Snapshot scope mismatch");
  const records = intake?.records;
  const report = preflightExpiredOffers({ snapshot, records, catalogue, root, now: now * 1000 });
  assert(report.requested === report.reviewable, "Expired-offer preflight blocked");
  const prepared = prepareOffers(records, catalogue, root, now * 1000);
  assert(prepared.offers.length === records.length && prepared.blocked.length === 0, "Admission refused");
  const previous = new Map(snapshot.rows.map(row => [row.sk.S, row.offerJson.S]));
  const pins = new Map(report.rows.map(row => [row.gtin, row]));
  const deadline = [stamp(snapshot.capturedAt) + 300];
  for (const record of records) {
    const old = JSON.parse(previous.get(record.sku));
    // Review only previously eligible offers, never restore withdrawn or unapproved products.
    assert(["identityConfirmed","imageRightsConfirmed","ukRetailApproved","vatTreatmentVerified",
      "fulfilmentVerified","sellerDeliveryCommitment","labelInformationVerified","orderingCapacityOnly"]
      .every(k => old[k] === true) && old.stockVerified === false, "Previous approval state incomplete");
    deadline.push(record.expiresAt);
    for (const key of keys) {
      const t = stamp(record.evidence?.[key]?.observedAt);
      const age = fresh.has(key) ? 48 * 3600 : 30 * 86400;
      assert(Number.isFinite(t) && t <= now && now - t < age &&
        (!fresh.has(key) || t > old.expiresAt), "Invalid or stale approval timestamp");
      deadline.push(t + age);
    }
  }
  const changes = prepared.offers.map(row => {
    const sku = row.sk.S, before = previous.get(sku), after = row.offerJson.S;
    const pin = pins.get(sku.slice(6));
    assert(pin?.priorOfferSha256 === hash(before) && pin?.candidateOfferSha256 === hash(after), "Preflight pin mismatch");
    return { sku, before, after, beforeHash: hash(before), afterHash: hash(after) };
  }).sort((a,b) => a.sku.localeCompare(b.sku));
  const binding = { schema: "novapharm.expired-offer-replacement.v1", account: scope.account,
    region: REGION, table: TABLE, sourceHead: scope.sourceHead, requestId: scope.requestId,
    capturedAt: snapshot.capturedAt, evidenceHash: hash(json(intake)),
    changes: changes.map(({sku,beforeHash,afterHash}) => ({sku,beforeHash,afterHash})) };
  if (approvalPolicy === OWNER) {
    binding.approvalPolicy = OWNER;
    binding.ownerPrincipal = OWNER_PRINCIPAL;
  }
  const validUntil = Math.min(...deadline);
  assert(validUntil > now, "Replacement evidence window expired");
  return { binding, changes, validUntil };
}

export function prepareExpiredReplacementReview(input, now = Math.floor(Date.now()/1000)) {
  const { binding, validUntil } = compute(input, now);
  return { binding, bindingHash: hash(json(binding)), validUntil, writeAuthorized: false };
}

// The caller must establish the trust store independently. This function does not authenticate
// a caller-controlled trust store, attest the truth of evidence, or execute a transaction.
export function compileExpiredReplacement(input, trust, approval, now = Math.floor(Date.now()/1000)) {
  const { binding, changes, validUntil: evidenceUntil } = compute(input, now);
  const bindingHash = hash(json(binding));
  assert(trust?.account === binding.account && trust.sourceHead === binding.sourceHead &&
    trust.region === REGION && trust.table === TABLE, "Trusted scope mismatch");
  assert(approval?.bindingHash === bindingHash && seconds(approval.issuedAt) && seconds(approval.expiresAt) &&
    approval.issuedAt <= now && now - approval.issuedAt <= 1800 && approval.expiresAt > now &&
    approval.expiresAt <= approval.issuedAt + 1800, "Stale or mismatched approval");
  // Mode is pinned by trusted deployment configuration, not selected by the intake alone.
  const mode = binding.approvalPolicy ?? LEGACY;
  assert((trust.approvalPolicy ?? LEGACY) === mode, "Trusted release policy mismatch");
  assert(mode === OWNER ? trust.ownerPrincipal === binding.ownerPrincipal : trust.ownerPrincipal === undefined,
    "Trusted owner principal mismatch");
  const roles = ["supplierFulfilment", mode === OWNER ? "ownerRelease" : "independentRelease"];
  if (mode === OWNER) assert(approval.independentReleaseSignature === undefined, "Mixed release approval roles");
  else assert(approval.ownerReleaseSignature === undefined, "Mixed release approval roles");
  const signers = new Set();
  for (const role of roles) {
    const key = createPublicKey(trust[role + "PublicKey"]), sig = approval[role + "Signature"];
    assert(key.asymmetricKeyType === "ed25519", "Ed25519 required");
    signers.add(hash(key.export({ type: "spki", format: "der" })));
    const message = json({ schema: mode === OWNER ? "novapharm.expired-offer-owner-approval.v1" : "novapharm.expired-offer-approval.v1", role, bindingHash,
      issuedAt: approval.issuedAt, expiresAt: approval.expiresAt });
    assert(typeof sig === "string" && /^[A-Za-z0-9+/]{86}==$/.test(sig) &&
      verify(null, Buffer.from(message), key, Buffer.from(sig, "base64")), "Trusted supplier or release signature denied");
  }
  assert(signers.size === 2, "Distinct trusted signers required");
  const validUntil = Math.min(evidenceUntil, approval.expiresAt);
  const audit = { ...binding, bindingHash, executionValidUntil: validUntil, signerFingerprints: [...signers].sort() };
  if (mode === OWNER) audit.approvalRoles = roles;
  const createOnly = "attribute_not_exists(pk) AND attribute_not_exists(sk)";
  const TransactItems = changes.flatMap(change => [
    { Update: { TableName: TABLE, Key: { pk:{S:"RETAIL#APPROVED"}, sk:{S:change.sku} },
      UpdateExpression:"SET offerJson = :after",
      ConditionExpression:"attribute_exists(pk) AND attribute_exists(sk) AND offerJson = :before",
      ExpressionAttributeValues:{":before":{S:change.before},":after":{S:change.after}} } },
    { Put: { TableName: TABLE, Item:{pk:{S:"WMS#EXPIRED-OFFER-ARCHIVE"},
      sk:{S:binding.requestId+"#"+change.sku}, offerJson:{S:change.before},
      priorOfferSha256:{S:change.beforeHash}, bindingHash:{S:bindingHash}}, ConditionExpression:createOnly } }
  ]);
  TransactItems.push({ Put:{TableName:TABLE, Item:{pk:{S:"WMS#EXPIRED-OFFER-REVIEW"},
    sk:{S:binding.requestId}, revisionJson:{S:json(audit)}},ConditionExpression:createOnly} });
  assert(TransactItems.length <= 51 && Buffer.byteLength(json(TransactItems)) < 3_500_000 &&
    changes.every(x => Buffer.byteLength(x.before) < 390_000 && Buffer.byteLength(x.after) < 390_000),
    "Transaction size limit");
  return { mode:"private_transaction_candidate_only", account:binding.account, region:REGION,
    validUntil, ClientRequestToken:binding.requestId, TransactItems, bindingHash, executed:false, productionAuthorized:false };
}
