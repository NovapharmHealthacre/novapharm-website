import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const generator = fileURLToPath(new URL('./generate-connective-source-directory.mjs', import.meta.url));
const p1 = {ean:'4004148013010',brand:'SALUS',name:'Floradix Herb Tea Fennel',pack:'15 bags',supplierProductUrl:'https://www.connectivepharma.com/en/product/4966/floradix_herb_tea_fennel',manufacturerProductUrl:null,supplierImageUrl:'https://www.connectivepharma.com/userfiles/images/example.jpeg',classificationReview:'herbal_tea_vat_and_ingredients_review'};
const p2 = {ean:'5010058089785',brand:'Vitabiotics',name:'Pregnacare Original',pack:'30 tablets',supplierProductUrl:'https://www.vitabiotics.com/products/pregnacare-original-tablets',manufacturerProductUrl:'https://www.vitabiotics.com/products/pregnacare-original-tablets',supplierImageUrl:'https://cdn.shopify.com/s/files/1/synthetic.png',classificationReview:'routine_class_review'};
function fixture(rows=[p1,p2]) {
 const root=mkdtempSync(join(tmpdir(),'npr-connective-public-'));
 const put=(path,value)=>{const dest=join(root,path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,value);};
 const shell='<!doctype html><html lang="en-GB"><head><title>Products</title><meta name="description" content="Old"><meta name="robots" content="index, follow"><link rel="canonical" href="https://novapharmhealthcare.com/products/"><meta property="og:title" content="Old"><script type="application/ld+json">{"@type":"WebPage","name":"Products"}</script></head><body data-route="/products/"><header></header><main id="main"><h1>Products</h1></main><footer></footer></body></html>';
 put('products/index.html',shell);
 put('src/content/connective-source-references.json',JSON.stringify({schema:'novapharm-connective-source-references-v1',products:rows}));
 const run=()=>spawnSync(process.execPath,[generator],{cwd:root,env:{...process.env,NPR_SOURCE_TEST:'1'},encoding:'utf8'});
 return {root,put,run,read:path=>readFileSync(join(root,path),'utf8'),exists:path=>existsSync(join(root,path)),dispose:()=>rmSync(root,{recursive:true,force:true})};
}
test('395-source directory generator creates one searchable source page per GTIN, without checkout claims',()=>{
 const f=fixture();
 try{
  for(let n=0;n<2;n++){
   const out=f.run();assert.equal(out.status,0,out.stderr);
   const collection=f.read('products/health-and-wellbeing/index.html');
   assert.equal((collection.match(/class="npr-card"/g)||[]).length,2);
   assert(collection.includes('connective-collection-search.js'));
   assert(collection.includes('data-npr-collection-section'));
   for(const p of [p1,p2]){
    const html=f.read(`products/health-and-wellbeing/${p.ean}/index.html`);
    assert(html.includes(p.ean));
    assert(html.includes('name="robots" content="noindex, follow"'));
    assert.equal((html.match(/data-npr-retail-sku=/g)||[]).length,1);
    assert(html.includes('data-npr-retail-sku="NP-CP-'+p.ean+'"'));
    assert(html.includes('data-npr-order-notice'));
    assert(html.includes('/assets/js/nutraxin-retail-store.js'));
    assert(!html.includes('"offers"'));
    assert(!html.includes('availableQuantity'));
    assert(!html.includes('netMinor'));
    assert(!html.includes('href="'+p.supplierProductUrl+'"'));
    assert(!html.includes('Supplier product information'));
    assert(!html.includes('href="'+p.manufacturerProductUrl+'"'));
    assert(html.includes('href="/products/nutraxin/bag/"'));
    assert(html.includes('href="/products/health-and-wellbeing/"'));
    assert(html.includes('Full ingredients, directions, warnings'));
   }
   assert.equal((f.read('products/index.html').match(/data-npr-source-collection/g)||[]).length,1);
  }
 }finally{f.dispose();}
});
test('saved guide prices do not appear on the collection or product page',()=>{
 const f=fixture();
 try{
  f.put('assets/data/connective-owner-price-guide.json',JSON.stringify({
   schema:'novapharm.connective.owner-price-guide.v1',currency:'GBP',
   status:'OWNER_AUTHORISED_GUIDE_NOT_LIVE_PAYMENT_OFFER',
   entries:[{gtin:p2.ean,guideGrossMinor:1199}]}));
  const out=f.run();assert.equal(out.status,0,out.stderr);
  const html=f.read('products/health-and-wellbeing/'+p2.ean+'/index.html');
  const collection=f.read('products/health-and-wellbeing/index.html');
  assert(!html.includes('£11.99'));
  assert(!collection.includes('£11.99'));
  assert(collection.includes('Not available to order online'));
  assert(!f.read('products/health-and-wellbeing/'+p1.ean+'/index.html').includes('Guide price'));
  assert(!html.includes('"offers"'));
  assert(!html.includes('Add to Bag'));
  assert(html.includes('data-npr-order-notice'));
  assert(html.includes('data-npr-retail-sku="NP-CP-'+p2.ean+'"'));
 }finally{f.dispose();}
});
test('source pages no longer consume the historical guide price register',()=>{
 for(const entries of [
  [{gtin:'4004148013011',guideGrossMinor:100}],
  [{gtin:p2.ean,guideGrossMinor:120},{gtin:p2.ean,guideGrossMinor:121}],
  [{gtin:p1.ean,guideGrossMinor:-1}]
 ]){
  const f=fixture();
  try{
   f.put('assets/data/connective-owner-price-guide.json',JSON.stringify({
    schema:'novapharm.connective.owner-price-guide.v1',currency:'GBP',
    status:'OWNER_AUTHORISED_GUIDE_NOT_LIVE_PAYMENT_OFFER',entries}));
   const out=f.run();assert.equal(out.status,0,out.stderr);
   assert(!f.read('products/health-and-wellbeing/index.html').includes('npr-guide-price'));
  }finally{f.dispose();}
 }
});
test('Vicks has first editorial priority without adding unapproved retail offers',()=>{
 const vicks={ean:'4030300022736',brand:'VICKS',name:'Vicks V Throat Drops Menthol',pack:'72g',
  supplierProductUrl:'https://www.connectivepharma.com/en/product/7726/vicks_v_throat_drops_sore_solid_drop_menthol_72g',
  manufacturerProductUrl:null,supplierImageUrl:'https://www.connectivepharma.com/userfiles/images/example.jpeg',
  classificationReview:'routine_class_review'};
 for(const approved of [false,true]){
  const f=fixture([p1,p2,vicks]);
  try{
   if(approved){
    f.put('products/health-and-wellbeing/index.html','<main><h1>Approved collection</h1><article class="npr-card">Approved product</article></main>');
    f.put('products/health-and-wellbeing/'+p1.ean+'/index.html','<main><h1>Approved detail</h1></main>');
    f.put('src/content/approved-consumer-catalogue.json',JSON.stringify([{ean:p1.ean}]));
   }
   f.put('assets/data/connective-owner-price-guide.json',JSON.stringify({schema:'novapharm.connective.owner-price-guide.v1',currency:'GBP',status:'OWNER_AUTHORISED_GUIDE_NOT_LIVE_PAYMENT_OFFER',entries:[{gtin:vicks.ean,guideGrossMinor:137}]}));
   for(let i=0;i<2;i++){
    const result=f.run();assert.equal(result.status,0,result.stderr);
    const html=f.read('products/health-and-wellbeing/index.html');
    assert(!html.includes('£1.37'));
    assert.equal((html.match(/data-npr-vicks-spotlight/g)||[]).length,1);
    assert(html.includes('19 Vicks products')===false);
    assert(html.includes('1 Vicks products'));
    assert(html.includes('href="#brand-0"'));
    assert(html.indexOf('>VICKS</h2>')<html.indexOf('>Vitabiotics</h2>'));
    assert(!html.includes('"offers"'));
    const detail=f.read('products/health-and-wellbeing/'+vicks.ean+'/index.html');
    assert(detail.includes('data-npr-retail-sku="NP-CP-'+vicks.ean+'"'));
    assert(!detail.includes('£1.37'));
    assert(detail.includes('data-npr-order-notice'));
    assert(detail.includes('name="robots" content="noindex, follow"'));
    assert(!detail.includes('Add to Bag'));
   }
  }finally{f.dispose();}
 }
});
test('approved catalogue pages and checkout remain authoritative during partial activation',()=>{
 const f=fixture();
 try{
  const detail='products/health-and-wellbeing/'+p1.ean+'/index.html';
  const approvedHtml='<main><h1>Approved detail</h1><div data-npr-retail-sku="NP-CP-'+p1.ean+'">Approved checkout</div></main>';
  f.put(detail,approvedHtml);
  f.put('products/health-and-wellbeing/index.html','<main><h1>Approved collection</h1><article class="npr-card">Approved product</article><script type="module" src="/assets/js/nutraxin-retail-store.js"></script></main>');
  f.put('src/content/approved-consumer-catalogue.json',JSON.stringify([{ean:p1.ean}]));
  for(let i=0;i<2;i++){
   const result=f.run();assert.equal(result.status,0,result.stderr);
   assert.equal(f.read(detail),approvedHtml);
   const collection=f.read('products/health-and-wellbeing/index.html');
   assert.equal((collection.match(/class="npr-card"/g)||[]).length,2);
   assert.equal((collection.match(/data-npr-additional-reference/g)||[]).length,1);
   assert(collection.includes('nutraxin-retail-store.js'));
   const remaining=f.read('products/health-and-wellbeing/'+p2.ean+'/index.html');
   assert.equal((remaining.match(/data-npr-retail-sku=/g)||[]).length,1);
   assert(remaining.includes('data-npr-retail-sku="NP-CP-'+p2.ean+'"'));
   assert(remaining.includes('data-npr-order-notice'));
   assert(remaining.includes('/assets/js/nutraxin-retail-store.js'));
   assert(!remaining.includes('"offers"'));
   assert(!remaining.includes('href="'+p2.supplierProductUrl+'"'));
  }
 }finally{f.dispose();}
});
test('source catalogue rejects unsafe external links and invalid GTIN rather than publishing them',()=>{
 for(const changed of [{ean:'4004148013011'},{supplierProductUrl:'https://evil.example/product'},{supplierImageUrl:'http://www.connectivepharma.com/pic.png'}]){
  const f=fixture([{...p1,...changed}]);
  try{const result=f.run();assert.notEqual(result.status,0,result.stdout);assert(!f.exists('products/health-and-wellbeing/index.html'));}finally{f.dispose();}
 }
});

