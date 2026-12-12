import test from "node:test";
import "./test-connective-source-directory.mjs";
import assert from "node:assert/strict";
import {draftRetailPrice,validGtin,releasedOffer,validateRetailManifest,quoteRetailBasket,checkoutLines} from "../src/core/multibrand-retail.mjs";
const now=100000;
const base={sku:"NP-CP-4006381333931",gtin:"4006381333931",name:"Fixture supplement",pack:"30 tablets",productClass:"food_supplement",identityConfirmed:true,imageRightsConfirmed:true,ukRetailApproved:true,priceApproved:true,stockVerified:true,fulfilmentVerified:true,orderingEnabled:true,availableQuantity:5,vatTreatmentVerified:true,vatBasisPoints:2000,netMinor:1000,grossMinor:1200};
const nut={...base,sku:"NUT-UK-FIXTURE"};
const zero={...base,sku:"NP-CP-96385074",gtin:"96385074",vatBasisPoints:0,grossMinor:1000};
const manifest=(products=[base,nut])=>({schema:"novapharm-multibrand-retail-v1",currency:"GBP",origin:"novapharmhealthcare.com",checkoutReady:true,version:"fixture",expiresAt:now+60000,products});
test("GTIN checksum and identity",()=>{assert(validGtin(base.gtin));assert(!validGtin("4006381333932"));assert(!releasedOffer({...base,sku:"NP-CP-4006381333932"}));});
test("mixed brand and tax basket, exact integer amounts",()=>{const lines=[{sku:base.sku,quantity:2},{sku:nut.sku,quantity:3}];const q=quoteRetailBasket(lines,manifest(),now);assert.deepEqual([q.netMinor,q.vatMinor,q.grossMinor],[5000,1000,6000]);assert.deepEqual(checkoutLines(lines,manifest(),now),lines);});
test("supplier-backed ordering is not misrepresented as warehouse stock",()=>{
 const r={...base,supplyModel:"supplier_backed",stockVerified:false,supplierBackedOrdering:true,orderingCapacityOnly:true};
 assert(releasedOffer(r));
 assert.equal(quoteRetailBasket([{sku:r.sku,quantity:1}],manifest([r]),now).grossMinor,1200);
 for(const change of [{orderingCapacityOnly:false},{supplierBackedOrdering:false},{stockVerified:true}])
  assert(!releasedOffer({...r,...change}));
});

test("reject medicines, missing release approvals, VAT inconsistency and unverified stock",()=>{for(const change of [{productClass:"medicine"},{priceApproved:false},{vatTreatmentVerified:false},{stockVerified:false},{imageRightsConfirmed:false},{ukRetailApproved:false},{fulfilmentVerified:false},{orderingEnabled:false},{grossMinor:1201},{availableQuantity:0}])assert.equal(validateRetailManifest(manifest([{...base,...change}]),now),null);});
test("reject unknown SKU, duplicate lines, excess stock, stale manifest",()=>{for(const lines of [[{sku:"NP-CP-unknown",quantity:1}],[{sku:base.sku,quantity:1},{sku:base.sku,quantity:1}],[{sku:base.sku,quantity:6}]])assert.equal(quoteRetailBasket(lines,manifest(),now),null);assert.equal(validateRetailManifest({...manifest(),expiresAt:now},now),null);});
test("client totals and private properties never become checkout lines",()=>{assert.deepEqual(checkoutLines([{sku:base.sku,quantity:1,grossMinor:1,supplierCost:1}],manifest(),now),[{sku:base.sku,quantity:1}]);});

test("20 percent default draft pricing; verified statutory exceptions preserved",()=>{assert.deepEqual(draftRetailPrice(1000),{netMinor:1000,vatBasisPoints:2000,vatMinor:200,grossMinor:1200});assert.equal(draftRetailPrice(1000,0).grossMinor,1000);assert.equal(draftRetailPrice(1000,500).grossMinor,1050);assert.equal(draftRetailPrice(1000,100),null);assert(releasedOffer(zero));assert(!releasedOffer({...zero,vatTreatmentVerified:false}));});


import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";

