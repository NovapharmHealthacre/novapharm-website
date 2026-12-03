import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, mkdtempSync, writeFileSync, symlinkSync, linkSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { MANIFEST, verifyScope, verifyDeliveredPages, artifactDelta, inventory, preflight, prepareScopedPreview } from "./project-912-storefront-publication-preflight.mjs";
const load=p=>JSON.parse(readFileSync(p,"utf8"));
const m=load(MANIFEST);
const c=load("config/intelligence/owner-production-constraints.json");
const catalogue=load("assets/data/nutraxin-retail-catalogue.json");
const register=load("docs/nutraxin-product-register.json");
const feed=readFileSync("shopping/nutraxin-uk.tsv","utf8");
const check=(manifest=m,constraints=c,cat=catalogue,reg=register,f=feed)=>verifyScope(manifest,constraints,cat,reg,f);
test("exact scope covers 19 canonical product totals with 28 permitted existing artifact paths",()=>{
  assert.equal(check().length,19);
  assert.equal(m.allowedArtifactChanges.length,28);
});
test("scope rejects all attempts to activate wider permissions or publication",()=>{
  for(const key of ["publicationAuthorized","allowExistingRetailPaymentChanges","allowPortalCustomerAccess","allowMedicinesCheckout","allowExternalEmail","allowPaidAdvertising","allowNewInfrastructure"]) assert.throws(()=>check({...m,[key]:true}));
  assert.throws(()=>check({...m,approval:"granted"}));
  for(const key of Object.keys(c.productionPermissions)) assert.throws(()=>check(m,{...c,productionPermissions:{...c.productionPermissions,[key]:true}}));
});
test("reject pricing, delivery, feed or route expansion",()=>{
  assert.throws(()=>check(m,c,{...catalogue,provisional_uk_delivery_charge_pence:0}));
  assert.throws(()=>check(m,c,{...catalogue,products:catalogue.products.slice(1)}));
  assert.throws(()=>check(m,c,catalogue,register,feed.replace("9.49 GBP","0.01 GBP")));
  assert.throws(()=>check({...m,allowedArtifactChanges:[...m.allowedArtifactChanges,"portal/index.html"].sort()}));
});
test("artifact comparison rejects any added, removed or out-of-scope file",()=>{
  const paths=[...m.allowedArtifactChanges,"assets/data/nutraxin-retail-catalogue.json","shopping/nutraxin-uk.tsv","products/nutraxin/bag/index.html","legal/returns/index.html","portal/index.html","index.html"];
  const before=new Map(paths.map(p=>[p,"old"]));
  const after=new Map(before);after.set(m.allowedArtifactChanges[0],"new");
  assert.deepEqual(artifactDelta(before,after,m.allowedArtifactChanges),[m.allowedArtifactChanges[0]]);
  for(const path of ["portal/index.html","index.html","shopping/nutraxin-uk.tsv","assets/data/nutraxin-retail-catalogue.json","products/nutraxin/bag/index.html"]) {
    const bad=new Map(after);bad.set(path,"tampered");assert.throws(()=>artifactDelta(before,bad,m.allowedArtifactChanges));
  }
  const extra=new Map(after);extra.set("portal/private.html","new");assert.throws(()=>artifactDelta(before,extra,m.allowedArtifactChanges));
  const missing=new Map(after);missing.delete("index.html");assert.throws(()=>artifactDelta(before,missing,m.allowedArtifactChanges));
});
test("each disclosure must have the correct single-pack total and exactly one marker",()=>{
  const pages=check();
  const render=p=>'<p data-nutraxin-delivered-total>'+p.total+' <small>total for one pack with standard UK delivery</small></p>';
  const html=new Map(pages.map(p=>[p.path,render(p)]));
  verifyDeliveredPages(pages,p=>html.get(p));
  const p=pages[0];html.set(p.path,render(p)+render(p));assert.throws(()=>verifyDeliveredPages(pages,p=>html.get(p)));
  html.set(p.path,render({...p,total:"£0.01"}));assert.throws(()=>verifyDeliveredPages(pages,p=>html.get(p)));
});
test("artifact walker rejects symlinks rather than following hidden content",()=>{
  const dir=mkdtempSync(join(tmpdir(),"project912-artifact-"));
  try{writeFileSync(join(dir,"index.html"),"public");assert.equal(inventory(dir).size,1);symlinkSync(join(dir,"index.html"),join(dir,"link"));assert.throws(()=>inventory(dir));}finally{rmSync(dir,{recursive:true,force:true});}
});
test("artifact walker rejects hard links including links outside the artifact root",()=>{
  const dir=mkdtempSync(join(tmpdir(),"project912-hardlink-"));
  const outside=mkdtempSync(join(tmpdir(),"project912-external-"));
  try {
    writeFileSync(join(outside,"source.html"),"public");
    linkSync(join(outside,"source.html"),join(dir,"linked.html"));
    assert.throws(()=>inventory(dir),/hard link/);
  } finally {rmSync(dir,{recursive:true,force:true});rmSync(outside,{recursive:true,force:true});}
});
test("exact reviewed source preflight remains preparation-only",()=>{
  const r=preflight(process.cwd());
  assert.equal(r.sourcePinsVerified,51);assert.equal(r.productTotalsVerified,19);
  assert.equal(r.publicationAuthorized,false);assert.equal(r.publicationReady,false);assert.equal(r.artifactDeltaVerified,false);
  assert(r.remainingGates.includes("authoritative_previous_deployed_artifact_and_provenance"));
});

