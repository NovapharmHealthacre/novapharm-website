// Candidate-only transformation of a previously verified isolated public artifact.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,readdirSync,rmSync,existsSync,openSync,closeSync,fstatSync,ftruncateSync,writeSync,constants} from "node:fs";
import {join,resolve,relative} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {receipt,verifyOriginalHtml} from "./lib/original-v10-v13-production-contract.mjs";
const PREVIOUS="5dea8831b23d3e575c632f170cad6bace258f3df";
const BASE="https://novapharmhealthcare.com";
const paths=["/products/esco/","/products/esco/bag/","/products/marketplace/"];
const publicBrand=/\bESCO(?:\s+Anand)?\b|Eastern Surgical Company/i;
const itemIdentity=/\b(?:NP-ESCO|ESCO-CAT)-\d{4}\b/i;
const asset=/\/assets\/(?:media\/esco\/|data\/esco-(?:catalogue|model-photo-map|uk-guide-prices)\.json)/i;
const read=p=>readFileSync(p,"utf8");
const json=p=>JSON.parse(read(p));
function editExisting(file,transform,optional=false){
 let fd;try{fd=openSync(file,constants.O_RDWR|constants.O_NOFOLLOW);}catch(e){if(optional&&e.code==="ENOENT")return;throw e;}
 try{
  assert(fstatSync(fd).isFile(),"Expected regular staged file");
  const before=readFileSync(fd,"utf8"),after=transform(before);
  if(after!==before){const n=Buffer.byteLength(after,"utf8");assert.equal(writeSync(fd,after,0,"utf8"),n);ftruncateSync(fd,n);}
 }finally{closeSync(fd);}
}
function walk(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
  const p=join(dir,e.name);assert(!e.isSymbolicLink(),"Symlinks forbidden in staged artifact");
  return e.isDirectory()?walk(p):e.isFile()?[p]:[];
 });
}
function localRoute(value){
 try{
  if(!/^(?:https:\/\/|\/(?!\/))/i.test(value))return "";
  const url=new URL(value,BASE);return url.origin===BASE?url.pathname:"";
 }catch{return "";}
}
const removedRoute=p=>/^\/(?:products|product-portfolio)\/esco(?:\/|$)/i.test(p)||p==="/products/marketplace/";
function neutralPage(sha){
 return '<!doctype html>\n<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><meta name="novapharm-source-sha" content="'+sha+'"><title>Product range no longer available | NovaPharm Healthcare</title></head><body><main data-commercial-withdrawal="true"><h1>This product range is no longer available.</h1><p>For help with an existing order, contact customer care.</p><nav aria-label="Next steps"><a href="/products/">Available products</a> · <a href="/products/track/">Track an existing order</a> · <a href="/contact/">Contact customer care</a></nav></main></body></html>\n';
}
function stripLinks(html){
 return html.replace(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>[\s\S]*?<\/a>/gi,(tag,href)=>removedRoute(localRoute(href))?"":tag);
}
export function stageEsco(root,sha){
 const out=resolve(root);assert(out.startsWith(resolve(tmpdir())+"/"),"Only a temporary isolated candidate may be modified");
 assert.match(sha,/^[a-f0-9]{40}$/);
 const marketplace=join(out,"assets/data/commerce-marketplace.json");
 const index=json(marketplace);assert.equal(index.products.length,373);assert(index.products.every(p=>p.brand==="ESCO"));
 const catalogue=join(out,"assets/data/esco-catalogue.json");
 const historic=json(catalogue);assert.equal(historic.entriesTotal,373);
 assert.equal(historic.categories.flatMap(c=>c.entries).length,373);
 const cp=join(out,"products/health-and-wellbeing/index.html"),tracker=join(out,"products/track/index.html");
 const cpOriginal=read(cp),trackerOriginal=read(tracker);
 const previousDesign=receipt(out,PREVIOUS);
 assert.equal(previousDesign.digest,"0457b0ec470fa2162d0f55b94b4e461b7376094061dfea95a06feab57060a67a","Previously accepted original design receipt mismatch");
 const previousReceipt='<meta name="novapharm-source-sha" content="'+PREVIOUS+'">';
 const nextReceipt='<meta name="novapharm-source-sha" content="'+sha+'">';
 const neutral=neutralPage(sha);
 for(const route of paths){
  const dir=join(out,route.slice(1)),page=join(dir,"index.html");
  editExisting(page,()=>neutral);
  for(const file of readdirSync(dir,{withFileTypes:true})){
   if(file.isFile()&&/^(?:index\.txt|__next.*\.txt)$/.test(file.name))rmSync(join(dir,file.name));
  }
 }
 writeFileSync(marketplace,JSON.stringify({schema:index.schema,sourceScope:"withdrawn-portfolio",notPaymentAuthority:true,products:[]},null,2)+"\n");
 // Do not publish source catalogue details, guide prices, model photo mappings or brand imagery.
 writeFileSync(catalogue,JSON.stringify({currency:"GBP",checkoutEnabled:false,requestQuoteOnly:false,entriesTotal:0,modelCodedEntries:0,categories:[],portfolioWithdrawn:true},null,2)+"\n");
 const config=join(out,"assets/data/esco-checkout-config.json"),cfg=json(config);
 writeFileSync(config,JSON.stringify({...cfg,enabled:false,portfolio_withdrawn:true,presentation:"Existing order support only"},null,2)+"\n");
 for(const p of ["assets/data/esco-model-photo-map.json","assets/data/esco-uk-guide-prices.json","assets/media/esco","assets/media/brands/esco.png"]){rmSync(join(out,p),{recursive:true,force:true});}
 for(const p of ["sitemap.xml","sitemap-images.xml"]){
  const target=join(out,p);
  editExisting(target,original=>original.replace(/<url(?:\s[^>]*)?>[\s\S]*?<\/url>/g,block=>{
   const loc=block.match(/<loc>([^<]+)<\/loc>/)?.[1]??"";
   return removedRoute(localRoute(loc))?"":block.replace(/<image:image(?:\s[^>]*)?>[\s\S]*?<\/image:image>/g,v=>asset.test(v)?"":v);
  }),true);
 }
 const guide=join(out,"llms.txt");editExisting(guide,original=>original.split("\n").filter(l=>!publicBrand.test(l)&&!l.includes("/products/marketplace/")).join("\n"),true);
 for(const file of walk(out).filter(p=>/\.html?$/.test(p))){
  editExisting(file,before=>{
  let html=before;
  // Remove the equipment cards before stripping shared links; leave other portfolios intact.
  html=html.replace(/<article class="nps-collection">\s*<a href="\/products\/esco\/">[\s\S]*?<\/article>/g,"");
  html=html.replace(/<section\b[^>]*\bid="esco-collection"[^>]*>[\s\S]*?<\/section>/g,"");
  html=stripLinks(html);
  if(file===tracker){
   html=html.replaceAll("Order Status | Nutraxin &amp; ESCO | NovaPharm","Order Status | NovaPharm").replaceAll("One private reference. A clear status from the secure Nutraxin or ESCO order service.","One private reference. A clear status from the secure order service.").replaceAll("Enter your complete reference from checkout or the ESCO order-request confirmation.","Enter your complete reference from your order confirmation.").replaceAll("NUT-… or ESCO-…","Your order reference").replaceAll("An ESCO order request does not mean payment has been taken.","An order request does not mean payment has been taken.").replaceAll("Check the latest order or order request status for NovaPharm Nutraxin and ESCO.","Check the latest status of your NovaPharm order or order request.").replaceAll("Personal Nutraxin account","Personal account");
  }
  // Preserve the exact release identity on every previously stamped public page.
  if(html.includes(previousReceipt)){
   assert.equal(html.split(previousReceipt).length,2,"Duplicate previous source receipt");
   html=html.replace(previousReceipt,nextReceipt);
  }
  // Remove brand-only social imagery metadata; never remove retained product photos.
  html=html.replace(/<meta\b[^>]*>/gi,tag=>asset.test(tag)?"":tag);
  return html;
  });
 }
 // Historical tracking remains, even where it recognises historical ESCO order IDs.
 assert(trackerOriginal.includes("data-np-order-lookup")&&read(tracker).includes("data-np-order-lookup"));
 assert.equal(read(cp),stripLinks(cpOriginal).replace(previousReceipt,nextReceipt),"Retained consumer collection changed beyond link withdrawal and source receipt");
 assert(read(cp).includes(nextReceipt),"Retained consumer collection must have exact source receipt");
 const finalDesign=receipt(out,sha);
 assert.equal(finalDesign.records.length,previousDesign.records.length);
 for(const rec of finalDesign.records.filter(r=>!["index.html","technology/index.html"].includes(r.path)))assert.deepEqual(rec,previousDesign.records.find(x=>x.path===rec.path),"Approved design asset changed");
 assert.equal(json(marketplace).products.length,0);
 assert.equal(json(catalogue).entriesTotal,0);
 assert.equal(json(config).enabled,false);
 for(const route of paths)assert.equal(read(join(out,route.slice(1),"index.html")),neutral);
 const residual=[];
 for(const file of walk(out).filter(p=>/\.html?$/.test(p))){
  const html=read(file);
  const visible=[...html.matchAll(/>([^<>]{1,1000})</g)].map(m=>m[1]).filter(s=>publicBrand.test(s));
  if(asset.test(html)||itemIdentity.test(html)||visible.length)residual.push({path:relative(out,file),brandText:visible.slice(0,3).map(s=>s.slice(0,150)),asset:asset.test(html),identity:itemIdentity.test(html)});
 }
 // Candidate diagnostics are fail-closed. No publishing step exists in this workflow.
 assert.equal(residual.length,0,"Unresolved commercial branding: "+JSON.stringify(residual));
 const hydration=walk(out).filter(p=>/\/(?:index\.txt|__next[^/]*\.txt)$/.test(p));
 for(const file of hydration){const content=read(file);assert(!asset.test(content)&&!itemIdentity.test(content),"Residual catalogue hydration: "+relative(out,file));}
 return {withdrawnReferences:373,marketplaceEntries:0,withdrawnRoutes:paths.length,verifiedDesignRecords:finalDesign.records.length,designDigest:finalDesign.digest,publicVerified:false,mode:"candidate"};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify(stageEsco(process.argv[2],process.argv[3])));
}
