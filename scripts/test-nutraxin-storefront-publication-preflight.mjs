import test from "node:test";
import assert from "node:assert/strict";
import {verifyScope,fixture} from "./verify-nutraxin-storefront-publication-preflight.mjs";
const fresh=()=>structuredClone(fixture());
test("reviewed scope passes without granting any publication permission",()=>{
 assert.deepEqual(verifyScope(fresh()),{scopeVerified:true,publicationAllowed:false,legalReview:"pending",productionWrites:false,externalEmails:false});
});
for(const [name,mutate] of Object.entries({
 "wrong approval SHA":x=>x.approval.reviewedCommit="b".repeat(40),
 "unrelated source change":x=>x.changedPaths.push("apps/nutraxin-payments/other.py"),
 "unreviewed preflight change":x=>x.preflightPaths.push("assets/js/contact-production.js"),
 "altered reviewed blob":x=>x.checkoutBlobs[Object.keys(x.checkoutBlobs)[0]]="b".repeat(40),
 "changed protected price/checkout blob":x=>x.protectedBlobs["assets/data/nutraxin-retail-catalogue.json"]="b".repeat(40),
 "inherited publisher drift":x=>x.protectedBlobs[".github/workflows/publish-aws-contact-production.yml"]="851f64c70f46ce3f3719a9b3a8ca3bec841a9c76",
 "historical publisher pin changed":x=>x.parentProtectedBlobs[".github/workflows/publish-aws-contact-production.yml"]="851f64c70f46ce3f3719a9b3a8ca3bec841a9c76",
 "Contact downgrade":x=>x.contactBlobs["assets/js/contact-production.js"]="b".repeat(40),
 "global customer production grant":x=>x.constraints.productionSignoff="granted",
 "external email enabled":x=>x.constraints.productionPermissions.denied0=true,
 "delivery change":x=>x.catalogue.provisional_uk_delivery_charge_pence=999,
 "historical terms missing":x=>x.terms="For new orders: Standard UK delivery for Nutraxin is £4.49 per eligible order.",
 "main advanced":x=>x.originMain="b".repeat(40),
 "wrong CI commit":x=>x.expectedSha="b".repeat(40),
 "self-authorised release":x=>x.approval.allowProductionPublication=true,
 "unverified legal signoff":x=>x.approval.legalReview="granted"
})){
 test("denies "+name,()=>{const x=fresh();mutate(x);assert.throws(()=>verifyScope(x));});
}
