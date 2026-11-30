import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gitBlobSha, REVIEWED_CONTACT_BLOBS } from "./verify-public-branding-only-release.mjs";

export const APPROVAL = "config/retail/approved-consumer-receipt-release-20261130.json";
export const RELEASE_PARENT = "b80ef793888cca487f86b4cbd0e9a4befebf291b";
export const APPROVED_PATHS = [".github/workflows/publish-aws-contact-production.yml","config/retail/approved-consumer-receipt-release-20261130.json","scripts/test-unified-ci-policy.mjs","scripts/verify-consumer-receipt-release.mjs"];
export const PINNED = Object.freeze({
  "assets/js/nutraxin-consumer-account.js": "432b2f1170ea4b7df694459147883a6a130c9a34",
  "products/nutraxin/account/index.html": "d10f5197470c30ce4994b5825bd5046e7faae7bd",
  "assets/data/nutraxin-consumer-auth.json": "8ba9254364cc0305d2d8c0f78fb46e6eb4c2dff6",
  "apps/nutraxin-products-checkout/index.py": "3155e14a34be97856cb329c0fbed1ca2f56bcd90",
  "apps/nutraxin-payment-notifications/dispatcher.py": "8678e34db1431db6672586f49db2024623d9c6b8"
});
export const DENIALS = ["provisionNewPaidInfrastructure","purchaseVendorLicenses","activateNativePalantir","activateNativePrisma","activateNativeBloomberg","admitUnapprovedMedicineData","enableCustomerSubscriptions","enableCustomerBilling","sendExternalEmail","activatePublicCustomerAccess","cutOverPortalDnsOrApiMapping"];
export function verifyConsumerReceiptRelease({approval, constraints, sourceBlobs, contactBlobs, parent, changedPaths, eventName}) {
  assert.equal(eventName,"push");
  assert.equal(parent,RELEASE_PARENT,"Only the reviewed merged repair may precede this scope");
  assert.deepEqual([...changedPaths].sort(),APPROVED_PATHS,"Unrelated paths may not inherit approval");
  assert.equal(approval.schema,"novapharm.consumer-receipt-publication.v1");
  assert.equal(approval.approval,"granted");
  assert.equal(approval.approvedPr,1374);
  assert.equal(approval.approvedSourceSha,RELEASE_PARENT);
  assert.equal(approval.scope,"existing-consumer-account-itemised-payment-receipt");
  assert.equal(approval.allowExistingRetailReceiptInterface,true);
  for(const key of ["allowPortalCustomerAccess","allowMedicinesCheckout","allowExternalEmail","allowNewInfrastructure","allowHistoricalOrderReplay","allowRefunds"]) assert.equal(approval[key],false);
  assert.equal(constraints.productionSignoff,"not_granted");
  for(const key of DENIALS) assert.equal(constraints.productionPermissions?.[key],false);
  assert.ok(Object.values(constraints.productionPermissions).every(value=>value===false));
  assert.deepEqual(approval.sourceBlobs,PINNED);
  assert.deepEqual(sourceBlobs,PINNED);
  assert.deepEqual(contactBlobs,REVIEWED_CONTACT_BLOBS);
  return true;
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const git=(...args)=>execFileSync("git",args,{encoding:"utf8",timeout:15000}).trim();
  const blobs=paths=>Object.fromEntries(paths.map(path=>[path,gitBlobSha(readFileSync(path))]));
  try {
    verifyConsumerReceiptRelease({approval:JSON.parse(readFileSync(APPROVAL,"utf8")),constraints:JSON.parse(readFileSync("config/intelligence/owner-production-constraints.json","utf8")),sourceBlobs:blobs(Object.keys(PINNED)),contactBlobs:blobs(Object.keys(REVIEWED_CONTACT_BLOBS)),parent:git("rev-parse","HEAD^"),changedPaths:git("diff","--name-only","HEAD^","HEAD").split("\n").filter(Boolean),eventName:process.env.RELEASE_EVENT});
    console.log("Exact consumer receipt scope verified; private production permissions remain denied.");
  } catch(error){console.error("Consumer receipt publication denied: "+error.message);process.exitCode=1;}
}
