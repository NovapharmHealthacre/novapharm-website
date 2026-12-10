import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { auditPolicy, assertLegacyPublisherDisabled, REPO_ROOT, POLICY_FILE } from "./ci/verify-unified-ci-contract.mjs";
import "./test-ci-superseded-pr-concurrency.mjs";

const baseline = JSON.parse(readFileSync(join(REPO_ROOT, POLICY_FILE), "utf8"));
const copy = () => structuredClone(baseline);

test("all registered applications, provider research, and platform regression contracts exist", () => {
  const result = auditPolicy();
  assert.ok(result.projects >= 30);
  assert.ok(result.domains >= 12);
  assert.ok(result.tests >= 40);
});
test("new apps cannot silently miss the source-to-CI coverage register", () => {
  const modified = copy();
  modified.projects.apps = modified.projects.apps.filter(x => x !== "portal");
  assert.throws(() => auditPolicy(REPO_ROOT, modified), /Unregistered or removed apps project/);
});
test("missing provider or HIG tests block the CI contract", () => {
  const modified = copy();
  modified.domains["ai-agents-and-openai-provider-boundaries"].tests.push("scripts/test-nonexistent-provider-contract.mjs");
  assert.throws(() => auditPolicy(REPO_ROOT, modified), /Missing registered source or test/);
});
test("all mandatory security and publishing workflows retain a dedicated gate", () => {
  const modified = copy();
  modified.criticalWorkflows.push("missing-unsafe-publisher.yml");
  assert.throws(() => auditPolicy(REPO_ROOT, modified), /Missing security\/release workflow/);
});

test("both retired production jobs must remain disabled while PR validation remains", () => {
  const legacy = readFileSync(join(REPO_ROOT, ".github/workflows/pages-live-publish.yml"), "utf8");
  assert.doesNotThrow(() => assertLegacyPublisherDisabled(legacy));
  for (const job of ["build", "deploy"]) {
    const lines = legacy.split("\n");
    const start = lines.indexOf("  " + job + ":");
    const index = lines.findIndex((line, i) => i > start && /^    if:/.test(line));
    assert.ok(index > start);
    lines[index] = "    if: github.event_name != 'pull_request'";
    assert.throws(() => assertLegacyPublisherDisabled(lines.join("\n")), /Legacy publishing job must be disabled/);
  }
});

test("exact Nutraxin repricing publication authorizes only the reviewed pricing-only scope", async () => {
  const { verifyNutraxinReprice, APPROVAL, RELEASE_PARENT, APPROVED_PATHS } = await import("./verify-nutraxin-reprice-release.mjs");
  const { gitBlobSha, REVIEWED_CONTACT_BLOBS } = await import("./verify-public-branding-only-release.mjs");
  const approval = JSON.parse(readFileSync(join(REPO_ROOT, APPROVAL), "utf8"));
  // This is a historical release-scope unit test, not a new release authorization.
  // Its independently pinned expected hashes are checked by verifyNutraxinReprice.
  // The executable release gate still hashes every actual file and checks HEAD, parent and event.
  const facts = {approval, constraints: JSON.parse(readFileSync(join(REPO_ROOT,"config/intelligence/owner-production-constraints.json"),"utf8")), catalogue: JSON.parse(readFileSync(join(REPO_ROOT,"assets/data/nutraxin-retail-catalogue.json"),"utf8")), feed: readFileSync(join(REPO_ROOT,"shopping/nutraxin-uk.tsv"),"utf8"), sourceBlobs: {...approval.sourceBlobs},contactBlobs:Object.fromEntries(Object.keys(REVIEWED_CONTACT_BLOBS).map(path=>[path,gitBlobSha(readFileSync(join(REPO_ROOT,path)))])), parent:RELEASE_PARENT, changedPaths:APPROVED_PATHS,eventName:"push"};
  // Historical positive control is synthetic and cannot authorize publication. The current withdrawn feed must be denied.
  assert.throws(()=>verifyNutraxinReprice(facts));
  const archivedFacts={...facts,feed:"id\t"+"field\t".repeat(12)+"\n"+Object.entries(approval.pricesGrossPence).map(([sku,price])=>{const row=Array(13).fill("");row[0]=sku;row[6]=(price/100).toFixed(2)+" GBP";row[12]="GB:4.49 GBP";return row.join("\t");}).join("\n")};
  assert.equal(verifyNutraxinReprice(archivedFacts),true);
  for (const changes of [{eventName:"workflow_dispatch"},{parent:"0".repeat(40)},{changedPaths:[...APPROVED_PATHS,"apps/portal/index.ts"]},{approval:{...approval,allowMedicinesCheckout:true}},{constraints:{...facts.constraints,productionPermissions:{...facts.constraints.productionPermissions,sendExternalEmail:true}}},{catalogue:{...facts.catalogue,provisional_uk_delivery_charge_pence:0}},{sourceBlobs:{...facts.sourceBlobs,"assets/js/nutraxin-retail-store.js":"0".repeat(40)}}]) {
    assert.throws(()=>verifyNutraxinReprice({...archivedFacts,...changes}));
  }
});

test("consumer receipt publication is confined to the merged repair and preserves private-production hold", async ()=>{
  const {verifyConsumerReceiptRelease,APPROVAL,RELEASE_PARENT,APPROVED_PATHS,PINNED}=await import("./verify-consumer-receipt-release.mjs");
  const {REVIEWED_CONTACT_BLOBS}=await import("./verify-public-branding-only-release.mjs");
  const approval=JSON.parse(readFileSync(join(REPO_ROOT,APPROVAL),"utf8"));
  const constraints=JSON.parse(readFileSync(join(REPO_ROOT,"config/intelligence/owner-production-constraints.json"),"utf8"));
  const facts={approval,constraints,sourceBlobs:{...PINNED},contactBlobs:{...REVIEWED_CONTACT_BLOBS},parent:RELEASE_PARENT,changedPaths:APPROVED_PATHS,eventName:"push"};
  assert.equal(verifyConsumerReceiptRelease(facts),true);
  for(const changes of [
    {eventName:"workflow_dispatch"},{parent:"0".repeat(40)},
    {changedPaths:[...APPROVED_PATHS,"apps/portal/index.ts"]},
    {approval:{...approval,allowHistoricalOrderReplay:true}},
    {approval:{...approval,allowMedicinesCheckout:true}},
    {constraints:{...constraints,productionPermissions:{...constraints.productionPermissions,activatePublicCustomerAccess:true}}},
    {sourceBlobs:{...PINNED,"assets/js/nutraxin-consumer-account.js":"0".repeat(40)}}
  ]) assert.throws(()=>verifyConsumerReceiptRelease({...facts,...changes}));
});
