/**
 * NovaBeauty Shopify Storefront configuration
 *
 * Paste the PUBLIC Storefront API access token into storefrontAccessToken.
 * Never paste a private Storefront token, Admin API token, or password here.
 * This file is loaded in the browser, so only the public token belongs here.
 *
 * Where to copy the token:
 * Shopify admin → Sales channels → Headless → your storefront →
 * Storefront API → Manage → Public access token.
 *
 * Leave the placeholder unchanged until that token exists. The shop then
 * shows a "Shop opening soon" state instead of calling the API.
 */
window.NOVABEAUTY_SHOPIFY = Object.freeze({
  storeDomain: "cpzy-tjrp4a-7i.myshopify.com",
  storefrontAccessToken: "PASTE_PUBLIC_STOREFRONT_ACCESS_TOKEN_HERE",
  apiVersion: "2027-01",
  currencyCode: "GBP",
  countryCode: "GB",
  languageCode: "EN",
  cartStorageKey: "nb_shopify_cart_id",
  collections: Object.freeze([
    { title: "Nutraceuticals & Supplements", handle: "nutraceuticals-supplements" },
    { title: "Dermatological Skincare", handle: "dermatological-skincare" },
    { title: "Haircare", handle: "haircare" },
    { title: "Personal Care", handle: "personal-care" },
    { title: "Korean Beauty", handle: "korean-beauty" }
  ])
});