// Preserve every historical production-approved identity, but allow new
// individually approved consumer products when the owner manifest agrees.
const connectiveApprovedBaseline = Object.freeze([
 '4004148013010',
 '4004148013041',
 '4004148013058',
 '4004148013072',
 '4004148013102',
 '4004148013119',
 '4004148013140',
 '4004148013164',
 '4004148013171',
 '4004148013188',
 '4004148013195',
 '4004148013201',
 '4004148013270',
 '4004148013294',
 '4004148043116',
 '4030300022736',
 '4030300022743',
 '4030300022750',
 '4030300023108',
 '4030300573016',
 '4030300573313',
 '4103040003188',
 '4103040004932',
 '4103040036308',
 '5010058089785',
 '5010058089792',
 '5021265220076',
 '5021265220175',
 '5021265220403',
 '5021265221004',
 '5021265221202',
 '5021265221226',
 '5021265221301',
 '5021265221424',
 '5021265221509',
 '5021265221608',
 '5021265221806',
 '5021265222506',
 '5021265222551',
 '5021265222605',
 '5021265222902',
 '5021265223305',
 '5021265223510',
 '5021265223534',
 '5021265224081',
 '5021265227396',
 '5021265243341',
 '5021265243372',
 '5021265243389',
 '5021265244072',
 '5021265244157',
 '5021265244447',
 '5021265245611',
 '5021265247400',
 '5021265248223',
 '5021265249282',
 '5021265249305',
 '5021265251025',
 '5021265251124',
 '5060062999488',
 '5060062999518',
 '5060216565309',
 '8001090507747',
 '8700216455107',
 '8700216455152',
]);
function assertApprovedCatalogueParity(approved, owner, source) {
 const byId=new Map(approved.map(p=>[p.ean,p]));
 const sourceById=new Map(source.products.map(p=>[p.ean,p]));
 const manifest=new Set(owner.approvedGtins);
 assert.equal(byId.size,approved.length,'Duplicate approved GTIN');
 assert.equal(manifest.size,owner.approvedGtins.length,'Duplicate owner-approved GTIN');
 assert.deepEqual([...manifest].sort(),[...byId.keys()].sort(),'Owner manifest and approved catalogue differ');
 assert(connectiveApprovedBaseline.every(gtin=>byId.has(gtin)),
  'A previously approved Connective GTIN was removed');
 for(const p of approved){
  const original=sourceById.get(p.ean);
  assert(original && original.classificationReview!=='medicine_class_review',
   'Unknown or regulated GTIN in consumer approval');
  assert(p.identityConfirmed===true && p.imageRightsConfirmed===true && p.publicListingApproved===true,
   'Catalogue eligibility flags missing');
 }
 return byId;
}
test('approval parity permits an eligible 66th GTIN but rejects removals, mismatches and regulated additions',()=>{
 const approved=connectiveApprovedBaseline.map(ean=>({ean,identityConfirmed:true,imageRightsConfirmed:true,publicListingApproved:true}));
 const candidate={ean:'5024874016535',identityConfirmed:true,imageRightsConfirmed:true,publicListingApproved:true};
 const source={products:[...approved,candidate].map(p=>({ean:p.ean,classificationReview:'routine_class_review'}))};
 const expanded=[...approved,candidate];
 const owner={approvedGtins:expanded.map(p=>p.ean)};
 assert.equal(assertApprovedCatalogueParity(expanded,owner,source).size,66);
 assert.throws(()=>assertApprovedCatalogueParity(expanded.slice(1),{approvedGtins:owner.approvedGtins.slice(1)},source),/previously approved/);
 assert.throws(()=>assertApprovedCatalogueParity(expanded,{approvedGtins:connectiveApprovedBaseline},source),/manifest/);
 assert.throws(()=>assertApprovedCatalogueParity(expanded,owner,{products:source.products.map(p=>p.ean===candidate.ean?{...p,classificationReview:'medicine_class_review'}:p)}),/regulated/);
 assert.throws(()=>assertApprovedCatalogueParity([...approved,{...candidate,publicListingApproved:false}],owner,source),/eligibility/);
 assert.throws(()=>assertApprovedCatalogueParity([...expanded,candidate],owner,source),/Duplicate/);
});

