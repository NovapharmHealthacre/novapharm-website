// Offline evidence qualification, not a payment admission or a provider integration.
import assert from "node:assert/strict";
import {createHash,createPublicKey,verify} from "node:crypto";
import {CONNECTIVE_OWNER_POLICY,isConnectivePaymentExcluded} from "./lib/connective-owner-activation-policy.mjs";
const digest=b=>createHash("sha256").update(b).digest("hex");
const json=JSON.stringify;
const str=(v,n=200)=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=n;
const id=v=>str(v,120)&&/^[A-Za-z0-9._:@-]+$/.test(v);
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const validTime=(i,e,now)=>int(i,1,now)&&int(e,now+1,Math.min(i+31*86400,CONNECTIVE_OWNER_POLICY.contractualApprovalExpiry));
const keyFingerprint=k=>digest(createPublicKey(k).export({type:"spki",format:"der"}));
function verifySignature(key,bytes,sig){
  const k=createPublicKey(key);
  assert(k.asymmetricKeyType==="ed25519"&&typeof sig==="string"&&/^[A-Za-z0-9+/]{86}==$/.test(sig)&&
    verify(null,bytes,k,Buffer.from(sig,"base64")),"Authentication signature refused");
}
function unique(rows,key){
  const ids=new Set();
  for(const r of rows){assert(id(r?.[key])&&!ids.has(r[key]),"Missing or duplicate "+key);ids.add(r[key]);}
}
export function assessAuthenticatedCatalogue({payload,authentication,trust,approvedCatalogue,now=Math.floor(Date.now()/1000)}){
  assert(Buffer.isBuffer(payload)&&payload.length>0&&payload.length<=20_000_000,"Exact private payload bytes required");
  assert(trust?.agreementId==="NPH-CP-MSA-2026-001"&&trust.agreementVersion==="1.1"&&trust.agreementExecutionVerified===true&&
    trust.supplierAuthorityVerified===true&&str(trust.agreementVerificationReference,500),"Verified agreement and delegated authority required");
  assert(int(trust.revocationCheckedAt,now-3600,now)&&Array.isArray(trust.revokedBatchIds)&&Array.isArray(trust.revokedCredentialIds),
    "Fresh externally verified revocation state required");
  const payloadSha256=digest(payload);
  const auth=authentication;
  assert(auth?.payloadSha256===payloadSha256&&id(auth.issuer)&&id(auth.credentialId)&&
    auth.issuer===trust.supplierIssuer&&!trust.revokedCredentialIds.includes(auth.credentialId),"Payload or issuer trust mismatch");
  let authenticationKey;
  if(auth.method==="B"){
    assert(auth.credentialId===trust.feedCredentialId,"Unknown feed credential");
    authenticationKey=trust.feedPublicKey;
    verifySignature(authenticationKey,payload,auth.signature);
  }else if(auth.method==="A"){
    // Receipt is created only by a separately qualified platform-verification service.
    // A completion email, scanned PDF, or caller asserted passed=true is insufficient.
    assert(auth.credentialId===trust.platformVerifierCredentialId&&auth.provider===trust.platformProvider&&
      auth.signerEmail===trust.supplierCorporateEmail&&str(auth.envelopeId,200)&&str(auth.auditSha256,64)&&
      /^[a-f0-9]{64}$/.test(auth.auditSha256)&&int(auth.verifiedAt,now-3600,now)&&auth.completed===true&&
      auth.signerAuthorityVerified===true&&auth.contentBindingVerified===true&&auth.revocationChecked===true,
      "Platform verification receipt incomplete");
    authenticationKey=trust.platformVerifierPublicKey;
    const {signature,...receipt}=auth;
    verifySignature(authenticationKey,Buffer.from(json({schema:"novapharm.connective.platform-verification.v1",receipt})),signature);
  }else if(auth.method==="C"){
    // A verified handwritten-signature route is available only where both parties
    // have expressly agreed to it. An owner's assertion or visible ink is not a verifier receipt.
    const a=trust.wetSignatureAlternative;
    const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
    assert(a?.bilateralVariationVerified===true&&hex(a.variationDocumentSha256)&&
      str(a.variationVerificationReference,500)&&int(a.effectiveAt,1,now)&&
      auth.variationDocumentSha256===a.variationDocumentSha256&&
      auth.credentialId===a.verifierCredentialId&&auth.signerEmail===trust.supplierCorporateEmail&&
      hex(auth.signedDocumentSha256)&&hex(auth.verificationRecordSha256)&&
      int(auth.supplierSignedAt,a.effectiveAt,now)&&int(auth.verifiedAt,Math.max(auth.supplierSignedAt,now-3600),now)&&
      auth.bothSignaturesVerified===true&&auth.signerAuthorityVerified===true&&
      auth.supplierConfirmationIndependentlyVerified===true&&auth.exactAnnexBindingVerified===true&&
      auth.deterministicPayloadMappingVerified===true&&auth.revocationChecked===true,
      "Verified bilateral alternative and independent handwritten-signature verification required");
    authenticationKey=a.verifierPublicKey;
    const {signature,...receipt}=auth;
    verifySignature(authenticationKey,Buffer.from(json({schema:"novapharm.connective.wet-signature-verification.v1",receipt})),signature);
  }else throw Error("Unknown authentication method");
  const batch=JSON.parse(payload.toString("utf8"));
  assert(batch.schema==="novapharm.connective.supplier-catalogue.v1"&&batch.agreementId===trust.agreementId&&
    batch.issuer===auth.issuer&&id(batch.batchId)&&id(batch.catalogueVersion)&&validTime(batch.issuedAt,batch.expiresAt,now)&&
    !trust.revokedBatchIds.includes(batch.batchId)&&Array.isArray(batch.rows)&&batch.rows.length>0&&batch.rows.length<=100000,
    "Invalid, expired or revoked supplier batch");
  if(auth.method==="C")assert(batch.issuedAt===auth.supplierSignedAt,
    "Handwritten batch issue time must match verified supplier signature");
  // Never infer renewal or withdrawal from omissions. Full replacement needs separate reconciliation.
  assert(batch.updateMode==="partial"||batch.updateMode==="full","Explicit update mode required");
  unique(batch.rows,"rowId");unique(batch.rows,"supplierSku");unique(batch.rows,"gtin");
  assert(Array.isArray(approvedCatalogue),"Approved catalogue required");
  const approved=new Map(approvedCatalogue.map(r=>[r.ean,r]));
  assert(approved.size===approvedCatalogue.length,"Duplicate approved catalogue identity");
  const rows=batch.rows.map(r=>{
    const reasons=[];
    const p=approved.get(r.gtin);
    if(isConnectivePaymentExcluded(r.gtin))reasons.push("owner payment scope exclusion");
    if(!/^\d{13}$/.test(r.gtin)||!str(r.brand)||!str(r.name)||!str(r.pack)||!str(r.unit))reasons.push("identity");
    if(!int(r.wholesaleMinor,1,99999999)||r.currency!=="GBP"||![0,500,2000].includes(r.vatBasisPoints)||
      !int(r.moq,1,10000)||!int(r.chargesMinor,0,99999999))reasons.push("commercial evidence");
    if(!["available_to_promise","allocated"].includes(r.availability)||!int(r.confirmedUnits,1,1000000)||
      !int(r.dispatchBusinessDays,0,90)||!["novapharm","authorised_logistics"].includes(r.fulfilmentRoute))reasons.push("confirmed supply or route");
    if(r.territory!=="UK"||!Array.isArray(r.channels)||!r.channels.includes("novapharm_owned_retail")||
      !Array.isArray(r.restrictions)||r.restrictions.length!==0||!str(r.complianceReference,500)||!str(r.rightsReference,500))reasons.push("rights or restrictions");
    if(!validTime(r.issuedAt,r.expiresAt,now)||r.issuedAt<batch.issuedAt||r.expiresAt>batch.expiresAt||
      r.revoked!==false||!Object.hasOwn(r,"supersedes")||!(r.supersedes===null||id(r.supersedes)))reasons.push("row validity");
    if(!p||p.identityConfirmed!==true||p.imageRightsConfirmed!==true||p.publicListingApproved!==true||
      !["food_supplement","cosmetic","consumer_non_medicinal"].includes(p.productClass)||
      r.productClass!==p.productClass||r.brand?.toUpperCase()!==p.brand?.toUpperCase()||r.name!==p.name||r.pack!==p.pack)reasons.push("approved catalogue or regulatory eligibility");
    return {rowId:r.rowId,gtin:r.gtin,rowSha256:digest(json(r)),status:reasons.length?"held":"supplier_evidence_candidate",maxOwnerOrderCapacity:reasons.length?0:Math.min(r.confirmedUnits,CONNECTIVE_OWNER_POLICY.maxSupplierBackedOrderCapacity),reasons};
  });
  return {schema:"novapharm.connective.catalogue-assessment.v1",batchId:batch.batchId,catalogueVersion:batch.catalogueVersion,
    updateMode:batch.updateMode,requiresFullReconciliation:batch.updateMode==="full",payloadSha256,method:auth.method,
    issuer:auth.issuer,authenticationFingerprint:keyFingerprint(authenticationKey),validUntil:Math.min(batch.expiresAt,trust.revocationCheckedAt+3600,["A","C"].includes(auth.method)?auth.verifiedAt+3600:Infinity),
    contractualApprovalExpiry:CONNECTIVE_OWNER_POLICY.contractualApprovalExpiry,requested:rows.length,candidates:rows.filter(r=>r.status==="supplier_evidence_candidate").length,rows,productionAuthorized:false};
}
export function assessOwnerRelease(input,ownerApproval,now=Math.floor(Date.now()/1000)){
  // Recompute authenticated supplier evidence; never trust a fabricated assessment object.
  const report=assessAuthenticatedCatalogue({...input,now});
  const trust=input.trust;
  assert(trust.ownerPrincipal==="NovapharmHealthacre"&&trust.ownerAuthorityVerified===true&&str(trust.ownerAuthorityReference,500)&&
    keyFingerprint(trust.ownerReleasePublicKey)!==report.authenticationFingerprint,"Separate trusted owner authority required");
  assert(ownerApproval?.ownerPrincipal===trust.ownerPrincipal&&ownerApproval.payloadSha256===report.payloadSha256&&
    ownerApproval.batchId===report.batchId&&ownerApproval.scope==="internal_commercial_review_only"&&
    validTime(ownerApproval.issuedAt,ownerApproval.expiresAt,now)&&ownerApproval.expiresAt<=report.validUntil&&
    Array.isArray(ownerApproval.rows)&&ownerApproval.rows.length>0,"Owner approval mismatch");
  const {signature,...decision}=ownerApproval;
  verifySignature(trust.ownerReleasePublicKey,Buffer.from(json({schema:"novapharm.connective.owner-batch-review.v1",decision})),signature);
  unique(ownerApproval.rows,"rowId");
  const candidates=new Map(report.rows.filter(r=>r.status==="supplier_evidence_candidate").map(r=>[r.rowId,r.rowSha256]));
  assert(ownerApproval.rows.every(r=>candidates.get(r.rowId)===r.rowSha256),"Owner selection contains held or changed row");
  return {...report,ownerReviewCount:ownerApproval.rows.length,ownerReviewSha256:digest(json(decision)),
    productionAuthorized:false,next:"Reconcile remaining capacity, retail price and tax, mandatory approvals, revocation and live checkout before release"};
}
