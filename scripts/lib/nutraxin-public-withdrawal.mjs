// Final public-artefact withdrawal only. Historical source and transaction data are not deleted.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync, readdirSync, rmSync, openSync, closeSync, fstatSync, ftruncateSync, writeSync, constants } from "node:fs";
import { join, resolve, relative, dirname } from "node:path";

const read = p => readFileSync(p, "utf8");
const json = p => JSON.parse(read(p));
const safeSlug = s => typeof s === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const mediaReference = /\/assets\/media\/(?:products\/nutraxin\/|brands\/nutraxin\.png)/i;
const withdrawnHref = /^\/(?:products|product-portfolio)\/nutraxin(?:\/|$)/i;
const sharedHref = /^\/products\/nutraxin\/(?:bag|account|gift-cards)(?:\/|$|[?#])/i;
const origin="https://novapharmhealthcare.com";
const routeOnly = s => {
  if(typeof s!=="string" || !/^(?:https:\/\/|\/(?!\/))/i.test(s))return "";
  try{const url=new URL(s,origin);return url.origin===origin&&!url.username&&!url.password?url.pathname:"";}catch{return "";}
};
// Operate on the same opened, regular file, not a check-then-reopen path.
function editExisting(file, transform, optional=false){
  let fd;
  try{fd=openSync(file,constants.O_RDWR|constants.O_NOFOLLOW);}
  catch(e){if(optional&&e.code==="ENOENT")return;throw e;}
  try{
    assert(fstatSync(fd).isFile(),"Expected regular staged file: "+file);
    const before=readFileSync(fd,"utf8"),after=transform(before);
    if(after!==before){
      const n=Buffer.byteLength(after,"utf8");
      assert.equal(writeSync(fd,after,0,"utf8"),n,"Incomplete staged write: "+file);
      ftruncateSync(fd,n);
    }
  }finally{closeSync(fd);}
}
export function stripWithdrawnPublicLinks(html){
  return html.replace(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>[\s\S]*?<\/a>/gi,(anchor,href)=>{
    const route=routeOnly(href);
    return withdrawnHref.test(route)&&!sharedHref.test(route)?"":anchor;
  }).replaceAll("Nutraxin food supplements have a separate UK consumer shopping journey, subject to product information and order terms. ","");
}
const walk = (dir, out=[]) => {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir,{withFileTypes:true})) {
    const f=join(dir,e.name);
    if(e.isDirectory()) walk(f,out);
    else if(e.isFile()) out.push(f);
  }
  return out;
};