test('nine approved Vicks consumer units preserve exact 20 percent VAT and do not include regulated products',()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const load=(p)=>JSON.parse(readFileSync(join(root,p),'utf8'));
 const approved=load('src/content/approved-consumer-catalogue.json');
 const source=load('src/content/connective-source-references.json');
 const owner=load('config/retail/approved-connective-checkout-release-20261126.json');
 const guide=load('assets/data/connective-owner-price-guide.json');
 const review=load('docs/retail/vicks-nine-owner-uk-retail-review-20261128.json');
 assert.equal(source.products.length,395);
 assert.equal(review.records.length,9);
 const byId=assertApprovedCatalogueParity(approved,owner,source);
 const approvedVicks=approved.filter(p=>p.brand==='VICKS');
 assert.equal(approvedVicks.length,9);
 for(const entry of review.records){
  const p=byId.get(entry.gtin),sourceP=source.products.find(x=>x.ean===entry.gtin);
  assert(p && sourceP && sourceP.classificationReview==='routine_class_review');
  assert.equal(entry.vatBasisPoints,2000);
  assert.equal(entry.vatMinor,Math.floor((entry.netMinor*2000+5000)/10000));
  assert.equal(entry.grossMinor,entry.netMinor+entry.vatMinor);
  assert(!guide.entries.some(row=>row.gtin===entry.gtin));
  assert.equal(p.publicListingApproved,true);
  assert.equal(p.imageRightsConfirmed,true);
  assert.equal(p.identityConfirmed,true);
  assert(!p.pack.includes('24x42g'));
  for(const k of ['description','ingredients','directions','warnings'])assert(p[k]?.length>15);
  assert(existsSync(join(root,p.image.slice(1))));
  assert.equal(entry.paymentOfferAdmitted,false);
  assert.equal(entry.supplierBackedSupplyCapacityAttested,false);
  assert.equal(entry.paymentOfferAdmitted,false);
 }
 for(const p of source.products.filter(p=>p.brand==='VICKS'&&p.classificationReview==='medicine_class_review')) {
  assert(!byId.has(p.ean),'Medicine or device review item entered owner-approved consumer catalogue');
 }
 assert.equal(review.records.find(r=>r.gtin==='4030300023108').consumerPack.includes('42g'),true);
 assert.equal(review.records.find(r=>r.gtin==='4030300573016').consumerPack.includes('42g'),true);
});

