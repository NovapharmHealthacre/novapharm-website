import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, lstatSync, realpathSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";

export const MANIFEST = "config/retail/project-912-storefront-publication-preflight-20261203.json";
const ROOT = "products/nutraxin/";
const DENIED = ["allowExistingRetailPaymentChanges","allowPortalCustomerAccess","allowMedicinesCheckout","allowExternalEmail","allowPaidAdvertising","allowNewInfrastructure"];
const PRIVATE_DENIALS = ["provisionNewPaidInfrastructure","purchaseVendorLicenses","activateNativePalantir","activateNativePrisma","activateNativeBloomberg","admitUnapprovedMedicineData","enableCustomerSubscriptions","enableCustomerBilling","sendExternalEmail","activatePublicCustomerAccess","cutOverPortalDnsOrApiMapping"];
const EXTRAS = ["assets/js/nutraxin-retail-store.js","legal/terms/index.html","products/index.html",ROOT+"index.html",...["collagen","magnesium","multivitamins","vitamin-c","vitamin-d"].map(s=>ROOT+s+"/index.html")];
const IMMUTABLE_PUBLIC = ["assets/data/nutraxin-retail-catalogue.json","shopping/nutraxin-uk.tsv","products/nutraxin/bag/index.html","legal/returns/index.html"];
const sha = b => createHash("sha256").update(b).digest("hex");
export function gitBlob(bytes) {
  return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
}
export function verifyScope(m, constraints, catalogue, register, feed) {
  assert.equal(m.schema,"novapharm.project-912.storefront-publication-preflight.v1");
  assert.equal(m.approval,"preparation_only");
  assert.equal(m.publicationAuthorized,false);
  assert.equal(m.scope,"existing_19_nutraxin_delivery_disclosure_only");
  assert.equal(m.reviewedDeliveryPr,1428);
  assert.equal(m.reviewedDeliveryCommit,"fdaaad30032bdb978ef531a31f1bcb1c02edbca2");
  for(const k of DENIED) assert.equal(m[k],false,k);
  assert.equal(constraints.productionSignoff,"not_granted");
  for(const k of PRIVATE_DENIALS) assert.equal(constraints.productionPermissions?.[k],false,k);
  assert(Object.values(constraints.productionPermissions).every(v=>v===false),"Wider permission enabled");
  assert.equal(m.deliveryGrossPence,449);
  assert.equal(catalogue.provisional_uk_delivery_charge_pence,449);
  assert.equal(catalogue.currency,"GBP");
  assert.equal(catalogue.retail_price_revision,"nutraxin-retail-2026-11-27");
  assert.equal(catalogue.products.length,19);
  assert.equal(register.products.length,19);
  const bySku=new Map(catalogue.products.map(p=>[p.sku,p]));
  assert.equal(bySku.size,19);
  const bySlug=new Map(register.products.map(p=>[p.slug,p]));
  assert.equal(bySlug.size,19);
  for(const p of register.products) {
    assert(/^[a-z0-9-]+$/.test(p.slug));
    assert.equal(bySku.get(p.sku)?.slug,p.slug);
    assert(Number.isSafeInteger(bySku.get(p.sku).retail_price_pence));
  }
  const expected=[...EXTRAS,...register.products.map(p=>ROOT+p.slug+"/index.html")].sort();
  assert.deepEqual(m.allowedArtifactChanges,expected,"Exact artifact path scope changed");
  const rows=feed.trimEnd().split(/\r?\n/).map(s=>s.split("\t"));
  const h=rows.shift(), col=k=>{const i=h.indexOf(k);assert(i>=0,"Missing feed column "+k);return i;};
  assert.equal(rows.length,19);
  assert.equal(new Set(rows.map(r=>r[col("id")])).size,19);
  for(const row of rows) {
    const p=bySku.get(row[col("id")]); assert(p);
    assert.equal(row[col("price")],(p.retail_price_pence/100).toFixed(2)+" GBP");
    assert.equal(row[col("shipping(country:price)")],"GB:4.49 GBP");
    assert.equal(row[col("link")],"https://novapharmhealthcare.com"+"/"+ROOT+p.slug+"/");
  }
  return catalogue.products.map(p=>({path:ROOT+p.slug+"/index.html",total:"£"+((p.retail_price_pence+449)/100).toFixed(2)}));
}

