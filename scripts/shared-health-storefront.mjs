import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

// The Products page owns the storefront controls, card renderer and dialogs.
// Keep the static catalogue in the document for search, no-JS and fail-closed browsing.
export function addSharedHealthStorefront(html) {
  if (html.includes("data-nps-collection-ui")) return html;
  const template=readFileSync(new URL("../src/content/products-editorial.html",import.meta.url),"utf8");
  const discovery=template.match(/<section class="nps-wrap nps-discovery"[^>]*>[\s\S]*?<\/section><\/section>/)?.[0];
  const dialogs=template.match(/<dialog class="nps-dialog" data-nps-quick[\s\S]*?<\/dialog><dialog class="nps-dialog nps-drawer"[\s\S]*?<\/dialog>/)?.[0];
  assert(discovery && dialogs,"Shared Products controls or dialogs missing");
  const controls=discovery.replace(/<p class="nps-kicker">Find your essentials<\/p><h2>What are you looking for\?<\/h2>/,'<p class="nps-kicker">NovaPharm / Products</p><div data-nps-collection-title></div><p class="nps-collection-intro">Considered choices for everyday health and wellbeing.</p>')
    .replace(/<div class="nps-search-links">[\s\S]*?<\/div>/,"")
    .replace(/<nav class="nps-nav nps-category-tabs"[\s\S]*?<\/nav>/,"")
    .replace('aria-label="All products"','aria-label="Health and wellbeing products"')
    .replace('Reset filters</button>','Reset filters / view all brands</button>');
  const nav='<nav class="nps-wrap nps-shop-nav" aria-label="Shopping navigation"><a href="/products/">All products</a><a href="/products/health-and-wellbeing/" aria-current="page">Health and wellbeing</a><a href="/products/nutraxin/account/">Account</a><a href="/products/nutraxin/bag/" data-nps-bag-link>Bag <span data-nps-bag-count></span></a></nav>';
  assert(controls.includes("data-nps-collection-title") && !controls.includes("nps-category-tabs"),"Shared collection controls did not adapt");
  const main=html.match(/<main\b[^>]*>/)?.[0];
  assert(main,"Health collection main missing");
  html=html.replace(main,()=>main+'<div data-nps-collection-ui hidden>'+nav+controls+dialogs+'</div>');
  for (const [asset,tag] of [
    ["/assets/css/products-editorial.css",'<link rel="stylesheet" href="/assets/css/products-editorial.css">'],
    ["/assets/js/nutraxin-retail-store.js",'<script type="module" src="/assets/js/nutraxin-retail-store.js"></script>']
  ]) if (!html.includes(asset)) html=html.replace("</head>",tag+"</head>");
  return html;
}
