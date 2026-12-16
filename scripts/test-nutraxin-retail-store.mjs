import "./test-nutraxin-public-withdrawal.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { bagDiscoveryProducts, comparisonProducts, safeBasket, catalogueIsSafe, publicPrice, basketSubtotal, checkoutReturnOutcome, mergeRetailOffers, merchantSaleReady, nutraxinDeliveredTotal, connectiveCatalogueAvailability, retailDeliveryLabel, MAX_PER_SKU } from "../assets/js/nutraxin-retail-store.js";

const withdrawnCatalogue=JSON.parse(readFileSync("assets/data/nutraxin-retail-catalogue.json","utf8"));
// Legacy pricing, tax, basket and security contracts run against a synthetic active fixture.
const catalogue={...withdrawnCatalogue,products:withdrawnCatalogue.products.map(p=>({...p,available_to_sell:true,ordering_enabled:true}))};
test("all 19 withdrawn production catalogue records are unavailable and cannot be purchased",()=>{
 assert.equal(withdrawnCatalogue.products.length,19);
 assert.ok(catalogueIsSafe(withdrawnCatalogue));
 for(const p of withdrawnCatalogue.products){
  assert.match(p.sku,/^NUT-UK-/);
  assert.equal(p.available_to_sell,false);
  assert.equal(p.ordering_enabled,false);
  assert.equal(merchantSaleReady(p,withdrawnCatalogue),false);
  assert.equal(nutraxinDeliveredTotal(p,1,withdrawnCatalogue),null);
 }
 assert.deepEqual(bagDiscoveryProducts([],withdrawnCatalogue),[]);
});
const canonical=JSON.parse(readFileSync("apps/corporate/data/nutraxin-product-register.json","utf8"));

test("delivered price includes VAT and one approved delivery charge for the quantity selected", () => {
 const magnesium=catalogue.products.find(p=>p.sku==="NUT-UK-MGCX-T60");
 assert.equal(nutraxinDeliveredTotal(magnesium,1,catalogue),1548);
 assert.equal(nutraxinDeliveredTotal(magnesium,2,catalogue),2647);
 assert.equal(nutraxinDeliveredTotal(magnesium,1.5,catalogue),null);
 assert.equal(nutraxinDeliveredTotal({...magnesium,available_to_sell:false},1,catalogue),null);
 assert.equal(nutraxinDeliveredTotal(magnesium,1,{...catalogue,delivery_verified:false}),null);
});

test("public Nutraxin retail catalogue matches all governed 19 SKUs and canonical slug/pack",()=>{
 assert.equal(catalogue.products.length,19);
 assert.equal(new Set(catalogue.products.map(x=>x.sku)).size,19);
 assert.ok(catalogueIsSafe(catalogue));
 for(const item of canonical.products){
  const publicEntry=catalogue.products.find(p=>p.sku===item.sku);
  assert.ok(publicEntry,item.sku);
  assert.equal(publicEntry.slug,item.slug);
  assert.equal(publicEntry.pack,item.packSize);
  assert.equal(publicEntry.name,item.name);
  assert.ok(Number.isSafeInteger(publicEntry.retail_price_pence) && publicEntry.retail_price_pence > 0);
  assert.equal(publicEntry.available_to_sell,true);
  assert.equal(publicEntry.ordering_enabled,true);
  assert.equal(publicEntry.retail_net_pence,Math.round(publicEntry.retail_price_pence/1.2));
 }
 assert.equal(catalogue.checkout_enabled,true);
 assert.equal(catalogue.payment_collection_enabled,true);
 assert.equal(catalogue.price_authority,"approved_consumer_retail");
 assert.equal(catalogue.price_includes_estimated_uk_vat,true);
 assert.equal(catalogue.vat_estimate_rate_percent,20);
 assert.equal(catalogue.delivery_verified,true);
 assert.equal(catalogue.provisional_uk_delivery_charge_pence,449);
 assert.equal(catalogue.provisional_uk_delivery_cost_seller_funded,false);
 assert.equal(catalogue.source_record,"owner_approved_nutraxin_19_sku_reprice_2026-11-27");
 assert.equal(catalogue.retail_price_revision,"nutraxin-retail-2026-11-27");
});
test("public guide prices match all 19 approved revised VAT-inclusive retail prices",()=>{
 const expected={
 "NUT-UK-VD3-T120": 949,
 "NUT-UK-VD3-S30": 949,
 "NUT-UK-VD3K2-T120": 1099,
 "NUT-UK-VD3K2-S30": 1099,
 "NUT-UK-VC1000-T30": 949,
 "NUT-UK-VC500-C30": 1099,
 "NUT-UK-VMAX-T60": 1099,
 "NUT-UK-VMAX-E15": 1199,
 "NUT-UK-MGCX-T60": 1099,
 "NUT-UK-MGDL-T60": 1099,
 "NUT-UK-MVE-T60": 1249,
 "NUT-UK-MVW-T60": 1349,
 "NUT-UK-MVM-T60": 1349,
 "NUT-UK-CG-T30": 1199,
 "NUT-UK-CG-S30": 2149,
 "NUT-UK-CCX-T90": 1749,
 "NUT-UK-ART-T90": 1399,
 "NUT-UK-LCAR-T60": 999,
 "NUT-UK-B12-SL60": 949
};
 assert.equal(Object.keys(expected).length,19);
 for(const item of catalogue.products){
  assert.equal(item.retail_price_pence,expected[item.sku],item.sku);
 }
 assert.equal(catalogue.price_display_status,"owner_approved_uk_consumer_prices");
 assert.equal(catalogue.checkout_enabled,true);
 assert.equal(catalogue.payment_collection_enabled,true);
 assert.equal(catalogue.products.every(x=>x.available_to_sell),true);
});