test('approved catalogue keeps the exact live offer slot without publishing Vicks guide amounts',()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const generator=readFileSync(join(root,'scripts/generate-retail-expansion.mjs'),'utf8');
 assert(!generator.includes('vicks-nine-owner-uk-retail-review'));
 assert(!generator.includes('Guide price'));
 assert(generator.includes("'+noCurrentOffer+'<a class="));
 assert(generator.includes('data-npr-retail-sku="NP-CP-'));
});


test('owner-final GTIN manufacturer reference is shown only on unapproved source pages, without a payable offer',()=>{
 const product={...p2,brand:'VITABIOTICS'};
 const f=fixture([p1,product]);
 try{
  f.put('docs/retail/connective-remaining-320-review-20261129.json',JSON.stringify({
   schema:'novapharm.connective.remaining-320-review.v1',
   records:[{gtin:product.ean,name:product.name,brand:product.brand,supplierPack:product.pack,
    canonicalGtinSource:'ROBBIE_CONNECTIVE_SUPPLIER_REGISTER',
    canonicalGtinStatus:'OWNER_FINAL_CONFIRMED_2026_11_29',
    manufacturerFamilyUrl:'https://www.vitabiotics.com/products/pregnacare-original-tablets'}]
  }));
  const result=f.run();assert.equal(result.status,0,result.stderr);
  const page=f.read('products/health-and-wellbeing/'+product.ean+'/index.html');
  assert(page.includes('View manufacturer product information'));
  assert(page.includes('href="https://www.vitabiotics.com/products/pregnacare-original-tablets"'));
  assert(page.includes('rel="noopener noreferrer"'));
  assert(page.includes('data-npr-retail-sku="NP-CP-'+product.ean+'"'));
  assert(page.includes('before checkout is available'));
  assert(!page.includes('Add to Bag'));
  assert(!page.includes('grossMinor'));
  assert(!page.includes('availableQuantity'));
  const other=f.read('products/health-and-wellbeing/'+p1.ean+'/index.html');
  assert(!other.includes('View manufacturer product information'));
 }finally{f.dispose();}
});
test('manufacturer research rejects unknown GTIN, altered Robbie identity and off-brand links',()=>{
 const product={...p2,brand:'VITABIOTICS'};
 for(const override of [
  {gtin:'5021265220175'},
  {canonicalGtinSource:'MANUFACTURER_INFERRED'},
  {manufacturerFamilyUrl:'https://malicious.example.com/product'},
  {supplierPack:'500 tablets'}
 ]){
  const f=fixture([p1,product]);
  try{
   f.put('docs/retail/connective-remaining-320-review-20261129.json',JSON.stringify({
    schema:'novapharm.connective.remaining-320-review.v1',
    records:[{gtin:product.ean,name:product.name,brand:product.brand,supplierPack:product.pack,
     canonicalGtinSource:'ROBBIE_CONNECTIVE_SUPPLIER_REGISTER',
     canonicalGtinStatus:'OWNER_FINAL_CONFIRMED_2026_11_29',
     manufacturerFamilyUrl:'https://www.vitabiotics.com/products/pregnacare-original-tablets',
     ...override}]
   }));
   const result=f.run();
   assert.notEqual(result.status,0,'Unsafe manufacturer research should fail closed');
  }finally{f.dispose();}
 }
});


