import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const shellPath = resolve(root, "products/index.html");
if (!existsSync(shellPath)) throw new Error("NovaBeauty shop shell is missing products/index.html");

const shell = readFileSync(shellPath, "utf8");
const header = shell.match(/<header class="site-header[\s\S]*?<\/header>/)?.[0];
const footer = shell.match(/<footer class="site-footer[\s\S]*?<\/footer>/)?.[0];
if (!header || !footer) throw new Error("NovaBeauty shop could not copy the site header or footer.");

const pages = [
  {
    route: "/products/shop/",
    file: "products/shop/index.html",
    page: "home",
    title: "NovaBeauty shop | NovaPharm Healthcare",
    description: "Browse NovaBeauty collections and products, with UK prices in pounds sterling including VAT, and checkout through Shopify.",
    robots: "index, follow",
    heading: "Shop NovaBeauty",
    lead: "A considered range of nutraceuticals, skincare, haircare and personal care."
  },
  {
    route: "/products/shop/collection/",
    file: "products/shop/collection/index.html",
    page: "collection",
    title: "NovaBeauty collection | NovaPharm Healthcare",
    description: "Browse a NovaBeauty collection from the Shopify store, with UK prices in pounds sterling including VAT.",
    robots: "index, follow",
    heading: "Collection",
    lead: "Browse this NovaBeauty collection."
  },
  {
    route: "/products/shop/product/",
    file: "products/shop/product/index.html",
    page: "product",
    title: "NovaBeauty product | NovaPharm Healthcare",
    description: "View a NovaBeauty product, choose options and add it to your bag. UK prices are shown in pounds sterling including VAT.",
    robots: "index, follow",
    heading: "Product",
    lead: "See the pack, size and price, then add the product to your bag."
  },
  {
    route: "/products/shop/bag/",
    file: "products/shop/bag/index.html",
    page: "bag",
    title: "NovaBeauty bag | NovaPharm Healthcare",
    description: "Review your NovaBeauty bag and continue to Shopify checkout. UK prices are shown in pounds sterling including VAT.",
    robots: "noindex, follow",
    heading: "Your bag",
    lead: "Review items before checkout."
  }
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[character]));
}

function nav(current) {
  const items = [
    ["/products/shop/", "Shop", "home"],
    ["/products/shop/bag/", "Bag", "bag"],
    ["/products/", "NovaBeauty", ""]
  ];
  return `<nav class="nbshop-wrap nbshop-nav" aria-label="NovaBeauty shop">${items.map(([href, label, page]) => {
    const currentAttr = page && page === current ? ' aria-current="page"' : "";
    const bag = page === "bag" ? ' <span data-nb-shop-bag-count></span>' : "";
    return `<a href="${href}"${currentAttr}>${label}${bag}</a>`;
  }).join("")}</nav>`;
}

function render(page) {
  const canonical = `https://novapharmhealthcare.com${page.route}`;
  return `<!DOCTYPE html>
<html lang="en-GB" data-api-base="">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#FFFFFF">
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <meta name="robots" content="${page.robots}">
  <meta name="author" content="NovaPharm Healthcare Ltd">
  <link rel="canonical" href="${canonical}">
  <link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/assets/brand/favicon.ico" sizes="any">
  <link rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png" sizes="180x180">
  <link rel="mask-icon" href="/assets/brand/safari-pinned-tab.svg" color="#9D1B32">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="stylesheet" href="/assets/css/novapharm.bundle.css">
  <link rel="stylesheet" href="/assets/css/novabeauty-shop.css">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="NovaPharm Healthcare">
  <meta property="og:locale" content="en_GB">
  <meta property="og:url" content="${canonical}">
  <meta property="og:title" content="${escapeHtml(page.title)}">
  <meta property="og:description" content="${escapeHtml(page.description)}">
  <meta property="og:image" content="https://novapharmhealthcare.com/assets/brand/novapharm-open-graph-1200x630-white.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(page.title)}">
  <meta name="twitter:description" content="${escapeHtml(page.description)}">
  <link rel="alternate" hreflang="en-GB" href="${canonical}">
  <script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page.title,
    url: canonical,
    description: page.description,
    inLanguage: "en-GB"
  })}</script>
</head>
<body data-page="products/shop" data-family="products" data-route="${page.route}" data-nb-shop="${page.page}" data-nb-shop-page="${page.page}">
<a class="skip-link" href="#main">Skip to content</a>
${header}
<main id="main" class="npd-main">
  <div class="nbshop-wrap nbshop-hero">
    <p class="nbshop-kicker">NovaBeauty shop</p>
    <h1 data-nb-shop-title>${escapeHtml(page.heading)}</h1>
    <p class="nbshop-lead">${escapeHtml(page.lead)}</p>
    <p class="nbshop-vat">When the shop is open, UK prices are shown in pounds sterling and include VAT.</p>
  </div>
  <nav class="nbshop-wrap nbshop-breadcrumb" aria-label="Breadcrumb"><a href="/products/">Products</a><span aria-hidden="true">/</span><a href="/products/shop/">Shop</a></nav>
  ${nav(page.page)}
  <p class="nbshop-status" data-nb-shop-status role="status" aria-live="polite"></p>
  <div class="nbshop-wrap" data-nb-shop-root>
    <section class="nbshop-empty" aria-labelledby="nbshop-empty-title">
      <p class="nbshop-kicker">NovaBeauty shop</p>
      <h2 id="nbshop-empty-title">Shop opening soon</h2>
      <p>The NovaBeauty shop is being connected to Shopify. Products will appear here once the storefront is published.</p>
    </section>
  </div>
  <div class="nbshop-wrap nbshop-sticky-bag" data-nb-sticky-bag>
    <p>Your bag stays with you while you browse.</p>
    <a class="nbshop-button" href="/products/shop/bag/">View bag <span data-nb-shop-bag-count></span></a>
  </div>
</main>
${footer}
<script src="/assets/js/novapharm.js" defer></script>
<script type="module" src="/assets/js/cookie-consent.js"></script>
<script src="/assets/js/visual-refinement.js" defer></script>
<script src="/assets/js/novabeauty-shopify-config.js"></script>
<script type="module" src="/assets/js/novabeauty-shop.js"></script>
</body>
</html>
`;
}

for (const page of pages) {
  const target = resolve(root, page.file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, render(page), "utf8");
}

console.log("Generated NovaBeauty Shopify shop pages.");