export function verifySource(root) {
  const read=p=>readFileSync(join(root,p));
  const json=p=>JSON.parse(read(p));
  const m=json(MANIFEST);
  const pages=verifyScope(m,json("config/intelligence/owner-production-constraints.json"),json("assets/data/nutraxin-retail-catalogue.json"),json("docs/nutraxin-product-register.json"),read("shopping/nutraxin-uk.tsv").toString());
  assert.equal(Object.keys(m.reviewedSourceBlobs).length,51);
  for(const [p,expected] of Object.entries(m.reviewedSourceBlobs)) {
    assert(!p.startsWith("/") && !p.split("/").some(s=>s===".."||s==="."||!s),"Unsafe source path");
    assert(/^[0-9a-f]{40}$/.test(expected));
    assert.equal(gitBlob(read(p)),expected,"Reviewed source changed: "+p);
  }
  for(const p of [...m.allowedArtifactChanges,...IMMUTABLE_PUBLIC,"config/intelligence/owner-production-constraints.json",".github/workflows/publish-aws-contact-production.yml","apps/nutraxin-products-checkout/index.py","apps/nutraxin-payments/approved_checkout.py","apps/nutraxin-customer-api/index.py"]) assert(Object.hasOwn(m.reviewedSourceBlobs,p),"Missing source pin "+p);
  verifyDeliveredPages(pages,p=>read(p).toString());
  return {manifest:m,pages};
}
export function verifyDeliveredPages(pages,read) {
  for(const p of pages) {
    const h=read(p.path);
    assert.equal((h.match(/data-nutraxin-delivered-total\b/g)||[]).length,1,"Missing or duplicate disclosure: "+p.path);
    assert(h.includes("data-nutraxin-delivered-total>"+p.total+" ")||h.includes('data-nutraxin-delivered-total="">'+p.total+" "),"Incorrect delivered total: "+p.path);
  }
}
export function artifactDelta(before,after,allowed) {
  assert(before.size>0&&after.size>0,"Empty artifact inventory");
  const changes=[];
  const allow=new Set(allowed);
  for(const path of new Set([...before.keys(),...after.keys()])) {
    assert(before.has(path)&&after.has(path),"Artifact path added or removed: "+path);
    if(before.get(path)!==after.get(path)) {
      assert(allow.has(path),"Out-of-scope artifact change: "+path);
      changes.push(path);
    }
  }
  for(const p of [...allowed,...IMMUTABLE_PUBLIC]) assert(before.has(p)&&after.has(p),"Required artifact file missing: "+p);
  return changes.sort();
}
export function inventory(root) {
  const result=new Map();
  assert(lstatSync(root).isDirectory()&&!lstatSync(root).isSymbolicLink(),"Artifact root must be a real directory");
  function walk(dir,prefix="") {
    for(const e of readdirSync(dir,{withFileTypes:true})) {
      const p=prefix+e.name, f=join(dir,e.name);
      assert(!e.isSymbolicLink(),"Artifact symlink rejected: "+p);
      if(e.isDirectory())walk(f,p+"/");
      else {
        assert(e.isFile(),"Unsupported artifact entry "+p);
        const st=lstatSync(f);
        assert(st.isFile() && !st.isSymbolicLink() && st.nlink===1,"Artifact hard link or non-regular file rejected: "+p);
        result.set(p,sha(readFileSync(f)));
      }
    }
  }
  walk(root);
  return result;
}

/**
 * Prepare a non-deployable review preview from the verified deployment bytes
 * and the reviewed generated paths only. This is not the production artifact:
 * the unmodified full-build comparison and approval gates still apply.
 */
export function prepareScopedPreview(baseline,candidate,preview,allowed) {
  const roots=[baseline,candidate,preview].map(p=>realpathSync(p));
  assert.equal(new Set(roots).size,3,"Artifact preview roots must be distinct");
  for(const a of roots) for(const b of roots) {
    if(a!==b) assert(!b.startsWith(a+sep),"Artifact preview roots must not overlap");
  }
  assert(lstatSync(preview).isDirectory()&&!lstatSync(preview).isSymbolicLink(),"Preview root must be a real directory");
  assert.equal(readdirSync(preview).length,0,"Preview root must be empty");
  assert(Array.isArray(allowed)&&allowed.length>0,"Missing approved artifact scope");
  const scope=new Set(allowed);
  assert.equal(scope.size,allowed.length,"Duplicate approved artifact path");
  const before=inventory(baseline),generated=inventory(candidate);
  for(const path of scope) {
    assert(!IMMUTABLE_PUBLIC.includes(path),"Protected artifact path requested: "+path);
    assert(before.has(path)&&generated.has(path),"Approved artifact path missing: "+path);
  }
  for(const [path,digest] of before) {
    const source=scope.has(path)?candidate:baseline;
    const bytes=readFileSync(join(source,path));
    assert.equal(sha(bytes),scope.has(path)?generated.get(path):digest,"Artifact changed while composing preview: "+path);
    const target=join(preview,path);
    mkdirSync(dirname(target),{recursive:true});
    writeFileSync(target,bytes,{flag:"wx"});
  }
  const after=inventory(preview);
  const changedArtifactPaths=artifactDelta(before,after,allowed);
  const inventorySha256=sha(JSON.stringify([...after].sort(([a],[b])=>a<b?-1:a>b?1:0)));
  return {fileCount:after.size,changedArtifactPaths,inventorySha256,publicationAuthorized:false,publicationReady:false};
}
export function preflight(root,baseline,candidate) {
  const {manifest,pages}=verifySource(root);
  const report={sourcePinsVerified:Object.keys(manifest.reviewedSourceBlobs).length,productTotalsVerified:pages.length,publicationAuthorized:false,publicationReady:false,artifactDeltaVerified:false};
  if(baseline||candidate) {
    assert(baseline&&candidate,"Both complete artifact directories are required");
    assert(resolve(baseline)!==resolve(candidate),"Artifact directories must be distinct");
    report.changedArtifactPaths=artifactDelta(inventory(baseline),inventory(candidate),manifest.allowedArtifactChanges);
    verifyDeliveredPages(pages,p=>readFileSync(join(candidate,p),"utf8"));
    report.artifactDeltaVerified=true;
  }
  // Local comparison never proves the baseline was the authoritative live
  // deployment. This is preparation only and cannot authorize the publisher.
  report.remainingGates=manifest.remainingGates;
  return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const args=process.argv.slice(2);
  assert(args.length===0||(args.length===3&&args[0]==="--artifact"),"Usage: node scripts/project-912-storefront-publication-preflight.mjs [--artifact BASELINE CANDIDATE]");
  console.log(JSON.stringify(preflight(process.cwd(),args[1],args[2]),null,2));
}
