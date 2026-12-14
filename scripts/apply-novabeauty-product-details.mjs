// Final retail design pass. All original commerce hooks and product-specific
// evidence remain authoritative; this module cannot admit an offer or set stock.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import sharp from "sharp";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
const json=p=>JSON.parse(read(p));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const reg=json("docs/nutraxin-product-register.json").products;
const retail=json("assets/data/nutraxin-retail-catalogue.json");
const approved=json("src/content/approved-consumer-catalogue.json");
const source=json("src/content/connective-source-references.json").products;
const approvedMap=new Map(approved.map(p=>[p.ean,p]));
const logo=read("src/content/products-editorial.html").match(/<a\b[^>]*class="nb-wordmark"[^>]*>(<svg\b[\s\S]*?<\/svg>)<\/a>/)?.[1];
assert(logo&&createHash("sha256").update(logo).digest("hex")==="92ff373fba5e5e02e2160d88f7387ac47e25d37345cab95d9eeaabf3c6c7fb8b","Approved retail wordmark required");
const css="/assets/css/novabeauty-product-details.css";
const nav='<header class="nbp-masthead"><div class="nbp-wrap nbp-head"><a class="nbp-logo" href="/products/" aria-label="Nova Beauty and Healthcare home">'+logo+'</a><div class="nbp-tools"><a href="/products/#nps-discovery">Search</a><a href="/products/nutraxin/account/">Account</a><a href="/products/nutraxin/bag/" class="nx-store-bag-link">Bag (<span data-nx-bag-count="true">0</span>)</a></div></div><nav class="nbp-wrap nbp-nav" aria-label="NovaBeauty shopping navigation"><a href="/products/#nps-all-products">Shop all</a><a href="/products/nutraxin/collagen/">Beauty</a><a href="/products/health-and-wellbeing/">Health &amp; wellbeing</a><a href="/products/#nb-brands">Brands</a><a href="/corporate-gifts/">Gifts</a></nav></header>';
const href=p=>"/products/nutraxin/"+p.slug+"/";
const cpHref=p=>"/products/health-and-wellbeing/"+p.ean+"/";
const ready=p=>retail.delivery_verified===true&&retail.checkout_enabled===true&&retail.payment_collection_enabled===true&&p?.ordering_enabled===true&&p?.available_to_sell===true;
const price=p=>ready(p)?'<span>£'+(p.retail_price_pence/100).toFixed(2)+'</span>':'<span>View availability</span>';
const packshot=p=>"/assets/media/products/nutraxin/"+p.imageBase+"-480.webp";
// Use real encoded widths. A suffix on the approved artwork is not a
// guarantee of pixel dimensions. Read each reused asset only once.
const responsivePhotos = new Map();
async function packSources(image) {
  if (responsivePhotos.has(image)) return responsivePhotos.get(image);
  const large = image.replace("-480.", "-800.");
  const candidates = await Promise.all([image, large].map(async src => {
    const {width} = await sharp(src.slice(1)).metadata();
    assert(Number.isInteger(width) && width > 0, "Missing pack width: " + src);
    return { src, width };
  }));
  const srcset = candidates.filter((item, index) => index === 0 || item.width > candidates[0].width)
    .map(({src, width}) => src + " " + width + "w").join(", ");
  responsivePhotos.set(image, srcset);
  return srcset;
}
function card({url,image,name,brand,pack,priceMarkup="",srcset=""}){
  const candidates=srcset ? ' srcset="'+esc(srcset)+'" sizes="(max-width: 700px) 43vw, (max-width: 1199px) 29vw, 334px"' : "";
  // Every image is the original source reference, never a generated product.
  const media=image?'<img src="'+esc(image)+'"'+candidates+' alt="'+esc(name)+'" width="480" height="480" loading="lazy" decoding="async" referrerpolicy="no-referrer">':'<span class="nbp-image-identity">'+esc(brand)+'</span>';
  return '<article class="nbp-card"><a class="nbp-card-photo" href="'+esc(url)+'">'+media+'</a><p class="nbp-card-brand">'+esc(brand)+'</p><h3><a href="'+esc(url)+'">'+esc(name)+'</a></h3><p class="nbp-card-pack">'+esc(pack)+'</p><div class="nbp-card-bottom">'+priceMarkup+'<a href="'+esc(url)+'">Discover <span aria-hidden="true">↗</span></a></div></article>';
}
function sectionCards(title,items){
  return '<div class="nbp-related-heading"><p class="nbp-kicker">Discover more</p><h2>'+esc(title)+'</h2></div><div class="nbp-related-grid">'+items.join("")+'</div>';
}
function decorate(html,family){
  assert(!html.includes('data-novabeauty-product-detail='),"Unexpected previously transformed retail page");
  assert(!html.includes(css),"Unexpected duplicate retail stylesheet");
  return html.replace(/<main\b[^>]*>/,tag=>tag.slice(0,-1)+' data-novabeauty-product-detail="'+family+'">'+nav)
    .replace("</head>",'<link rel="stylesheet" href="'+css+'"></head>');
}
function countCommerce(html){
  return [...html.matchAll(/\b(?:data-merchant-sku|data-npr-retail-sku)="[^"]+"/g)].map(m=>m[0]).sort();
}
function save(file,original,html){
  assert.deepEqual(countCommerce(html),countCommerce(original),"Commerce hooks changed: "+file);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,"Invalid product title: "+file);
  assert.equal((html.match(/<main\b/g)||[]).length,1,"Invalid main: "+file);
  assert.equal((html.match(/data-novabeauty-product-detail=/g)||[]).length,1);
  // Do not alter structured data or the canonical URL.
  assert.deepEqual(html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g),original.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g));
  assert.equal(html.match(/<link rel="canonical"[^>]*>/)?.[0],original.match(/<link rel="canonical"[^>]*>/)?.[0]);
  writeFileSync(file,html,"utf8");
}
for(const p of reg){
  const file=href(p).slice(1)+"index.html",original=read(file);
  let html=decorate(original,"nutraxin");
  html=html.replace("Source-transcribed product information.","What's inside.").replace("Catalogue composition","Ingredients &amp; composition")
    .replace("Important product status","Product information").replace("Source review note","Label information")
    .replace("Continue the portfolio review.","Continue exploring.").replace("All Nutraxin references","Shop all Nutraxin");
  // Preserve the exact original text of the product-specific source and warnings.
  const old=html.match(/<section\b[^>]*data-nutraxin-related="true"[^>]*>[\s\S]*?<\/section>/)?.[0];
  assert(old,"Related product section missing: "+p.slug);
  const peers=reg.filter(q=>q.range===p.range&&q.sku!==p.sku).slice(0,3);
  assert(peers.length>0);
  const cards=[];
  for (const q of peers) {
    const image=packshot(q);assert(existsSync(image.slice(1)),"Related packshot missing: "+q.slug);
    cards.push(card({url:href(q),image,srcset:await packSources(image),name:q.name,brand:"Nutraxin",pack:q.packSize,priceMarkup:price(retail.products.find(x=>x.sku===q.sku))}));
  }
  const related='<section class="npd-section npd-nutraxin-related" data-nutraxin-related="true" aria-label="Related Nutraxin products"><div class="container">'+sectionCards("Explore the "+p.range+" range.",cards)+'</div></section>';
  html=html.replace(old,()=>related);
  const getSection=re=>html.match(re)?.[0];
  const faq=getSection(/<section\b[^>]*data-nutraxin-answers="true"[^>]*>[\s\S]*?<\/section>/);
  const discovery=getSection(/<section\b[^>]*data-nutraxin-discovery="true"[^>]*>[\s\S]*?<\/section>/);
  const final=getSection(/<section class="npd-section npd-final"[^>]*>[\s\S]*?<\/section>/);
  assert(faq&&discovery&&final,"Incomplete detail sections: "+p.slug);
  assert(faq.includes('<details class="npd-answer">'),"Missing accessible FAQ");
  html=html.replace(faq,"").replace(discovery,"").replace(final,"").replace(related,"");
  const evidence=html.match(/<section class="npd-section npd-section-soft"[^>]*>[\s\S]*?<\/section>/)?.[0];
  assert(evidence,"Composition missing: "+p.slug);
  html=html.replace(evidence,()=>discovery+evidence).replace("</main>",()=>faq+related+final+"</main>");
  const img=packshot(p);assert(existsSync(img.slice(1)));
  // Match each source to its actual pixels, including AVIF. Keep the
  // approved fallback, aspect ratio, accessible label and loading priority.
  const picture = html.match(/<div class="npd-product-visual"><picture class="npd-product-picture">[\s\S]*?<\/picture>/)?.[0];
  assert(picture, "Missing product photograph: " + p.slug);
  const [avif, webp] = await Promise.all([packSources(img.replace(".webp", ".avif")), packSources(img)]);
  const photo = picture.replace(/<source\b[^>]*type="image\/(avif|webp)"[^>]*>/g, (tag, type) => {
    const sources = type === "avif" ? avif : webp;
    return tag.replace(/srcset="[^"]*"/, () => 'srcset="' + esc(sources) + '"')
      .replace(/sizes="[^"]*"/, 'sizes="(max-width: 530px) 86vw, 456px"');
  });
  html = html.replace(picture, () => photo);
  html=html.replace(/(<div class="npd-product-visual">[\s\S]*?<\/picture>)(<\/div>)/,(_,a,b)=>a+'<a class="nbp-zoom" href="'+esc(img.replace("-480.webp","-800.webp"))+'" target="_blank" rel="noopener" aria-label="View larger original product photograph">View larger image <span aria-hidden="true">+</span></a>'+b);
  save(file,original,html);
}
for(const p of source){
  const file=cpHref(p).slice(1)+"index.html",original=read(file),a=approvedMap.get(p.ean);
  let html=decorate(original,a?"approved":"reference");
  assert(html.includes('class="npr-wrap npr-section nbp-overview"'),"Missing NovaBeauty product overview: "+p.ean);
  assert(!html.includes('class="npr-sticky"'),"Duplicate sticky checkout on detail: "+p.ean);
  const detailHero=html.match(/<section\b[^>]*npr-detail-hero[^>]*>[\s\S]*?<\/section>/)?.[0];
  assert(detailHero&&detailHero.includes('data-npr-retail-sku="NP-CP-'+p.ean+'"'),"Missing original hero commerce host: "+p.ean);
  if(a) assert(html.includes('class="nbp-information-band"'),"Reviewed product information missing: "+p.ean);
  // Reviewed approved related cards already contain the existing live-offer hooks.
  // For source references only, show links to peers without assigning offers.
  if(!a){
    const peers=source.filter(q=>q.ean!==p.ean&&q.brand.trim().toLowerCase()===p.brand.trim().toLowerCase()).slice(0,3);
    if(peers.length){
      const cards=peers.map(q=>{const x=approvedMap.get(q.ean);return card({url:cpHref(q),image:x?.image||q.supplierImageUrl||"",name:q.name,brand:q.brand,pack:q.pack});});
      html=html.replace("</main>",()=>'<section class="npr-wrap npr-section nbp-source-related">'+sectionCards("Explore more from "+p.brand+".",cards)+'</section></main>');
    }
  }
  // Presentation only; existing descriptions, ingredients, directions, warnings,
  // classification and ordering notices remain unchanged and visible.
  save(file,original,html);
}
assert.equal(new Set(reg.map(p=>p.slug)).size,reg.length);
assert.equal(new Set(source.map(p=>p.ean)).size,source.length);
console.log("NovaBeauty signature detail design applied to "+reg.length+" Nutraxin and "+source.length+" Connective references. Commerce hooks and schema preserved.");
