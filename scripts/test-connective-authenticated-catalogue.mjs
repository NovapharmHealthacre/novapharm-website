import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign,createHash} from "node:crypto";
import {assessAuthenticatedCatalogue,assessOwnerRelease} from "./validate-connective-authenticated-catalogue.mjs";
const now=1796724000,sha=b=>createHash("sha256").update(b).digest("hex");
function fixture(method="B"){
  const keys=Object.fromEntries(["feed","platform","owner"].map(k=>[k,generateKeyPairSync("ed25519")]));
  const pub=k=>keys[k].publicKey.export({type:"spki",format:"pem"});
  const signed=(k,b)=>sign(null,b,keys[k].privateKey).toString("base64");
  const trust={agreementId:"NPH-CP-MSA-2026-001",agreementVersion:"1.1",agreementExecutionVerified:true,supplierAuthorityVerified:true,
    agreementVerificationReference:"synthetic-only",revocationCheckedAt:now-10,revokedBatchIds:[],revokedCredentialIds:[],
    supplierIssuer:"fixture-supplier",feedCredentialId:"feed1",feedPublicKey:pub("feed"),platformVerifierCredentialId:"platform1",
    platformProvider:"fixture-platform",supplierCorporateEmail:"fixture@example.invalid",platformVerifierPublicKey:pub("platform"),
    ownerPrincipal:"NovapharmHealthacre",ownerAuthorityVerified:true,ownerAuthorityReference:"synthetic-only",ownerReleasePublicKey:pub("owner")};
  const r={rowId:"row1",supplierSku:"supplier1",gtin:"5021265251858",brand:"Fixture",name:"Fixture product",pack:"30ml",unit:"bottle",
    wholesaleMinor:300,currency:"GBP",vatBasisPoints:2000,moq:1,chargesMinor:0,availability:"available_to_promise",confirmedUnits:30,
    dispatchBusinessDays:3,fulfilmentRoute:"novapharm",territory:"UK",channels:["novapharm_owned_retail"],restrictions:[],
    complianceReference:"fixture",rightsReference:"fixture",issuedAt:now-20,expiresAt:now+1000,revoked:false,supersedes:null,productClass:"food_supplement"};
  const batch={schema:"novapharm.connective.supplier-catalogue.v1",agreementId:trust.agreementId,issuer:trust.supplierIssuer,batchId:"batch1",
    catalogueVersion:"v1",issuedAt:now-20,expiresAt:now+1000,updateMode:"partial",rows:[r]};
  const approvedCatalogue=[{ean:r.gtin,brand:r.brand,name:r.name,pack:r.pack,productClass:r.productClass,identityConfirmed:true,imageRightsConfirmed:true,publicListingApproved:true}];
  function build(){
    const payload=Buffer.from(JSON.stringify(batch));
    let authentication={method,payloadSha256:sha(payload),issuer:trust.supplierIssuer,credentialId:method==="A"?"platform1":"feed1"};
    if(method==="A"){
      Object.assign(authentication,{provider:trust.platformProvider,signerEmail:trust.supplierCorporateEmail,envelopeId:"fixture-envelope",
        auditSha256:"a".repeat(64),verifiedAt:now-10,completed:true,signerAuthorityVerified:true,contentBindingVerified:true,revocationChecked:true});
      authentication.signature=signed("platform",Buffer.from(JSON.stringify({schema:"novapharm.connective.platform-verification.v1",receipt:authentication})));
    }else authentication.signature=signed("feed",payload);
    return {payload,authentication,trust,approvedCatalogue,now};
  }
  function owner(report){
    const decision={ownerPrincipal:trust.ownerPrincipal,payloadSha256:report.payloadSha256,batchId:report.batchId,
      scope:"internal_commercial_review_only",issuedAt:now-1,expiresAt:now+300,rows:report.rows.map(({rowId,rowSha256})=>({rowId,rowSha256}))};
    return {...decision,signature:signed("owner",Buffer.from(JSON.stringify({schema:"novapharm.connective.owner-batch-review.v1",decision})))};
  }
  return {build,batch,trust,approvedCatalogue,owner};
}
test("both authenticated catalogue methods bind exact bytes; separate owner review never authorizes production",()=>{
  for(const method of ["A","B"]){
    const f=fixture(method),input=f.build(),report=assessAuthenticatedCatalogue(input);
    assert.equal(report.candidates,1);assert.equal(report.productionAuthorized,false);
    const owner=f.owner(report);assert.equal(assessOwnerRelease(input,owner,now).ownerReviewCount,1);
    assert.throws(()=>assessOwnerRelease(input,{...owner,payloadSha256:"0".repeat(64)},now));
    assert.throws(()=>assessAuthenticatedCatalogue({...input,payload:Buffer.concat([input.payload,Buffer.from(" ")])}));
    assert.throws(()=>assessAuthenticatedCatalogue({...input,authentication:{...input.authentication,signature:""}}));
    assert.throws(()=>assessAuthenticatedCatalogue({...input,trust:{...input.trust,revokedBatchIds:["batch1"]}}));
    assert.throws(()=>assessAuthenticatedCatalogue({...input,trust:{...input.trust,agreementExecutionVerified:false}}));
    assert.throws(()=>assessAuthenticatedCatalogue({...input,trust:{...input.trust,revocationCheckedAt:now-3601}}));
    assert.throws(()=>assessOwnerRelease({...input,trust:{...input.trust,ownerReleasePublicKey:method==="A"?input.trust.platformVerifierPublicKey:input.trust.feedPublicKey}},owner,now));
  }
});
test("row failures stay held, duplicate identity and missing authentication fail closed; omissions never renew",()=>{
  const f=fixture();
  f.batch.rows.push({...f.batch.rows[0],rowId:"row2",supplierSku:"supplier2",gtin:"1234567890123",confirmedUnits:0,productClass:"medicine"});
  let input=f.build(),report=assessAuthenticatedCatalogue(input);
  assert.equal(report.requested,2);assert.equal(report.candidates,1);assert.equal(report.rows[1].status,"held");
  assert.throws(()=>assessOwnerRelease(input,f.owner(report),now));
  f.batch.updateMode="full";assert.equal(assessAuthenticatedCatalogue(f.build()).requiresFullReconciliation,true);
  f.batch.rows[1].gtin=f.batch.rows[0].gtin;assert.throws(()=>assessAuthenticatedCatalogue(f.build()));
});
test("entire catalogue is not constrained by brand or previous priority scope",()=>{
  const f=fixture(),row=f.batch.rows[0],p=f.approvedCatalogue[0];
  f.batch.rows=Array.from({length:395},(_,i)=>({...row,rowId:"r"+i,supplierSku:"s"+i,gtin:String(1000000000000+i),brand:"Brand "+i}));
  f.approvedCatalogue.splice(0,1,...f.batch.rows.map(r=>({...p,ean:r.gtin,brand:r.brand})));
  const input=f.build(),report=assessAuthenticatedCatalogue(input);
  assert.equal(report.candidates,395);assert.equal(assessOwnerRelease(input,f.owner(report),now).ownerReviewCount,395);
});