test("tampered, repeated and out-of-range Bag entries are ignored",()=>{
 const sku=catalogue.products[0].sku;
 assert.deepEqual(safeBasket([{sku,quantity:1},{sku,quantity:3},{sku:"NOT_REAL",quantity:1},{sku,quantity:10001},{sku:catalogue.products[1].sku,quantity:2}],catalogue.products),[{sku,quantity:1},{sku:catalogue.products[1].sku,quantity:2}]);
 assert.deepEqual(safeBasket([{sku,quantity:"2"},{sku,quantity:0},{sku,quantity:1.2}],catalogue.products),[]);
 assert.deepEqual(safeBasket(null,catalogue.products),[]);
 assert.equal(MAX_PER_SKU,10000);
});
test("owner-authorized chargeable price displays only under approved retail policy",()=>{
 const item=catalogue.products[0];
 assert.equal(publicPrice(item,catalogue),949);
 assert.equal(publicPrice({...item,retail_price_pence:999},catalogue),999);
 assert.equal(publicPrice(item,{...catalogue,price_authority:"not_yet_verified_for_consumer_sale"}),null);
 assert.equal(publicPrice(item,{...catalogue,payment_collection_enabled:false}),null);
 assert.equal(publicPrice(item,{...catalogue,price_authority:"owner_authorized_provisional_public_display",checkout_enabled:true}),null);
 const approved={...catalogue,price_authority:"approved_consumer_retail"};
 assert.equal(publicPrice({...item,retail_price_pence:999},approved),999);
 assert.equal(publicPrice({...item,retail_price_pence:-2},approved),null);
 assert.equal(publicPrice({...item,retail_price_pence:2.5},approved),null);
 assert.equal(basketSubtotal([{sku:item.sku,quantity:1}],catalogue),949);
 const storefront=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.match(storefront,/data.price_authority === "approved_consumer_retail"/);
 assert.match(storefront,/data.payment_collection_enabled === true/);
});
test("when approved, the Bag subtotal is correctly calculated in integer pence",()=>{
 const products=catalogue.products.map((p,i)=>({...p,retail_price_pence:i===0?1234:i===1?2299:null,retail_net_pence:i===0?1028:i===1?1916:null}));
 const approved={...catalogue,price_authority:"approved_consumer_retail",products};
 assert.equal(basketSubtotal([{sku:products[0].sku,quantity:2},{sku:products[1].sku,quantity:1}],approved),4767);
 assert.equal(basketSubtotal([{sku:products[2].sku,quantity:1}],approved),null);
 assert.equal(basketSubtotal([{sku:"NOT_REAL",quantity:1}],approved),null);
});
test("all 19 revised B2C catalogue prices remain chargeable in the Bag, including fractional VAT splits",()=>{
 for(const product of catalogue.products) {
   assert.equal(basketSubtotal([{sku:product.sku,quantity:1}],catalogue),product.retail_price_pence,product.sku);
 }
 const collagen="NUT-UK-CCX-T90", carnitine="NUT-UK-LCAR-T60", artoflex="NUT-UK-ART-T90";
 assert.equal(basketSubtotal([{sku:collagen,quantity:2}],catalogue),3498);
 assert.equal(basketSubtotal([{sku:collagen,quantity:1},{sku:carnitine,quantity:1},{sku:artoflex,quantity:1}],catalogue),4147);
 const wrongNet={...catalogue,products:catalogue.products.map(p=>p.sku===collagen ? {...p,retail_net_pence:p.retail_net_pence-1} : p)};
 assert.equal(basketSubtotal([{sku:collagen,quantity:1}],wrongNet),null);
 const legacy={...catalogue,retail_price_revision:null};
 assert.equal(basketSubtotal([{sku:collagen,quantity:1}],legacy),null);
});
test("the review page uses the Products-only API and never the customer portal",()=>{
 const html=readFileSync("products/nutraxin/bag/index.html","utf8");
 assert.match(html,/data-nx-public-bag/);
 assert.match(html,/data-nx-checkout disabled/);
 assert.match(html,/data-nx-consumer-terms/);
 assert.match(html,/data-nx-consumer-terms[^>]*><span>I accept the <a href="\/legal\/returns\/">Nutraxin delivery, returns and refunds policy<\/a>/);
 const returns=readFileSync("legal/returns/index.html","utf8");
 assert.match(returns,/14 days after receiving your goods/);
 assert.match(returns,/a further 14 days after informing us/);
 assert.match(returns,/refund within 14 days/);
 assert.match(returns,/Nothing here excludes or reduces mandatory consumer rights/);
 assert.match(returns,/href="\/legal\/terms\/"/);
 const legal=readFileSync("legal/terms/index.html","utf8");
 assert.match(legal,/id="nutraxin-consumer-sales"/);
 assert.match(legal,/14 days of receiving goods/);
 assert.doesNotMatch(legal,/The website is for corporate and qualified B2B information\./);
 assert.match(html,/class="nx-purchase-progress"/);
 assert.match(html,/aria-current="step"/);
 assert.match(html,/Your Bag/);
 assert.match(html,/Guest checkout available/);
 assert.match(html,/Sign in or create your Nutraxin account/);
 assert.match(html,/Account access activates only after verified email/);
 const styles=readFileSync("assets/css/nutraxin-retail-store.css","utf8");
 assert.match(styles,/nx-checkout-identity/);
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.match(js,/Continue as guest/);
 assert.match(js,/credentials: "omit"/);
 assert.equal(js.includes("PORTAL_ORIGIN"), false, "Nutraxin checkout must not use a portal destination constant");
 assert.ok(js.includes('const target=accountToken?"/account/checkout":"/checkout"'), "Checkout uses the Products-only API for both verified customer and guest");
 assert.match(js,/credentials: "omit"/);
 const stripeReturnHandler=js.split('const returnedOrder = query.get("order_id");')[1]?.split('// Products-site readiness')[0];
 assert.ok(stripeReturnHandler,"Checkout return handler exists");
 assert.equal(stripeReturnHandler.includes("explanation.textContent"),false,"Stripe return must update UI through render, not stale scoped variables");
 assert.equal(stripeReturnHandler.includes("checkout.disabled"),false,"Stripe return cannot access a checkout button outside its scope");
 assert.ok(stripeReturnHandler.includes("confirmedOrder = returnedOrder"),"Paid webhook state persists during render");
 assert.ok(stripeReturnHandler.includes("awaitingOrder = returnedOrder"),"Pending payment is not exposed as a fresh checkout");
 assert.match(js,/\/checkout/);
 assert.match(js,/v?.checkout_ready === true/);
 assert.match(js,/result.checkoutUrl/);
 assert.match(js,/accept_terms:true/);
 assert.match(html,/data-nx-public-bag/);
 assert.doesNotMatch(html,/\bsk_live_|\bwhsec_/);
});

