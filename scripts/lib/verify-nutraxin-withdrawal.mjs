import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {join} from "node:path";
const read=(root,path)=>readFileSync(join(root,path),"utf8");
const json=(root,path)=>JSON.parse(read(root,path));
// Fixed reviewed public routes. Source records are compared against this list, never used to construct outbound requests.
const PUBLIC_WITHDRAWAL_ROUTES=Object.freeze([
  "/products/nutraxin/",
  "/product-portfolio/nutraxin/",
  "/products/nutraxin/order-request/",
  "/products/nutraxin/vitamin-d3-120-tablets/",
  "/products/nutraxin/vitamin-d3-spray-30ml/",
  "/products/nutraxin/vitamin-d3-k2-120-tablets/",
  "/products/nutraxin/vitamin-d3-k2-spray-30ml/",
  "/products/nutraxin/vitamin-c-1000mg-30-tablets/",
  "/products/nutraxin/vitamin-c-500mg-chewable-30-tablets/",
  "/products/nutraxin/vitamin-max-60-tablets/",
  "/products/nutraxin/vitamin-max-15-effervescent-tablets/",
  "/products/nutraxin/magnesium-complex-60-tablets/",
  "/products/nutraxin/magnesium-daily-60-tablets/",
  "/products/nutraxin/multivitamin-mineral-energy-60-tablets/",
  "/products/nutraxin/womens-multivitamin-complex-60-tablets/",
  "/products/nutraxin/mens-multivitamin-complex-60-tablets/",
  "/products/nutraxin/collagen-gold-30-tablets/",
  "/products/nutraxin/collagen-gold-30-sachets/",
  "/products/nutraxin/collagen-complex-90-tablets/",
  "/products/nutraxin/artoflex-90-tablets/",
  "/products/nutraxin/l-carnitine-60-tablets/",
  "/products/nutraxin/vitamin-b12-60-sublingual-tablets/",
  "/products/nutraxin/magnesium/",
  "/products/nutraxin/vitamin-c/",
  "/products/nutraxin/vitamin-d/",
  "/products/nutraxin/multivitamins/",
  "/products/nutraxin/collagen/"
]);
export function sourceWithdrawal(root) {
  const catalogue=json(root,"assets/data/nutraxin-retail-catalogue.json");
  const register=json(root,"docs/nutraxin-product-register.json");
  const gtins=json(root,"assets/data/nutraxin-gtin-uk.json");
  const categories=json(root,"assets/data/nutraxin-uk-category-intents.json").categories;
  const feed=read(root,"shopping/nutraxin-uk.tsv");
  assert.equal(catalogue.products.length,19);
  assert.equal(register.products.length,19);
  assert.equal(gtins.products.length,19);
  assert.equal(categories.length,5);
  const identity=new Map(register.products.map(p=>[p.sku,p]));
  const byGtin=new Map(gtins.products.map(p=>[p.sku,p]));
  assert.equal(identity.size,19);
  assert.equal(byGtin.size,19);
  assert.equal(new Set(gtins.products.map(p=>p.gtin13)).size,19);
  const slugs=new Set();
  for(const p of catalogue.products){
    assert.match(p.sku,/^NUT-UK-[A-Z0-9-]+$/);
    assert.match(p.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert(!slugs.has(p.slug));
    slugs.add(p.slug);
    assert.equal(p.available_to_sell,false);
    assert.equal(p.ordering_enabled,false);
    const original=identity.get(p.sku),gtin=byGtin.get(p.sku);
    assert(original&&gtin);
    assert.equal(original.slug,p.slug);
    assert.equal(gtin.slug,p.slug);
    assert.equal(gtin.pack,p.pack);
    assert.match(gtin.gtin13,/^\d{13}$/);
    assert.equal([...gtin.gtin13].reduce((sum,n,i)=>sum+Number(n)*(i%2?3:1),0)%10,0);
  }
  for(const c of categories){assert.match(c.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);assert(!slugs.has(c.slug));slugs.add(c.slug);}
  const expectedHeader=["id","title","description","link","image_link","availability","price","condition","brand","gtin","product_type","google_product_category","shipping(country:price)","unit_pricing_measure","unit_pricing_base_measure"].join("\t")+"\n";
  assert.equal(feed,expectedHeader,"Merchant feed must contain only the approved header and zero offers");
  const routes=["/products/nutraxin/","/product-portfolio/nutraxin/","/products/nutraxin/order-request/",...catalogue.products.map(p=>"/products/nutraxin/"+p.slug+"/"),...categories.map(c=>"/products/nutraxin/"+c.slug+"/")];
  assert.equal(new Set(routes).size,27);
  assert.deepEqual([...routes].sort(),[...PUBLIC_WITHDRAWAL_ROUTES].sort(),"Withdrawal source must match every reviewed route");
  return {catalogue,feed,routes,merchantRows:0,disabledSkus:19};
}
export function assertWithdrawalPage(html,route) {
  assert.match(html,/data-commercial-withdrawal="true"/,route+": missing neutral withdrawal page");
  assert.match(html,/name="robots" content="noindex, nofollow"/,route+": missing noindex");
  assert.doesNotMatch(html,/Nutraxin|NUT-UK-|schema\.org\/Product|data-merchant-sku|checkout\.stripe\.com/i,route+": withdrawn offer or brand remains");
  assert.match(html,/href="\/products\/track\/"/,route+": existing-order support missing");
}
export async function verifyWithdrawal(root,{artifact=null,live=false,escoWithdrawn=false}={}) {
  assert(!(artifact&&live));
  const facts=sourceWithdrawal(root);
  if(!artifact&&!live)return {mode:"source",disabledSkus:19,merchantRows:0,verifiedPublicRoutes:0,liveVerified:false};
  const origin="https://novapharmhealthcare.com";
  const get=async p=>{
    if(artifact)return read(artifact,p.slice(1)+(p.endsWith("/")?"index.html":""));
    const u=new URL(p,origin);u.searchParams.set("_withdrawal",process.env.GITHUB_SHA||"manual");
    assert.equal(u.origin,origin);
    const response=await fetch(u,{redirect:"error",headers:{"Cache-Control":"no-cache, no-store"},signal:AbortSignal.timeout(15000)});
    assert.equal(response.status,200,p);
    return response.text();
  };
  assert.equal(await get("/shopping/nutraxin-uk.tsv"),facts.feed);
  for(let i=0;i<PUBLIC_WITHDRAWAL_ROUTES.length;i+=4) await Promise.all(PUBLIC_WITHDRAWAL_ROUTES.slice(i,i+4).map(async p=>assertWithdrawalPage(await get(p),p)));
  const sitemap=await get("/sitemap.xml");
  assert.doesNotMatch(sitemap,/<loc>https:\/\/novapharmhealthcare\.com\/(?:products|product-portfolio)\/nutraxin(?:\/|<)/i);
  const marketplace=JSON.parse(await get("/assets/data/commerce-marketplace.json"));
  assert.equal(marketplace.products.length,escoWithdrawn?0:373);
  assert(marketplace.products.every(p=>p.brand==="ESCO"&&!String(p.sku).startsWith("NUT-UK-")));
  const catalogue=JSON.parse(await get("/assets/data/nutraxin-retail-catalogue.json"));
  assert.equal(catalogue.products.length,19);
  assert(catalogue.products.every(p=>!p.available_to_sell&&!p.ordering_enabled&&p.retail_price_pence===null&&p.image===""));
  const promotional=["/products/","/products/marketplace/","/corporate-gifts/","/pharmacy-partners/"];
  for(const p of promotional){
    const html=await get(p);
    assert.doesNotMatch(html,/\/assets\/media\/(?:products\/nutraxin\/|brands\/nutraxin\.png)|data-nps-brand="nutraxin"/i,p+": withdrawn imagery remains");
  }
  for(const p of ["/products/nutraxin/bag/","/products/nutraxin/account/","/products/track/","/products/health-and-wellbeing/",...(!escoWithdrawn?["/products/esco/"]:[])]){
    const html=await get(p);assert(!html.includes('data-commercial-withdrawal="true"'),p+": shared service unexpectedly withdrawn");
  }
  if(artifact){
    for(const p of ["assets/media/products/nutraxin","assets/media/brands/nutraxin.png","assets/data/nutraxin-gtin-uk.json"])assert(!existsSync(join(artifact,p)),p+": withdrawn media or metadata remains");
  }else{
    // Fixed reviewed public probe paths; no local catalogue data is sent in requests.
    const mediaPaths=["/assets/media/products/nutraxin/"+"vitamin-d3-120-tablets-480.avif","/assets/media/brands/nutraxin.png"];
    for(const p of mediaPaths){
      const response=await fetch(new URL(p,origin),{redirect:"error",headers:{"Cache-Control":"no-cache, no-store"},signal:AbortSignal.timeout(15000)});
      assert([404,410].includes(response.status),p+": withdrawn media still publicly accessible");
    }
    const contact=await get("/contact/");
    assert.match(contact,/data-live-b2b-enquiry-form/,"AWS-backed contact release not verified");
  }
  return {mode:live?"live":"artifact",disabledSkus:19,merchantRows:0,verifiedPublicRoutes:facts.routes.length,liveVerified:live};
}