test("owner ceiling never invents supply or extends current authenticated evidence",()=>{
 const f=fixture();
 f.batch.rows[0].confirmedUnits=5000;
 let report=assessAuthenticatedCatalogue(f.build());
 assert.equal(report.rows[0].maxOwnerOrderCapacity,1000);
 assert.equal(report.contractualApprovalExpiry,1859327999);
 f.batch.rows[0].confirmedUnits=17;
 report=assessAuthenticatedCatalogue(f.build());
 assert.equal(report.rows[0].maxOwnerOrderCapacity,17);
 f.batch.rows[0].confirmedUnits=0;
 report=assessAuthenticatedCatalogue(f.build());
 assert.equal(report.rows[0].maxOwnerOrderCapacity,0);
 assert.equal(report.candidates,0);
 const late=1859327999-3600;
 f.batch.rows[0].confirmedUnits=17;
 f.trust.revocationCheckedAt=late-1;
 f.batch.issuedAt=late-20;f.batch.expiresAt=1859327999;
 f.batch.rows[0].issuedAt=late-20;f.batch.rows[0].expiresAt=1859327999;
 assert.equal(assessAuthenticatedCatalogue({...f.build(),now:late}).candidates,1);
 f.batch.expiresAt=1859328000;f.batch.rows[0].expiresAt=1859328000;
 assert.throws(()=>assessAuthenticatedCatalogue({...f.build(),now:late}));
});

