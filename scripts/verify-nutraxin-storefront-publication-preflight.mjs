import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {gitBlobSha, REVIEWED_CONTACT_BLOBS} from "./verify-public-branding-only-release.mjs";

// A source-only preflight. It never grants production authority or invokes a publisher.
// A later independently reviewed release gate must verify actual CI, legal review,
// live artifact boundaries, Contact readback and deployment provenance.
export const APPROVAL_PATH="config/retail/approved-nutraxin-storefront-preflight-20261203.json";
const REVIEWED="cbe5412e1b4b80762dca245cb7acc7fd2243a048";
const FINAL="d85086e0e03402029fb7821d68c343d29fade8c6";
const PARENT="ff84c08470d04a9b4b0c0e6c18412cd381dd7743";
const MERGE="fdaaad30032bdb978ef531a31f1bcb1c02edbca2";
// Reconcile only against the explicitly inspected protected main revision.
// Inherited main changes are not candidate paths; protected historical blob pins still apply.
const VALIDATION_BASE="edc7b536d2d655a53aa18a83592e2c9a679a1091";
const SCOPE="existing-nutraxin-storefront-delivery-disclosure-only";
const PRECHECK_PATHS=[".github/workflows/nutraxin-storefront-publication-preflight.yml","config/retail/approved-nutraxin-storefront-preflight-20261203.json","scripts/test-nutraxin-storefront-publication-preflight.mjs","scripts/verify-nutraxin-storefront-publication-preflight.mjs"];
const PINNED_REVIEWED={
  "assets/js/nutraxin-retail-store.js": "4294e6095e1abb73036256fb7b79ce9b516c46ad",
  "legal/terms/index.html": "6ddc486901e42db0d41edbd7a2ccde6427e78222",
  "products/index.html": "b4299930e6a472af14bf9cb756a7a6948f40bbaa",
  "products/nutraxin/artoflex-90-tablets/index.html": "d86eaeb02d3172136f1c5bfc4405711683e88e6a",
  "products/nutraxin/collagen-complex-90-tablets/index.html": "8523bc989e9fb57cf7a0365eade96c8ab8b7ba20",
  "products/nutraxin/collagen-gold-30-sachets/index.html": "3d0268e115d9ce02b21a1f0e182ac227225cc208",
  "products/nutraxin/collagen-gold-30-tablets/index.html": "38c39e158693fc7745cf5e8fc7da237a298ab520",
  "products/nutraxin/collagen/index.html": "4c5da134760379a2c6b802195ee99c1a4c323c5e",
  "products/nutraxin/index.html": "8c20c24fabc9875737df42e9c79bdea5937b9f91",
  "products/nutraxin/l-carnitine-60-tablets/index.html": "4b74b5fe8a0ddc57b1807e57701dacc581540464",
  "products/nutraxin/magnesium-complex-60-tablets/index.html": "14635eb1b7cc2553c0232a474fab1e841b49ae32",
  "products/nutraxin/magnesium-daily-60-tablets/index.html": "0145fe7c442ec171af403919895ca4e1846d59da",
  "products/nutraxin/magnesium/index.html": "bcd32d082225db6ada29ceeabbdc2b888051d2f3",
  "products/nutraxin/mens-multivitamin-complex-60-tablets/index.html": "14d34b93cac75f4ac8a6e29623af9504c2102c2e",
  "products/nutraxin/multivitamin-mineral-energy-60-tablets/index.html": "549825ea3b02d73db2fd99aea32ac4d08df035e2",
  "products/nutraxin/multivitamins/index.html": "29f1542c72e069bf4147cb59217eeaf85275d9e5",
  "products/nutraxin/vitamin-b12-60-sublingual-tablets/index.html": "f4f0f562b0a95e26efdca125f4520aa2e6332afa",
  "products/nutraxin/vitamin-c-1000mg-30-tablets/index.html": "b23296d6d7bc89dac07f15db2045226949990cf8",
  "products/nutraxin/vitamin-c-500mg-chewable-30-tablets/index.html": "fbc715f63938d16fb52b53dbf5fbf98798b34a1c",
  "products/nutraxin/vitamin-c/index.html": "1bf9a35c4aa839d9f276177f3470b23091d41c85",
  "products/nutraxin/vitamin-d/index.html": "2a505157b15cdc9d162ff8c9d9f852b2d36d87eb",
  "products/nutraxin/vitamin-d3-120-tablets/index.html": "6bbb0f1bfe7c8e838c34863d53863cb66f537b0c",
  "products/nutraxin/vitamin-d3-k2-120-tablets/index.html": "c268a52a3d56604189fc741fc7505b529a274ba3",
  "products/nutraxin/vitamin-d3-k2-spray-30ml/index.html": "0ddd7f9c6b8e7c1061b5ba98f9be08f37c643e9a",
  "products/nutraxin/vitamin-d3-spray-30ml/index.html": "7f259540e2affe6260c1482a0395a3b358b3bdbb",
  "products/nutraxin/vitamin-max-15-effervescent-tablets/index.html": "4cffb68aa0e9d0ffdb4b50421bcd76444d44e6e6",
  "products/nutraxin/vitamin-max-60-tablets/index.html": "5ea0d0f1eee9cf2c8e433523097e7710b123b5ec",
  "products/nutraxin/womens-multivitamin-complex-60-tablets/index.html": "cb0b9072d7d9871238419a3b9ece648bf9788341",
  "scripts/apply-corporate-product-discipline.mjs": "135bf05edf54460feb987e5c8580cba8af7fd1f8",
  "scripts/apply-products-editorial.mjs": "ae200c18128f7c1fb917c72ea70cfb3d36429730",
  "scripts/build-public-pages.mjs": "27e81e96faecd2e64f52ecd4c02657f557254682",
  "scripts/generate-nutraxin-shopping.mjs": "83c89efcd5c77e4d0dfd13fcc1f3751d6855163d",
  "scripts/nutraxin-delivery-disclosure.mjs": "04467f2e1211faafb14cc2fcab2b91b94dfafeaf",
  "scripts/programme/validate-products-experience.mjs": "1b447fd1e6e313b3820ef29b912d032314a96ae3",
  "scripts/test-nutraxin-merchant.mjs": "d4e4b1df1131496ead16886525b330d68d95117c",
  "scripts/test-nutraxin-retail-store.mjs": "64bf105b4ffe340cfde6457c8bede2237995e6b8",
  "scripts/test-nutraxin-showcase.mjs": "201726fc0e02638de63125886d6b856780d48e92",
  "scripts/test-public-pages-browser.mjs": "99759fb4ef5493880f8d49cb0b8a67b8489d632a",
  "scripts/test-visual-contracts.mjs": "64162859c05f164435da2418aa7b731840db62be",
  "src/content/products-editorial.html": "9e4e7bbf53bf80cfd078bc475c5934f0159ac4df"
};
const PINNED_PROTECTED={
  "assets/data/nutraxin-retail-catalogue.json": "ed9c8f22cfe6aacb44a48e79aa04fbf3803a7292",
  "shopping/nutraxin-uk.tsv": "efe484af8d430f858628eb1af0a070011d766bc6",
  "apps/nutraxin-products-checkout/index.py": "3155e14a34be97856cb329c0fbed1ca2f56bcd90",
  "apps/nutraxin-payments/approved_checkout.py": "89b642dac271797e5cf3f1476a4d297a5c244965",
  "apps/nutraxin-customer-api/index.py": "71a79e54be2f782b861faefce95b07e02673938e",
  "legal/returns/index.html": "2a2dc422c45f2774a41fc0589584c3e760112c8a",
  "products/nutraxin/bag/index.html": "4e366f1b6133cc78fff0c03d31bbe789cef38a81",
  "src/content/nutraxin-showcase.html": "c533798ce55ecf73db0d6175b2bee83e2fd61644",
  "src/content/contact-managed-release.html": "14591f43ff0ec6674b026a7bec629495f18fa50f",
  "assets/js/contact-production.js": "d405d459e089c3a696bd0ed6b2fb84bf529787bc",
  "assets/css/novapharm-unified-20261107.css": "9631537b380551b5dd3f8dbee81d93c3098bab54",
  "config/intelligence/owner-production-constraints.json": "f4d64836a4fad0b358379c44207c1cce96a7d40a",
  ".github/workflows/publish-aws-contact-production.yml": "4d25270771daf4dc9a4ec7edbbad29f23385aeb4"
};
const DENIALS=["historicalOrderChanges","productPriceChanges","inventoryChanges","stripeSettingsChanges","externalEmails","generalCustomerProductionActivation","contactDowngrade","newInfrastructure"];
export function verifyScope({approval, changedPaths, preflightPaths, reviewedBlobs, finalBlobs, mergedBlobs, checkoutBlobs, parentProtectedBlobs, protectedBlobs, contactBlobs, constraints, catalogue, terms, originMain, checkoutSha, expectedSha}){
  assert.equal(approval.schema,"novapharm.nutraxin-storefront-publication-preflight.v1");
  assert.equal(approval.approvedPr,1428);assert.equal(approval.ownerApproval,"granted_conditional");
  assert.equal(approval.scope,SCOPE);assert.equal(approval.reviewedCommit,REVIEWED);
  assert.equal(approval.mergedCandidate,FINAL);assert.equal(approval.releaseParent,PARENT);assert.equal(approval.releaseMerge,MERGE);
  assert.equal(approval.approvalEvidence,"https://github.com/NovapharmHealthacre/novapharm-website/issues/1429#issuecomment-7367907018");
  assert.equal(approval.legalReview,"pending");assert.equal(approval.allowProductionPublication,false);
  assert.deepEqual(approval.prohibited,DENIALS);
  assert.deepEqual(approval.reviewedBlobs,PINNED_REVIEWED);assert.deepEqual(approval.protectedBlobs,PINNED_PROTECTED);
  assert.deepEqual([...changedPaths].sort(),Object.keys(PINNED_REVIEWED).sort());
  assert.deepEqual([...preflightPaths].sort(),PRECHECK_PATHS);
  for(const blobs of [reviewedBlobs,finalBlobs,mergedBlobs,checkoutBlobs])assert.deepEqual(blobs,PINNED_REVIEWED);
  assert.deepEqual(parentProtectedBlobs,PINNED_PROTECTED,"Historical protected source pins changed");
  for(const [path,sha] of Object.entries(PINNED_PROTECTED)){
    assert.equal(protectedBlobs[path],sha,`Protected checkout blob changed: ${path}; separate independent review required`);
  }
  assert.deepEqual(protectedBlobs,PINNED_PROTECTED);
  assert.deepEqual(contactBlobs,REVIEWED_CONTACT_BLOBS);
  assert.equal(constraints.productionSignoff,"not_granted");
  assert.ok(constraints.productionPermissions && Object.keys(constraints.productionPermissions).length===11);
  assert.ok(Object.values(constraints.productionPermissions).every(v=>v===false));
  assert.equal(catalogue.currency,"GBP");assert.equal(catalogue.products.length,19);
  assert.equal(catalogue.provisional_uk_delivery_charge_pence,449);
  assert.equal(catalogue.retail_price_revision,"nutraxin-retail-2026-11-27");
  assert.ok(terms.includes("For new orders: Standard UK delivery for Nutraxin is £4.49 per eligible order."));
  assert.ok(terms.includes("This update does not change the terms of orders already placed."));
  assert.match(expectedSha,/^[0-9a-f]{40}$/);assert.equal(checkoutSha,expectedSha);
  assert.equal(originMain,VALIDATION_BASE,"Main advanced: review new delta before proceeding");
  return Object.freeze({scopeVerified:true,publicationAllowed:false,legalReview:"pending",productionWrites:false,externalEmails:false});
}
export function fixture(){
 return {approval:{"schema":"novapharm.nutraxin-storefront-publication-preflight.v1","approvedPr":1428,"ownerApproval":"granted_conditional","approvalEvidence":"https://github.com/NovapharmHealthacre/novapharm-website/issues/1429#issuecomment-7367907018","reviewedCommit":"cbe5412e1b4b80762dca245cb7acc7fd2243a048","mergedCandidate":"d85086e0e03402029fb7821d68c343d29fade8c6","releaseParent":"ff84c08470d04a9b4b0c0e6c18412cd381dd7743","releaseMerge":"fdaaad30032bdb978ef531a31f1bcb1c02edbca2","scope":"existing-nutraxin-storefront-delivery-disclosure-only","legalReview":"pending","allowProductionPublication":false,"prohibited":["historicalOrderChanges","productPriceChanges","inventoryChanges","stripeSettingsChanges","externalEmails","generalCustomerProductionActivation","contactDowngrade","newInfrastructure"],"reviewedBlobs":{"assets/js/nutraxin-retail-store.js":"4294e6095e1abb73036256fb7b79ce9b516c46ad","legal/terms/index.html":"6ddc486901e42db0d41edbd7a2ccde6427e78222","products/index.html":"b4299930e6a472af14bf9cb756a7a6948f40bbaa","products/nutraxin/artoflex-90-tablets/index.html":"d86eaeb02d3172136f1c5bfc4405711683e88e6a","products/nutraxin/collagen-complex-90-tablets/index.html":"8523bc989e9fb57cf7a0365eade96c8ab8b7ba20","products/nutraxin/collagen-gold-30-sachets/index.html":"3d0268e115d9ce02b21a1f0e182ac227225cc208","products/nutraxin/collagen-gold-30-tablets/index.html":"38c39e158693fc7745cf5e8fc7da237a298ab520","products/nutraxin/collagen/index.html":"4c5da134760379a2c6b802195ee99c1a4c323c5e","products/nutraxin/index.html":"8c20c24fabc9875737df42e9c79bdea5937b9f91","products/nutraxin/l-carnitine-60-tablets/index.html":"4b74b5fe8a0ddc57b1807e57701dacc581540464","products/nutraxin/magnesium-complex-60-tablets/index.html":"14635eb1b7cc2553c0232a474fab1e841b49ae32","products/nutraxin/magnesium-daily-60-tablets/index.html":"0145fe7c442ec171af403919895ca4e1846d59da","products/nutraxin/magnesium/index.html":"bcd32d082225db6ada29ceeabbdc2b888051d2f3","products/nutraxin/mens-multivitamin-complex-60-tablets/index.html":"14d34b93cac75f4ac8a6e29623af9504c2102c2e","products/nutraxin/multivitamin-mineral-energy-60-tablets/index.html":"549825ea3b02d73db2fd99aea32ac4d08df035e2","products/nutraxin/multivitamins/index.html":"29f1542c72e069bf4147cb59217eeaf85275d9e5","products/nutraxin/vitamin-b12-60-sublingual-tablets/index.html":"f4f0f562b0a95e26efdca125f4520aa2e6332afa","products/nutraxin/vitamin-c-1000mg-30-tablets/index.html":"b23296d6d7bc89dac07f15db2045226949990cf8","products/nutraxin/vitamin-c-500mg-chewable-30-tablets/index.html":"fbc715f63938d16fb52b53dbf5fbf98798b34a1c","products/nutraxin/vitamin-c/index.html":"1bf9a35c4aa839d9f276177f3470b23091d41c85","products/nutraxin/vitamin-d/index.html":"2a505157b15cdc9d162ff8c9d9f852b2d36d87eb","products/nutraxin/vitamin-d3-120-tablets/index.html":"6bbb0f1bfe7c8e838c34863d53863cb66f537b0c","products/nutraxin/vitamin-d3-k2-120-tablets/index.html":"c268a52a3d56604189fc741fc7505b529a274ba3","products/nutraxin/vitamin-d3-k2-spray-30ml/index.html":"0ddd7f9c6b8e7c1061b5ba98f9be08f37c643e9a","products/nutraxin/vitamin-d3-spray-30ml/index.html":"7f259540e2affe6260c1482a0395a3b358b3bdbb","products/nutraxin/vitamin-max-15-effervescent-tablets/index.html":"4cffb68aa0e9d0ffdb4b50421bcd76444d44e6e6","products/nutraxin/vitamin-max-60-tablets/index.html":"5ea0d0f1eee9cf2c8e433523097e7710b123b5ec","products/nutraxin/womens-multivitamin-complex-60-tablets/index.html":"cb0b9072d7d9871238419a3b9ece648bf9788341","scripts/apply-corporate-product-discipline.mjs":"135bf05edf54460feb987e5c8580cba8af7fd1f8","scripts/apply-products-editorial.mjs":"ae200c18128f7c1fb917c72ea70cfb3d36429730","scripts/build-public-pages.mjs":"27e81e96faecd2e64f52ecd4c02657f557254682","scripts/generate-nutraxin-shopping.mjs":"83c89efcd5c77e4d0dfd13fcc1f3751d6855163d","scripts/nutraxin-delivery-disclosure.mjs":"04467f2e1211faafb14cc2fcab2b91b94dfafeaf","scripts/programme/validate-products-experience.mjs":"1b447fd1e6e313b3820ef29b912d032314a96ae3","scripts/test-nutraxin-merchant.mjs":"d4e4b1df1131496ead16886525b330d68d95117c","scripts/test-nutraxin-retail-store.mjs":"64bf105b4ffe340cfde6457c8bede2237995e6b8","scripts/test-nutraxin-showcase.mjs":"201726fc0e02638de63125886d6b856780d48e92","scripts/test-public-pages-browser.mjs":"99759fb4ef5493880f8d49cb0b8a67b8489d632a","scripts/test-visual-contracts.mjs":"64162859c05f164435da2418aa7b731840db62be","src/content/products-editorial.html":"9e4e7bbf53bf80cfd078bc475c5934f0159ac4df"},"protectedBlobs":{"assets/data/nutraxin-retail-catalogue.json":"ed9c8f22cfe6aacb44a48e79aa04fbf3803a7292","shopping/nutraxin-uk.tsv":"efe484af8d430f858628eb1af0a070011d766bc6","apps/nutraxin-products-checkout/index.py":"3155e14a34be97856cb329c0fbed1ca2f56bcd90","apps/nutraxin-payments/approved_checkout.py":"89b642dac271797e5cf3f1476a4d297a5c244965","apps/nutraxin-customer-api/index.py":"71a79e54be2f782b861faefce95b07e02673938e","legal/returns/index.html":"2a2dc422c45f2774a41fc0589584c3e760112c8a","products/nutraxin/bag/index.html":"4e366f1b6133cc78fff0c03d31bbe789cef38a81","src/content/nutraxin-showcase.html":"c533798ce55ecf73db0d6175b2bee83e2fd61644","src/content/contact-managed-release.html":"14591f43ff0ec6674b026a7bec629495f18fa50f","assets/js/contact-production.js":"d405d459e089c3a696bd0ed6b2fb84bf529787bc","assets/css/novapharm-unified-20261107.css":"9631537b380551b5dd3f8dbee81d93c3098bab54","config/intelligence/owner-production-constraints.json":"f4d64836a4fad0b358379c44207c1cce96a7d40a",".github/workflows/publish-aws-contact-production.yml":"4d25270771daf4dc9a4ec7edbbad29f23385aeb4"}},changedPaths:Object.keys(PINNED_REVIEWED),preflightPaths:PRECHECK_PATHS,
 reviewedBlobs:PINNED_REVIEWED,finalBlobs:PINNED_REVIEWED,mergedBlobs:PINNED_REVIEWED,checkoutBlobs:PINNED_REVIEWED,parentProtectedBlobs:PINNED_PROTECTED,protectedBlobs:PINNED_PROTECTED,contactBlobs:REVIEWED_CONTACT_BLOBS,
 constraints:{productionSignoff:"not_granted",productionPermissions:Object.fromEntries(Array.from({length:11},(_,i)=>["denied"+i,false]))},
 catalogue:{currency:"GBP",products:Array.from({length:19},()=>({})),provisional_uk_delivery_charge_pence:449,retail_price_revision:"nutraxin-retail-2026-11-27"},
 terms:"For new orders: Standard UK delivery for Nutraxin is £4.49 per eligible order. This update does not change the terms of orders already placed.",
 originMain:VALIDATION_BASE,checkoutSha:"a".repeat(40),expectedSha:"a".repeat(40)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const git=(...args)=>execFileSync("git",args,{encoding:"utf8",timeout:20000}).trim();
 const paths=(a,b)=>git("diff","--name-only","--no-renames",a,b).split("\n").filter(Boolean);
 const blobs=(ref,list)=>Object.fromEntries(list.map(p=>[p,git("rev-parse",ref+":"+p)]));
 const local=list=>Object.fromEntries(list.map(p=>[p,gitBlobSha(readFileSync(p))]));
 const json=p=>JSON.parse(readFileSync(p,"utf8"));
 try{
  const result=verifyScope({approval:json(APPROVAL_PATH),changedPaths:paths(PARENT,MERGE),preflightPaths:paths(VALIDATION_BASE,"HEAD"),
   reviewedBlobs:blobs(REVIEWED,Object.keys(PINNED_REVIEWED)),finalBlobs:blobs(FINAL,Object.keys(PINNED_REVIEWED)),mergedBlobs:blobs(MERGE,Object.keys(PINNED_REVIEWED)),
   checkoutBlobs:local(Object.keys(PINNED_REVIEWED)),parentProtectedBlobs:blobs(PARENT,Object.keys(PINNED_PROTECTED)),protectedBlobs:local(Object.keys(PINNED_PROTECTED)),contactBlobs:local(Object.keys(REVIEWED_CONTACT_BLOBS)),
   constraints:json("config/intelligence/owner-production-constraints.json"),catalogue:json("assets/data/nutraxin-retail-catalogue.json"),terms:readFileSync("legal/terms/index.html","utf8"),
   originMain:git("rev-parse","refs/remotes/origin/main"),checkoutSha:git("rev-parse","HEAD"),expectedSha:process.env.EXPECTED_SHA});
  console.log(JSON.stringify(result));
 }catch(e){console.error("Storefront publication preflight denied: "+e.message);process.exitCode=1;}
}
