import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {verifyWithdrawal} from "./lib/verify-nutraxin-withdrawal.mjs";
const origin="https://novapharmhealthcare.com";
export const ESCO_ROUTES=Object.freeze(["/products/esco/","/products/esco/bag/","/products/marketplace/"]);
export function assertEscoPage(html,route,sha){
 assert.match(html,/data-commercial-withdrawal="true"/,route);
 assert.match(html,/name="robots" content="noindex, nofollow"/,route);
 assert(html.includes('<meta name="novapharm-source-sha" content="'+sha+'">'),route+": source receipt missing");
 assert.doesNotMatch(html,/\bESCO\b|Eastern Surgical Company|data-esco-entry|checkout\.stripe\.com/i,route);
 assert.match(html,/href="\/products\/track\/"/,route);
}
export async function verifyEsco({artifact=null,sha}){
 assert.match(sha,/^[a-f0-9]{40}$/);
 const get=async route=>{
  if(artifact)return readFileSync(join(artifact,route.slice(1)+(route.endsWith("/")?"index.html":"")),"utf8");
  const u=new URL(route,origin);u.searchParams.set("esco_withdrawal",sha);assert.equal(u.origin,origin);
  const r=await fetch(u,{redirect:"error",headers:{"Cache-Control":"no-cache, no-store"},signal:AbortSignal.timeout(20000)});
  assert.equal(r.status,200,route);return r.text();
 };
 for(const route of ESCO_ROUTES)assertEscoPage(await get(route),route,sha);
 const source=JSON.parse(await get("/assets/data/esco-catalogue.json"));assert.equal(source.entriesTotal,0);assert.deepEqual(source.categories,[]);
 const index=JSON.parse(await get("/assets/data/commerce-marketplace.json"));assert.deepEqual(index.products,[]);
 const cfg=JSON.parse(await get("/assets/data/esco-checkout-config.json"));assert.equal(cfg.enabled,false);assert.equal(cfg.portfolio_withdrawn,true);
 const sitemap=await get("/sitemap.xml");assert.doesNotMatch(sitemap,/<loc>https:\/\/novapharmhealthcare\.com\/(?:products|product-portfolio)\/(?:esco(?:\/|<)|marketplace\/)/i);
 for(const route of ["/","/technology/","/products/","/products/health-and-wellbeing/","/contact/","/products/track/"]){
  const html=await get(route);assert(html.includes('<meta name="novapharm-source-sha" content="'+sha+'">'),route+": source receipt missing");
  assert.doesNotMatch(html,/<a\b[^>]*href=["'](?:https:\/\/novapharmhealthcare\.com)?\/products\/esco(?:\/|["'])|\/assets\/media\/esco\/|\bESCO-CAT-\d{4}\b/i,route);
  if(route==="/contact/")assert.match(html,/data-live-b2b-enquiry-form/);
  if(route==="/products/track/")assert.match(html,/data-np-order-lookup/);
  if(route==="/products/health-and-wellbeing/")assert(!html.includes('data-commercial-withdrawal="true"'));
 }
 if(!artifact){
  for(const route of ["/assets/media/esco/esco-p07-image01.webp","/assets/media/esco/previews/esco-cat-0373.svg","/assets/data/esco-uk-guide-prices.json","/assets/data/esco-model-photo-map.json"]){
   const u=new URL(route,origin);u.searchParams.set("withdrawal",sha);
   const r=await fetch(u,{redirect:"error",headers:{"Cache-Control":"no-cache, no-store"},signal:AbortSignal.timeout(15000)});
   assert([404,410].includes(r.status),route+": retired asset remains");
  }
  const r=await fetch("https://vflz5z5jfc.execute-api.eu-north-1.amazonaws.com/readiness",{redirect:"error",signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200);const ready=await r.json();assert.equal(ready.checkout_ready,false);assert.equal(ready.payment_collection_active,false);assert.equal(ready.portfolio_withdrawn,true);assert.deepEqual(ready.approved_catalogue_ids,[]);
 }
 const nut=await verifyWithdrawal(process.cwd(),{artifact,live:!artifact,escoWithdrawn:true});
 return {mode:artifact?"artifact":"live",withdrawnEscoReferences:373,remainingEscoMarketplaceEntries:0,verifiedEscoRoutes:ESCO_ROUTES.length,nutraxin:nut,liveVerified:!artifact};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [mode,root,sourceSha]=process.argv.slice(2);assert(["--artifact","--live"].includes(mode));
 console.log("ESCO withdrawal verification:",JSON.stringify(await verifyEsco({artifact:mode==="--artifact"?root:null,sha:mode==="--artifact"?sourceSha:root})));
}