test("owner excluded references stay held even with otherwise qualified signed evidence",()=>{
 const f=fixture();
 const excluded="4030300023108";
 f.batch.rows[0].gtin=excluded;
 f.approvedCatalogue[0].ean=excluded;
 const input=f.build(),report=assessAuthenticatedCatalogue(input);
 assert.equal(report.candidates,0);
 assert.equal(report.rows[0].maxOwnerOrderCapacity,0);
 assert(report.rows[0].reasons.includes("owner payment scope exclusion"));
 assert.throws(()=>assessOwnerRelease(input,f.owner(report),now));
});

test("returned commercial confirmation binds exact reduced scope without authenticating supplier evidence",async()=>{
 const {CONNECTIVE_OWNER_POLICY:p,CONNECTIVE_PAYMENT_SCOPE_EXCLUSIONS:e}=await import("./lib/connective-owner-activation-policy.mjs");
 const {readFileSync}=await import("node:fs");
 const products=JSON.parse(readFileSync(new URL("../src/content/connective-source-references.json",import.meta.url),"utf8")).products;
 assert.equal(products.length,395);
 assert.equal(new Set(e).size,100);
 assert(e.every(g=>products.some(x=>x.ean===g)));
 assert.equal(products.filter(x=>!e.includes(x.ean)).length,p.paymentActivationScope);
 assert.equal(p.paymentActivationScope,295);
 assert.equal(p.commercialConfirmationReceived,true);
 assert.equal(p.externalSupplierAuthenticationProvided,false);
 assert.equal(p.productionAuthorizedByPolicyAlone,false);
 const f=fixture();
 f.batch.rows[0].gtin="4004148013010";
 f.approvedCatalogue[0].ean=f.batch.rows[0].gtin;
 assert.equal(assessAuthenticatedCatalogue(f.build()).candidates,0);
 const unsigned=fixture().build();
 delete unsigned.authentication.signature;
 assert.throws(()=>assessAuthenticatedCatalogue(unsigned));
});

test("handwritten signature alternative requires bilateral agreement, independent verification and exact payload binding",()=>{
 const f=fixture(),keys=generateKeyPairSync("ed25519");
 const input=f.build(),variation="b".repeat(64);
 f.trust.wetSignatureAlternative={bilateralVariationVerified:true,variationDocumentSha256:variation,
   variationVerificationReference:"synthetic-only",effectiveAt:now-100,verifierCredentialId:"wet-verifier",
   verifierPublicKey:keys.publicKey.export({type:"spki",format:"pem"})};
 const receipt={method:"C",payloadSha256:sha(input.payload),issuer:f.trust.supplierIssuer,
   credentialId:"wet-verifier",signerEmail:f.trust.supplierCorporateEmail,
   variationDocumentSha256:variation,signedDocumentSha256:"c".repeat(64),verificationRecordSha256:"d".repeat(64),
   supplierSignedAt:f.batch.issuedAt,verifiedAt:now-10,bothSignaturesVerified:true,signerAuthorityVerified:true,
   supplierConfirmationIndependentlyVerified:true,exactAnnexBindingVerified:true,deterministicPayloadMappingVerified:true,
   revocationChecked:true};
 const withReceipt=r=>({...input,authentication:{...r,signature:sign(null,Buffer.from(JSON.stringify({schema:"novapharm.connective.wet-signature-verification.v1",receipt:r})),keys.privateKey).toString("base64")}});
 const qualified=withReceipt(receipt);
 const report=assessAuthenticatedCatalogue(qualified);
 assert.equal(report.candidates,1);assert.equal(report.productionAuthorized,false);assert.equal(report.method,"C");
 assert.equal(assessOwnerRelease(qualified,f.owner(report),now).ownerReviewCount,1);
 for(const change of [{supplierConfirmationIndependentlyVerified:false},{bothSignaturesVerified:false},{deterministicPayloadMappingVerified:false},{exactAnnexBindingVerified:false},{variationDocumentSha256:"e".repeat(64)},{verifiedAt:now-3601},{supplierSignedAt:f.batch.issuedAt-1}]){
   assert.throws(()=>assessAuthenticatedCatalogue(withReceipt({...receipt,...change})));
 }
 assert.throws(()=>assessAuthenticatedCatalogue({...qualified,payload:Buffer.from(input.payload.toString()+" ")}));
 assert.throws(()=>assessAuthenticatedCatalogue({...qualified,authentication:{...qualified.authentication,signature:undefined}}));
 f.trust.wetSignatureAlternative.bilateralVariationVerified=false;
 assert.throws(()=>assessAuthenticatedCatalogue(qualified));
});

