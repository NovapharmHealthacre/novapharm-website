import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { preflightExpiredOffers } from "./preflight-expired-connective-offers.mjs";

function fixture() {
  const gtin = "5010058089785", sku = "NP-CP-" + gtin;
  const now = Date.parse("2026-12-07T12:00:00Z");
  const pack = {
    name: "Test supplement", brand: "Fixture", pack: "30 tablets", category: "Vitamins",
    productClass: "food_supplement", image: "/assets/media/products/connective/" + gtin + "/front-800.webp"
  };
  const catalogue = [{ ...pack, ean: gtin, identityConfirmed: true, imageRightsConfirmed: true, publicListingApproved: true }];
  const retail = { ...pack, sku, gtin, netMinor: 500, vatBasisPoints: 2000, grossMinor: 600, supplyModel: "supplier_backed" };
  const prior = { ...retail, expiresAt: Math.floor(now / 1000) - 3600, priceApproved: true, orderingEnabled: true,
    supplierBackedOrdering: true };
  const record = {
    ...retail, imageSha256: "a".repeat(64), availableQuantity: 4, expiresAt: Math.floor(now / 1000) + 3600,
    evidence: Object.fromEntries(["stock", "retailAuthority", "retailPrice", "vat", "fulfilment", "sellerDelivery", "ordering"].map(key =>
      [key, { reference: "private-test-receipt", reviewedBy: "Test reviewer", observedAt: "2026-12-07T11:30:00Z", confirmed: true }]))
  };
  const priorRow = { pk: { S: "RETAIL#APPROVED" }, sk: { S: sku }, offerJson: { S: JSON.stringify(prior, null, 2) } };
  const snapshot = { capturedAt: "2026-12-07T11:59:00Z", coverageComplete: true, rows: [priorRow] };
  return { args: { records: [record], snapshot, catalogue, root: ".", now, verifyImage: () => true }, prior, priorRow, record };
}

test("an expired unchanged offer can reach review; only hashes leave preflight", () => {
  const { args, priorRow } = fixture();
  const report = preflightExpiredOffers(args);
  assert.equal(report.mode, "offline_preflight_only");
  assert.equal(report.reviewable, 1);
  assert.equal(report.rows[0].priorOfferSha256, createHash("sha256").update(priorRow.offerJson.S).digest("hex"));
  assert.match(report.rows[0].candidateOfferSha256, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(report), /private-test-receipt|grossMinor|offerJson|TransactWrite/);
});

test("active, withdrawn, mismatched, malformed and absent records do not pass", () => {
  for (const change of [{ expiresAt: 9999999999 }, { orderingEnabled: false }, { gtin: "wrong" }, { expiresAt: 0 }, { supplierBackedOrdering: false }]) {
    const { args, prior, priorRow } = fixture();
    priorRow.offerJson.S = JSON.stringify({ ...prior, ...change });
    assert.equal(preflightExpiredOffers(args).reviewable, 0);
  }
  for (const mode of ["missing", "malformed"]) {
    const { args, priorRow } = fixture();
    if (mode === "missing") args.snapshot.rows = [];
    else priorRow.offerJson.S = "{{";
    assert.match(preflightExpiredOffers(args).rows[0].reasons.join(" "), /previous offer/);
  }
});

test("expired evidence, missing confirmation, conflicting price or pack, and rejected catalogue block review", () => {
  const changes = [
    ({ record }) => { record.evidence.stock.observedAt = "2026-12-07T10:59:00Z"; },
    ({ record }) => { record.evidence.stock.observedAt = "2026-12-07T12:01:00Z"; },
    ({ record }) => { record.evidence.fulfilment.confirmed = false; },
    ({ record }) => { record.netMinor = 600; record.grossMinor = 720; },
    ({ record }) => { record.pack = "60 tablets"; },
    ({ args }) => { args.catalogue[0].publicListingApproved = false; },
    ({ record }) => { record.expiresAt = 0; }
  ];
  for (const change of changes) {
    const sample = fixture();
    change(sample);
    const report = preflightExpiredOffers(sample.args);
    assert.equal(report.reviewable, 0);
    assert.equal(report.rows[0].priorOfferSha256, undefined);
  }
});

