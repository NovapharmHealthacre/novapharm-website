import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  formatGbp,
  isAllowedCheckoutUrl,
  isStorefrontConfigured,
  readShopConfig,
  storefrontEndpoint
} from "../assets/js/novabeauty-shopify-store.js";

const configSource = readFileSync(new URL("../assets/js/novabeauty-shopify-config.js", import.meta.url), "utf8");

test("config keeps the public token as a clearly marked placeholder", () => {
  assert.match(configSource, /storeDomain:\s*"cpzy-tjrp4a-7i\.myshopify\.com"/);
  assert.match(configSource, /storefrontAccessToken:\s*"PASTE_PUBLIC_STOREFRONT_ACCESS_TOKEN_HERE"/);
  assert.match(configSource, /apiVersion:\s*"2027-01"/);
  assert.match(configSource, /PUBLIC Storefront API access token/);
});

test("placeholder token leaves the shop unconfigured", () => {
  const config = readShopConfig({
    storeDomain: "cpzy-tjrp4a-7i.myshopify.com",
    storefrontAccessToken: "PASTE_PUBLIC_STOREFRONT_ACCESS_TOKEN_HERE",
    apiVersion: "2027-01"
  });
  assert.equal(isStorefrontConfigured(config), false);
  assert.equal(storefrontEndpoint(config), "https://cpzy-tjrp4a-7i.myshopify.com/api/2027-01/graphql.json");
});

test("a real public token configures the Storefront client", () => {
  const config = readShopConfig({
    storeDomain: "cpzy-tjrp4a-7i.myshopify.com",
    storefrontAccessToken: "public-storefront-token-value",
    apiVersion: "2027-01"
  });
  assert.equal(isStorefrontConfigured(config), true);
});

test("GBP prices include the currency and never invent a compare-at price", () => {
  assert.equal(formatGbp("12.5"), "£12.50");
  assert.equal(formatGbp("12.5").includes("was"), false);
});

test("checkout URLs stay on Shopify hosts", () => {
  assert.equal(isAllowedCheckoutUrl("https://cpzy-tjrp4a-7i.myshopify.com/cart/c/abc", "cpzy-tjrp4a-7i.myshopify.com"), true);
  assert.equal(isAllowedCheckoutUrl("https://checkout.shopify.com/c/abc", "cpzy-tjrp4a-7i.myshopify.com"), true);
  assert.equal(isAllowedCheckoutUrl("https://evil.example/checkout", "cpzy-tjrp4a-7i.myshopify.com"), false);
});

test("shop pages keep the opening-soon shell, cookie consent and no compare-at prices", () => {
  for (const file of [
    "products/shop/index.html",
    "products/shop/collection/index.html",
    "products/shop/product/index.html",
    "products/shop/bag/index.html"
  ]) {
    const html = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    assert.match(html, /Shop opening soon/);
    assert.match(html, /cookie-consent\.js/);
    assert.match(html, /novabeauty-shopify-config\.js/);
    assert.match(html, /including VAT/);
    assert.doesNotMatch(html, /compare at|compare-at|was £/i);
    assert.match(html, /site-header/);
    assert.match(html, /site-footer/);
  }
});