test("renewal bridge preserves historical prices without treating commercial confirmation as authentication",async()=>{
 const {readPinnedCommercialRegister,reconcileRenewalDrafts}=await import("./reconcile-connective-commercial-renewal.mjs");
 assert.throws(()=>readPinnedCommercialRegister(Buffer.from("{}"),[]),/Exact reviewed/);
 const f=fixture(),r=f.batch.rows[0],p={...f.approvedCatalogue[0],category:"Supplements",image:"/fixture.webp"};
 r.supplierSku=r.gtin; r.confirmedUnits=17;
 const sku="NP-CP-"+r.gtin;
 const commercial={productionAuthorized:false,batchId:f.batch.batchId,rows:[{gtin:r.gtin,novapharmSku:sku,
  declaredWholesaleMinor:r.wholesaleMinor,declaredOrderingIdentifier:r.gtin,declaredAvailabilityUnits:1000}]};
 const old={sku,gtin:r.gtin,name:p.name,brand:p.brand,pack:p.pack,category:p.category,image:p.image,productClass:p.productClass,
  expiresAt:now-100,netMinor:400,grossMinor:480,vatBasisPoints:2000,availableQuantity:12,
  orderingEnabled:true,supplyModel:"supplier_backed",supplierBackedOrdering:true,stockVerified:false};
 for(const k of ["identityConfirmed","imageRightsConfirmed","ukRetailApproved","priceApproved","vatTreatmentVerified","fulfilmentVerified","sellerDeliveryCommitment","labelInformationVerified","orderingCapacityOnly"])old[k]=true;
 const snapshot={region:"eu-north-1",table:"novapharm-production-nutraxin-payment-ledger",coverageComplete:true,
  capturedAt:new Date(now*1000).toISOString(),rows:[{pk:{S:"RETAIL#APPROVED"},sk:{S:sku},offerJson:{S:JSON.stringify(old)}}]};
 const run=(auth=null)=>reconcileRenewalDrafts(commercial,snapshot,[p],now,auth);
 let report=run();
 assert.equal(report.prepared,1);assert.equal(report.authenticatedCandidates,0);assert.equal(report.rows[0].verifiedCapacity,0);
 assert.equal(report.rows[0].retailGrossMinor,480);assert.equal(report.rows[0].marginMinor,100);
 report=run(f.build());
 assert.equal(report.authenticatedCandidates,1);assert.equal(report.rows[0].verifiedCapacity,12);
 assert.equal(report.productionAuthorized,false);assert.equal(report.rows[0].productionAuthorized,false);
 r.wholesaleMinor++;assert.equal(run(f.build()).authenticatedCandidates,0);r.wholesaleMinor--;
 r.dispatchBusinessDays=4;assert.equal(run(f.build()).authenticatedCandidates,0);r.dispatchBusinessDays=3;
 r.issuedAt=now-110;f.batch.issuedAt=now-120;assert.equal(run(f.build()).authenticatedCandidates,0);
 snapshot.capturedAt=new Date((now-301)*1000).toISOString();assert.throws(()=>run());
 snapshot.capturedAt=new Date(now*1000).toISOString();
 commercial.rows[0].gtin="4004148013010";commercial.rows[0].novapharmSku="NP-CP-4004148013010";assert.throws(()=>run());
});
