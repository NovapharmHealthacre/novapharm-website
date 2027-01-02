import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const read = (path) => readFileSync(resolve(root, path), "utf8");
const write = (path, value) => {
  mkdirSync(dirname(resolve(root, path)), { recursive: true });
  writeFileSync(resolve(root, path), value, "utf8");
};

const catalogue = JSON.parse(read("assets/data/novabeauty-shop-catalogue.json"));
const source = JSON.parse(read("src/content/connective-source-references.json"));
const collectionByBrand = {
  SEBAMED: "/products/shop/collection/?handle=dermatological-skincare",
  "SKIN DOCTORS": "/products/shop/collection/?handle=dermatological-skincare",
  LANSINOH: "/products/shop/collection/?handle=personal-care"
};

function destinationFor(product) {
  const exact = catalogue.legacyProductRedirects?.[product.ean];
  if (exact) return exact;
  const brand = String(product.brand || "").toUpperCase();
  return collectionByBrand[brand] || "/products/shop/collection/?handle=nutraceuticals-supplements";
}

function redirectDocument(title, destination) {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="robots" content="noindex, follow"><link rel="canonical" href="https://novapharmhealthcare.com${destination}"><meta http-equiv="refresh" content="0; url=${destination}"></head><body><main><h1>${title}</h1><p>This address has moved to <a href="${destination}">${destination}</a>.</p></main></body></html>\n`;
}

const retiredRoot = resolve(root, "products/health-and-wellbeing");
if (existsSync(retiredRoot)) rmSync(retiredRoot, { recursive: true, force: true });

write("products/health-and-wellbeing/index.html", redirectDocument("Health and wellbeing", "/products/"));
write("products/health-and-wellbeing/price-guide/index.html", redirectDocument("Indicative retail prices", "/products/"));

const redirects = new Map([["/products/health-and-wellbeing/", "/products/"]]);
for (const product of source.products) {
  const destination = destinationFor(product);
  const route = `/products/health-and-wellbeing/${product.ean}/`;
  write(`products/health-and-wellbeing/${product.ean}/index.html`, redirectDocument(product.name, destination));
  redirects.set(route, destination);
}

if (existsSync(resolve(root, "sitemap.xml"))) {
  let sitemap = read("sitemap.xml");
  sitemap = sitemap.replace(/<url>\s*<loc>https:\/\/novapharmhealthcare\.com\/products\/health-and-wellbeing\/[^<]*<\/loc>[\s\S]*?<\/url>/g, "");
  write("sitemap.xml", sitemap);
}

for (const registerPath of [
  "seo/generated/page-metadata-register.json",
  "seo/generated/structured-data-register.json",
  "seo/generated/social-image-register.json"
]) {
  if (!existsSync(resolve(root, registerPath))) continue;
  const rows = JSON.parse(read(registerPath));
  if (!Array.isArray(rows)) continue;
  write(registerPath, JSON.stringify(rows.filter((row) => !String(row.route || "").startsWith("/products/health-and-wellbeing/")), null, 2) + "\n");
}

if (existsSync(resolve(root, "assets/data/products-discovery-references.json"))) {
  const discovery = JSON.parse(read("assets/data/products-discovery-references.json"));
  discovery.products = (discovery.products || []).map((product) => ({
    ...product,
    url: redirects.get(product.url) || "/products/"
  }));
  write("assets/data/products-discovery-references.json", JSON.stringify(discovery) + "\n");
}

const htmlFiles = [];
function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      if (["health-and-wellbeing", "node_modules", ".git", "src", "scripts", "docs", "apps", "packages", "audit"].includes(entry.name)) continue;
      walk(path);
    } else if (entry.name.endsWith(".html")) htmlFiles.push(path);
  }
}
walk(root);

let rewritten = 0;
for (const file of htmlFiles) {
  const original = readFileSync(file, "utf8");
  let html = original.replaceAll('href="/products/health-and-wellbeing/"', 'href="/products/"');
  html = html.replace(/href="\/products\/health-and-wellbeing\/\?brand=[^"]*"/g, 'href="/products/"');
  html = html.replace(/href="\/products\/health-and-wellbeing\/[0-9]+\/"/g, (match) => {
    const route = match.slice(6, -1);
    return `href="${redirects.get(route) || "/products/"}"`;
  });
  if (html !== original) {
    writeFileSync(file, html, "utf8");
    rewritten += 1;
  }
}

console.log(`Retired health-and-wellbeing catalogue pages into ${redirects.size} redirects; updated ${rewritten} HTML files.`);
