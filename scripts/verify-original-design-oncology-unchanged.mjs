import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const origin="https://novapharmhealthcare.com";
const hash=b=>createHash("sha256").update(b).digest("hex");
const normalize=html=>html.replace(/<meta name="novapharm-source-sha" content="[a-f0-9]{40}">/g,'<meta name="novapharm-source-sha" content="RELEASE">');

// Only fixed, reviewed public routes can be requested. Local HTML determines
// coverage, never a network destination. New links require explicit review.
export const reviewedAssetPaths=Object.freeze([
 "/assets/brand/favicon.svg",
 "/assets/brand/favicon.ico",
 "/assets/brand/apple-touch-icon.png",
 "/assets/brand/safari-pinned-tab.svg",
 "/assets/brand/novapharm-healthcare-logo.png",
 "/assets/media/oncology/hope-tomorrow-portrait.jpg",
 "/assets/media/oncology/solid-tumours.jpg",
 "/assets/media/oncology/haematological-cancers.jpg",
 "/assets/media/oncology/supportive-care.jpg",
 "/assets/media/oncology/novapharm-warehouse-original.jpg",
 "/assets/media/oncology/oncology-condition-control.svg",
 "/assets/media/oncology/oncology-evidence-continuity.svg",
 "/assets/media/oncology/oncology-formulation-pathways.svg",
 "/assets/css/novapharm.bundle.css",
 "/assets/css/oncology-editorial.css",
 "/assets/css/oncology-hope-v2.css",
 "/assets/css/oncology.css",
 "/assets/css/rtl-localization.css",
 "/assets/js/novapharm.js",
 "/assets/js/cookie-consent.js",
 "/assets/js/oncology.js",
 "/assets/js/visual-refinement.js",
 "/assets/js/marketing-attribution.js",
 "/assets/js/consent-analytics.js",
 "/assets/js/rtl-localization.js"
]);
export function requiredAssetCoverage(html){
 const found=new Set();
 for(const m of html.matchAll(/\b(?:src|href)=["'](\/assets\/[A-Za-z0-9_./-]+)(?:\?[^"']*)?["']/g)){
  assert.ok(reviewedAssetPaths.includes(m[1]),"New or unreviewed Oncology asset; scoped publication blocked");
  found.add(m[1]);
 }
 assert.ok(found.size>0,"No Oncology assets verified");
 return found;
}
async function live(publicPath){
 const r=await fetch(origin+publicPath+"?scope-proof="+Date.now(),{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,publicPath);
 return Buffer.from(await r.arrayBuffer());
}
export async function verifyOncologyUnchanged(root){
 const staged=readFileSync(resolve(root,"oncology/index.html"),"utf8");
 const current=(await live("/oncology/")).toString("utf8");
 assert.equal(hash(normalize(staged)),hash(normalize(current)),"Unrelated Oncology HTML differs from live; scoped two-page publication is not eligible");
 const required=requiredAssetCoverage(staged);
 for(const asset of reviewedAssetPaths){
  if(!required.has(asset))continue;
  // The request argument comes solely from the immutable public allowlist.
  const delivered=await live(asset);
  assert.equal(hash(delivered),hash(readFileSync(resolve(root,asset.slice(1)))),"Unrelated Oncology asset differs from live: "+asset);
 }
 console.log("Existing Oncology HTML and "+required.size+" local linked assets verified unchanged from live.");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await verifyOncologyUnchanged(resolve(process.argv[2]||"_site"));