test("scoped preview keeps unrelated deployment bytes and does not make full build publishable",()=>{
  const root=mkdtempSync(join(tmpdir(),"project912-preview-"));
  try {
    const dirs=["baseline","candidate","preview","denied","missing"].map(p=>join(root,p));
    for (const dir of dirs) mkdirSync(dir);
    const [baseline,candidate,preview,denied,missing]=dirs;
    const changed=m.allowedArtifactChanges[0];
    const immutable=["assets/data/nutraxin-retail-catalogue.json","shopping/nutraxin-uk.tsv","products/nutraxin/bag/index.html","legal/returns/index.html"];
    const files=[...m.allowedArtifactChanges,...immutable,"contact/index.html","index.html"];
    const put=(dir,p,v)=>{const target=join(dir,p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,v);};
    for(const p of files) {
      put(baseline,p,"old "+p);
      put(candidate,p,(p===changed||p==="contact/index.html"?"new ":"old ")+p);
      if(p!==changed) put(missing,p,"old "+p);
    }
    put(candidate,"new.html","unsanctioned generated path");
    const report=prepareScopedPreview(baseline,candidate,preview,m.allowedArtifactChanges);
    assert.deepEqual(report.changedArtifactPaths,[changed]);
    assert.equal(report.fileCount,files.length);
    assert.match(report.inventorySha256,/^[0-9a-f]{64}$/);
    assert.equal(report.publicationAuthorized,false);
    assert.equal(report.publicationReady,false);
    assert.equal(readFileSync(join(preview,"contact/index.html"),"utf8"),"old contact/index.html");
    assert.equal(inventory(preview).has("new.html"),false);
    assert.throws(()=>artifactDelta(inventory(baseline),inventory(candidate),m.allowedArtifactChanges),/Out-of-scope/);
    assert.throws(()=>prepareScopedPreview(baseline,candidate,preview,m.allowedArtifactChanges),/must be empty/);
    assert.throws(()=>prepareScopedPreview(baseline,candidate,denied,[...m.allowedArtifactChanges,immutable[0]]),/Protected/);
    assert.throws(()=>prepareScopedPreview(baseline,missing,denied,m.allowedArtifactChanges),/path missing/);
    assert.throws(()=>prepareScopedPreview(baseline,candidate,baseline,m.allowedArtifactChanges),/distinct/);
  } finally {rmSync(root,{recursive:true,force:true});}
});