test("duplicate, incomplete, stale or future evidence snapshots are refused", () => {
  for (const change of [
    s => { s.coverageComplete = false; },
    s => { s.capturedAt = "2026-12-07T11:54:00Z"; },
    s => { s.capturedAt = "2026-12-07T12:01:00Z"; },
    s => { s.rows.push(s.rows[0]); }
  ]) {
    const { args } = fixture();
    change(args.snapshot);
    assert.throws(() => preflightExpiredOffers(args));
  }
});


import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { prepareExpiredReplacementReview, compileExpiredReplacement } from "./compile-expired-connective-replacement.mjs";

test("expired replacement requires distinct signers, pins exact prior bytes and preserves history", () => {
  const {args, prior, priorRow, record} = fixture();
  const root = mkdtempSync(join(tmpdir(), "np-expired-test-"));
  try {
    const path = join(root,record.image.slice(1)), image = Buffer.from("RIFF1234WEBPfixture");
    mkdirSync(dirname(path), {recursive:true}); writeFileSync(path,image);
    record.imageSha256 = createHash("sha256").update(image).digest("hex");
    Object.assign(prior, Object.fromEntries(["identityConfirmed","imageRightsConfirmed","ukRetailApproved",
      "vatTreatmentVerified","fulfilmentVerified","sellerDeliveryCommitment","labelInformationVerified","orderingCapacityOnly"].map(k=>[k,true])), {stockVerified:false});
    priorRow.offerJson.S = JSON.stringify(prior,null,2);
    const now = args.now/1000;
    const scope = {account:"123456789012",region:"eu-north-1",table:"novapharm-production-nutraxin-payment-ledger",
      sourceHead:"a".repeat(40),requestId:"12345678-1234-4123-8123-123456789012"};
    const input = {scope,snapshot:{...args.snapshot,account:scope.account,region:scope.region,table:scope.table},
      intake:{records:[record]},catalogue:args.catalogue,root};
    const review = prepareExpiredReplacementReview(input,now);
    assert.equal(review.writeAuthorized,false);
    const pairs = ["supplierFulfilment","independentRelease"].map(role=>[role,generateKeyPairSync("ed25519")]);
    const trust = {...scope}, approval = {bindingHash:review.bindingHash,issuedAt:now-1,expiresAt:now+600};
    for(const [role,k] of pairs){
      trust[role+"PublicKey"]=k.publicKey.export({type:"spki",format:"pem"});
      approval[role+"Signature"]=sign(null,Buffer.from(JSON.stringify({schema:"novapharm.expired-offer-approval.v1",
        role,bindingHash:approval.bindingHash,issuedAt:approval.issuedAt,expiresAt:approval.expiresAt})),k.privateKey).toString("base64");
    }
    const tx = compileExpiredReplacement(input,trust,approval,now);
    assert.equal(tx.executed,false); assert.equal(tx.productionAuthorized,false); assert.equal(tx.TransactItems.length,3);
    assert.equal(tx.validUntil,now+240);
    assert.equal(tx.TransactItems[0].Update.ExpressionAttributeValues[":before"].S,priorRow.offerJson.S);
    assert.equal(tx.TransactItems[1].Put.Item.offerJson.S,priorRow.offerJson.S);
    assert.equal(tx.TransactItems[2].Put.Item.pk.S,"WMS#EXPIRED-OFFER-REVIEW");
    assert.throws(()=>compileExpiredReplacement(input,trust,{...approval,independentReleaseSignature:approval.supplierFulfilmentSignature},now));
    assert.throws(()=>compileExpiredReplacement(input,trust,approval,now+240));
    assert.throws(()=>compileExpiredReplacement({...input,intake:{records:[{...record,availableQuantity:5}]}},trust,approval,now));
    assert.throws(()=>compileExpiredReplacement(input,{...trust,account:"000000000000"},approval,now));
    assert.throws(()=>compileExpiredReplacement({...input,snapshot:{...input.snapshot,account:"000000000000"}},trust,approval,now));

    // Explicit sole-owner internal release, with a separately trusted supplier signature.
    const ownerInput = {...input,scope:{...scope,approvalPolicy:"sole_owner_release_v1",ownerPrincipal:"NovapharmHealthacre"}};
    const ownerReview = prepareExpiredReplacementReview(ownerInput,now);
    assert.notEqual(ownerReview.bindingHash,review.bindingHash);
    const ownerKeys = [["supplierFulfilment",pairs[0][1]],["ownerRelease",generateKeyPairSync("ed25519")]];
    const ownerTrust = {...ownerInput.scope}, ownerApproval = {bindingHash:ownerReview.bindingHash,issuedAt:now-1,expiresAt:now+600};
    for(const [role,k] of ownerKeys){
      ownerTrust[role+"PublicKey"]=k.publicKey.export({type:"spki",format:"pem"});
      ownerApproval[role+"Signature"]=sign(null,Buffer.from(JSON.stringify({schema:"novapharm.expired-offer-owner-approval.v1",
        role,bindingHash:ownerApproval.bindingHash,issuedAt:ownerApproval.issuedAt,expiresAt:ownerApproval.expiresAt})),k.privateKey).toString("base64");
    }
    const ownerTx=compileExpiredReplacement(ownerInput,ownerTrust,ownerApproval,now);
    const ownerAudit=JSON.parse(ownerTx.TransactItems[2].Put.Item.revisionJson.S);
    assert.deepEqual(ownerAudit.approvalRoles,["supplierFulfilment","ownerRelease"]);
    assert.equal(ownerAudit.ownerPrincipal,"NovapharmHealthacre");
    assert.equal(ownerTx.productionAuthorized,false);
    assert.equal(ownerTx.TransactItems[1].Put.Item.offerJson.S,priorRow.offerJson.S);
    assert.throws(()=>compileExpiredReplacement(ownerInput,trust,ownerApproval,now),/Trusted release policy mismatch/);
    assert.throws(()=>compileExpiredReplacement(ownerInput,{...ownerTrust,ownerPrincipal:"other"},ownerApproval,now),/Trusted owner principal mismatch/);
    assert.throws(()=>compileExpiredReplacement(ownerInput,ownerTrust,{...ownerApproval,supplierFulfilmentSignature:undefined},now));
    assert.throws(()=>compileExpiredReplacement(ownerInput,ownerTrust,{...ownerApproval,independentReleaseSignature:approval.independentReleaseSignature},now),/Mixed release approval roles/);
    const sameKeyApproval={...ownerApproval,ownerReleaseSignature:sign(null,Buffer.from(JSON.stringify({schema:"novapharm.expired-offer-owner-approval.v1",role:"ownerRelease",bindingHash:ownerApproval.bindingHash,issuedAt:ownerApproval.issuedAt,expiresAt:ownerApproval.expiresAt})),pairs[0][1].privateKey).toString("base64")};
    assert.throws(()=>compileExpiredReplacement(ownerInput,{...ownerTrust,ownerReleasePublicKey:ownerTrust.supplierFulfilmentPublicKey},sameKeyApproval,now),/Distinct trusted signers required/);
    assert.throws(()=>compileExpiredReplacement({...ownerInput,intake:{records:[{...record,evidence:{...record.evidence,fulfilment:{...record.evidence.fulfilment,confirmed:false}}}]}},ownerTrust,ownerApproval,now));
    assert.throws(()=>compileExpiredReplacement(ownerInput,ownerTrust,ownerApproval,now+240));
    assert.throws(()=>prepareExpiredReplacementReview({...ownerInput,scope:{...ownerInput.scope,ownerPrincipal:"other"}},now));
  } finally {rmSync(root,{recursive:true,force:true});}
});


