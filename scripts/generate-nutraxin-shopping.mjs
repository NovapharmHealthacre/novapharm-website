import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Same approved retail source drives prices, merchant availability and landing-page Offer markup.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const site = "https://novapharmhealthcare.com";
const check = process.argv.includes("--check");
const retail = JSON.parse(readFileSync(join(root, "assets/data/nutraxin-retail-catalogue.json"), "utf8"));
const registered = JSON.parse(readFileSync(join(root, "docs/nutraxin-product-register.json"), "utf8"));
const ukGtins = JSON.parse(readFileSync(join(root, "assets/data/nutraxin-gtin-uk.json"), "utf8"));
const ukSearch = JSON.parse(readFileSync(join(root, "assets/data/nutraxin-uk-search-intents.json"), "utf8"));
assert.equal(ukSearch.market, "GB");
assert.equal(ukSearch.products.length, 19);
const intentBySku = new Map(ukSearch.products.map(x => [x.sku, x]));
assert.equal(intentBySku.size, 19);
assert.equal(ukGtins.market, "GB", "Only UK-assigned GTINs can be used in the GB Merchant feed");
assert.equal(ukGtins.products.length, 19, "One GTIN evidence record required per UK Nutraxin SKU");
const validEan13 = value => {
  if (!/^\d{13}$/.test(value)) return false;
  const digits = Array.from(value, Number);
  const sum = digits.slice(0, 12).reduce((total, n, index) => total + n * (index % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === digits[12];
};
const gtinsBySku = new Map(ukGtins.products.map(record => [record.sku, record]));
assert.equal(gtinsBySku.size, 19, "Duplicate SKU in UK GTIN register");
assert.equal(new Set(ukGtins.products.map(record => record.gtin13)).size, 19,
  "Different Nutraxin sellable packs must not share an EAN-13");
assert(ukGtins.products.every(record => validEan13(record.gtin13) &&
  /^https:\/\//.test(record.sourceUrl)), "GTIN must have valid EAN-13 and retailer source URL");
assert.equal(retail.currency, "GBP");
assert.equal(retail.price_authority, "approved_consumer_retail");
assert.equal(registered.products.length, 19);
assert.equal(retail.products.length, 19);
assert.equal(typeof retail.delivery_verified, "boolean");
const indexed = new Map(retail.products.map(p => [p.sku, p]));
assert.equal(indexed.size, 19);
const money = n => {
  assert(Number.isSafeInteger(n) && n > 0, "Invalid approved retail price");
  return (n / 100).toFixed(2);
};
const ready = p => retail.delivery_verified === true &&
  retail.checkout_enabled === true && retail.payment_collection_enabled === true &&
  p.ordering_enabled === true && p.available_to_sell === true;
const clean = s => String(s).replace(/[\t\r\n]+/g, " ").trim();
// Product facts originate from the owner-supplied register. Catalogue entries that
// carry unresolved notes must not silently turn preliminary amounts into UK label claims.
// Keep source-identified ingredients with disputed quantities separate from numeric composition.
const unquantifiedNames = ref => (ref.unquantifiedIngredients || []).map(name => clean(name) + " (amount under review)");
const catalogueIngredients = ref => [...unquantifiedNames(ref), ...ref.formulation.map(item =>
  clean(item.name) + ((ref.notes || []).length ? "" : " (" + clean(item.amount) + ")"))];
const ingredientEvidencePrefix = (ref, answers = false) => unquantifiedNames(ref).length
  ? "Manufacturer evidence identifies "
  : answers ? "The supplied Nutraxin catalogue names " : "The supplied product catalogue records ";
const catalogDescription = (p, ref) => {
  const ingredients = catalogueIngredients(ref);
  assert(ingredients.length, "No documented ingredients for " + p.sku);
  return intentBySku.get(p.sku).discoveryCopy + " " + p.name + " is a food supplement supplied as " + p.pack +
    " (" + ref.dosageForm + "). " + ingredientEvidencePrefix(ref) +
    ingredients.join("; ") + ". Composition is presented " + ref.servingText.toLowerCase() +
    ". The catalogue is a product information reference, not a substitute for " +
    "the final UK retail pack label. Check the physical label for the full " +
    "ingredient list, allergens, cautions, recommended use and suitability " +
    "before purchase or consumption. NovaPharm displays UK retail price and " +
    "ordering status on this product page. See the product label for full ingredients and directions.";
};
// Source-qualified discovery copy is visible, not a hidden keyword list.
const discoverySection = (item) => '<section class="npd-section npd-nutraxin-answers" data-nutraxin-discovery="true"><div class="container"><h2>' + htmlAttribute(item.discoveryHeading) + '</h2><p>' + htmlAttribute(item.discoveryCopy) + '</p></div></section>';
const shortDescription = (p, ref) => {
  const item = intentBySku.get(p.sku);
  assert(item && item.slug === p.slug && ref.sku === p.sku, "Missing UK keyword mapping " + p.sku);
  assert(item.metaDescription.length >= 70 && item.metaDescription.length <= 160);
  return item.metaDescription;
};
// Search titles should keep the verified product identity and pack information
// without repeating the Nutraxin brand. Never truncate a product name mid-word.
// Preserve the PR #934 concise UK titles on the same source as Merchant data.
const searchTitle = product => {
  let name = product.name
    .replace("Vitamin MAX C + D + Zinc", "Vitamin MAX C+D+Zinc")
    .replace("Vitamin B12 Methylcobalamin", "B12 Methylcobalamin")
    .replace("Vitamin B6", "B6");
  let pack = product.pack;
  if (/ sachets$/i.test(name) && /sachets/i.test(pack)) name = name.replace(/ sachets$/i, "");
  if (/ effervescent$/i.test(name) && /effervescent/i.test(pack)) name = name.replace(/ effervescent$/i, "");
  if (/ chewable$/i.test(name) && /chewable/i.test(pack)) name = name.replace(/ chewable$/i, "");
  let title = `${name} ${pack} | NovaPharm`;
  if (title.length > 60) {
    pack = pack.replace(/effervescent tablets/i, "effervescent")
      .replace(/chewable tablets/i, "chewables")
      .replace(/sublingual tablets/i, "sublingual")
      .replace(/tablets/i, "tabs");
    title = `${name} ${pack} | NovaPharm`;
  }
  assert(title.length <= 60 && title.startsWith("Nutraxin "),
    "Nutraxin search title requires editorial review: " + product.sku);
  return title;
};

const breadcrumbMarkup = (p, url) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Products", item: site + "/products/" },
    { "@type": "ListItem", position: 2, name: "Nutraxin", item: site + "/products/nutraxin/" },
    { "@type": "ListItem", position: 3, name: p.name, item: url }
  ]
});
const relatedProductsMarkup = (p, ref) => {
  const related = registered.products.filter(other =>
    other.range === ref.range && other.sku !== p.sku).slice(0, 3);
  assert(related.length > 0, "No same-range discovery links for " + p.sku);
  const links = related.map(other =>
    '<li><a href="/products/nutraxin/' + other.slug + '/">' +
    htmlAttribute(other.name + " — " + other.packSize) + '</a></li>').join("");
  return '<section class="npd-section npd-nutraxin-related" data-nutraxin-related="true" ' +
    'aria-label="Related Nutraxin products"><div class="container">' +
    '<h2>Explore more Nutraxin ' + htmlAttribute(ref.range) + ' products</h2>' +
    '<ul>' + links + '</ul></div></section>';
};
// Preserve verified brand, exact formulation name and sellable pack in the feed.
const feedTitle = (p) => {
  const packFirstWord = p.pack.replace(/^\d+\s+/, "").split(" ")[0].toLowerCase();
  const repeatedEnding = " " + packFirstWord;
  const name = p.name.toLowerCase().endsWith(repeatedEnding)
    ? p.name.slice(0, -repeatedEnding.length) : p.name;
  return name + " " + p.pack;
};
// Visible, answer-first information for ordinary search and AI-powered discovery.
// FAQ rich-result markup is intentionally omitted; claims are limited to source
// composition and already-approved UK retail terms.
const answerSection = (p, ref, inStock) => {
  const list = [...unquantifiedNames(ref), ...ref.formulation.map(item => clean(item.name))].join(", ");
  const composition = (ref.notes || []).length
    ? ingredientEvidencePrefix(ref, true) + list +
      ". Exact amounts and complete ingredient declarations need confirmation against the UK pack."
    : "The supplied Nutraxin catalogue records " +
      ref.formulation.map(item => clean(item.name) + " " + clean(item.amount)).join("; ") +
      ". These values are catalogue references rather than dosing instructions.";
  const buy = inStock
    ? "NovaPharm currently displays a UK retail price of £" + money(p.retail_price_pence) +
      " including VAT. Standard UK delivery is £" + (retail.provisional_uk_delivery_charge_pence / 100).toFixed(2) + " per order. " +
      "Confirm final availability and terms at checkout."
    : "Online ordering is currently unavailable for this item. Contact NovaPharm for availability.";
  const rows = [
    ["What is " + p.name + "?",
      p.name + " is a Nutraxin food supplement supplied as " + p.pack +
      " in " + ref.dosageForm + " form."],
    ["What does the catalogue list for " + p.name + "?", composition],
    ["How should I use this supplement?",
      "The supplier catalogue says: " + ref.servingText +
      ". This describes how the formulation is presented, not a recommended daily dose. " +
      "Follow the final UK pack label and consult a healthcare professional when appropriate."],
    ["Can I order it in the UK?", buy],
    ["Is worldwide shipping available?",
      "These published prices and shipping arrangements apply to the United Kingdom only. " +
      "International retail availability has not been confirmed."]
  ];
  return '<section class="npd-section npd-nutraxin-answers" data-nutraxin-answers="true" ' +
    'aria-labelledby="nx-answers-' + htmlAttribute(p.slug) + '">' +
    '<div class="container"><h2 id="nx-answers-' + htmlAttribute(p.slug) +
    '">Questions about ' + htmlAttribute(p.name) + '</h2>' +
    rows.map(([question, answer]) => '<details class="npd-answer"><summary><h3>' +
      htmlAttribute(question) + '</h3></summary><p>' + htmlAttribute(answer) + '</p></details>').join("") +
    '<p>Product background: <a href="https://nutraxin.uk.com/products/" ' +
    'rel="noopener noreferrer">Nutraxin UK product range</a>. ' +
    'Supplier catalogue details and retail pack information must be reconciled before use.</p>' +
    '</div></section>';
};
const htmlAttribute = value => String(value).replace(/&/g, "&amp;")
  .replace(/"/g, "&quot;").replace(/</g, "&lt;");
// Derive count/volume from the exact governed pack, not an ingredient or serving amount.
const unitPricing = product => {
  // Manufacturer publisher lists 20 tablets while the governed catalogue lists 15.
  // Do not publish a unit-price denominator until the physical sellable pack is verified.
  if (product.sku === "NUT-UK-VMAX-E15") return ["", ""];
  const match = product.packSize.match(/^(\d+)\s+(ml|(?:chewable |sublingual )?tablets|sachets)$/i);
  assert(match, "Unrecognised unit pricing pack: " + product.sku);
  const count = Number(match[1]);
  assert(Number.isSafeInteger(count) && count > 0);
  return match[2].toLowerCase() === "ml" ? [count + "ml", "100ml"] : [count + "ct", "1ct"];
};
const header = ["id","title","description","link","image_link","availability","price","condition","brand","gtin","product_type","google_product_category","shipping(country:price)","unit_pricing_measure","unit_pricing_base_measure"];
const lines = [header.join("\t")];
let saleReady = 0;

for (const product of registered.products) {
  const p = indexed.get(product.sku);
  assert(p && p.slug === product.slug && p.name === product.name && p.pack === product.packSize,
    "Identity mismatch: " + product.sku);
  const gtin = gtinsBySku.get(p.sku);
  assert(gtin && gtin.slug === p.slug && gtin.pack === p.pack,
    "GTIN UK SKU/pack mismatch: " + p.sku);
  const url = site + "/products/nutraxin/" + product.slug + "/";
  const image = site + "/assets/media/products/nutraxin/" + product.imageBase + ".png";
  assert(existsSync(join(root, "assets/media/products/nutraxin", product.imageBase + ".png")));
  const inStock = ready(p);
  const description = catalogDescription(p, product);
  const metaDescription = shortDescription(p, product);
  const title = searchTitle(p);
  assert(title && title.length <= 60, "Search title is too long for " + p.sku);
  if (inStock) saleReady++;
  const availability = inStock ? "in_stock" : "out_of_stock";
  assert(Number.isSafeInteger(retail.provisional_uk_delivery_charge_pence) && retail.provisional_uk_delivery_charge_pence >= 0,
    "Merchant feed requires the approved UK shipping charge");
  const ship = "GB:" + (retail.provisional_uk_delivery_charge_pence / 100).toFixed(2) + " GBP";
  lines.push([
    p.sku, feedTitle(p),
    description,
    url, image, availability, money(p.retail_price_pence) + " GBP",
    "new", "Nutraxin", gtin.gtin13, "Food Supplements > " + product.range, "525", ship, ...unitPricing(product)
  ].map(clean).join("\t"));

  const path = join(root, "products/nutraxin", p.slug, "index.html");
  const original = readFileSync(path, "utf8");
  let schemaCount = 0;
  let html = original.replace(/<script type="application\/ld\+json">([^<]+)<\/script>/g, (tag, content) => {
    const json = JSON.parse(content);
    if (json["@type"] === "WebPage") {
      json.description = metaDescription;
      json.name = title;
      json.mainEntity = { "@id": url + "#product" };
      json.dateModified = "2026-11-20";
      return '<script type="application/ld+json">' + JSON.stringify(json) + "</script>";
    }
    if (json["@type"] !== "Product") return tag;
    assert.equal(json.sku, p.sku);
    schemaCount++;
    json.gtin13 = gtin.gtin13;
    json.brand = { "@type": "Brand", name: "Nutraxin", url: "https://nutraxin.uk.com/" };
    json.category = "Vitamins & Supplements";
    // The legacy B2B catalogue warning contradicts the truthful UK retail Offer.
    // Availability is represented once in Offer, sourced from the retail inventory gate.
    json.additionalProperty = (json.additionalProperty || [])
      .filter(property => property.name !== "Public status");
    json.description = description;
    json.offers = {
      "@type": "Offer", url, priceCurrency: "GBP",
      price: money(p.retail_price_pence),
      availability: "https://schema.org/" + (inStock ? "InStock" : "OutOfStock"),
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "NovaPharm Healthcare Ltd",
        url: site, logo: site + "/assets/brand/novapharm-healthcare-logo.png" },
      // UK shipping terms come from the same owner-approved retail source as the feed.
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount", currency: "GBP",
          value: (retail.provisional_uk_delivery_charge_pence / 100).toFixed(2)
        },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "GB" }
      }
    };
    return '<script type="application/ld+json">' + JSON.stringify(json) + "</script>";
  });
  assert.equal(schemaCount, 1, "Missing Product schema " + p.slug);
  html = html.replace(/<title>[^<]*<\/title>/,
    "<title>" + htmlAttribute(title) + "</title>");
  html = html.replace(/(<meta property="og:title" content=")[^"]*(">)/,
    (_, before, after) => before + htmlAttribute(title) + after);
  html = html.replace(/(<meta name="twitter:title" content=")[^"]*(">)/,
    (_, before, after) => before + htmlAttribute(title) + after);
  html = html.replace(/(<meta name="description" content=")[^"]*(">)/,
    (_, before, after) => before + htmlAttribute(metaDescription) + after);
  html = html.replace(/(<meta property="og:description" content=")[^"]*(">)/,
    (_, before, after) => before + htmlAttribute(metaDescription) + after);
  html = html.replace(/(<meta name="twitter:description" content=")[^"]*(">)/,
    (_, before, after) => before + htmlAttribute(metaDescription) + after);
  const delivered = inStock ? '<p class="nx-merchant-price" data-nutraxin-delivered-total>£' +
    money(p.retail_price_pence + retail.provisional_uk_delivery_charge_pence) +
    ' <small>total for one pack with standard UK delivery</small></p>' : "";
  const offer = '<div class="nx-merchant-offer" data-merchant-sku="' + p.sku + '">' + delivered +
    '<p class="nx-merchant-price">£' + money(p.retail_price_pence) +
    ' <small>including UK VAT</small></p><p>Standard UK delivery £' + (retail.provisional_uk_delivery_charge_pence / 100).toFixed(2) + ' per order.</p><p class="nx-merchant-availability">' +
    (inStock ? "Available to order online in the UK." :
      "Currently unavailable to order online. Contact us for availability.") +
    '</p><p class="nx-merchant-regulatory-scope">Nutraxin food supplements have a separate UK consumer shopping journey. NovaPharm does not sell prescription medicines directly to patients. Regulated medicine supply is restricted to qualified businesses and remains subject to applicable authorisations.</p><a class="nx-merchant-shop-link" href="/products/nutraxin/">Shop Nutraxin online</a>' +
    '<p class="nx-merchant-service"><a href="/contact/?enquiry=Nutraxin%20order%20support">Need help with a Nutraxin order?</a> · <a href="mailto:support@novapharmhealthcare.com">Email support</a> · <a href="/legal/returns/">Delivery &amp; returns</a></p></div>';
  if (html.includes('class="nx-merchant-offer"')) {
    html = html.replace(/<div class="nx-merchant-offer"[^>]*>[\s\S]*?<\/div>/, offer);
  } else {
    assert(html.includes('class="npd-product-pack"'));
    html = html.replace(/(<p class="npd-product-pack">[^<]+<\/p>)/, "$1" + offer);
  }
  if (!html.includes('"@type":"BreadcrumbList"')) {
    html = html.replace("</head>",
      '<script type="application/ld+json">' +
      JSON.stringify(breadcrumbMarkup(p, url)) + "</script>\n</head>");
  }
  if (!html.includes('data-nutraxin-related="true"')) {
    assert(html.includes("</main>"), "Missing product main content: " + p.sku);
    html = html.replace("</main>", relatedProductsMarkup(p, product) + "</main>");
  }
  const discovery = discoverySection(intentBySku.get(p.sku));
  if (html.includes('data-nutraxin-discovery="true"')) {
    html = html.replace(/<section[^>]*data-nutraxin-discovery="true"[^>]*>[\s\S]*?<\/section>/, discovery);
  } else {
    html = html.replace("</main>", discovery + "</main>");
  }
  if (html.includes('data-nutraxin-answers="true"')) {
    html = html.replace(/<section[^>]*data-nutraxin-answers="true"[^>]*>[\s\S]*?<\/section>/, answerSection(p, product, inStock));
  } else {
    assert(html.includes("</main>"), "Missing product main content: " + p.sku);
    html = html.replace("</main>", answerSection(p, product, inStock) + "</main>");
  }
  if (!html.includes('/assets/css/nutraxin-merchant.css')) {
    html = html.replace("</head>", '<link rel="stylesheet" href="/assets/css/nutraxin-merchant.css">\n</head>');
  }
  html = html.replaceAll(
    "This page does not assert current UK availability, price, stock, a permitted health claim, regulatory acceptance or medicinal status.",
    "The price shown is the approved UK consumer price. Online ordering availability follows the retailer sale-readiness controls; product claims and regulatory status require separate verification."
  );
  html = html.replaceAll(
    "availability and regulatory status are not asserted.",
    "the UK consumer price and ordering status are displayed; regulatory approval is not implied."
  );
  html = html.replaceAll(
    "This website is for corporate and qualified B2B information only. NovaPharm does not provide medical advice, sell medicines to patients or invite patient orders. Product and regulatory information is not a substitute for advice from a healthcare professional or the relevant competent authority.",
    "Nutraxin food supplements have a separate UK consumer shopping journey. NovaPharm does not provide medical advice or sell prescription medicines directly to patients. Pharmaceutical sourcing and regulated wholesale supply remain for qualified businesses and subject to applicable authorisations."
  );
  if (check) assert.equal(original, html, "Regenerate " + p.slug);
  else writeFileSync(path, html, "utf8");
}
// Consumer discovery metadata for the collection.
const collectionPath = join(root, "products/nutraxin/index.html");
const collectionOriginal = readFileSync(collectionPath, "utf8");
const collectionTitle = "Nutraxin Vitamins & Supplements UK | NovaPharm";
const collectionDescription = "Shop Nutraxin vitamins and supplements in the UK. Explore magnesium, vitamin C, vitamin D3, multivitamins, collagen and more at NovaPharm.";
let collectionHtml = collectionOriginal.replace(/<title>[^<]*<\/title>/, "<title>" + htmlAttribute(collectionTitle) + "</title>");
for (const [attribute, value] of [["name=\"description\"", collectionDescription], ["property=\"og:description\"", collectionDescription], ["name=\"twitter:description\"", collectionDescription], ["property=\"og:title\"", collectionTitle], ["name=\"twitter:title\"", collectionTitle]]) {
  collectionHtml = collectionHtml.replace(new RegExp('(<meta ' + attribute + ' content=")[^"]*(">)'), (_, a, b) => a + htmlAttribute(value) + b);
}
collectionHtml = collectionHtml.replace(/<script type="application\/ld\+json">([^<]+)<\/script>/g, (tag, content) => { const json = JSON.parse(content); if (json["@type"] !== "WebPage") return tag; json.name = collectionTitle; json.description = collectionDescription; return '<script type="application/ld+json">' + JSON.stringify(json) + '</script>'; });
if (check) assert.equal(collectionOriginal, collectionHtml, "Regenerate collection search metadata");
else writeFileSync(collectionPath, collectionHtml, "utf8");
const output = lines.join("\n") + "\n";
const feed = join(root, "shopping/nutraxin-uk.tsv");
if (check) assert.equal(readFileSync(feed, "utf8"), output, "Feed is stale");
else {
  mkdirSync(dirname(feed), { recursive: true });
  writeFileSync(feed, output, "utf8");
}
console.log("Nutraxin Google Merchant feed: 19 products, " + saleReady + " eligible as in-stock; " + (check ? "verified" : "generated") + ".");