test("production Stripe IAM allows underlying transactional PutItem and UpdateItem on exact tables",()=>{
 const checkout=JSON.parse(readFileSync("infra/aws/nutraxin-approved-checkout-production.json","utf8"));
 const webhook=JSON.parse(readFileSync("infra/aws/nutraxin-stripe-webhook-production.json","utf8"));
 const checkoutPolicy=checkout.Resources.CheckoutRole.Properties.Policies[0].PolicyDocument.Statement;
 const ledgerGrant=checkoutPolicy.find(s=>Array.isArray(s.Action)&&s.Action.includes("dynamodb:PutItem"));
 assert.deepEqual(ledgerGrant.Action,["dynamodb:GetItem","dynamodb:PutItem","dynamodb:UpdateItem"]);
 assert.match(JSON.stringify(ledgerGrant.Resource),/novapharm-production-nutraxin-payment-ledger/);
 const webhookPolicy=webhook.Resources.WebhookRole.Properties.Policies[0].PolicyDocument.Statement;
 const ledgerWebhookGrant=webhookPolicy.find(s=>Array.isArray(s.Action)&&s.Action.includes("dynamodb:UpdateItem"));
 const outboxWebhookGrant=webhookPolicy.find(s=>Array.isArray(s.Action)&&s.Action.length===1&&s.Action[0]==="dynamodb:PutItem");
 assert.deepEqual(ledgerWebhookGrant.Action,["dynamodb:GetItem","dynamodb:PutItem","dynamodb:UpdateItem"]);
 assert.match(JSON.stringify(ledgerWebhookGrant.Resource),/novapharm-production-nutraxin-payment-ledger/);
 assert.match(JSON.stringify(outboxWebhookGrant.Resource),/novapharm-production-nutraxin-payment-outbox/);
 assert.equal(JSON.stringify(checkoutPolicy).includes("dynamodb:TransactWriteItems"),false);
 assert.equal(JSON.stringify(webhookPolicy).includes("dynamodb:TransactWriteItems"),false);
});

