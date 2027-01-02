/**
 * Generate a discoverable Connective collection from public supplier references.
 * Source references are NOT retail approvals. Approved product pages built by
 * generate-retail-expansion.mjs always take precedence over this fallback.
 * No prices, warehouse availability, Add-to-Bag controls or medicine claims are
 * generated until the authoritative catalogue/checkout has approved an offer.
 */
import { addSharedHealthStorefront } from './shared-health-storefront.mjs';
import assert from 'node:assert/strict';
import { parse } from 'parse5';
import { existsSync, readFileSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = process.cwd();
const path = p => resolve(root, p);
const read = p => readFileSync(path(p), 'utf8');
const write = (p, value) => { mkdirSync(dirname(path(p)), {recursive: true}); writeFileSync(path(p), value, 'utf8'); };
const sourceFile = 'src/content/connective-source-references.json';
const approvedFile = 'src/content/approved-consumer-catalogue.json';
const collectionRoute = '/products/health-and-wellbeing/';
const baseUrl = 'https://novapharmhealthcare.com';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const escapeJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
const validText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 180 && !/[\u0000-\u001f]/.test(value);
function validGtin(value) {
  if (typeof value !== 'string' || !/^\d{13}$/.test(value)) return false;
  const digits = [...value].map(Number);
  const check = (10 - [...digits.slice(0, -1)].reverse().reduce((sum, digit, i) => sum + digit * (i % 2 ? 1 : 3), 0) % 10) % 10;
  return check === digits.at(-1);
}
function safeUrl(raw, purpose) {
  if (raw === null || raw === undefined) return '';
  assert(typeof raw === 'string' && raw.length < 2000, 'Unusable supplier URL');
  const url = new URL(raw);
  assert(url.protocol === 'https:' && !url.username && !url.password && !url.port, 'Untrusted source URL');
  if (purpose === 'supplier') assert(['www.connectivepharma.com', 'www.vitabiotics.com'].includes(url.hostname), 'Untrusted supplier host');
  if (purpose === 'image') assert(['www.connectivepharma.com', 'cdn.shopify.com'].includes(url.hostname), 'Untrusted supplier pack-image host');
  return raw;
}
function image(p, eager=false) {
  if (!p.supplierImageUrl) return `<div class="npr-pack-frame npr-source-image-fallback" aria-label="${escapeHtml(p.brand)} product identity"><span>${escapeHtml(p.brand)}</span></div>`;
  return `<span class="npr-pack-frame"><img src="${escapeHtml(p.supplierImageUrl)}" alt="${escapeHtml(p.name)} product photograph" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" width="480" height="480"></span>`;
}
function metadataPage(shell, route, title, description, main, {indexable=false, script='', schema=null}={}) {
  const oldMain = shell.match(/<main\b[^>]*>[\s\S]*?<\/main>/i);
  assert(oldMain, 'Original approved Products shell has no main landmark');
  let html = shell.replace(oldMain[0], () => main);
  // The shell supplies the authentic global header/footer, accessibility and
  // navigation. Prevent inherited Products social and structured data claims.
  // Remove inherited social metadata and schema via parsed HTML source
  // boundaries. Never use a regex to remove a script element: incomplete
  // multi-character sanitisation can leave executable HTML behind.
  const document = parse(html, {sourceCodeLocationInfo:true});
  const ranges = [];
  function visit(node) {
    const attrs=Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]));
    const social=node.nodeName==='meta' &&
      [attrs.name,attrs.property].some(v=>typeof v==='string' && /^(?:og:|twitter:)/i.test(v));
    const structured=node.nodeName==='script' &&
      attrs.type?.toLowerCase()==='application/ld+json';
    const marker=node.nodeName==='#comment' &&
      /^\s*page-specific-social-(?:start|end)\s*$/.test(node.data||'');
    if(social||structured||marker) {
      const loc=node.sourceCodeLocation;
      assert(loc&&Number.isSafeInteger(loc.startOffset)&&Number.isSafeInteger(loc.endOffset)&&
        loc.startOffset>=0&&loc.endOffset<=html.length&&loc.startOffset<loc.endOffset,
        'Unlocatable inherited metadata');
      ranges.push([loc.startOffset,loc.endOffset]);
    }
    for(const child of node.childNodes||[])visit(child);
    if(node.content)visit(node.content);
  }
  visit(document);
  for(const [start,end] of ranges.sort((x,y)=>y[0]-x[0])){
    html=html.slice(0,start)+html.slice(end);
  }
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${baseUrl+route}">`);
  html = html.replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${escapeHtml(description)}">`);
  html = html.replace(/<meta name="robots" content="[^"]*">/i, `<meta name="robots" content="${indexable ? 'index, follow' : 'noindex, follow'}">`);
  html = html.replace(/<link rel="alternate" hreflang="([^"]*)" href="[^"]*">/gi, (_m,lang)=>`<link rel="alternate" hreflang="${escapeHtml(lang)}" href="${baseUrl+route}">`);
  html = html.replace(/\bdata-route="[^"]*"/, `data-route="${route}"`);
  const extra = `<meta property="og:type" content="${schema?.['@type']==='Product' ? 'product' : 'website'}">`+
    `<meta property="og:title" content="${escapeHtml(title)}">`+
    `<meta property="og:description" content="${escapeHtml(description)}">`+
    `<meta property="og:url" content="${baseUrl+route}">`+
    `<meta name="twitter:card" content="summary">`+
    (schema ? `<script type="application/ld+json">${escapeJson(schema)}</script>` : '')+
    `<link rel="stylesheet" href="/assets/css/retail-expansion.css">`+
    (script ? `<script type="module" src="${escapeHtml(script)}"></script>` : '');
  html = html.replace('</head>', extra+'</head>');
  assert.equal((html.match(/<main\b/gi)||[]).length, 1, 'Duplicate main landmark');
  assert.equal((html.match(/<h1\b/gi)||[]).length, 1, 'Expected one H1');
  if(route===collectionRoute) html=addSharedHealthStorefront(html);
  write(route.slice(1)+'index.html', html);
}