test('ten Vicks regulated supplier GTINs remain separate from non-medicine checkout',()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const load=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
 const research=load('docs/retail/connective-vicks-ten-uk-classification-20261129.json');
 const supplier=load('src/content/connective-source-references.json').products;
 const approved=load('src/content/approved-consumer-catalogue.json');
 const live=new Set(approved.map(p=>p.ean));
 const regulated=supplier.filter(p=>p.classificationReview==='medicine_class_review');
 assert.equal(regulated.length,10);
 assert.equal(research.records.length,10);
 assert.equal(new Set(research.records.map(x=>x.gtin)).size,10);
 for(const rec of research.records){
  const p=regulated.find(x=>x.ean===rec.gtin);
  assert(p && rec.sku==='NP-CP-'+rec.gtin);
  assert.equal(rec.robbieGtinFinal,true);
  assert(!live.has(rec.gtin));
  assert.equal(rec.paymentOfferApproved,false);
  assert.equal(rec.legalSaleRouteVerified,false);
  assert.equal(rec.vatVerified,false);
  assert(/^https:\/\//.test(rec.manufacturerOrAuthoritativeSource));
 }
});


test('two more verified manufacturer-online reference records enrich browse-only Vitabiotics pages without offering checkout',()=>{
 const f=fixture();
 try{
  const entry={ean:p2.ean,name:p2.name,manufacturerUrl:p2.manufacturerProductUrl,
   ingredients:'Manufacturer online ingredients include nutrients and excipients; confirm exact UK pack.',
   allergens:'Manufacturer online allergen references are provisional and require current pack verification.',
   directions:'Follow the specific manufacturer directions with the main meal and water.',
   precautions:'Do not exceed stated use. A food supplement does not replace a varied diet.',
   sourceCheckedOn:'2026-11-29',status:'manufacturer_online_reference_pack_label_match_pending',
   verifiedCurrentPackLabel:false,retailOfferApproved:false};
  f.put('src/content/connective-two-manufacturer-online-details-20261127.json',JSON.stringify({
   schema:'novapharm-connective-manufacturer-online-reference-v1',
   notLicenceEvidence:true,requiresPackReview:true,products:[entry]
  }));
  const out=f.run();assert.equal(out.status,0,out.stderr);
  const page=f.read('products/health-and-wellbeing/'+p2.ean+'/index.html');
  assert(page.includes('Manufacturer information'));
  assert(page.includes('Manufacturer online allergen references'));
  assert(page.includes('current UK pack label is not yet certified'));
  assert(page.includes('name="robots" content="noindex, follow"'));
  assert(!page.includes('Add to Bag'));
  assert(!page.includes('grossMinor'));
  assert(!page.includes('availableQuantity'));
 }finally{f.dispose();}
});
test('additional online manufacturer labels fail closed for a forged GTIN or retail-approval flag',()=>{
 const sample={ean:p2.ean,name:p2.name,manufacturerUrl:p2.manufacturerProductUrl,
  ingredients:'Manufacturer online ingredients are a reference, not a certified UK pack.',
  allergens:'Manufacturer source indicates allergens; verify actual pack contents.',
  directions:'For adults, follow the advised tablet intake with water and food.',
  precautions:'Do not exceed the recommended amount; seek advice if taking medicines.',
  sourceCheckedOn:'2026-11-29',status:'manufacturer_online_reference_pack_label_match_pending',
  verifiedCurrentPackLabel:false,retailOfferApproved:false};
 for(const patch of [{ean:'4004148013011'},{retailOfferApproved:true},{manufacturerUrl:'https://unsafe.example/label'}]){
  const f=fixture();
  try{
   f.put('src/content/connective-two-manufacturer-online-details-20261127.json',JSON.stringify({
    schema:'novapharm-connective-manufacturer-online-reference-v1',
    notLicenceEvidence:true,requiresPackReview:true,products:[{...sample,...patch}]
   }));
   const out=f.run();assert.notEqual(out.status,0);
  }finally{f.dispose();}
 }
});
test('skincare source review uses exact Robbie GTINs and only official manufacturer reference links',()=>{
 const seb={ean:'4103040043382',brand:'SEBAMED',name:'Sebamed Cleansing Bar',pack:'100G',
  supplierProductUrl:'https://www.connectivepharma.com/en/product/6040/sebamed_cleansing_bar',
  manufacturerProductUrl:null,
  supplierImageUrl:'https://www.connectivepharma.com/userfiles/images/test.jpg',
  classificationReview:'routine_class_review'};
 const sample={gtin:seb.ean,sku:'NP-CP-'+seb.ean,brand:seb.brand,name:seb.name,supplierPack:seb.pack,
  manufacturerFamilyUrl:'https://www.sebamed.co.uk/products/cleansing-bar-100g',
  manufacturerFamilyStatus:'PRODUCT_FAMILY_URL_NOT_GTIN_PROOF',
  manufacturerVariantPackMatched:true,manufacturerGtinIndependentlyVerified:false,
  publicationApproved:false,ukPackLabelVerified:false,imageRightsVerified:false,
  vatVerified:false,paymentOfferAdmitted:false};
 for(const patch of [{},{sku:'NP-CP-9999999999999'},{manufacturerFamilyUrl:'https://evil.example/offer'},{paymentOfferAdmitted:true}]){
  const f=fixture([p1,seb]);
  try{
   f.put('src/content/connective-cosmetics-supplier-source-review-20261129.json',JSON.stringify({
    schema:'novapharm.connective.cosmetics-supplier-source-review.v1',
    ownerGtinDecision:'ROBBIE_CONNECTIVE_FINAL',records:[{...sample,...patch}]
   }));
   const out=f.run();
   if(Object.keys(patch).length){assert.notEqual(out.status,0);continue;}
   assert.equal(out.status,0,out.stderr);
   const page=f.read('products/health-and-wellbeing/'+seb.ean+'/index.html');
   assert(page.includes('View manufacturer product information'));
   assert(page.includes('href="https://www.sebamed.co.uk/products/cleansing-bar-100g"'));
   assert(page.includes('data-npr-retail-sku="NP-CP-'+seb.ean+'"'));
   assert(!page.includes('Add to Bag'));
   assert(!page.includes('guideGrossMinor'));
  }finally{f.dispose();}
 }
});