test("Pages build generator preserves the canonical Nutraxin Bag journey",()=>{
 const source=readFileSync("scripts/apply-corporate-product-discipline.mjs","utf8");
 const page=readFileSync("products/nutraxin/bag/index.html","utf8");
 const rtlPublished=/<main id="main" class="npd-main nx-shop-bag" data-nx-public-bag lang="en-GB" data-np-untranslated>/.test(page);
 const expected=page.match(/<main id="main" class="npd-main nx-shop-bag" data-nx-public-bag(?: lang="en-GB" data-np-untranslated)?>[\s\S]*?<\/main>/)?.[0];
 const generator=source.split("function nutraxinBagMain() {")[1]?.split("function nutraxinOrderRequestMain()")[0];
 const generated=generator?.split("  return `")[1]?.split("`;")[0];
 assert.ok(expected,"Canonical Bag main exists");
 // The final publisher adds only the English-language boundary to the
 // approved Bag main, without altering forms, payment copy or order steps.
 const approved=rtlPublished
   ? generated?.replace('data-nx-public-bag>', 'data-nx-public-bag lang="en-GB" data-np-untranslated>')
   : generated;
 assert.equal(expected,approved,
   "Checked-in and finalized Bag HTML must exactly match their approved generator states");
 assert.match(generated,/Simple from start to finish\./);
 assert.match(generated,/Guest checkout available/);
 assert.match(generated,/nx-purchase-progress/);
});

test("Stripe return does not confuse expiry with payment failure or erase Bag",()=>{
 assert.equal(checkoutReturnOutcome({status:"PAID",paid:true}),"paid");
 assert.equal(checkoutReturnOutcome({status:"CHECKOUT_EXPIRED",paid:false}),"expired");
 assert.equal(checkoutReturnOutcome({status:"PAYMENT_FAILED",paid:false}),"failed");
 assert.equal(checkoutReturnOutcome({status:"CHECKOUT_OPEN",paid:false}),"pending");
 assert.equal(checkoutReturnOutcome({status:"PAID",paid:false}),"pending");
 assert.equal(checkoutReturnOutcome({status:"CHECKOUT_EXPIRED",paid:true}),"pending");
 assert.equal(checkoutReturnOutcome(null),"pending");
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 const returned=js.split('const returnedOrder = query.get("order_id");')[1]?.split("// Products-site readiness")[0];
 assert.match(returned,/checkoutReturnOutcome\(result\?\.orderId === returnedOrder \? result : null\)/);
 assert.match(returned,/outcome === "expired" \|\| outcome === "failed"/);
 assert.match(returned,/closedOrder = returnedOrder/);
 assert.match(returned,/if \(outcome === "paid"\)/);
 assert.match(returned,/bag=\[\];saveBag\(bag\)/);
 assert.equal(returned.split("bag=[];saveBag(bag)").length-1,1,"Only verified paid status may empty the bag");
 assert.match(js,/Your Bag is saved and you may start a new checkout/);
 assert.match(js,/No successful payment has been recorded/);
});

