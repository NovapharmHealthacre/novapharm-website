import { buildProductMaster, summariseProductMaster } from "./wms-commerce-product-master.mjs";
import { planUnifiedCustomerCommerce } from "./unified-customer-commerce.mjs";
import { bindUnifiedCommerceReview } from "./unified-commerce-review-binding.mjs";

// Server-only source candidate. The caller must load current tenant-scoped
// identity, master sources, offers and release policy from trusted authorities.
// No request-body authority, provider call, persistence or payment side effect.
const consumerClasses = new Set(["food_supplement","consumer_non_medicinal","cosmetic"]);
const revision = x => typeof x === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(x);
const customerOK = c => c && typeof c.customerId === "string" &&
  /^[A-Za-z0-9_-]{8,128}$/.test(c.customerId) && c.status === "active" &&
  c.emailVerified === true && ["personal","business"].includes(c.channel) &&
  Array.isArray(c.accessScopes) && c.accessScopes.includes("customer");
const deny = reason => Object.freeze({state:"blocked",reason,paymentStarted:false,
  bindingOrderCreated:false,stockReserved:false,invoiceCreated:false});

function authority({sources,customer,offers,now}){
  if (!customerOK(customer) || !Number.isSafeInteger(now) || now < 0 ||
      !Array.isArray(offers)) return null;
  const records = buildProductMaster(sources);
  const bySku = new Map(records.map(row=>[row.sku,row]));
  const content = new Map(sources.approvedConnective.map(row=>[row.ean,row]));
  const admitted = new Map(), seen = new Set();
  for (const o of offers) {
    if (!o || typeof o.sku !== "string" || seen.has(o.sku)) return null;
    seen.add(o.sku);
    const p = bySku.get(o.sku);
    if (!p || o.collection !== p.supplier || o.customerId !== customer.customerId ||
        o.entitled !== true || o.rightsVerified !== true || o.saleStatus !== "approved" ||
        !Array.isArray(o.allowedChannels) || !o.allowedChannels.includes(customer.channel) ||
        o.market !== "GB" || o.currency !== "GBP" || !revision(o.revision) ||
        !Number.isSafeInteger(o.expiresAt) || o.expiresAt <= now) continue;
    // Listing content and commercial admission are separate gates.
    if (p.supplier === "nutraxin" && o.productClass !== "consumer") continue;
    if (p.supplier === "connective" && (p.catalogueAdmission !== "existing_approved_content" ||
        !consumerClasses.has(content.get(p.gtin)?.productClass) ||
        o.productClass !== "consumer")) continue;
    // ESCO references alone never establish a listing or entitlement.
    if (p.supplier === "esco" && (o.catalogueListingApproved !== true ||
        customer.channel !== "business" || customer.businessApproved !== true ||
        !["consumer","medical-device"].includes(o.productClass))) continue;
    if (!Number.isSafeInteger(o.minQuantity) || o.minQuantity < 1 ||
        !Number.isSafeInteger(o.maxQuantity) || o.maxQuantity < o.minQuantity ||
        o.maxQuantity > 10000) continue;
    admitted.set(o.sku,{product:p,offer:o});
  }
  return {records,admitted};
}

// Internal counts are only for a separately authorized control centre.
export function reconcileCanonicalCommerceMaster(sources) {
  return summariseProductMaster(buildProductMaster(sources));
}

export function projectCustomerCommerceCatalogue(input) {
  try {
    const a = authority(input);
    if (!a) return deny("catalogue_authority_unavailable");
    const products = [...a.admitted.values()].map(({product:p,offer:o})=>Object.freeze({
      sku:p.sku,collection:p.supplier,name:p.name,brand:p.brand,pack:p.pack,
      category:p.category,image:p.image,currency:"GBP",minQuantity:o.minQuantity,
      maxQuantity:o.maxQuantity,unitPriceMinor:o.priceApproved===true &&
        Number.isSafeInteger(o.unitPriceMinor) && o.unitPriceMinor>0?o.unitPriceMinor:null,
      offerRevision:o.revision,expiresAt:o.expiresAt,
      checkoutAuthority:false
    })).sort((a,b)=>a.sku.localeCompare(b.sku));
    return Object.freeze({state:"catalogue_projected",products:Object.freeze(products),
      visibleCount:products.length,checkoutAuthority:false});
  } catch { return deny("catalogue_authority_unavailable"); }
}

// One basket, canonical identities, current server offers. The existing planner
// decides whether settlement needs separate legs, and the review binder binds
// the exact revisions. No browser price, role, stock or offer is trusted.
export function reviewCanonicalCustomerBasket(input) {
  try {
    const a = authority(input);
    if (!a) return deny("catalogue_authority_unavailable");
    const basket=input.basket;
    if (!Array.isArray(basket?.lines)) return deny("invalid_basket");
    const authoritative=[];
    for(const line of basket.lines){
      const record=a.admitted.get(line?.sku);
      if(!record) return deny("unavailable_or_unauthorised_product");
      authoritative.push(record.offer);
    }
    const request={customer:input.customer,release:input.release,
      basket:{idempotencyKey:basket.idempotencyKey,lines:basket.lines.map(x=>({sku:x.sku,quantity:x.quantity}))},
      offers:authoritative};
    const plan=planUnifiedCustomerCommerce(request);
    if(!["checkout_review","split_review_required"].includes(plan.state)) return plan;
    const bound=bindUnifiedCommerceReview(request,input.now);
    if(bound.state!=="review_bound") return bound;
    return Object.freeze({state:"canonical_review_bound",plan,review:bound,
      paymentStarted:false,bindingOrderCreated:false,stockReserved:false,invoiceCreated:false});
  } catch { return deny("catalogue_authority_unavailable"); }
}