test('reviewed supplier GTIN can graduate into approved catalogue without failing the frozen 320-cohort guard',()=>{
 const makeReview=ean=>{
  const p=ean===p1.ean?p1:p2;
  return {gtin:ean,brand:p.brand,name:p.name,supplierPack:p.pack,
   canonicalGtinSource:'ROBBIE_CONNECTIVE_SUPPLIER_REGISTER',
   canonicalGtinStatus:'OWNER_FINAL_CONFIRMED_2026_11_29'};
 };
 for(const missing of [false,true]){
  const f=fixture();
  try{
   const approved='products/health-and-wellbeing/'+p2.ean+'/index.html';
   const approvedPage='<main><h1>Approved '+p2.name+'</h1><div data-npr-retail-sku="NP-CP-'+p2.ean+'"></div></main>';
   f.put(approved,approvedPage);
   f.put('products/health-and-wellbeing/index.html','<main><h1>Approved collection</h1></main>');
   f.put('src/content/approved-consumer-catalogue.json',JSON.stringify([{ean:p2.ean}]));
   f.put('docs/retail/connective-remaining-320-review-20261129.json',JSON.stringify({
    schema:'novapharm.connective.remaining-320-review.v1',
    records:missing?[{...makeReview(p1.ean),gtin:'9999999999999'},makeReview(p2.ean)]:[makeReview(p1.ean),makeReview(p2.ean)]
   }));
   const out=f.run();
   if(missing){assert.notEqual(out.status,0,'Unknown research GTIN must fail closed');continue;}
   assert.equal(out.status,0,out.stderr);
   assert.equal(f.read(approved),approvedPage,'Existing approved checkout page was overwritten');
   const browse=f.read('products/health-and-wellbeing/'+p1.ean+'/index.html');
   assert(browse.includes('data-npr-retail-sku="NP-CP-'+p1.ean+'"'));
   assert(browse.includes('Online ordering is not available')||browse.includes('before checkout is available'));
  }finally{f.dispose();}
 }
});