if (!existsSync(path(sourceFile))) {
  console.log('Reference-directory fallback not needed: source absent');
} else {
  const data = JSON.parse(read(sourceFile));
  assert(data.schema === 'novapharm-connective-source-references-v1' && Array.isArray(data.products), 'Unknown source catalogue schema');
  if (process.env.NPR_SOURCE_TEST !== '1') assert.equal(data.products.length, 395, 'Incomplete source directory');
  const seen = new Set();
  const products = data.products.map(p => {
    assert(p && validGtin(p.ean) && !seen.has(p.ean), 'Invalid or duplicate GTIN');
    seen.add(p.ean);
    for (const k of ['brand','name','pack']) assert(validText(p[k]), 'Missing supplier '+k);
    assert(['routine_class_review','herbal_tea_vat_and_ingredients_review','medicine_class_review'].includes(p.classificationReview), 'Unknown product status');
    assert(safeUrl(p.supplierProductUrl, 'supplier'), 'Missing source page');
    safeUrl(p.supplierImageUrl, 'image');
    safeUrl(p.manufacturerProductUrl, 'manufacturer');
    return p;
  });
  // Approved details are generated by generate-retail-expansion before this pass.
  // Keep those exact retail pages and add only the remaining source references.
  const approved = existsSync(path(approvedFile)) ? JSON.parse(read(approvedFile)) : [];
  assert(Array.isArray(approved), 'Invalid approved catalogue');
  const approvedIds = new Set(approved.map(p=>p.ean));
  if (approvedIds.size) {
    for (const p of approved) assert(existsSync(path(collectionRoute.slice(1)+p.ean+'/index.html')), 'Approved product detail not generated');
    assert(existsSync(path(collectionRoute.slice(1)+'index.html')), 'Approved collection not generated');
  }
  const remaining = products.filter(p=>!approvedIds.has(p.ean));
  // Every research-only supplier page may link to the matching official
  // manufacturer source; a source link is not approval to sell or reuse images.
  // The research register contains no supplier prices and must not be used to
  // construct a payable offer or extend the existing retail manifest.
  const reviewFile = 'docs/retail/connective-remaining-320-review-20261129.json';
  const reviewedSources = new Map();
  const allowedManufacturerHosts = {
    BIOGAIA:['uk.biogaia.com'],
    BIOGLAN:['bioglan.co.uk','www.bioglan.co.uk'],
    CENTRUM:['centrum.co.uk','www.centrum.co.uk'],
    EFAMOL:['www.efamol.com','efamol.com'],
    HALIBORANGE:['www.haliborange.com','haliborange.com'],
    HEALTHBIOTICS:['www.healthbiotics.co.uk','healthbiotics.co.uk','www.minadex.co.uk','www.califig.com'],
    PROMENSIL:['promensil.co.uk','www.promensil.co.uk'],
    SALUS:['floradix.co.uk','www.floradix.co.uk','www.salus-haus.com'],
    SAMBUCOL:['sambucol.co.uk','www.sambucol.co.uk'],
    'SEVEN SEAS':['seven-seas.co.uk','www.seven-seas.co.uk','origprod.seven-seas.co.uk'],
    'SFI HEALTH':['www.equazen.co.uk','equazen.co.uk'],
    VALUPAK:['valupak.co.uk','www.valupak.co.uk'],
    WASSEN:['wassen.com','www.wassen.com'],
    VITABIOTICS:['www.vitabiotics.com','vitabiotics.com'],
    SEBAMED:['www.sebamed.co.uk','sebamed.co.uk'],
    'SKIN DOCTORS':['skindoctors.co.uk','www.skindoctors.co.uk','skindoctors.com.au','www.skindoctors.com.au']
  };
  if (existsSync(path(reviewFile))) {
    const review = JSON.parse(read(reviewFile));
    assert.equal(review.schema,'novapharm.connective.remaining-320-review.v1','Unexpected manufacturer review schema');
    assert(Array.isArray(review.records),'Manufacturer review records missing');
    // The source register is a fixed historic cohort of 320 GTINs, not a
    // requirement that 320 must stay unapproved forever.  On each checked
    // retail release, the remaining subset shrinks without changing the
    // source identity or requiring a research-register rewrite.
    const expected = new Set(remaining.filter(p=>p.classificationReview!=='medicine_class_review').map(p=>p.ean));
    const seenReview = new Set();
    if(process.env.NPR_SOURCE_TEST !== '1') {
      assert.equal(review.records.length,320,'Initial 320-GTIN research cohort must stay complete');
      assert.equal(products.length,395,'Supplier catalogue must keep 395 exact GTINs');
    }
    assert(products.filter(p=>p.classificationReview==='medicine_class_review').every(p=>!approvedIds.has(p.ean)),
      'Regulated-review GTINs cannot be promoted by the ordinary source directory');
    for(const r of review.records) {
      assert(r && typeof r.gtin==='string' && !seenReview.has(r.gtin),
        'Duplicate or malformed manufacturer research GTIN');
      seenReview.add(r.gtin);
      assert(expected.has(r.gtin)||approvedIds.has(r.gtin),
        'Manufacturer research GTIN neither remaining nor promoted through approved catalogue');
      assert.equal(r.canonicalGtinSource,'ROBBIE_CONNECTIVE_SUPPLIER_REGISTER','Never override owner-selected supplier GTIN');
      assert.equal(r.canonicalGtinStatus,'OWNER_FINAL_CONFIRMED_2026_11_29','Research GTIN has not been owner confirmed');
      const original=products.find(p=>p.ean===r.gtin);
      assert(original && original.name===r.name && original.brand===r.brand && original.pack===r.supplierPack,
        'Research GTIN and supplier product/pack identity disagree');
      // Moved-to-approved products use the approved catalogue, not research
      // source links.  Keep checking their historical Robbie identity above.
      if(approvedIds.has(r.gtin))continue;
      let url=r.officialManufacturerDiscovery?.officialProductFamilyUrl ||
        r.manufacturerFamilyUrl || r.ukManufacturerFormulaReference ||
        r.officialManufacturerDiscovery?.officialRangeUrl ||
        r.officialManufacturerDiscovery?.officialBrandCatalogueUrl || '';
      if(url) {
        const u=new URL(url);
        assert(safeUrl(url,'manufacturer') && allowedManufacturerHosts[r.brand]?.includes(u.hostname),
          'Untrusted official brand source: '+r.gtin);
        const direct=Boolean(r.officialManufacturerDiscovery?.officialProductFamilyUrl ||
          r.manufacturerFamilyUrl || r.ukManufacturerFormulaReference);
        reviewedSources.set(r.gtin,{url,kind:direct?'PRODUCT_FAMILY':'RANGE_ONLY'});
      }
    }
    // The full 395-GTIN production build enforces cohort completeness; test
    // fixtures deliberately use tiny partial catalogues to exercise links.
    if(process.env.NPR_SOURCE_TEST !== '1') assert([...expected].every(gtin=>seenReview.has(gtin)),
      'Remaining non-medicine GTIN lacks a matching research record');
  }

  // Source-only skincare research from an earlier reviewed PR, merged without
  // publishing its historical guide prices.  A product-family page is never an
  // assertion that the manufacturer's page shows this supplier's exact barcode.
  const cosmeticsFile = 'src/content/connective-cosmetics-supplier-source-review-20261129.json';
  if (existsSync(path(cosmeticsFile))) {
    const data = JSON.parse(read(cosmeticsFile));
    assert.equal(data.schema,'novapharm.connective.cosmetics-supplier-source-review.v1',
      'Unknown skincare research schema');
    assert.equal(data.ownerGtinDecision,'ROBBIE_CONNECTIVE_FINAL','Wrong supplier GTIN authority');
    assert(Array.isArray(data.records),'Skincare source records missing');
    if(process.env.NPR_SOURCE_TEST !== '1') assert.equal(data.records.length,58,'Incomplete 58-supplier skincare research');
    const found = new Set();
    for(const r of data.records) {
      assert(r && typeof r.gtin==='string' && !found.has(r.gtin),'Duplicate skincare GTIN');
      found.add(r.gtin);
      const parent = products.find(p=>p.ean===r.gtin);
      assert(parent && parent.classificationReview!=='medicine_class_review' &&
        parent.name===r.name && parent.brand===r.brand && parent.pack===r.supplierPack &&
        r.sku==='NP-CP-'+r.gtin,'Skincare research identity mismatch');
      assert(['SEBAMED','SKIN DOCTORS'].includes(r.brand),'Unrecognised skincare manufacturer');
      assert(r.publicationApproved===false && r.ukPackLabelVerified===false &&
        r.imageRightsVerified===false && r.vatVerified===false && r.paymentOfferAdmitted===false,
        'Skincare research must not assert retail approval');
      if(!r.manufacturerFamilyUrl)continue;
      const u=new URL(r.manufacturerFamilyUrl);
      assert(safeUrl(r.manufacturerFamilyUrl,'manufacturer') &&
        allowedManufacturerHosts[r.brand]?.includes(u.hostname),
        'Untrusted skincare manufacturer source '+r.gtin);
      // The canonical 320-GTIN register takes precedence over supplementary PR
      // research; only supply a missing official manufacturer-family reference.
      if(!reviewedSources.has(r.gtin)) reviewedSources.set(r.gtin,{
        url:r.manufacturerFamilyUrl,kind:'PRODUCT_FAMILY'
      });
    }
  }

  const brands = new Map();
  for (const p of remaining) {
    const normalizedBrand = p.brand.toLocaleLowerCase('en-GB');
    if (!brands.has(normalizedBrand)) brands.set(normalizedBrand, {name:p.brand, items:[]});
    brands.get(normalizedBrand).items.push(p);
  }
  // Only source-linked, manufacturer-online information is shown here.
  // It is not evidence of checked physical pack labels, image rights, prices or stock.
  const manufacturerInfo = new Map();
  // Reviewed online product information extends beyond the first seven records.
  // These are source references, never evidence of an inspected current UK pack.
  const labelFiles = [
    'src/content/connective-first-seven-manufacturer-info.json',
    'src/content/connective-two-manufacturer-online-details-20261127.json'
  ];
  for (const labelFile of labelFiles) {
    if (!existsSync(path(labelFile))) continue;
    const labels = JSON.parse(read(labelFile));
    assert(labels.schema === 'novapharm-connective-manufacturer-online-reference-v1' &&
      labels.notLicenceEvidence === true && labels.requiresPackReview === true &&
      Array.isArray(labels.products), 'Invalid manufacturer information status');
    for (const entry of labels.products) {
      const parent=products.find(p=>p.ean===entry.ean);
      assert(parent && !manufacturerInfo.has(entry.ean) && entry.name === parent.name,
        'Unmatched or duplicated manufacturer product reference');
      assert(safeUrl(entry.manufacturerUrl, 'manufacturer') === parent.manufacturerProductUrl &&
        new URL(entry.manufacturerUrl).hostname === 'www.vitabiotics.com', 'Manufacturer source mismatch');
      assert(entry.verifiedCurrentPackLabel === false && entry.retailOfferApproved === false &&
        entry.status === 'manufacturer_online_reference_pack_label_match_pending', 'Unverified release assertion');
      for(const key of ['ingredients','allergens','directions','precautions'])
        assert(typeof entry[key] === 'string' && entry[key].length > 15 && entry[key].length < 2000,
          'Incomplete manufacturer field: '+key);
      manufacturerInfo.set(entry.ean,entry);
    }
  }
  // Exact manufacturer GTIN and ingredient-reference details are research
  // material only. They can never create a retail offer or certify a UK label.
  const valupakOnline = new Map();
  const valupakOnlineFile = 'src/content/connective-valupak-manufacturer-online-ingredients-20261129.json';
  if (existsSync(path(valupakOnlineFile))) {
    const ingredientData = JSON.parse(read(valupakOnlineFile));
    assert(ingredientData.schema === 'novapharm.connective.valupak-online-ingredients.v1' &&
      ingredientData.notRetailApproval === true && Array.isArray(ingredientData.products),
      'Invalid Valupak manufacturer reference scope');
    if (process.env.NPR_SOURCE_TEST !== '1') {
      assert.equal(ingredientData.products.length, 13, 'Incomplete exact-GTIN Valupak ingredient cohort');
    }
    const evidenceFile = 'docs/retail/connective-valupak-17-online-label-evidence-20261129.json';
    assert(existsSync(path(evidenceFile)), 'Official Valupak GTIN evidence missing');
    const evidence = JSON.parse(read(evidenceFile));
    assert(evidence.schema === 'novapharm.connective.valupak-online-label-evidence.v1' &&
      Array.isArray(evidence.records), 'Invalid Valupak evidence');
    const matched = new Map(evidence.records.filter(r =>
      r.unitAndPackReviewStatus === 'GTIN_PACK_MATCHED').map(r => [r.gtin, r]));
    for (const entry of ingredientData.products) {
      assert(entry && !valupakOnline.has(entry.gtin), 'Duplicate Valupak manufacturer reference');
      const original = products.find(p => p.ean === entry.gtin);
      const barcodeEvidence = matched.get(entry.gtin);
      assert(original && original.brand === 'VALUPAK' &&
        original.classificationReview !== 'medicine_class_review' &&
        original.name === entry.name && original.pack === entry.pack,
        'Valupak record changed Robbie supplier product identity');
      assert(barcodeEvidence && barcodeEvidence.officialManufacturerUrl === entry.manufacturerUrl,
        'Valupak manufacturer GTIN/pack not independently corroborated');
      assert(safeUrl(entry.manufacturerUrl, 'manufacturer') &&
        new URL(entry.manufacturerUrl).hostname === 'valupak.co.uk',
        'Valupak manufacturer URL not official');
      assert(entry.manufacturerBarcodeAndPackMatched === true &&
        entry.currentPhysicalPackLabelVerified === false &&
        entry.mandatoryDirectionsAndWarningsVerified === false &&
        entry.retailOfferApproved === false,
        'Valupak research cannot assert pack or payment eligibility');
      assert(typeof entry.ingredientSummary === 'string' &&
        entry.ingredientSummary.length >= 40 &&
        entry.ingredientSummary.length <= 550,
        'Incomplete Valupak ingredient summary');
      valupakOnline.set(entry.gtin, entry);
    }
  }

  // Commercial editorial priority only: order the Vicks source collection first.
  // This changes neither regulated product eligibility nor AWS payment admission.
  const groups = [...brands.values()].sort((a,b)=>{
    const aVicks=a.name.toUpperCase()==='VICKS',bVicks=b.name.toUpperCase()==='VICKS';
    return aVicks===bVicks?a.name.localeCompare(b.name,'en-GB'):aVicks?-1:1;
  });
  const vicksGroupIndex=groups.findIndex(g=>g.name.toUpperCase()==='VICKS');
  const vicksSpotlight=vicksGroupIndex<0?'':
    '<section class="npr-wrap npr-section npr-vicks-spotlight" data-npr-vicks-spotlight>'+ 
    '<p class="npr-kicker">FEATURED BRAND / VICKS</p><h2>Explore Vicks.</h2>'+ 
    '<p>'+groups[vicksGroupIndex].items.length+' Vicks products. Browse product details. Online ordering is available only for products with a current checkout offer.</p>'+
    '<a class="npr-card-action" href="#brand-'+vicksGroupIndex+'">View Vicks products <span aria-hidden="true">→</span></a></section>';
  const shell = read('products/index.html');
  const card = p => {
    const route=collectionRoute+p.ean+'/';
    return `<article class="npr-card"><a href="${route}" class="npr-card-link">${image(p)}`+
      `<div class="npr-card-copy"><p class="npr-kicker">${escapeHtml(p.brand)}</p><h3>${escapeHtml(p.name)}</h3>`+
      `<p class="npr-pack-size">${escapeHtml(p.pack)}</p><p class="npr-reference">Not available to order online</p></div></a>`+
      `<a class="npr-card-action" href="${route}">View product <span aria-hidden="true">→</span></a></article>`;
  };
  const groupHtml = groups.map((group,i)=>`<section class="npr-wrap npr-section" id="brand-${i}" data-npr-collection-section>`+
    `<div class="npr-collection-heading"><h2>${escapeHtml(group.name)}</h2><span>${group.items.length} products</span></div>`+
    `<div class="npr-grid">${group.items.map(card).join('')}</div></section>`).join('');
  const intro = `<main id="main" class="npr-main"><section class="npr-wrap npr-section">`+
    `<p class="npr-kicker">NOVAPHARM / HEALTH &amp; WELLBEING</p><h1>Explore the collection.</h1>`+
    `<p>Discover ${products.length} health and wellbeing products from leading brands. `+
    `Details and ordering options are updated as individual products are verified for sale.</p>`+
    `<div class="npr-collection-search"><label for="npr-collection-search">Search products</label>`+
    `<input id="npr-collection-search" type="search" autocomplete="off" data-npr-collection-query placeholder="Search brand or product">`+
    `<p role="status" aria-live="polite" data-npr-collection-status>Showing ${products.length} products</p></div>`+
    `<nav class="npr-categories" aria-label="Product brands">${groups.map((g,i)=>`<a href="#brand-${i}">${escapeHtml(g.name)}</a>`).join('')}</nav>`+
    `</section>${vicksSpotlight}${groupHtml}<p class="npr-wrap npr-no-results" data-npr-collection-empty hidden>No matching products found.</p></main>`;
  if (approvedIds.size) {
    // Retain the approved collection's purchasing widgets, scripts and metadata.
    // Replace only our own supplemental section on repeat generation.
    const target=collectionRoute.slice(1)+'index.html';
    let html=read(target).replace(/<!-- npr-additional-reference-start -->[\s\S]*?<!-- npr-additional-reference-end -->/g,'');
    if (remaining.length) {
      assert(html.includes('</main>'), 'Approved collection main missing');
      html=html.replace('</main>', '<!-- npr-additional-reference-start --><div data-npr-additional-reference>'+vicksSpotlight+groupHtml+'</div><!-- npr-additional-reference-end --></main>');
    }
    write(target,html.includes('</head>')?addSharedHealthStorefront(html):html);
  } else {
    metadataPage(shell, collectionRoute, 'Health and wellbeing products | NovaPharm Healthcare',
      `Browse ${products.length} health and wellbeing products by brand and product name.`, intro, {indexable:true,
        script:'/assets/js/connective-collection-search.js',schema:{'@context':'https://schema.org','@type':'CollectionPage',name:'Health and wellbeing',url:baseUrl+collectionRoute}});
  }
  for (const p of remaining) {
    const route=collectionRoute+p.ean+'/';
    const label=manufacturerInfo.get(p.ean);
    const valupakIngredient=valupakOnline.get(p.ean);
    const officialReference=reviewedSources.get(p.ean);
    const manufacturerInformation=officialReference
      ? '<section class="npr-wrap npr-section npr-official-manufacturer-reference">'+
        '<h2>Manufacturer information source</h2>'+
        '<p class="npr-reference">This link is an independent product research reference. The current UK product pack, all mandatory label information, image rights, price, VAT and ordering eligibility have not yet been confirmed.</p>'+
        '<a class="npr-card-action" href="'+escapeHtml(officialReference.url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+
        (officialReference.kind==='PRODUCT_FAMILY'?'View manufacturer product information':'Browse official manufacturer range')+'</a></section>'
      : '';

    const labelNotice=label
      ? `<p class="npr-reference" data-npr-order-notice>Manufacturer's online product information has been reviewed. The current UK pack label is not yet certified. Online ordering is not available for this item yet.</p>`
      : valupakIngredient
      ? `<p class="npr-reference" data-npr-order-notice>Manufacturer online ingredients are available for reference only. Current UK pack label, complete directions, warnings and checkout eligibility remain unverified. Not available to order online.</p>`
      : `<p class="npr-reference" data-npr-order-notice>Full ingredients, directions, warnings and final ordering terms must be confirmed on this page before checkout is available.</p>`;
    const labelDetails=label
      ? `<section class="npr-wrap npr-section npr-source-manufacturer-details" aria-labelledby="manufacturer-info-heading"><h2 id="manufacturer-info-heading">Manufacturer information</h2>`+
        `<h3>Ingredient reference</h3><p>${escapeHtml(label.ingredients)}</p>`+
        `<h3>Allergens</h3><p>${escapeHtml(label.allergens)}</p>`+
        `<h3>Directions</h3><p>${escapeHtml(label.directions)}</p>`+
        `<h3>Precautions</h3><p>${escapeHtml(label.precautions)}</p>`+
        `<p class="npr-reference">Check the actual packaging before use.</p></section>`
      : '';
    const valupakDetails=valupakIngredient
      ? `<section class="npr-wrap npr-section npr-source-manufacturer-details" aria-label="Valupak online ingredient reference"><h2>Manufacturer ingredient reference</h2>`+
        `<p>${escapeHtml(valupakIngredient.ingredientSummary)}</p>`+
        `<p class="npr-reference">This is a summary of the manufacturer's online formula, not a full UK product label. Product-specific directions, mandatory warnings, current physical pack and retail approval have not been verified. Refer to the actual supplied packaging before use.</p></section>`
      : '';
    // Sourcing URLs are validation inputs, not customer destinations. All
    // purchases use the existing NovaPharm retail bag and approved offer path.
    const shoppingLinks = `<a class="npr-card-action" href="/products/nutraxin/bag/">View your shopping bag</a>`+
      ` <a class="npr-card-action" href="${collectionRoute}">Continue shopping</a>`;
    const main = `<main id="main" class="npr-main"><nav class="npr-wrap npr-categories npr-source-breadcrumb" aria-label="Breadcrumb">`+
      `<a href="/products/">Products</a><a href="${collectionRoute}">Health and wellbeing</a><span aria-current="page">${escapeHtml(p.name)}</span></nav>`+
      `<section class="npr-wrap npr-hero npr-detail-hero npr-source-detail"><div class="npr-hero-media">${image(p,true)}</div>`+
      `<div class="npr-detail-copy"><p class="npr-kicker">${escapeHtml(p.brand)}</p><h1>${escapeHtml(p.name)}</h1>`+
      `<p class="npr-detail-pack">${escapeHtml(p.pack)}</p><p class="npr-reference">GTIN ${escapeHtml(p.ean)}</p>`+
      `<p>Part of NovaPharm's health and wellbeing collection.</p>`+
      labelNotice+`<div data-npr-retail-sku="NP-CP-${escapeHtml(p.ean)}"></div>`+
      `<div class="npr-source-links">${shoppingLinks}</div></div></section>`+
      `<section class="npr-wrap npr-section nbp-overview"><div><p class="nbp-kicker">The details</p><h2>About this product.</h2>`+
      `<p>All available products are ordered directly from NovaPharm Healthcare through our secure checkout.</p>`+
      `<a href="${collectionRoute}" class="npr-card-action">Explore more products <span aria-hidden="true">→</span></a></div>`+
      `<div><p class="nbp-kicker">Product specifications</p><h2>At a glance.</h2><dl class="nbp-facts"><div><dt>Pack</dt><dd>${escapeHtml(p.pack)}</dd></div><div><dt>Brand</dt><dd>${escapeHtml(p.brand)}</dd></div><div><dt>GTIN</dt><dd>${escapeHtml(p.ean)}</dd></div></dl></div></section>`+
      labelDetails+valupakDetails+manufacturerInformation+`</main>`;
    const schema={'@context':'https://schema.org','@type':'Product','@id':baseUrl+route+'#product',name:p.name,gtin13:p.ean,brand:{'@type':'Brand',name:p.brand},url:baseUrl+route};
    metadataPage(shell, route, `${p.name} | NovaPharm Healthcare`, `${p.brand} ${p.name}. ${p.pack}. Source-backed UK product reference.`,main,{script:'/assets/js/nutraxin-retail-store.js',schema});
  }
  // Distinct non-transactional guide. Do not use these amounts as live offers.
  const guideFile='assets/data/connective-owner-price-guide.json';
  const guideRoute=collectionRoute+'price-guide/';
  const collectionPath=collectionRoute.slice(1)+'index.html';
  const guidePage=guideRoute.slice(1)+'index.html';
  const cleanCollection=read(collectionPath).replace(/<!-- npr-price-reference-start -->[\s\S]*?<!-- npr-price-reference-end -->/g,'');
  write(collectionPath,cleanCollection);
  // A repeated build must not retain a stale guide when the input is withdrawn.
  if(existsSync(path(guidePage))){
    assert(read(guidePage).includes('data-npr-indicative-price-reference') || read(guidePage).includes('http-equiv="refresh"'),'Unexpected existing price reference page');
    rmSync(path(guidePage));
  }
  if(existsSync(path(guideFile))){
    const guide=JSON.parse(read(guideFile));
    const sourceById=new Map(products.map(p=>[p.ean,p]));
    const guideSeen=new Set();
    const entries=Array.isArray(guide.entries)?guide.entries:[];
    const valid=guide.schema==='novapharm.connective.owner-price-guide.v1'&&guide.currency==='GBP'&&
      guide.status==='OWNER_AUTHORISED_GUIDE_NOT_LIVE_PAYMENT_OFFER'&&entries.length>0&&
      entries.every(r=>{
        const p=sourceById.get(r?.gtin);
        if(!p||p.classificationReview==='medicine_class_review'||guideSeen.has(r.gtin)||
          !Number.isSafeInteger(r.guideGrossMinor)||r.guideGrossMinor<1||r.guideGrossMinor>100000000)return false;
        guideSeen.add(r.gtin);return true;
      });
    if(valid){
      const rows=entries.map(r=>({product:sourceById.get(r.gtin),minor:r.guideGrossMinor}))
        .sort((a,b)=>a.product.brand.localeCompare(b.product.brand,'en-GB')||a.product.name.localeCompare(b.product.name,'en-GB'));
      const table=rows.map(({product:p,minor})=>'<tr><td>'+escapeHtml(p.brand)+'</td><td><a href="'+collectionRoute+p.ean+'/">'+
        escapeHtml(p.name)+'</a></td><td>'+escapeHtml(p.pack)+'</td><td>'+escapeHtml(p.ean)+'</td><td>£'+(minor/100).toFixed(2)+'</td></tr>').join('');
      const main='<main id="main" class="npr-main" data-npr-indicative-price-reference><section class="npr-wrap npr-section"><p class="npr-kicker">NOVAPHARM / HEALTH &amp; WELLBEING</p>'+
        '<h1>Indicative retail prices.</h1><p>Explore '+rows.length+' proposed UK retail prices including estimated VAT. These are guide amounts, not current checkout prices, stock confirmations or offers for sale. Final price, VAT and ordering availability must be confirmed through a current verified offer.</p>'+
        '<p><a href="'+collectionRoute+'">Return to the collection</a></p><div class="npr-indicative-price-table" tabindex="0" role="region" aria-label="Indicative prices"><table><caption>Non-transactional GBP price reference</caption><thead><tr><th scope="col">Brand</th><th scope="col">Product</th><th scope="col">Pack</th><th scope="col">GTIN</th><th scope="col">Indicative GBP</th></tr></thead><tbody>'+table+'</tbody></table></div></section></main>';
      metadataPage(shell,guideRoute,'Indicative retail price reference | NovaPharm Healthcare','Non-transactional guide to proposed UK retail prices. Not an offer for sale.',main);
      write(collectionPath,cleanCollection.replace('</main>','<!-- npr-price-reference-start --><section class="npr-wrap npr-section"><h2>Indicative retail price reference</h2><p>Browse proposed prices separately from current purchasing availability.</p><a class="npr-card-action" href="'+guideRoute+'">View indicative prices</a></section><!-- npr-price-reference-end --></main>'));
    }
  }
  let overview = read('products/index.html');
  overview = overview.replace(/<section\b[^>]*data-npr-source-collection[^>]*>[\s\S]*?<\/section>/gi, '');
  // The approved generator already inserted its own collection entry.
  if (!approvedIds.size && !overview.includes('data-nps-quick')) {
  const firstWithManufacturer=products.find(p=>p.manufacturerProductUrl&&p.supplierImageUrl)||products.find(p=>p.supplierImageUrl);
  const heroMedia=firstWithManufacturer?`<div class="np-products-panel-art np-products-panel-art-nutraxin"><img src="${escapeHtml(firstWithManufacturer.supplierImageUrl)}" alt="${escapeHtml(firstWithManufacturer.name)} product photograph" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="700" height="700"></div>`:'';
  const panel=`<section class="np-products-panel np-products-panel-nutraxin" data-npr-source-collection aria-labelledby="np-connective-heading"><div class="np-products-wrap np-products-panel-inner"><div class="np-products-panel-copy">`+
    `<p class="np-products-kicker">HEALTH AND WELLBEING</p><h2 id="np-connective-heading">Products, thoughtfully selected.</h2>`+
    `<p class="np-products-panel-lead">Explore ${products.length} health and wellbeing references from leading brands.</p>`+
    `<a class="np-products-link" href="${collectionRoute}">Explore the collection <span aria-hidden="true">›</span></a></div>${heroMedia}</div></section>`;
  assert(overview.includes('</main>'), 'Products overview main landmark missing');
  overview=overview.replace('</main>', panel+'</main>');
  write('products/index.html',overview);
  }
  console.log(`Generated ${remaining.length} Connective reference pages; preserved ${approvedIds.size} approved product pages and their on-site checkout.`);
}