test("checkout uncertainty is explicit and return verification blocks another payment",()=>{
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.doesNotMatch(js,/No payment was taken\./);
 assert.match(js,/We could not confirm the checkout response/);
 assert.match(js,/const locked = checkoutInFlight \|\| checkoutUncertain \|\| !!awaitingOrder/);
 assert.match(js,/quantityInput\.disabled = locked/);
 assert.match(js,/remove\.disabled = locked/);
 assert.match(js,/awaitingOrder = returnedOrder;\s*render\(\);\s*const status = async/);
 assert.match(js,/checkoutReturnOutcome\(result\?\.orderId === returnedOrder \? result : null\)/);
});


test("an uncertain retry retains the in-memory idempotency key and reconciles already-paid attempts",()=>{
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.match(js,/checkoutUncertain && \(!lastAttempt \|\| lastAttempt\.basket !== basketId \|\| lastAttempt\.mode !== mode\)/);
 assert.match(js,/lastAttempt\?\.basket === basketId && lastAttempt\.mode === mode \? lastAttempt\.id/);
 assert.match(js,/result\?\.already_paid === true && result\?\.status === "PAID"/);
 assert.match(js,/BAG_URL \+ "\?checkout=return&order_id=" \+ encodeURIComponent\(result\.orderId\)/);
});


test("comparison limits selections to three unique canonical references",()=>{
 const skus=catalogue.products.map(p=>p.sku);
 assert.deepEqual(comparisonProducts([skus[0],skus[0],"UNKNOWN",skus[1],skus[2],skus[3]],catalogue).map(p=>p.sku),skus.slice(0,3));
 assert.deepEqual(comparisonProducts(null,catalogue),[]);
 assert.deepEqual(comparisonProducts(skus,{...catalogue,currency:"USD"}),[]);
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.match(js,/compare\.setAttribute\("aria-pressed", "false"\)/);
 assert.match(js,/selected\.clear\(\)/);
 assert.match(js,/This is not advice on suitability or treatment/);
});


