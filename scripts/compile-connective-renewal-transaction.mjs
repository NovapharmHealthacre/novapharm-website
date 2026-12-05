// Private transaction compiler only: no AWS client, invocation or deployment path.
import {createHash,createPublicKey,verify,sign,generateKeyPairSync} from "node:crypto";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {prepareOffers} from "./prepare-connective-retail-offers.mjs";
import {planExpiryRenewal} from "./plan-connective-expiry-renewal.mjs";
const TABLE="novapharm-production-nutraxin-payment-ledger",REGION="eu-north-1";
const hash=x=>createHash("sha256").update(x).digest("hex");
const json=x=>JSON.stringify(x);
const must=(ok,msg)=>{if(!ok)throw Error(msg)};
const seconds=x=>Number.isSafeInteger(x)&&x>0;
const stamp=x=>{
 if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x))return NaN;
 const milliseconds=Date.parse(x);
 return Number.isFinite(milliseconds)&&new Date(milliseconds).toISOString()===x.slice(0,-1)+".000Z"?milliseconds/1000:NaN;
};
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
function compute({snapshot,intake,catalogue,root,scope},now){
 must(seconds(now)&&scope?.region===REGION&&scope.table===TABLE&&/^\d{12}$/.test(scope.account??"")&&/^[a-f0-9]{40}$/.test(scope.sourceHead??"")&&uuid(scope.requestId),"Invalid deployment scope");
 must(snapshot?.coverageComplete===true&&snapshot.account===scope.account&&snapshot.region===REGION&&snapshot.table===TABLE&&seconds(snapshot.observedAt)&&snapshot.observedAt<=now&&now-snapshot.observedAt<=300,"Fresh complete source snapshot required");
 must(Array.isArray(intake?.records)&&intake.records.length>=1&&intake.records.length<=25,"Reviewed intake must contain 1–25 records");
 for(const rec of intake.records){
  // The underlying admission helper permits a small future-clock tolerance and
  // Date.parse normalization. Independent renewal review must bind real, current
  // calendar instants for every time-stamped approval, not only supplier evidence.
  for(const k of ["retailAuthority","retailPrice","vat"]){
   const t=stamp(rec?.evidence?.[k]?.observedAt);
   must(Number.isFinite(t)&&t<=now&&now-t<=30*86400,"Current exact calendar retail approval required");
  }
  for(const k of ["fulfilment","ordering","sellerDelivery"]){
   const e=rec.evidence?.[k],t=stamp(e?.observedAt);
   must(e?.confirmed===true&&Number.isFinite(t)&&t<=now&&now-t<=48*3600&&rec.expiresAt<=t+31*86400,"Fresh supplier and seller fulfilment evidence required");
  }
 }
 const evidenceDeadline=Math.min(...intake.records.flatMap(rec=>["fulfilment","ordering","sellerDelivery"].map(k=>stamp(rec.evidence[k].observedAt)+48*3600)));
 const prepared=prepareOffers(intake.records,catalogue,root,now*1000);
 const plan=planExpiryRenewal(snapshot,prepared,now);
 const current=new Map(snapshot.rows.map(x=>[x.sk.S,x.offerJson.S]));
 const changes=prepared.offers.map(x=>{
  const before=current.get(x.sk.S),after=x.offerJson.S;
  return {sku:x.sk.S,before,after,beforeHash:hash(before),afterHash:hash(after)};
 }).sort((a,b)=>a.sku.localeCompare(b.sku));
 const binding={schema:"novapharm.connective-expiry-renewal.v1",account:scope.account,region:REGION,table:TABLE,sourceHead:scope.sourceHead,requestId:scope.requestId,snapshotObservedAt:snapshot.observedAt,evidenceHash:hash(json(intake)),changes:changes.map(({sku,beforeHash,afterHash})=>({sku,beforeHash,afterHash}))};
 const evidenceValidUntil=Math.min(snapshot.observedAt+300,evidenceDeadline,...plan.expiryOnlyCandidates.map(x=>x.currentExpiry));
 must(seconds(evidenceValidUntil)&&evidenceValidUntil>now,"Renewal evidence or existing offer expires before execution");
 return {binding,changes,plan,evidenceValidUntil};
}
export function prepareRenewalReview(input,now=Math.floor(Date.now()/1000)){
 const {binding,plan,evidenceValidUntil}=compute(input,now);
 return {binding,bindingHash:hash(json(binding)),expiryOnlyCandidates:plan.expiryOnlyCandidates,evidenceValidUntil,writeAuthorized:false};
}
// Trusted keys must be provisioned by an independent deployment authority outside this module.
// This compiler is not an authentication boundary if the caller controls the trust store.
export function compileRenewalTransaction(input,trust,approval,now=Math.floor(Date.now()/1000)){
 const {binding,changes,evidenceValidUntil}=compute(input,now);
 const bindingHash=hash(json(binding));
 must(trust?.account===binding.account&&trust.sourceHead===binding.sourceHead&&trust.region===REGION&&trust.table===TABLE,"Trusted scope mismatch");
 must(approval?.bindingHash===bindingHash&&seconds(approval.issuedAt)&&seconds(approval.expiresAt)&&approval.issuedAt<=now&&now-approval.issuedAt<=1800&&approval.expiresAt>now&&approval.expiresAt<=approval.issuedAt+1800,"Stale or mismatched approval");
 const message=role=>json({schema:"novapharm.renewal-approval.v1",role,bindingHash,issuedAt:approval.issuedAt,expiresAt:approval.expiresAt});
 const roles=["supplierFulfilment","independentRelease"];
 const fingerprints=new Set();
 for(const role of roles){
  const key=createPublicKey(trust[role+"PublicKey"]);
  must(key.asymmetricKeyType==="ed25519","Ed25519 key required");
  fingerprints.add(hash(key.export({type:"spki",format:"der"})));
  const sig=approval[role+"Signature"];
  must(typeof sig==="string"&&/^[A-Za-z0-9+/]{86}==$/.test(sig)&&verify(null,Buffer.from(message(role)),key,Buffer.from(sig,"base64")),"Independent signature denied");
 }
 must(fingerprints.size===2,"Distinct trusted signers required");
 const validUntil=Math.min(approval.expiresAt,evidenceValidUntil);
 must(validUntil>now,"Renewal execution window expired");
 const audit={executionValidUntil:validUntil,schema:binding.schema,requestId:binding.requestId,bindingHash,evidenceHash:binding.evidenceHash,sourceHead:binding.sourceHead,changes:binding.changes,approvedUntil:approval.expiresAt,signerFingerprints:[...fingerprints].sort()};
 const TransactItems=changes.map(x=>({Update:{TableName:TABLE,Key:{pk:{S:"RETAIL#APPROVED"},sk:{S:x.sku}},UpdateExpression:"SET offerJson = :after",ConditionExpression:"attribute_exists(pk) AND attribute_exists(sk) AND offerJson = :before",ExpressionAttributeValues:{":before":{S:x.before},":after":{S:x.after}}}}));
 TransactItems.push({Put:{TableName:TABLE,Item:{pk:{S:"WMS#OFFER-RENEWAL-AUDIT"},sk:{S:binding.requestId},revisionJson:{S:json(audit)}},ConditionExpression:"attribute_not_exists(pk) AND attribute_not_exists(sk)"}});
 return {mode:"private_transaction_candidate_only",region:REGION,account:binding.account,validUntil,ClientRequestToken:binding.requestId,TransactItems,bindingHash,executed:false,productionAuthorized:false};
}
function selfTest(){
 const root=mkdtempSync(join(tmpdir(),"np-renewal-test-"));
 try{
  const now=1796385600,g="5021265251858",sku="NP-CP-"+g,image="/assets/media/products/connective/"+g+"/front-800.webp",raw=Buffer.from("RIFF1234WEBPfixture");
  mkdirSync(dirname(join(root,image.slice(1))),{recursive:true});writeFileSync(join(root,image.slice(1)),raw);
  const p={ean:g,name:"Fixture",brand:"Fixture",category:"Vitamins",pack:"30ml",productClass:"food_supplement",image,identityConfirmed:true,imageRightsConfirmed:true,publicListingApproved:true};
  const evidence=Object.fromEntries(["retailAuthority","retailPrice","vat","stock","fulfilment","sellerDelivery","ordering"].map(k=>[k,{confirmed:true,reference:"synthetic-"+k,reviewedBy:"Synthetic reviewer",observedAt:new Date((now-60)*1000).toISOString().replace(".000Z","Z")}]));
  const rec={gtin:g,sku,name:p.name,brand:p.brand,category:p.category,pack:p.pack,productClass:p.productClass,image,imageSha256:hash(raw),availableQuantity:4,netMinor:500,grossMinor:600,vatBasisPoints:2000,expiresAt:now+7200,supplyModel:"supplier_backed",evidence};
  const old=prepareOffers([{...rec,expiresAt:now+3600}],[p],root,now*1000).offers;
  const scope={account:"123456789012",region:REGION,table:TABLE,sourceHead:"a".repeat(40),requestId:"12345678-1234-4123-8123-123456789012"};
  const input={snapshot:{account:scope.account,region:REGION,table:TABLE,observedAt:now-30,coverageComplete:true,rows:old},intake:{records:[rec]},catalogue:[p],root,scope};
  const calendarNow=Date.parse("2026-12-01T12:00:00Z")/1000;
  const calendarEvidence=Object.fromEntries(Object.entries(evidence).map(([key,value])=>[key,{...value,observedAt:"2026-12-01T11:59:00Z"}]));
  const calendarRecord={...rec,expiresAt:calendarNow+7200,evidence:calendarEvidence};
  const calendarInput={...input,snapshot:{...input.snapshot,observedAt:calendarNow-30,rows:prepareOffers([{...calendarRecord,expiresAt:calendarNow+3600}],[p],root,calendarNow*1000).offers},intake:{records:[calendarRecord]}};
  assert.equal(prepareRenewalReview(calendarInput,calendarNow).writeAuthorized,false);
  for(const observedAt of ["2026-11-31T12:00:00Z","2026-11-30T24:00:00Z"]){
   const malformed={...calendarRecord,evidence:{...calendarEvidence,fulfilment:{...calendarEvidence.fulfilment,observedAt}}};
   assert.throws(()=>prepareRenewalReview({...calendarInput,intake:{records:[malformed]}},calendarNow),/Fresh supplier and seller fulfilment evidence required/);
  }
  for(const key of ["retailAuthority","retailPrice","vat"]){
   for(const observedAt of ["2026-11-31T12:00:00Z","2026-12-01T12:01:00Z"]){
    const malformed={...calendarRecord,evidence:{...calendarEvidence,[key]:{...calendarEvidence[key],observedAt}}};
    assert.throws(()=>prepareRenewalReview({...calendarInput,intake:{records:[malformed]}},calendarNow),/Current exact calendar retail approval required/);
   }
  }
  for(const records of [[],Array(26).fill(calendarRecord)])assert.throws(()=>prepareRenewalReview({...calendarInput,intake:{records}},calendarNow),/1–25 records/);
  const a=generateKeyPairSync("ed25519"),b=generateKeyPairSync("ed25519");
  const pem=k=>k.publicKey.export({type:"spki",format:"pem"});
  const trust={...scope,supplierFulfilmentPublicKey:pem(a),independentReleasePublicKey:pem(b)};
  const bindingHash=prepareRenewalReview(input,now).bindingHash;
  const approval={bindingHash,issuedAt:now-10,expiresAt:now+600};
  for(const [role,k] of [["supplierFulfilment",a],["independentRelease",b]])approval[role+"Signature"]=sign(null,Buffer.from(json({schema:"novapharm.renewal-approval.v1",role,bindingHash,issuedAt:approval.issuedAt,expiresAt:approval.expiresAt})),k.privateKey).toString("base64");
  const tx=compileRenewalTransaction(input,trust,approval,now);
  assert.equal(tx.validUntil,now+270);
  assert.equal(prepareRenewalReview(input,now).evidenceValidUntil,now+270);
  assert.equal(JSON.parse(tx.TransactItems[1].Put.Item.revisionJson.S).executionValidUntil,tx.validUntil);
  assert.throws(()=>compileRenewalTransaction(input,trust,approval,now+270));
  const nearExpiry={...input,snapshot:{...input.snapshot,rows:prepareOffers([{...rec,expiresAt:now+45}],[p],root,now*1000).offers}};
  assert.equal(prepareRenewalReview(nearExpiry,now).evidenceValidUntil,now+45);
  assert.equal(tx.TransactItems.length,2);assert.equal(tx.executed,false);assert.equal(tx.productionAuthorized,false);
  assert.equal(tx.TransactItems[0].Update.ExpressionAttributeValues[":before"].S,old[0].offerJson.S);
  assert.equal(JSON.parse(tx.TransactItems[0].Update.ExpressionAttributeValues[":after"].S).expiresAt,rec.expiresAt);
  assert.equal(tx.TransactItems[1].Put.Item.pk.S,"WMS#OFFER-RENEWAL-AUDIT");
  for(const f of [
   ()=>compileRenewalTransaction(input,trust,{...approval,bindingHash:"b".repeat(64)},now),
   ()=>compileRenewalTransaction(input,trust,{...approval,independentReleaseSignature:approval.supplierFulfilmentSignature},now),
   ()=>compileRenewalTransaction(input,{...trust,account:"000000000000"},approval,now),
   ()=>compileRenewalTransaction(input,{...trust,independentReleasePublicKey:pem(a)},approval,now),
   ()=>compileRenewalTransaction(input,trust,approval,now+601),
   ()=>compileRenewalTransaction({...input,snapshot:{...input.snapshot,observedAt:now-301}},trust,approval,now),
   ()=>compileRenewalTransaction({...input,intake:{records:[{...rec,availableQuantity:5}]}},trust,approval,now),
   ()=>compileRenewalTransaction({...input,intake:{records:[{...rec,evidence:{...evidence,fulfilment:{...evidence.fulfilment,observedAt:"2026-01-01T00:00:00Z"}}}]}},trust,approval,now)
  ])assert.throws(f);
  console.log("Guarded renewal compiler: transaction shape, bounded validity and denial cases passed");
 }finally{rmSync(root,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.length!==3||process.argv[2]!=="--self-test")throw Error("No live execution CLI is provided");
 selfTest();
}
