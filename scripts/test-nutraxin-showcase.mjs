import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd());
const read = (p) => readFileSync(resolve(root, p), "utf8");
const master = read("src/content/nutraxin-showcase.html").trim();
const page = read("products/nutraxin/index.html");
const css = read("assets/css/nutraxin-lineup.css");
const publicNutraxinCssSha256 = createHash("sha256").update(readFileSync(resolve(root, "assets/css/nutraxin-lineup.css"))).digest("hex");
const expectedNutraxinCssHref = `href="/assets/css/nutraxin-lineup.css?v=20261111-forensic-design-v3&amp;sha256=${publicNutraxinCssSha256}"`;
const script = read("scripts/apply-corporate-product-discipline.mjs");
const register = JSON.parse(read("apps/corporate/data/nutraxin-product-register.json"));
const corporateRenderer = read("apps/corporate/components/page-renderer.tsx");
const corporateLayout = read("apps/corporate/app/layout.tsx");
const products = [...register.products].sort((a,b)=>a.catalogueOrder-b.catalogueOrder);
const ranges = [...new Set(products.map(p=>p.range))];
const marker = "data-nx-product-slug=";

assert.equal(products.length,19,"The approved catalogue must contain 19 products");
assert.equal(ranges.length,6,"The approved catalogue must contain six ranges");
assert.equal((master.match(/class="nx-product-card"/g)||[]).length,19,"All 19 product cards must appear exactly once");
assert.equal((master.match(/class="nx-range-section nx-range-section-/g)||[]).length,6,"All six ranges must appear");
assert.equal((master.match(/<h1\b/g)||[]).length,1,"One page title");
assert.ok(master.includes('<h1 id="nx-title">Nutraxin in the UK.</h1>') && page.includes('<h1 id="nx-title">Nutraxin in the UK.</h1>'), "Canonical collection title must identify Nutraxin and the UK");
assert.ok(master.includes("Explore 19 Nutraxin food supplements at NovaPharm Healthcare in the UK") && page.includes("Explore 19 Nutraxin food supplements at NovaPharm Healthcare in the UK"), "Visible copy must identify the retailer and collection");
assert.ok(master.includes("Review current product information and availability before ordering."), "Preserve the product information boundary");
assert.match(master, /collagen-gold-30-tablets\.png"[^>]*width="980" height="654"/,
  "Original Collagen Gold 30 tablets pack must declare its real 980x654 raster ratio");
assert.match(page, /collagen-gold-30-tablets\.png"[^>]*width="980" height="654"/,
  "Published Collagen Gold 30 tablets pack must preserve real raster ratio");
assert.ok(master.includes("Wellness, without the noise.") && page.includes("Wellness, without the noise."), "The Nutraxin product-led message must be published");
const organicTitle = "Nutraxin UK | Vitamins & Supplements | NovaPharm Healthcare";
const organicDescription = "Explore 19 Nutraxin food supplements at NovaPharm Healthcare in the UK, including vitamins, magnesium and collagen. Review product details and ordering information.";
assert.ok(page.includes(`<title>${organicTitle.replaceAll("&", "&amp;")}</title>`), "Nutraxin must have accurate consumer-facing organic search title");
assert.ok(page.includes(`"name":"${organicTitle}"`), "Nutraxin structured WebPage name must agree with its search title");
assert.ok(page.includes(`<meta name="description" content="${organicDescription}">`) && page.includes(`"description":"${organicDescription}"`), "Nutraxin must publish its accurate consumer collection meta description");
assert.ok(!page.includes("qualified B2B catalogue evaluation"), "Nutraxin retail collection metadata must not describe catalogue-only B2B evaluation");
assert.ok(master.includes('href="#nx-range-overview">Shop the collection</a>'), "Nutraxin shopping must remain within Products");
assert.ok(master.includes('href="/products/nutraxin/bag/">Your Bag</a>'), "Nutraxin on-site Bag must remain accessible");
assert.equal((master.match(/<main\b/g)||[]).length,1,"One main landmark");
assert.equal((master.match(/<section\b/g)||[]).length,(master.match(/<\/section>/g)||[]).length,"Balanced page sections");
const cardPattern = /<a class="nx-product-card" href="[^"]+" data-nx-product-slug="([a-z0-9-]+)">[\s\S]*?[<][/]a>/gu;
const originalCards = [...master.matchAll(cardPattern)];
const publishedCards = [...page.matchAll(cardPattern)];
assert.equal(originalCards.length, 19, "Approved original Nutraxin catalogue has exactly 19 cards");
assert.equal(publishedCards.length, 19, "Published Nutraxin catalogue preserves all 19 cards");
for (let index = 0; index < originalCards.length; index++) {
  assert.equal(publishedCards[index][0], originalCards[index][0], "Published Nutraxin card content must remain byte-for-byte identical to the approved master");
  const publishedWrapper = `<div class="nx-product-card-shell">${originalCards[index][0]}<div class="nx-product-publisher">`;
  assert.ok(page.includes(publishedWrapper), "Published Nutraxin card must have its approved publisher evidence wrapper");
}
assert.equal((page.match(/class="nx-product-card-shell"/g) || []).length, 19, "Exactly one publisher wrapper per approved catalogue card");
assert.equal((page.match(/class="nx-product-publisher"/g) || []).length, 19, "Exactly one publisher evidence reference per product");
// The approved Nutraxin master remains byte-identical apart from the
// explicit English-language boundary needed by the Arabic/Hebrew layout preview.
const categoryIntents = JSON.parse(read("assets/data/nutraxin-uk-category-intents.json"));
const escHtml = value => String(value).replace(/[&<>"]/g, ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
const categoryLinks = categoryIntents.categories.map(({slug,heading})=>'<li><a href="/products/nutraxin/'+escHtml(slug)+'/">'+escHtml(heading)+'</a></li>').join("");
const categoryNavigation = '<section class="npd-section" data-nutraxin-category-navigation="true"><div class="container"><h2>Shop by supplement type</h2><ul>'+categoryLinks+
 '<li><a href="/products/nutraxin/artoflex-90-tablets/">Glucosamine, chondroitin and MSM</a></li>'+
 '<li><a href="/products/nutraxin/l-carnitine-60-tablets/">L-carnitine</a></li>'+
 '<li><a href="/products/nutraxin/vitamin-b12-60-sublingual-tablets/">Vitamin B12</a></li></ul></div></section>';
const rangeIntro='<section id="nx-range-overview"';
const originalIntro=master.slice(0,master.indexOf('<a class="nx-product-card"'));
assert.ok(originalIntro.includes(rangeIntro),"Approved master must retain range overview");
assert.equal(page.split(categoryNavigation).length,2,"Publish exactly one complete governed category navigation");
const masterIntro=originalIntro.replace(rangeIntro,categoryNavigation+rangeIntro);
const publishedIntro = /<main\b[^>]*\blang="en-GB" data-np-untranslated>/.test(page)
  ? masterIntro.replace(/<main\b[^>]*>/, (main) =>
      main.slice(0, -1) + ' lang="en-GB" data-np-untranslated>')
  : masterIntro;
assert.ok(page.includes(publishedIntro), "Published introduction must preserve the approved master layout and English-language boundary");
assert.ok(page.includes(expectedNutraxinCssHref), "Published Nutraxin stylesheet must match its exact CSS bytes and approved version");
assert.ok(script.includes('const original = read("src/content/nutraxin-showcase.html")'),"Site build must preserve the master layout");
assert.ok(script.includes('href="/assets/css/nutraxin-lineup.css"'),"Site build must preserve the scoped stylesheet");
assert.ok(script.includes('<div class="nx-product-card-shell">${card}<div class="nx-product-publisher">'), "Site build must preserve official publisher evidence alongside every original card");
assert.ok(corporateRenderer.includes('className="nx-featured-grid"'),"Next.js source must include the same highlights section");
assert.ok(corporateRenderer.includes('className="nx-product-grid"'),"Next.js source must include product cards");
assert.ok(corporateRenderer.includes('ranges.map((range, rangeIndex)'),"Next.js source must render all six ranges");
assert.ok(corporateLayout.includes('import "../../../assets/css/nutraxin-lineup.css";'),"Next.js build must import the shared scoped styles");
assert.ok(css.includes("@media(max-width:600px)"),"Mobile display rules required");
assert.ok(css.includes("prefers-reduced-motion:reduce"),"Respect reduced-motion user preference");
const checkoutRuntime = read("assets/js/nutraxin-retail-store.js");
assert.ok(checkoutRuntime.includes("checkout.disabled = !ready"), "Checkout must remain disabled unless the verified AWS readiness gates pass");
assert.ok(checkoutRuntime.includes("v?.checkout_ready === true && v?.payment_collection_active === true"), "Checkout must require server-confirmed active payment collection");
assert.ok(master.includes("The final customer total is calculated by NovaPharm"), "The storefront must describe server-authorised totals");
assert.ok(!master.includes("https://portal.novapharmhealthcare.com/"),"The Products shopping journey must never redirect customers to the business portal");
const release=JSON.parse(read("config/retail/approved-nutraxin-reprice-release-20261127.json"));
assert.equal(release.approval,"granted");
assert.ok(Number.isSafeInteger(release.deliveryGrossPence)&&release.deliveryGrossPence>0);
const approvedDeliverySentence="Standard UK delivery is £"+(release.deliveryGrossPence/100).toFixed(2)+" per eligible order.";
assert.equal(master.split(approvedDeliverySentence).length,2,"Exactly one approved delivery disclosure in master");
assert.ok(!/<button\b|<form\b|\bAdd to basket\b|\bBuy now\b|\bIn stock\b|£\s*\d/i.test(master.replace(approvedDeliverySentence,"")),"Do not fake a commercial storefront or expose unapproved prices");
assert.ok(!/lucide|<svg\b|<i\b|emoji/gi.test(master),"Use typography rather than generic UI icons");
const slugs = [...master.matchAll(/data-nx-product-slug="([^"]+)"/g)].map(m=>m[1]);
assert.equal(slugs.length,new Set(slugs).size,"Duplicate Nutraxin product cards are prohibited");
for(const product of products) {
  assert.ok(slugs.includes(product.slug),"Missing catalogue product "+product.slug);
  assert.ok(master.includes('/products/nutraxin/'+product.slug+'/'),"Missing canonical product detail route "+product.slug);
  assert.ok(master.includes('/assets/media/products/nutraxin/'+product.imageBase+'-800.avif'),"Missing optimised pack media "+product.slug);
  for(const extension of [".png","-480.avif","-800.avif","-480.webp","-800.webp"]) {
    const file='assets/media/products/nutraxin/'+product.imageBase+(extension.startsWith(".")?extension:extension);
    assert.ok(existsSync(resolve(root,file)),"Missing image "+file);
  }
}
for (const range of ranges) {
  const id = range.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/-$/,"");
  assert.ok(master.includes('id="nx-'+id+'"'),"Missing range anchor "+range);
}
const productBySku = new Map(products.map(product => [product.sku, product]));
assert.equal(productBySku.get("NUT-UK-CG-S30").formulation.find(item => item.name === "Vitamin B6").amount, "1.40 mg");
assert.equal(productBySku.get("NUT-UK-CG-T30").formulation.find(item => item.name === "Bromelain").amount, "50 mg");
assert.equal(productBySku.get("NUT-UK-ART-T90").formulation.find(item => item.name === "Devil's claw").amount, "180 mg");
assert.equal(productBySku.get("NUT-UK-ART-T90").formulation.find(item => item.name === "Bromelain").amount, "198 mg");
assert.match(productBySku.get("NUT-UK-VMAX-E15").notes.join(" "), /15 effervescent tablets.*20 tablets/);
assert.match(read("products/nutraxin/collagen-gold-30-sachets/index.html"), /<dt>Vitamin B6<\/dt><dd>1\.40 mg<\/dd>/);
assert.match(read("products/nutraxin/collagen-gold-30-tablets/index.html"), /<dt>Bromelain<\/dt><dd>50 mg<\/dd>/);
assert.match(read("products/nutraxin/artoflex-90-tablets/index.html"), /<dt>Devil's claw<\/dt><dd>180 mg<\/dd>/);
assert.match(read("products/nutraxin/artoflex-90-tablets/index.html"), /<dt>Bromelain<\/dt><dd>198 mg<\/dd>/);
const manufacturerAudit = JSON.parse(read("docs/products/nutraxin-manufacturer-observation-20261111.json"));
assert.equal(manufacturerAudit.products.length,19);
assert.ok(manufacturerAudit.products.every(product => product.physical_uk_pack_label_accepted === false), "Publisher website is not signed physical-label evidence");
console.log("Nutraxin Apple-inspired lineup: 19 products, six ranges, canonical links, original media, responsible disclosures, source and responsive styles verified.");