test("basket recovery offers direct shopping and human support without claiming a payment result",()=>{
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.match(js,/!bag.length && !confirmedOrder && !awaitingOrder/);
 assert.match(js,/anchor\("Continue shopping", SHOP_URL/);
 assert.match(js,/anchor\("Check an order status", "\/products\/track\//);
 assert.match(js,/anchor\("Contact customer support", "mailto:support@novapharmhealthcare.com"/);
});
test("all 19 Nutraxin details share the responsive typography, image, purchase and print layout contract",()=>{
 const css=readFileSync("assets/css/nutraxin-merchant.css","utf8");
 const checks=[
   /Shared Nutraxin product-detail layout contract/,
   /grid-template-columns:\s*minmax\(0, 1fr\) minmax\(0, 1fr\)/,
   /grid-template-columns:\s*minmax\(0, 1\.3fr\) minmax\(270px, \.75fr\)/,
   /\.npd-product-picture img\s*\{[^}]*object-fit:\s*contain/s,
   /\.npd-composition dd\s*\{[^}]*white-space:\s*nowrap/s,
   /@media\s*\(max-width:\s*1050px\)/,
   /@media\s*\(max-width:\s*600px\)/,
   /@media print\s*\{[\s\S]*?\.npd-product-hero-grid\s*\{[^}]*54mm minmax\(0, 1fr\)/,
   /@media print\s*\{[\s\S]*?\.npd-composition > div\s*\{[^}]*42mm\s*!important/
 ];
 for(const rule of checks)assert.match(css,rule,"Nutraxin CSS lost a required layout contract");

 assert.match(css,/NovaPharm Nutraxin Apple-inspired showcase v2/);
 assert.match(css,/--nx-showcase-canvas:#FFFFFF/);
 assert.match(css,/--nx-showcase-ink:#0B0B0E/);
 assert.match(css,/--nx-showcase-accent:#9D1B32/);
 assert.match(css,/@media print\s*\{[\s\S]*?white-space:normal !important;/);
 assert.match(css,/@media screen and \(min-width:1121px\) \{[\s\S]*?NUT-UK-B12-SL60/,
   "Long B12 title sizing must apply only to screen, never A4 print");
 assert.equal(catalogue.products.length,19);
 for(const product of catalogue.products){
   const html=readFileSync("products/nutraxin/"+product.slug+"/index.html","utf8");
   const classes=new Set([...html.matchAll(/class="([^"]+)"/g)]
     .flatMap(match=>match[1].split(/\s+/)));
   for(const requiredClass of [
     "npd-product-hero-grid",
     "npd-product-visual",
     "npd-product-picture",
     "npd-product-copy",
     "npd-product-evidence",
     "npd-composition"
   ])assert.ok(classes.has(requiredClass),
     product.slug+" missing CSS class "+requiredClass);
   assert.ok(html.includes('data-page="product-portfolio/nutraxin"'),
     product.slug+" missing governed product scope");
   assert.match(html,/href="\/assets\/css\/nutraxin-merchant\.css(?:\?[^"]*)?"/,
     product.slug+" missing shared merchant stylesheet");
   assert.match(html,/src="\/assets\/js\/nutraxin-retail-store\.js(?:\?[^"]*)?"/,
     product.slug+" missing public retail module");
   assert.equal((html.match(/<h1\b/g)||[]).length,1,product.slug+" title hierarchy");
   assert.ok(html.includes('data-merchant-sku="'+product.sku+'"'),product.sku+" source price");
   assert.match(html,new RegExp('src="/assets/media/products/nutraxin/'+product.slug+'\\.png(?:\\?[^"]*)?"'),
     product.slug+" pack photograph");
 }
});

test("Bag discovery excludes existing selections and unavailable products, without tracking",()=>{
 const first=catalogue.products[0];
 const bag=[{sku:first.sku,quantity:2}];
 const suggestions=bagDiscoveryProducts(bag,catalogue);
 assert.equal(suggestions.length,3);
 assert.ok(suggestions.every(p=>p.sku!==first.sku && p.available_to_sell && p.ordering_enabled));
 const disabled={...catalogue,products:catalogue.products.map(p=>({...p,available_to_sell:false}))};
 assert.deepEqual(bagDiscoveryProducts(bag,disabled),[]);
 assert.deepEqual(bagDiscoveryProducts(bag,{...catalogue,checkout_enabled:false}),[]);
 assert.deepEqual(bagDiscoveryProducts(catalogue.products.map(p=>({sku:p.sku,quantity:1})),catalogue),[]);
 assert.deepEqual(bagDiscoveryProducts(bag,null),[]);
});
test("retail navigation shares a single aligned accessible target contract",()=>{
 const css=readFileSync("assets/css/nutraxin-retail-store.css","utf8");
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.match(css,/\.nx-retail-store \.nx-store-topbar\{[^}]*align-items:center/);
 assert.match(css,/\.nx-retail-store \.nx-store-topbar>a\{[^}]*align-items:center[^}]*min-height:44px/);
 assert.match(css,/body\.nx-retail-store\{background:#FFFFFF\}/);
 assert.ok(js.includes('nav.setAttribute("aria-label", "Shopping navigation")'));
 assert.ok(js.includes('link.setAttribute("aria-current", "page")'));
 assert.ok(js.includes('button.disabled = locked ||'));
 assert.ok(js.includes('const suggestions = locked || confirmedOrder ? [] : bagDiscoveryProducts(bag, data)'));
 assert.ok(js.includes('if (locked) return;'));
});

test("gift card preview matches approved denomination list and cannot collect payment", async()=>{
 const {giftPreviewAmount,GIFT_DENOMINATIONS}=await import("../assets/js/nutraxin-retail-store.js");
 assert.deepEqual(GIFT_DENOMINATIONS,[1000,2500,5000,10000,25000]);
 for(const v of GIFT_DENOMINATIONS) assert.equal(giftPreviewAmount(String(v)),v);
 for(const v of [0,100,5001,-1000,"5e3",null,{},true]) assert.equal(giftPreviewAmount(v),null);
 const html=readFileSync("products/nutraxin/gift-cards/index.html","utf8");
 const main=html.match(/<main id="main"[^>]*>[\s\S]*?<\/main>/)?.[0];
 assert.ok(main);
 assert.match(html,/name="robots" content="noindex, nofollow"/);
 assert.match(main,/data-nx-gift-preview/);
 assert.match(main,/<button type="button" class="nx-store-bag-button" disabled>Purchasing unavailable<\/button>/);
 assert.doesNotMatch(main,/<form\b|type="email"|data-nx-checkout/);
 const inputs=[...main.matchAll(/name="nx-gift-amount" value="(\d+)"/g)].map(m=>Number(m[1]));
 assert.deepEqual(inputs,GIFT_DENOMINATIONS);
 const generator=readFileSync("scripts/apply-corporate-product-discipline.mjs","utf8");
 assert.ok(generator.includes('materialize("products/nutraxin/gift-cards/index.html"'));
 const preview=readFileSync("assets/js/nutraxin-retail-store.js","utf8").split("function mountGiftPreview(main) {")[1].split("async function init()")[0];
 assert.doesNotMatch(preview,/fetch\(|location\.assign|sessionStorage|localStorage/);
});

test("refresh restores original promo quote, or blocks a changed bag and identity mode",async()=>{
 const {basketAttemptId,restoreCheckoutAttempt}=await import("../assets/js/nutraxin-retail-store.js");
 const lines=[{sku:catalogue.products[0].sku,quantity:1}];
 const quote={currency:"GBP",promotionCode:"SYNTHETIC10",basketVersion:"a".repeat(64),
   originalGrossMinor:1000,discountGrossMinor:100,totalGrossMinor:900};
 const record={id:"12345678-1234-4234-8234-123456789012",mode:"guest",quote,basket:basketAttemptId(lines,quote)};
 const restored=restoreCheckoutAttempt(JSON.parse(JSON.stringify(record)),lines,"guest");
 assert.equal(restored.resumable,true);
 assert.deepEqual(restored.quote,quote);
 assert.equal(restored.id,record.id);
 for(const [r,b,m] of [
   [record,[{...lines[0],quantity:2}],"guest"],
   [record,lines,"account"],
   [{...record,quote:{...quote,totalGrossMinor:1}},lines,"guest"],
   [{id:record.id,basket:record.basket},lines,"guest"],
   [{...record,quote:null},lines,"guest"]
 ]) assert.equal(restoreCheckoutAttempt(r,b,m).resumable,false);
 assert.equal(restoreCheckoutAttempt({...record,id:"bad"},lines,"guest"),null);
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.match(js,/sessionStorage\.setItem\(ATTEMPT_KEY,JSON\.stringify\(lastAttempt\)\)/);
 assert.match(js,/!restoredAttemptBlocked/);
 assert.match(js,/returnedOrder === "NUT-"\+lastAttempt\.id/);
});


test("personal privileges follow manual promo and require account-specific server approval",()=>{
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 const css=readFileSync("assets/css/nutraxin-retail-store.css","utf8");
 assert.ok(js.includes("promoSection.after(privileges)"));
 assert.ok(js.includes('CHECKOUT_API_ORIGIN + "/account/privileges"'));
 assert.ok(js.includes('v?.account_privileges_supported === true'));
 assert.ok(js.includes('token !== consumerAccess()'));
 assert.ok(js.includes('privilegeList.replaceChildren()'));
 assert.ok(js.includes('promoInput.value = offer.code'));
 assert.ok(js.includes('void requestPromotion()'));
 assert.ok(js.includes('No approved offers are available for this account right now.'));
 assert.ok(css.includes(".nx-bag-privileges[hidden]"));
});

test("Klarna retail identification is readiness-gated and contains no credit claims",async()=>{
 const {klarnaCheckoutNotice}=await import("../assets/js/nutraxin-retail-store.js");
 assert.equal(klarnaCheckoutNotice(true),"Choose Klarna at checkout. Availability depends on eligibility.");
 for(const value of [false,undefined,null,1,"true",{}])assert.equal(klarnaCheckoutNotice(value),"");
 assert.doesNotMatch(klarnaCheckoutNotice(true),/interest|instalment|repayment|APR|pay in 3/i);
 const js=readFileSync("assets/js/nutraxin-retail-store.js","utf8");
 assert.ok(js.includes("klarnaCheckoutNotice(ready && !checkoutUncertain)"));
 assert.ok(js.includes("status?.payment_collection_active === true"));
 assert.ok(js.includes("klarnaNotice.hidden = !message"));
 // Inspect domain-like source tokens, not URL substrings or a runtime URL allowlist.
 const forbiddenProviderToken = (token) => {
  const labels = token.toLowerCase().split(".").filter(Boolean);
  const [tld, domain, subdomain] = labels.reverse();
  return tld === "com" && (domain === "klarna" || (domain === "stripe" && subdomain === "js"));
 };
 assert.equal(forbiddenProviderToken("js.stripe.com"),true);
 assert.equal(forbiddenProviderToken("www.klarna.com"),true);
 assert.equal(forbiddenProviderToken("klarna.com.example.org"),false);
 assert.equal(forbiddenProviderToken("notklarna.com"),false);
 const domainTokens = js.match(/[a-z0-9.-]+/gi) || [];
 assert.equal(domainTokens.some(forbiddenProviderToken),false,"No Stripe.js or direct Klarna domain is embedded in this retail module");
 const gift=js.split("function mountGiftPreview(main) {")[1].split("async function init()")[0];
 assert.doesNotMatch(gift,/klarnaCheckoutNotice|Klarna/);
});

test("verified multi-brand offers share the bag and stale offers remain removable",()=>{
 const sku="NP-CP-4006381333931";const p={sku,gtin:"4006381333931",name:"Fixture",pack:"30 tablets",brand:"Fixture",category:"Supplements",image:"/assets/media/products/fixture.webp",vatBasisPoints:2000,netMinor:1000,grossMinor:1200,availableQuantity:3};
 const feed={schema:"novapharm-retail-offers-v1",currency:"GBP",products:[p]};
 const mixed=mergeRetailOffers(catalogue,feed);
 assert.ok(catalogueIsSafe(mixed));assert.ok(merchantSaleReady(mixed.products.at(-1),mixed));
 const lines=[{sku:catalogue.products[0].sku,quantity:1},{sku,quantity:2}];
 assert.deepEqual(safeBasket(lines,mixed.products),lines);assert.equal(basketSubtotal(lines,mixed),3349);
 const unavailable=mergeRetailOffers(catalogue,null,lines);assert.deepEqual(safeBasket(lines,unavailable.products),lines);assert.equal(basketSubtotal(lines,unavailable),null);assert.equal(merchantSaleReady(unavailable.products.at(-1),unavailable),false);
 const products=new Map(mixed.products.map(product=>[product.sku,product]));
 const unavailableProducts=new Map(unavailable.products.map(product=>[product.sku,product]));
 assert.equal(retailDeliveryLabel([lines[1]],products,mixed,0),"Standard UK delivery included");
 assert.equal(retailDeliveryLabel(lines,products,mixed,449),"£4.49 · Nutraxin delivery; Connective delivery included");
 assert.equal(retailDeliveryLabel([lines[0]],products,mixed,449),"£4.49 · UK");
 assert.equal(retailDeliveryLabel(lines,unavailableProducts,unavailable,449),"Not confirmed");
 assert.equal(retailDeliveryLabel([],products,mixed,0),"—");
 assert.match(connectiveCatalogueAvailability(feed,mixed,[sku,sku]),/^1 product /);
 assert.match(connectiveCatalogueAvailability(feed,mixed,[]),/^No products /);
 assert.match(connectiveCatalogueAvailability({...feed,products:[]},unavailable,[sku]),/^No products /);
 assert.match(connectiveCatalogueAvailability(null,unavailable,[sku]),/could not be confirmed/);
});

test("retail offer retry is bounded and fails closed",async()=>{
 const {fetchRetailOffers}=await import("../assets/js/nutraxin-retail-store.js");
 let calls=0;
 const pause=async()=>{};
 const result=await fetchRetailOffers({pause,request:async()=>{calls++;if(calls===1)throw Error("transport");return {ok:true,json:async()=>({schema:"novapharm-retail-offers-v1",products:[]})};}});
 assert.equal(calls,2);assert.equal(result.schema,"novapharm-retail-offers-v1");
 calls=0;assert.equal(await fetchRetailOffers({pause,request:async()=>{calls++;return {ok:false,status:403};}}),null);assert.equal(calls,1);
 calls=0;assert.equal(await fetchRetailOffers({pause,request:async()=>{calls++;return {ok:false,status:503};}}),null);assert.equal(calls,2);
});

test("rate-limited offer retrieval honours bounded backoff, never loops or reuses stale offers",async()=>{
 const {fetchRetailOffers}=await import("../assets/js/nutraxin-retail-store.js");
 let calls=0, waits=[];
 const pause=async ms=>waits.push(ms);
 const response=(value)=>({ok:false,status:429,headers:{get:()=>value}});
 assert.equal(await fetchRetailOffers({pause,request:async()=>{calls++;return response("3");}}),null);
 assert.equal(calls,2);assert.deepEqual(waits,[3000]);
 calls=0;waits=[];
 assert.equal(await fetchRetailOffers({pause,request:async()=>{calls++;return response("60");}}),null);
 assert.equal(calls,1);assert.deepEqual(waits,[]);
 calls=0;waits=[];
 assert.equal(await fetchRetailOffers({pause,request:async()=>{calls++;return response(null);}}),null);
 assert.equal(calls,2);assert.deepEqual(waits,[1500]);
});
