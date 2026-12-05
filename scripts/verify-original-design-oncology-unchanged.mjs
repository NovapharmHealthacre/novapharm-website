import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
const origin="https://novapharmhealthcare.com";
const root=resolve(process.argv[2]||"_site");
const hash=b=>createHash("sha256").update(b).digest("hex");
const normalize=html=>html.replace(/<meta name="novapharm-source-sha" content="[a-f0-9]{40}">/g,'<meta name="novapharm-source-sha" content="RELEASE">');
async function live(path){
 const r=await fetch(origin+path+"?scope-proof="+Date.now(),{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,path);
 return Buffer.from(await r.arrayBuffer());
}
// This publisher uploads a full estate. The original-design overlay must not
// inadvertently introduce an unpublished Oncology revision.
const path="oncology/index.html";
const staged=readFileSync(resolve(root,path),"utf8");
const current=(await live("/oncology/")).toString("utf8");
assert.equal(hash(normalize(staged)),hash(normalize(current)),"Unrelated Oncology HTML differs from live; scoped two-page publication is not eligible");
const assets=new Set();
for(const m of staged.matchAll(/\b(?:src|href)=["'](\/assets\/[A-Za-z0-9_./-]+)(?:\?[^"']*)?["']/g)){
 assert.ok(!m[1].includes(".."));assets.add(m[1]);
}
assert.ok(assets.size>0,"No Oncology assets verified");
for(const asset of assets)assert.equal(hash(await live(asset)),hash(readFileSync(resolve(root,asset.slice(1)))),"Unrelated Oncology asset differs from live: "+asset);
console.log("Existing Oncology HTML and "+assets.size+" local linked assets verified unchanged from live.");