test('exact Valupak manufacturer barcode ingredients remain browse-only and tampering fails closed',()=>{
 const p={ean:'5024874015064',brand:'VALUPAK',name:"Valupak Vitamin B6 10mg Tabs 60'S",pack:'60 TABS',
  supplierProductUrl:'https://www.connectivepharma.com/en/product/7384/valupak_vitamin_b6_10mg_tabs_60_s',
  manufacturerProductUrl:null,supplierImageUrl:'https://www.connectivepharma.com/userfiles/images/test.jpeg',
  classificationReview:'routine_class_review'};
 const base={gtin:p.ean,name:p.name,pack:p.pack,manufacturerUrl:'https://valupak.co.uk/product/vp064/',
  ingredientSummary:'Vitamin B6 as pyridoxine hydrochloride with calcium carbonate, cellulose, magnesium stearate and a hydroxypropyl methylcellulose coating.',
  manufacturerBarcodeAndPackMatched:true,currentPhysicalPackLabelVerified:false,
  mandatoryDirectionsAndWarningsVerified:false,retailOfferApproved:false};
 function run(override={},evidenceOverride={}){
  const f=fixture([p]);
  f.put('docs/retail/connective-valupak-17-online-label-evidence-20261129.json',JSON.stringify({
   schema:'novapharm.connective.valupak-online-label-evidence.v1',
   records:[{gtin:p.ean,unitAndPackReviewStatus:'GTIN_PACK_MATCHED',
    officialManufacturerUrl:base.manufacturerUrl,...evidenceOverride}]}));
  f.put('src/content/connective-valupak-manufacturer-online-ingredients-20261129.json',JSON.stringify({
   schema:'novapharm.connective.valupak-online-ingredients.v1',notRetailApproval:true,
   products:[{...base,...override}]}));
  const result=f.run();
  return {f,result};
 }
 {
  const {f,result}=run();
  try{
   assert.equal(result.status,0,result.stderr);
   const html=f.read('products/health-and-wellbeing/'+p.ean+'/index.html');
   assert(html.includes('Manufacturer ingredient reference'));
   assert(html.includes('pyridoxine hydrochloride'));
   assert(html.includes('not a full UK product label'));
   assert(html.includes('Not available to order online'));
   assert(!html.includes('Add to Bag'));
   assert(!html.includes('grossMinor'));
  }finally{f.dispose();}
 }
 for(const [entry,reference] of [
   [{gtin:'5024874015065'},{}],
   [{pack:'600 TABS'},{}],
   [{manufacturerUrl:'https://bad.example.com/product/vp064/'},{}],
   [{retailOfferApproved:true},{}],
   [{currentPhysicalPackLabelVerified:true},{}],
   [{mandatoryDirectionsAndWarningsVerified:true},{}],
   [{}, {unitAndPackReviewStatus:'PACK_DESCRIPTION_CONFLICT'}]
 ]){
  const {f,result}=run(entry,reference);
  try{assert.notEqual(result.status,0,'Unverified Valupak reference must fail closed');}finally{f.dispose();}
 }
});

