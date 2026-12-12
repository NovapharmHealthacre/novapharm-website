// Private read-only reconciliation. A commercial draft is never a release receipt.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {validGtin} from "../src/core/multibrand-retail.mjs";
import {CONNECTIVE_OWNER_POLICY as policy,CONNECTIVE_PAYMENT_SCOPE_EXCLUSIONS as exclusions} from "./lib/connective-owner-activation-policy.mjs";
import {assessAuthenticatedCatalogue} from "./validate-connective-authenticated-catalogue.mjs";
const hash=b=>createHash("sha256").update(b).digest("hex");
const pin="ad6e4a2f389026ed431242d57f427cc23cd959c807811b372fbf85dc72698e83";
const positive=n=>Number.isSafeInteger(n)&&n>0;
export function readPinnedCommercialRegister(bytes,sourceReferences){
 assert(Buffer.isBuffer(bytes)&&hash(bytes)===pin,"Exact reviewed private register required");
 const d=JSON.parse(bytes);
 assert(d.schema==="novapharm.connective.commercial-confirmation-intake.v1"&&d.agreementId===policy.agreementId&&
 d.batchId===policy.commercialConfirmationBatch&&d.sourceDocumentSha256===policy.commercialConfirmationDocumentSha256&&
 d.productionAuthorized===false&&d.rows.length===policy.paymentActivationScope,"Commercial register mismatch");
 const source=new Set(sourceReferences.map(r=>r.ean));
 const allowed=new Set([...source].filter(g=>!exclusions.includes(g)));
 assert(source.size===policy.catalogueScope&&allowed.size===policy.paymentActivationScope&&
 Array.isArray(d.excludedGtins)&&d.excludedGtins.length===exclusions.length&&new Set(d.excludedGtins).size===exclusions.length&&d.excludedGtins.every(g=>exclusions.includes(g)),"Scope mismatch");
 for(const r of d.rows){
   assert(validGtin(r.gtin)&&allowed.delete(r.gtin)&&r.novapharmSku==="NP-CP-"+r.gtin&&
     positive(r.declaredWholesaleMinor)&&positive(r.declaredCaseUnits)&&r.currency==="GBP"&&
     r.productionAuthorized===false,"Invalid commercial row");
 }
 assert(allowed.size===0,"Missing commercial rows");
 return d;
}
export function reconcileRenewalDrafts(register,snapshot,catalogue,now=Math.floor(Date.now()/1000),authenticatedInput=null){
 assert(register?.productionAuthorized===false&&Array.isArray(register.rows),"Commercial register required");
 const captured=Date.parse(snapshot?.capturedAt)/1000;
 assert(snapshot?.coverageComplete===true&&snapshot.region==="eu-north-1"&&snapshot.table==="novapharm-production-nutraxin-payment-ledger"&&
 Number.isFinite(captured)&&captured<=now&&now-captured<=300&&Array.isArray(snapshot.rows),"Fresh complete private snapshot required");
 const previous=new Map();
 for(const r of snapshot.rows){
  const sku=r.sk?.S;
  assert(r.pk?.S==="RETAIL#APPROVED"&&typeof sku==="string"&&sku.startsWith("NP-CP-")&&validGtin(sku.slice(6))&&!previous.has(sku),"Invalid snapshot identity");
  const old=JSON.parse(r.offerJson.S);
  assert(old.sku===sku&&old.gtin===sku.slice(6),"Snapshot offer identity mismatch");
  previous.set(sku,{old,hash:hash(r.offerJson.S)});
 }
 const publicRows=new Map(catalogue.map(x=>[x.ean,x]));
 assert(publicRows.size===catalogue.length,"Duplicate public identity");
 let verified=new Map(),validUntil=null;
 if(authenticatedInput){
   const report=assessAuthenticatedCatalogue({...authenticatedInput,approvedCatalogue:catalogue,now});
   const batch=JSON.parse(authenticatedInput.payload.toString("utf8"));
   assert(batch.batchId===register.batchId,"Authenticated batch does not match commercial register");
   const rows=new Map(batch.rows.map(r=>[r.gtin,r]));
   verified=new Map(report.rows.filter(r=>r.status==="supplier_evidence_candidate").map(r=>[r.gtin,{assessment:r,row:rows.get(r.gtin)}]));
   validUntil=report.validUntil;
 }
 const seen=new Set();
 const rows=register.rows.map(r=>{
  assert(validGtin(r.gtin)&&!seen.has(r.gtin)&&!exclusions.includes(r.gtin)&&r.novapharmSku==="NP-CP-"+r.gtin&&positive(r.declaredWholesaleMinor),"Invalid scoped commercial row");
  seen.add(r.gtin);
  const p=publicRows.get(r.gtin),prior=previous.get(r.novapharmSku),old=prior?.old;
  const reasons=[];
  if(!p||p.identityConfirmed!==true||p.imageRightsConfirmed!==true||p.publicListingApproved!==true)reasons.push("public catalogue qualification");
  if(!old)reasons.push("new offer admission required");
  else {
   if(!p||!["name","brand","category","pack","productClass","image"].every(k=>p[k]===old[k]))reasons.push("prior offer identity differs");
   if(!positive(old.expiresAt)||old.expiresAt>captured||old.orderingEnabled!==true||old.supplyModel!=="supplier_backed"||old.supplierBackedOrdering!==true)reasons.push("prior offer not eligible for expired renewal");
   if(!["identityConfirmed","imageRightsConfirmed","ukRetailApproved","priceApproved","vatTreatmentVerified","fulfilmentVerified","sellerDeliveryCommitment","labelInformationVerified","orderingCapacityOnly"].every(k=>old[k]===true)||old.stockVerified!==false)reasons.push("prior evidence flags incomplete");
   if(!positive(old.netMinor)||old.netMinor<=r.declaredWholesaleMinor||![0,500,2000].includes(old.vatBasisPoints)||old.grossMinor!==old.netMinor+Math.floor((old.netMinor*old.vatBasisPoints+5000)/10000))reasons.push("retail price or VAT reconciliation");
  }
  const auth=verified.get(r.gtin);
  const structuralReasons=[...reasons];
  if(!auth)reasons.push("authenticated supplier evidence required");
  else if(auth.row.wholesaleMinor!==r.declaredWholesaleMinor||auth.row.vatBasisPoints!==old?.vatBasisPoints||
   auth.row.supplierSku!==r.declaredOrderingIdentifier||auth.row.dispatchBusinessDays>policy.targetDispatchBusinessDays||
   (old&&auth.row.issuedAt<=old.expiresAt)||now-auth.row.issuedAt>=48*3600)reasons.push("authenticated commercial or freshness mismatch");
  const capacity=auth?Math.min(auth.assessment.maxOwnerOrderCapacity,r.declaredAvailabilityUnits,old?.availableQuantity??0):0;
  if(auth&&!positive(capacity))reasons.push("confirmed capacity unavailable");
  return {gtin:r.gtin,sku:r.novapharmSku,stage:!old?(p?"new_approved_listing_admission":"public_catalogue_qualification_required"):"expired_offer_restoration_candidate",
   historicalPriceReconciled:!!old&&structuralReasons.length===0,priorOfferSha256:prior?.hash??null,
   retailNetMinor:old?.netMinor??null,retailGrossMinor:old?.grossMinor??null,vatBasisPoints:old?.vatBasisPoints??null,
   declaredWholesaleMinor:r.declaredWholesaleMinor,marginMinor:old?old.netMinor-r.declaredWholesaleMinor:null,
   verifiedCapacity:capacity,authenticatedSupplierCandidate:reasons.length===0,
   candidateExpiry:reasons.length===0?Math.min(validUntil,auth.row.expiresAt,auth.row.issuedAt+48*3600,policy.contractualApprovalExpiry):null,
   reasons,productionAuthorized:false};
 });
 return {mode:"private_reconciliation_only",rows,prepared:rows.filter(r=>r.historicalPriceReconciled).length,
 authenticatedCandidates:rows.filter(r=>r.authenticatedSupplierCandidate).length,
 productionAuthorized:false,next:"Separate current retail, statutory VAT, fulfilment and release evidence; use existing guarded preflight and executor"};
}