export function stageNutraxinWithdrawal(sourceRoot, stagedRoot, sourceSha) {
  const root=resolve(sourceRoot), output=resolve(stagedRoot);
  assert(root!==output && !root.startsWith(output+"/"),"Withdrawal must only change an isolated staged artifact");
  assert(/^[a-f0-9]{40}$/.test(sourceSha),"Exact release source SHA required");
  const source=json(join(root,"assets/data/nutraxin-retail-catalogue.json"));
  const categories=json(join(root,"assets/data/nutraxin-uk-category-intents.json")).categories;
  assert.equal(source.products.length,19);
  assert(source.products.every(p=>p.sku.startsWith("NUT-UK-") && p.available_to_sell===false && p.ordering_enabled===false && safeSlug(p.slug)));
  assert.equal(new Set(source.products.map(p=>p.slug)).size,19);
  assert.equal(categories.length,5);
  assert(categories.every(c=>safeSlug(c.slug)));
  const routes=["products/nutraxin","product-portfolio/nutraxin","products/nutraxin/order-request",...source.products.map(p=>"products/nutraxin/"+p.slug),...categories.map(c=>"products/nutraxin/"+c.slug)];
  assert.equal(new Set(routes).size,27);
  const feed=join(output,"shopping/nutraxin-uk.tsv");
  assert.equal(read(feed).trimEnd().split(/\r?\n/).length,1,"Withdrawn Merchant feed must contain zero offers");

  const notice='<!doctype html>\n<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><meta name="novapharm-source-sha" content="'+sourceSha+'"><title>Product no longer available | NovaPharm Healthcare</title><style>body{margin:0;font:1rem/1.6 system-ui,sans-serif;color:#171717;background:#fff}main{max-width:42rem;margin:12vh auto;padding:2rem}a{color:#243f83}h1{font-size:clamp(2rem,5vw,3rem);line-height:1.15}nav{display:flex;gap:1.5rem;flex-wrap:wrap}</style></head><body><main data-commercial-withdrawal="true"><p>NovaPharm Healthcare</p><h1>This product range is no longer available.</h1><p>For assistance with an existing order, please contact our customer care team.</p><nav aria-label="Next steps"><a href="/products/">Explore available products</a><a href="/products/track/">Track an existing order</a><a href="/contact/">Contact customer care</a></nav></main></body></html>\n';
  for(const route of routes){
    const dir=join(output,route), file=join(dir,"index.html");
    // Delete only public route-local Next payload files, never shared subdirectories.
    for(const e of readdirSync(dir,{withFileTypes:true})) {
      if(e.isFile() && e.name!=="index.html" && /^(?:index\.txt|__next.*\.txt)$/.test(e.name)) rmSync(join(dir,e.name));
    }
    editExisting(file,()=>notice);
  }

  // Preserve SKU identities for removal of cached legacy bag lines, without publishing product information.
  const catalogueFile=join(output,"assets/data/nutraxin-retail-catalogue.json");
  const original=json(catalogueFile);
  assert.equal(original.products.length,19);
  const retained=original.products.map((p,i)=>({
    sku:p.sku,slug:"withdrawn-"+String(i+1).padStart(2,"0"),name:"Product no longer available",
    pack:"Withdrawn reference",range:"Unavailable",image:"",retail_price_pence:null,
    retail_net_pence:null,available_to_sell:false,ordering_enabled:false
  }));
  assert(retained.every((p,i)=>p.sku===source.products[i].sku),"Unexpected public catalogue identity");
  writeFileSync(catalogueFile,JSON.stringify({...original,products:retained},null,2)+"\n");
  for(const p of ["assets/data/nutraxin-gtin-uk.json","assets/data/nutraxin-uk-category-intents.json","assets/data/nutraxin-uk-search-intents.json","assets/media/products/nutraxin","assets/media/brands/nutraxin.png"]){
    rmSync(join(output,p),{recursive:true,force:true});
    assert(!existsSync(join(output,p)));
  }
  // Remove obsolete canonical and image-sitemap entries, preserving unrelated entries.
  for(const name of ["sitemap.xml","sitemap-images.xml"]){
    const file=join(output,name);
    editExisting(file,original=>{
    const xml=original.replace(/<url(?:\s[^>]*)?>[\s\S]*?<\/url>/g,block=>{
      const loc=block.match(/<loc>([^<]+)<\/loc>/)?.[1]??"";
      return withdrawnHref.test(routeOnly(loc))?"":block.replace(/<image:image(?:\s[^>]*)?>[\s\S]*?<\/image:image>/g,b=>mediaReference.test(b)?"":b);
    });
    assert(!mediaReference.test(xml),"Withdrawn image still in sitemap: "+name);
    return xml;
    },true);
  }
  const guide=join(output,"llms.txt");
  editExisting(guide,original=>{
    let text=original.replace(/^## Nutraxin UK food supplements\s*$\n?/m,"## Products and healthcare");
    text=text.split("\n").filter(line=>!(/nutraxin/i.test(line))).join("\n");
    const links=[...text.matchAll(/\]\((https:\/\/[^\s)]+)\)/g)].map(m=>routeOnly(m[1]));
    assert(links.some(path=>path==="/products/"),"Retained Products source guide link missing");
    return text;
  },true);
  const marketplace=json(join(output,"assets/data/commerce-marketplace.json"));
  assert.equal(marketplace.products.length,373);
  assert(marketplace.products.every(p=>p.brand==="ESCO" && !String(p.sku).startsWith("NUT-UK-")));
  const aiFeed=join(output,"feeds/chatgpt-products.csv");
  if(existsSync(aiFeed))assert(!/NUT-UK-|nutraxin/i.test(read(aiFeed)),"Withdrawn product in discovery feed");

  // Remove only exact links to withdrawn routes; shared checkout/account URLs remain for order support.
  const residual=[];
  for(const file of walk(output).filter(f=>/\.html?$/.test(f))){
    const html=read(file);
    let updated=stripWithdrawnPublicLinks(html);
    // No silent edits of other branded HTML, product metadata, imagery, or a shared control.
    // Shared historical account and generic gift-card routes retain their functionality, not old social advertising.
    updated=updated.replace(/<meta\b[^>]*(?:property|name)=["\'](?:og:image(?::[^"\']*)?|twitter:image(?::[^"\']*)?)["\'][^>]*>/gi,tag=>/nutraxin/i.test(tag)?"":tag);
    if(updated!==html)writeFileSync(file,updated,"utf8");
    if(mediaReference.test(updated))residual.push(relative(output,file));
  }
  assert.equal(residual.length,0,"Unresolved withdrawn media references in: "+residual.join(", "));
  for(const route of routes){
    const html=read(join(output,route,"index.html"));
    assert(html.includes('data-commercial-withdrawal="true"') && html.includes('noindex, nofollow'));
    assert(!/Nutraxin|NUT-UK-|schema\.org\/Product|data-merchant-sku/i.test(html));
  }
  for(const route of ["products/nutraxin/bag","products/nutraxin/account","products/track","products/health-and-wellbeing","products/esco"]){
    assert(existsSync(join(output,route,"index.html")),"Shared journey removed: "+route);
  }
  return { withdrawnRoutes:routes.length, merchantRows:0, publicSkuPlaceholders:retained.length };
}