test('separate indicative price reference displays only exact eligible guide entries, never checkout controls',()=>{
 const f=fixture();
 try{
  f.put('assets/data/connective-owner-price-guide.json',JSON.stringify({schema:'novapharm.connective.owner-price-guide.v1',currency:'GBP',status:'OWNER_AUTHORISED_GUIDE_NOT_LIVE_PAYMENT_OFFER',entries:[{gtin:p2.ean,guideGrossMinor:1199}]}));
  for(let i=0;i<2;i++){
   const r=f.run();assert.equal(r.status,0,r.stderr);
   const page=f.read('products/health-and-wellbeing/price-guide/index.html');
   const collection=f.read('products/health-and-wellbeing/index.html');
   assert(page.includes('£11.99'));assert(page.includes(p2.ean));assert(!page.includes(p1.ean));
   assert(page.includes('not current checkout prices'));assert(page.includes('noindex, follow'));
   assert(!page.includes('data-npr-retail-sku'));assert(!page.includes('"offers"'));assert(!page.includes('Add to Bag'));
   assert.equal((collection.match(/npr-price-reference-start/g)||[]).length,1);
   assert(!collection.includes('£11.99'));
  }
  f.put('assets/data/connective-owner-price-guide.json',JSON.stringify({schema:'novapharm.connective.owner-price-guide.v1',currency:'GBP',status:'withdrawn',entries:[]}));
  const r=f.run();assert.equal(r.status,0,r.stderr);
  assert(!f.exists('products/health-and-wellbeing/price-guide/index.html'));
  assert(!f.read('products/health-and-wellbeing/index.html').includes('npr-price-reference-start'));
 }finally{f.dispose();}
});
test('invalid, duplicated, unknown or regulated guide entries cannot publish a price reference',()=>{
 for(const rows of [[{gtin:p2.ean,guideGrossMinor:-1}],[{gtin:p2.ean,guideGrossMinor:100},{gtin:p2.ean,guideGrossMinor:101}],[{gtin:'9999999999999',guideGrossMinor:100}],[{gtin:p1.ean,guideGrossMinor:100}]]){
  const f=fixture([{...p1,classificationReview:'medicine_class_review'},p2]);
  try{
   f.put('assets/data/connective-owner-price-guide.json',JSON.stringify({schema:'novapharm.connective.owner-price-guide.v1',currency:'GBP',status:'OWNER_AUTHORISED_GUIDE_NOT_LIVE_PAYMENT_OFFER',entries:rows}));
   const r=f.run();assert.equal(r.status,0,r.stderr);
   assert(!f.exists('products/health-and-wellbeing/price-guide/index.html'));
  }finally{f.dispose();}
 }
});