import { executeExpiredReplacement } from "./execute-expired-connective-replacement.mjs";

test("executor verifies exact trusted source, signed checkout receipt and complete live ledger before a single atomic write",()=>{
  const {args,prior,priorRow,record}=fixture();
  const root=mkdtempSync(join(tmpdir(),"np-expired-executor-"));
  try{
    const path=join(root,record.image.slice(1)), image=Buffer.from("RIFF1234WEBPfixture");
    mkdirSync(dirname(path),{recursive:true});writeFileSync(path,image);
    record.imageSha256=createHash("sha256").update(image).digest("hex");
    Object.assign(prior,Object.fromEntries(["identityConfirmed","imageRightsConfirmed","ukRetailApproved","vatTreatmentVerified",
      "fulfilmentVerified","sellerDeliveryCommitment","labelInformationVerified","orderingCapacityOnly"].map(k=>[k,true])),{stockVerified:false});
    priorRow.offerJson.S=JSON.stringify(prior);
    const now=args.now/1000, scope={account:"123456789012",region:"eu-north-1",table:"novapharm-production-nutraxin-payment-ledger",
      sourceHead:"a".repeat(40),requestId:"12345678-1234-4123-8123-123456789012",approvalPolicy:"sole_owner_release_v1",ownerPrincipal:"NovapharmHealthacre"};
    const input={scope,snapshot:{...args.snapshot,account:scope.account,region:scope.region,table:scope.table},
      intake:{records:[record],releaseAcceptance:{nonCharging:true,passed:true,reference:"synthetic-test-only",observedAt:"2026-12-07T11:55:00Z"}},
      catalogue:args.catalogue,root};
    const review=prepareExpiredReplacementReview(input,now), approval={bindingHash:review.bindingHash,issuedAt:now-1,expiresAt:now+600};
    const trust={...scope,executionEnabled:true,executorArn:"arn:aws:iam::123456789012:user/Fixture"};
    for(const role of ["supplierFulfilment","ownerRelease"]){
      const k=generateKeyPairSync("ed25519");trust[role+"PublicKey"]=k.publicKey.export({type:"spki",format:"pem"});
      approval[role+"Signature"]=sign(null,Buffer.from(JSON.stringify({schema:"novapharm.expired-offer-owner-approval.v1",
        role,bindingHash:approval.bindingHash,issuedAt:approval.issuedAt,expiresAt:approval.expiresAt})),k.privateKey).toString("base64");
    }
    let writes=0,submitted;
    const adapter={identity:()=>({Account:scope.account,Arn:trust.executorArn}),readLedger:()=>[priorRow],
      transact:(request)=>{writes++;submitted=request;},
      readTransactionItems:items=>items.map(i=>i.Put?i.Put.Item:{...i.Update.Key,offerJson:i.Update.ExpressionAttributeValues[":after"]})};
    const config={input,trust,approval,sourceHead:scope.sourceHead,adapter,now:()=>now};
    assert.equal(executeExpiredReplacement(config).executed,false);assert.equal(writes,0);
    for(const bad of [
      {...config,sourceHead:"b".repeat(40)},
      {...config,trust:{...trust,executionEnabled:false}},
      {...config,adapter:{...adapter,identity:()=>({Account:scope.account,Arn:"wrong"})}},
      {...config,adapter:{...adapter,readLedger:()=>[]}},
      {...config,approval:{...approval,supplierFulfilmentSignature:undefined}},
      {...config,input:{...input,intake:{...input.intake,releaseAcceptance:{...input.intake.releaseAcceptance,passed:false}}}},
      {...config,now:()=>now+230}
    ])assert.throws(()=>executeExpiredReplacement({...bad,commit:true}));
    assert.equal(writes,0);
    const ok=executeExpiredReplacement({...config,commit:true});
    assert.equal(ok.ledgerReconciled,true);assert.equal(ok.liveCheckoutVerified,false);assert.equal(writes,1);
    assert.equal(submitted.ClientRequestToken,scope.requestId);assert.equal(submitted.TransactItems.length,3);
    const uncertain=executeExpiredReplacement({...config,commit:true,adapter:{...adapter,transact:()=>{writes++;throw Error("synthetic timeout");},readTransactionItems:()=>[]}});
    assert.equal(uncertain.outcome,"unknown_stop_and_investigate");assert.equal(uncertain.executed,false);assert.equal(writes,2);
    const recovered=executeExpiredReplacement({...config,commit:true,adapter:{...adapter,transact:()=>{writes++;throw Error("synthetic lost response");}}});
    assert.equal(recovered.ledgerReconciled,true);assert.equal(recovered.responseUnknown,true);assert.equal(writes,3);
  }finally{rmSync(root,{recursive:true,force:true});}
});