test("approved catalogue emits crawlable product content and never fabricates an offer",()=>{
 const dir=mkdtempSync(join(tmpdir(),"np-catalogue-fixture-"));
 const put=(path,value)=>{const file=join(dir,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,value);};
 const get=path=>readFileSync(join(dir,path),"utf8");
 const gen=fileURLToPath(new URL("./generate-retail-expansion.mjs",import.meta.url));
 const run=()=>spawnSync(process.execPath,[gen],{cwd:dir,encoding:"utf8"});
 const shell='<!doctype html><html><head><title>Products</title><link rel="canonical" href="https://novapharmhealthcare.com/products/"><meta name="description" content="Products"><meta property="og:title" content="Products"></head><body data-route="/products/"><main><h1>Products</h1></main></body></html>';
 const image="/assets/media/products/connective/4006381333931/front-800.webp";
 const approved={ean:"4006381333931",brand:"Fixture Brand",name:"Fixture supplement",category:"Vitamins",pack:"30 tablets",image,identityConfirmed:true,imageRightsConfirmed:true,publicListingApproved:true,productClass:"food_supplement",description:"Reviewed fixture only.",ingredients:"Fixture ingredient",directions:"Fixture directions",warnings:"Fixture warnings"};
 try{
  put("products/index.html",shell);
  put(image.slice(1),"synthetic test asset");
  const products=["vitamin-d3-120-tablets","magnesium-daily-60-tablets","collagen-gold-30-sachets","magnesium-complex-60-tablets","vitamin-d3-k2-120-tablets","vitamin-c-1000mg-30-tablets"].map(slug=>({slug,image,name:"Fixture",pack:"30 tablets",retail_price_pence:2400}));
  put("assets/data/nutraxin-retail-catalogue.json",JSON.stringify({products}));
  // The pharmacy generator uses the neutral corporate card, not withdrawn supplier imagery.
  const corporateCard="/assets/brand/novapharm-open-graph-1200x630-white.jpg";
  put(corporateCard.slice(1),"synthetic corporate card");
  const socialSource={
    route:"/capabilities/",
    page:"https://novapharmhealthcare.com/capabilities/",
    url:corporateCard,
    type:"image/jpeg",
    width:1200,
    height:630,
    alt:"Fixture corporate social card",
    absoluteUrl:"https://novapharmhealthcare.com"+corporateCard
  };
  put("seo/generated/social-image-register.json",JSON.stringify([socialSource]));
  put("seo/generated/page-metadata-register.json","[]");
  put("seo/generated/structured-data-register.json","[]");
  put("sitemap.xml",'<urlset><url><loc>https://novapharmhealthcare.com/products/</loc></url></urlset>');
  put("config/retail/approved-connective-checkout-release-20261126.json",JSON.stringify({catalogueLastModifiedOn:"2026-11-29"}));
  const path="src/content/approved-consumer-catalogue.json";
  const route="products/health-and-wellbeing/4006381333931/index.html";
  for(const change of [{ean:"4006381333932"},{imageRightsConfirmed:false},{productClass:"medicine"},{warnings:""},{supplierCost:1}]){
   put(path,JSON.stringify([{...approved,...change}]));
   put("products/index.html",shell);
   const rejected=run();assert.notEqual(rejected.status,0,rejected.stdout+rejected.stderr);
   assert(!existsSync(join(dir,route)));
  }
  put(path,JSON.stringify([approved]));
  for(let i=0;i<2;i++){
   put("products/index.html",shell);
   const result=run();assert.equal(result.status,0,result.stdout+result.stderr);
   const html=get(route);
   assert(html.includes('data-npr-retail-sku="NP-CP-4006381333931"'));
   const collection=get("products/health-and-wellbeing/index.html");
   assert(collection.includes('data-npr-collection-query'));
   assert(collection.includes('data-npr-collection-section'));
   assert(collection.includes('data-npr-live-offer-status role="status"'));
   assert(collection.includes('Products without a current price cannot be ordered online.'));
   assert(collection.includes('data-npr-retail-sku="NP-CP-4006381333931"'));
   assert(collection.includes('connective-collection-search.js'));
   assert(collection.includes('data-nps-collection-ui hidden'));
   for(const key of ['brand','category','format','availability','price','sort'])assert(collection.includes('data-nps-filter="'+key+'"'));
   assert(collection.includes('data-nps-quick') && collection.includes('data-nps-bag'));
   assert.equal((collection.match(/<h1\b/g)||[]).length,1);
   const landing=get("products/index.html");
   assert(landing.includes('href="/products/health-and-wellbeing/"'));
   assert(html.includes("Fixture warnings"));
   assert(html.includes("Fixture ingredient")&&html.includes("Fixture directions"));
   assert(html.includes('class="npr-wrap npr-section nbp-overview"'));
   assert(html.includes('class="nbp-information-band"'));
   assert(html.includes("At a glance.")&&html.includes("Good to know."));
   assert.equal((html.match(/data-npr-retail-sku="NP-CP-4006381333931"/g)||[]).length,1);
   assert(!html.includes('class="npr-sticky"'));
   const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
   assert.equal(schema.gtin13,approved.ean);assert.equal(schema["@type"],"Product");
   assert(!Object.hasOwn(schema,"offers"));
   assert.equal(get("sitemap.xml").split("<loc>https://novapharmhealthcare.com/products/health-and-wellbeing/4006381333931/</loc>").length,2);
   assert(get("sitemap.xml").includes("<loc>https://novapharmhealthcare.com/products/health-and-wellbeing/4006381333931/</loc><lastmod>2026-11-29</lastmod>"));
   const register=JSON.parse(get("seo/generated/page-metadata-register.json"));
   assert.equal(register.length,3); // Product, collection and pharmacy landing page.
   assert(register.some(p=>p.file===route));
   assert(register.some(p=>p.route==="/products/health-and-wellbeing/"));
   assert(register.some(p=>p.route==="/pharmacy-partners/"));
   const socials=JSON.parse(get("seo/generated/social-image-register.json"));
   assert.equal(socials.filter(p=>p.route==="/pharmacy-partners/").length,1);
   assert.equal(socials.find(p=>p.route==="/pharmacy-partners/").url,corporateCard);
   assert(!get("pharmacy-partners/index.html").includes("/products/nutraxin/magnesium-complex-60-tablets/"));
   const pharmacyHtml=get("pharmacy-partners/index.html");
   assert(pharmacyHtml.includes('property="og:image"'));
   assert(pharmacyHtml.includes(socialSource.absoluteUrl));
   const structured=JSON.parse(get("seo/generated/structured-data-register.json"));
   assert.equal(structured.filter(p=>p.route==="/pharmacy-partners/").length,1);
   assert.deepEqual(socials.find(p=>p.route==="/pharmacy-partners/"),{...socialSource,route:"/pharmacy-partners/",page:"https://novapharmhealthcare.com/pharmacy-partners/"});
   for(const property of ["og:image","og:image:secure_url","og:image:type","og:image:width","og:image:height","og:image:alt"]){
    assert.equal(pharmacyHtml.split('property="'+property+'"').length,2,property+" must occur exactly once");
   }
   assert(pharmacyHtml.includes('name="twitter:image" content="'+socialSource.absoluteUrl+'"'));
   assert(pharmacyHtml.includes("<!-- page-specific-social-start -->"));
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("Connective collection search normalizes names and terms",async()=>{
 const {matchesCollectionProduct}=await import("../assets/js/connective-collection-search.js");
 assert(matchesCollectionProduct("Vitabiotics Ultra Vitamin D 96 Tablets","vitamin d"));
 assert(matchesCollectionProduct("Salus Floradix Herb Tea","  FLORADIX  "));
 assert(!matchesCollectionProduct("Vitabiotics Original","Vicks"));
});

test("Connective private intake projection self-test", async()=>{
 const {spawnSync:spawn}=await import("node:child_process");
 const {fileURLToPath}=await import("node:url");
 const result=spawn(process.execPath,[fileURLToPath(new URL("./compile-connective-approved-catalogue.mjs",import.meta.url)),"--self-test"],{encoding:"utf8"});
 assert.equal(result.status,0,result.stdout+result.stderr);
});

test("Private Connective offer import rejects unverified commercial and stock evidence", async()=>{
 const {spawnSync:spawn}=await import("node:child_process");
 const {fileURLToPath}=await import("node:url");
 const script=fileURLToPath(new URL("./prepare-connective-retail-offers.mjs",import.meta.url));
 const result=spawn(process.execPath,[script,"--self-test"],{encoding:"utf8"});
 assert.equal(result.status,0,result.stdout+result.stderr);
});

test("Brand logos use stable collection filters and exact catalogue brand matching",async()=>{
 const {matchesCollectionBrand,matchesCollectionProduct}=await import("../assets/js/connective-collection-search.js");
 const {readFileSync}=await import("node:fs");
 const brands=["biogaia","bioglan","centrum","salus","seven-seas","vicks","vitabiotics"];
 for(const path of ["../src/content/products-editorial.html","../products/index.html"]){
  const html=readFileSync(new URL(path,import.meta.url),"utf8");
  for(const brand of brands){
   assert(html.includes('href="/products/health-and-wellbeing/?brand='+brand+'" class="nps-brand-mark'));
  }
  assert(!html.includes('href="/products/nutraxin/" class="nps-brand-mark'));
  assert(!html.includes('/assets/media/brands/nutraxin.png'));
 }
 for(const brand of brands){
  for(const other of brands){
   assert.equal(matchesCollectionBrand(other.toUpperCase().replaceAll("-"," "),brand),other===brand);
  }
 }
 assert(matchesCollectionBrand("SALUS","salus"));
 assert(!matchesCollectionBrand("VICKS","vick"));
 assert(!matchesCollectionBrand("VITABIOTICS","vicks"));
 assert(matchesCollectionBrand("CENTRUM",""));
 assert(matchesCollectionProduct("SALUS Floradix Herb Tea","floradix"));
});
test("Brand-only catalogue hides unrelated cards in mixed approved and source groups",async()=>{
 const {initializeCollection}=await import("../assets/js/connective-collection-search.js");
 const makeCard=(brand,name)=>({hidden:false,querySelector:s=>({textContent:s.endsWith(".npr-kicker")?brand:brand+" "+name})});
 const vicks=makeCard("VICKS","Menthol"),centrum=makeCard("CENTRUM","Advance"),other=makeCard("VICKS","VapoRub"),salus=makeCard("SALUS","Floradix");
 const makeGroup=cards=>({hidden:false,querySelectorAll:()=>cards,querySelector:()=>({textContent:""})});
 const groups=[makeGroup([vicks,centrum]),makeGroup([other]),makeGroup([salus])];
 const input={value:"",addEventListener:(event,fn)=>{input.update=fn;}},heading={},empty={},nav={},spotlight={},status={insertAdjacentElement:(where,link)=>{status.link=link;}};
 const doc={querySelector:s=>({"[data-npr-collection-query]":input,"[data-npr-collection-status]":status,"[data-npr-collection-empty]":empty,".npr-main h1":heading}[s]),querySelectorAll:s=>s==="[data-npr-collection-section]"?groups:[nav,spotlight],createElement:()=>({})};
 initializeCollection(doc,"?brand=vicks");
 assert.equal(heading.textContent,"Vicks products.");
 assert.equal(status.textContent,"Showing 2 products");
 assert.equal(status.link.href,"/products/health-and-wellbeing/");
 assert(!vicks.hidden && !other.hidden && centrum.hidden && salus.hidden);
 assert(groups[2].hidden && nav.hidden && spotlight.hidden);
 input.value="menthol";input.update();
 assert(!vicks.hidden && other.hidden && centrum.hidden && groups[1].hidden);
 assert.equal(status.textContent,"Showing 1 of 2 matching products");
 input.value="no match";input.update();assert.equal(empty.hidden,false);
});

test("Shared health storefront retains each generated product exactly once with no invented offers",async()=>{
 const {collectionDiscoveryRecords}=await import("../assets/js/nutraxin-retail-store.js");
 const makeCard=(gtin,brand,name)=>({querySelector:s=>({
   "a.npr-card-link":{getAttribute:()=>"/products/health-and-wellbeing/"+gtin+"/"},
   ".npr-card-copy h3":{textContent:name},
   ".npr-card-copy .npr-kicker":{textContent:brand},
   ".npr-pack-size":{textContent:"30 tablets"},
   "img":{getAttribute:()=>"/assets/media/products/example.webp"}
 }[s])});
 const first=makeCard("4006381333931","VICKS","Example"),second=makeCard("4004148013010","SALUS","Tea");
 const group=(id,cards)=>({id,querySelector:()=>({textContent:"Vitamins"}),querySelectorAll:()=>cards});
 const top={querySelectorAll:()=>[group("category-0",[first]),group("brand-0",[first,second])]};
 const rows=collectionDiscoveryRecords(top,{products:[]});
 assert.equal(rows.length,2);
 assert.equal(rows[0].category,"Vitamins");
 assert.equal(rows[1].category,"Health & wellbeing");
 assert(rows.every(p=>p.price===null&&p.buy===false));
 assert.equal(rows[1].brand,"SALUS");
});
