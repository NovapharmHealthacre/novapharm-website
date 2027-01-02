import {
  addCartLine,
  collectionHref,
  fetchCart,
  fetchCollection,
  fetchProduct,
  fetchShopCatalogue,
  formatGbp,
  isAllowedCheckoutUrl,
  isStorefrontConfigured,
  productHref,
  readQueryHandle,
  readShopConfig,
  removeCartLine,
  updateCartLine
} from "./novabeauty-shopify-store.js";

const config = readShopConfig();
const page = document.body?.dataset?.nbShopPage || "";
const previewRequested = new URLSearchParams(window.location.search).get("preview") === "catalogue";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[character]));
}

function sanitizeHtml(html) {
  const documentFragment = new DOMParser().parseFromString(String(html || ""), "text/html");
  documentFragment.querySelectorAll("script,style,iframe,object,embed,link,meta,form").forEach((node) => node.remove());
  documentFragment.querySelectorAll("*").forEach((element) => {
    [...element.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value || "";
      if (name.startsWith("on") || name === "srcdoc" || ((name === "href" || name === "src") && /^\s*javascript:/i.test(value))) {
        element.removeAttribute(attribute.name);
      }
    });
  });
  return documentFragment.body.innerHTML;
}

function setStatus(message) {
  const status = document.querySelector("[data-nb-shop-status]");
  if (status) status.textContent = message;
}

function setBagCount(count) {
  document.querySelectorAll("[data-nb-shop-bag-count]").forEach((node) => {
    node.textContent = count > 0 ? String(count) : "";
  });
}

function openingSoonMarkup(reason) {
  const collections = config.collections.map((collection) => (
    `<li><a href="${collectionHref(collection.handle)}">${escapeHtml(collection.title)}</a></li>`
  )).join("");
  return `
    <section class="nbshop-empty" aria-labelledby="nbshop-empty-title">
      <p class="nbshop-kicker">NovaBeauty shop</p>
      <h2 id="nbshop-empty-title">Shop opening soon</h2>
      <p>${escapeHtml(reason)}</p>
      <p>UK prices will be shown in pounds sterling, including VAT. Checkout is completed securely with Shopify.</p>
      <ul class="nbshop-collection-preview">${collections}</ul>
      <p><a class="nbshop-button nbshop-button-quiet" href="/products/">Return to NovaBeauty</a></p>
    </section>
  `;
}

function productCard(product) {
  const image = product.featuredImage;
  const price = formatGbp(product.priceRange?.minVariantPrice?.amount, product.priceRange?.minVariantPrice?.currencyCode || "GBP");
  const media = image?.url
    ? `<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.altText || product.title)}" width="${Number(image.width) || 800}" height="${Number(image.height) || 800}" loading="lazy" decoding="async">`
    : `<span class="nbshop-image-fallback" aria-hidden="true"></span>`;
  const size = product.size ? `<p class="nbshop-card-size">${escapeHtml(product.size)}</p>` : "";
  return `
    <article class="nbshop-card">
      <a href="${productHref(product.handle)}${previewRequested ? "&preview=catalogue" : ""}">
        <div class="nbshop-card-media">${media}</div>
        <p class="nbshop-card-vendor">${escapeHtml(product.vendor || "NovaBeauty")}</p>
        <h3>${escapeHtml(product.title)}</h3>
        ${size}
        <p class="nbshop-price">${escapeHtml(price)} <span>including VAT</span></p>
      </a>
    </article>
  `;
}

function showPricesWhenCatalogueIsVisible() {
  const note = document.querySelector(".nbshop-vat");
  if (note) note.textContent = "UK prices are shown in pounds sterling and include VAT.";
}

function renderCollections(collections) {
  const known = new Map(config.collections.map((item) => [item.handle, item]));
  const source = collections.length ? collections : config.collections;
  return source
    .filter((collection) => collection.handle && collection.handle !== "frontpage" && collection.handle !== "korean-beauty")
    .map((collection) => {
      const title = collection.title || known.get(collection.handle)?.title || collection.handle;
      const href = `${collectionHref(collection.handle)}${previewRequested ? "&preview=catalogue" : ""}`;
      return `<a class="nbshop-collection" href="${href}"><span>${escapeHtml(title)}</span></a>`;
    }).join("");
}

async function loadPreviewCatalogue() {
  const response = await fetch("/assets/data/novabeauty-shop-preview.json", { credentials: "same-origin" });
  if (!response.ok) throw new Error("Preview catalogue unavailable");
  return response.json();
}

function previewAsStorefrontProduct(item) {
  return {
    handle: item.handle,
    title: item.title,
    vendor: item.vendor,
    size: item.size,
    benefits: item.benefits || [],
    howToUse: item.howToUse || "",
    descriptionHtml: item.descriptionHtml,
    featuredImage: item.featuredImage,
    images: { nodes: item.images || [] },
    priceRange: { minVariantPrice: { amount: item.price, currencyCode: item.currencyCode || "GBP" } },
    options: item.options || [],
    variants: { nodes: item.variants || [] },
    availableForSale: false,
    preview: true
  };
}

async function refreshBagCount() {
  if (!isStorefrontConfigured(config)) {
    setBagCount(0);
    return;
  }
  try {
    const cart = await fetchCart(config);
    setBagCount(cart?.totalQuantity || 0);
  } catch {
    setBagCount(0);
  }
}

async function renderHome() {
  const root = document.querySelector("[data-nb-shop-root]");
  if (!root) return;
  if (!isStorefrontConfigured(config) && previewRequested) {
    const preview = await loadPreviewCatalogue();
    const products = preview.products.map(previewAsStorefrontProduct);
    root.innerHTML = `
      <section class="nbshop-section" aria-labelledby="nbshop-collections-title">
        <h2 id="nbshop-collections-title">Collections</h2>
        <div class="nbshop-collection-grid">${renderCollections(preview.collections)}</div>
      </section>
      <section class="nbshop-section" aria-labelledby="nbshop-products-title">
        <h2 id="nbshop-products-title">All products</h2>
        <div class="nbshop-product-grid">${products.map(productCard).join("")}</div>
      </section>
    `;
    showPricesWhenCatalogueIsVisible();
    setStatus(`${products.length} products shown from the Shopify catalogue preview`);
    return;
  }
  if (!isStorefrontConfigured(config)) {
    root.innerHTML = openingSoonMarkup("The NovaBeauty shop is being connected to Shopify. Products will appear here once the storefront is published.");
    setStatus("Shop opening soon");
    return;
  }
  setStatus("Loading the NovaBeauty shop");
  try {
    const catalogue = await fetchShopCatalogue(config);
    if (!catalogue.products.length) {
      root.innerHTML = openingSoonMarkup("The Shopify store is connected, and products will appear here once they are published to the storefront.");
      setStatus("Shop opening soon");
      return;
    }
    root.innerHTML = `
      <section class="nbshop-section" aria-labelledby="nbshop-collections-title">
        <h2 id="nbshop-collections-title">Collections</h2>
        <div class="nbshop-collection-grid">${renderCollections(catalogue.collections)}</div>
      </section>
      <section class="nbshop-section" aria-labelledby="nbshop-products-title">
        <h2 id="nbshop-products-title">All products</h2>
        <div class="nbshop-product-grid">${catalogue.products.map(productCard).join("")}</div>
      </section>
    `;
    showPricesWhenCatalogueIsVisible();
    setStatus(`${catalogue.products.length} products available`);
  } catch {
    root.innerHTML = openingSoonMarkup("The shop catalogue is not available yet. Please check back shortly.");
    setStatus("Shop opening soon");
  }
}

async function renderCollection() {
  const root = document.querySelector("[data-nb-shop-root]");
  const handle = readQueryHandle();
  const known = config.collections.find((item) => item.handle === handle);
  const titleNode = document.querySelector("[data-nb-shop-title]");
  if (titleNode && known) titleNode.textContent = known.title;
  if (!root) return;
  if (!handle) {
    root.innerHTML = openingSoonMarkup("Choose a collection from the NovaBeauty shop.");
    return;
  }
  if (!isStorefrontConfigured(config) && previewRequested) {
    const preview = await loadPreviewCatalogue();
    const collection = preview.collections.find((item) => item.handle === handle);
    const products = preview.products.filter((item) => item.collection === handle).map(previewAsStorefrontProduct);
    if (!collection || !products.length) {
      root.innerHTML = openingSoonMarkup("This collection is not available on the storefront yet.");
      return;
    }
    if (titleNode) titleNode.textContent = collection.title;
    document.title = `${collection.title} | NovaBeauty shop | NovaPharm Healthcare`;
    root.innerHTML = `<div class="nbshop-product-grid">${products.map(productCard).join("")}</div>`;
    showPricesWhenCatalogueIsVisible();
    setStatus(`${products.length} products in ${collection.title}`);
    return;
  }
  if (!isStorefrontConfigured(config)) {
    root.innerHTML = openingSoonMarkup("This collection will open once the Shopify storefront is connected and products are published.");
    setStatus("Shop opening soon");
    return;
  }
  try {
    const collection = await fetchCollection(handle, config);
    if (!collection) {
      root.innerHTML = openingSoonMarkup("This collection is not available on the storefront yet.");
      return;
    }
    if (titleNode) titleNode.textContent = collection.title;
    document.title = `${collection.title} | NovaBeauty shop | NovaPharm Healthcare`;
    const products = collection.products?.nodes || [];
    if (!products.length) {
      root.innerHTML = openingSoonMarkup("This collection will appear here once its products are published.");
      setStatus("Shop opening soon");
      return;
    }
    root.innerHTML = `<div class="nbshop-product-grid">${products.map(productCard).join("")}</div>`;
    showPricesWhenCatalogueIsVisible();
    setStatus(`${products.length} products in ${collection.title}`);
  } catch {
    root.innerHTML = openingSoonMarkup("This collection is not available yet. Please check back shortly.");
    setStatus("Shop opening soon");
  }
}

function selectedVariant(product, form) {
  const variants = product.variants?.nodes || [];
  if (!form) return variants[0] || null;
  const chosen = [...form.querySelectorAll("[data-nb-option]")].map((select) => [select.dataset.nbOption, select.value]);
  return variants.find((variant) => chosen.every(([name, value]) => variant.selectedOptions?.some((option) => option.name === name && option.value === value))) || variants[0] || null;
}

function bindGallery(root, images, title) {
  const stage = root.querySelector("[data-nb-gallery-stage]");
  root.querySelectorAll("[data-nb-gallery-index]").forEach((button) => {
    button.addEventListener("click", () => {
      const image = images[Number(button.dataset.nbGalleryIndex)];
      if (!image || !stage) return;
      stage.innerHTML = `<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.altText || title)}" width="${Number(image.width) || 800}" height="${Number(image.height) || 800}" decoding="async">`;
      root.querySelectorAll("[data-nb-gallery-index]").forEach((item) => item.setAttribute("aria-current", item === button ? "true" : "false"));
    });
  });
}

async function renderProduct() {
  const root = document.querySelector("[data-nb-shop-root]");
  const handle = readQueryHandle();
  if (!root) return;
  if (!handle) {
    root.innerHTML = openingSoonMarkup("Product details will appear here once the Shopify storefront is connected and products are published.");
    setStatus("Shop opening soon");
    return;
  }
  if (!isStorefrontConfigured(config) && !previewRequested) {
    root.innerHTML = openingSoonMarkup("Product details will appear here once the Shopify storefront is connected and products are published.");
    setStatus("Shop opening soon");
    return;
  }
  try {
    let product = null;
    if (!isStorefrontConfigured(config) && previewRequested) {
      const preview = await loadPreviewCatalogue();
      const item = preview.products.find((entry) => entry.handle === handle);
      product = item ? previewAsStorefrontProduct(item) : null;
    } else {
      product = await fetchProduct(handle, config);
    }
    if (!product) {
      root.innerHTML = openingSoonMarkup("This product is not available on the storefront yet.");
      return;
    }
    const titleNode = document.querySelector("[data-nb-shop-title]");
    if (titleNode) titleNode.textContent = product.title;
    document.querySelector(".nbshop-hero")?.remove();
    document.title = `${product.title} | NovaBeauty shop | NovaPharm Healthcare`;
    const images = product.images?.nodes?.length ? product.images.nodes : (product.featuredImage ? [product.featuredImage] : []);
    const variant = product.variants?.nodes?.[0];
    const price = formatGbp(variant?.price?.amount, variant?.price?.currencyCode || "GBP");
    const optionControls = (product.options || [])
      .filter((option) => option.values?.length > 1 || option.name !== "Title")
      .map((option) => `
        <label class="nbshop-option">${escapeHtml(option.name)}
          <select data-nb-option="${escapeHtml(option.name)}">
            ${option.values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("")}
          </select>
        </label>
      `).join("");
    const benefits = (product.benefits || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("");
    const canBuy = Boolean(product.availableForSale) && !product.preview;
    root.innerHTML = `
      <article class="nbshop-detail">
        <div class="nbshop-detail-media">
          <div class="nbshop-gallery-stage" data-nb-gallery-stage>
            ${images[0] ? `<img src="${escapeHtml(images[0].url)}" alt="${escapeHtml(images[0].altText || product.title)}" width="${Number(images[0].width) || 800}" height="${Number(images[0].height) || 800}" decoding="async">` : `<span class="nbshop-image-fallback" aria-hidden="true"></span>`}
          </div>
          ${images.length > 1 ? `<div class="nbshop-thumbs" role="list">${images.map((image, index) => `<button class="nbshop-thumb" type="button" data-nb-gallery-index="${index}" aria-current="${index === 0 ? "true" : "false"}" aria-label="Show image ${index + 1} of ${escapeHtml(product.title)}"><img src="${escapeHtml(image.url)}" alt="" width="72" height="72"></button>`).join("")}</div>` : ""}
        </div>
        <div class="nbshop-detail-copy">
          <p class="nbshop-kicker">${escapeHtml(product.vendor || "NovaBeauty")}</p>
          <h1>${escapeHtml(product.title)}</h1>
          ${product.size ? `<p class="nbshop-size">Size: ${escapeHtml(product.size)}</p>` : ""}
          <p class="nbshop-price" data-nb-product-price>${escapeHtml(price)} <span>including VAT</span></p>
          <form class="nbshop-buy" data-nb-buy-form>
            ${optionControls}
            <label class="nbshop-option">Quantity
              <input type="number" name="quantity" min="1" max="10" value="1" inputmode="numeric">
            </label>
            <button class="nbshop-button" type="submit" ${canBuy ? "" : "disabled"}>${canBuy ? "Add to bag" : "Checkout opens with the shop"}</button>
            <p class="nbshop-form-status" data-nb-buy-status role="status" aria-live="polite">${product.preview ? "This preview uses the Shopify catalogue. Bag and checkout stay closed until the storefront is connected." : ""}</p>
          </form>
          ${benefits ? `<section class="nbshop-facts" aria-labelledby="nbshop-benefits-title"><h2 id="nbshop-benefits-title">Key benefits</h2><ul>${benefits}</ul></section>` : ""}
          ${product.howToUse ? `<section class="nbshop-facts" aria-labelledby="nbshop-howto-title"><h2 id="nbshop-howto-title">How to use</h2><p>${escapeHtml(product.howToUse)}</p></section>` : ""}
          <div class="nbshop-description">${product.descriptionHtml ? sanitizeHtml(product.descriptionHtml) : `<p>${escapeHtml(product.description || "")}</p>`}</div>
          <section class="nbshop-delivery" aria-labelledby="nbshop-delivery-title">
            <h2 id="nbshop-delivery-title">Delivery and returns</h2>
            <p>UK prices include VAT. Delivery options and the final total are shown at Shopify checkout. <a href="/legal/returns/">Read delivery and returns</a>.</p>
          </section>
        </div>
      </article>
    `;
    bindGallery(root, images, product.title);
    const form = root.querySelector("[data-nb-buy-form]");
    const priceNode = root.querySelector("[data-nb-product-price]");
    const syncVariant = () => {
      const current = selectedVariant(product, form);
      if (current && priceNode) {
        priceNode.innerHTML = `${escapeHtml(formatGbp(current.price?.amount, current.price?.currencyCode || "GBP"))} <span>including VAT</span>`;
      }
      const button = form?.querySelector("button[type=submit]");
      if (button) {
        button.disabled = !canBuy || !current?.availableForSale;
        button.textContent = canBuy && current?.availableForSale ? "Add to bag" : "Checkout opens with the shop";
      }
    };
    form?.addEventListener("change", syncVariant);
    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!canBuy) return;
      const current = selectedVariant(product, form);
      const quantity = Math.max(1, Math.min(10, Number(form.quantity.value) || 1));
      const status = form.querySelector("[data-nb-buy-status]");
      if (!current?.id) return;
      try {
        const cart = await addCartLine(current.id, quantity, config);
        setBagCount(cart.totalQuantity || 0);
        if (status) status.innerHTML = `Added to your bag. <a href="/products/shop/bag/">View bag</a>`;
      } catch (error) {
        if (status) status.textContent = error.message || "This item could not be added to the bag.";
      }
    });
    showPricesWhenCatalogueIsVisible();
    setStatus(product.title);
  } catch {
    root.innerHTML = openingSoonMarkup("This product is not available yet. Please check back shortly.");
    setStatus("Shop opening soon");
  }
}

function cartLineMarkup(line) {
  const merchandise = line.merchandise || {};
  const product = merchandise.product || {};
  const image = merchandise.image;
  const media = image?.url
    ? `<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.altText || product.title || "Product")}" width="${Number(image.width) || 160}" height="${Number(image.height) || 160}">`
    : "";
  return `
    <article class="nbshop-bag-line" data-nb-line="${escapeHtml(line.id)}">
      <a href="${productHref(product.handle || "")}">${media}</a>
      <div>
        <h2><a href="${productHref(product.handle || "")}">${escapeHtml(product.title || "Product")}</a></h2>
        <p>${escapeHtml(merchandise.title && merchandise.title !== "Default Title" ? merchandise.title : "")}</p>
        <p class="nbshop-price">${escapeHtml(formatGbp(line.cost?.totalAmount?.amount, line.cost?.totalAmount?.currencyCode || "GBP"))} <span>including VAT</span></p>
        <label>Quantity
          <input type="number" min="0" max="10" value="${Number(line.quantity) || 1}" data-nb-qty>
        </label>
        <button type="button" class="nbshop-text-button" data-nb-remove>Remove</button>
      </div>
    </article>
  `;
}

async function renderBag() {
  const root = document.querySelector("[data-nb-shop-root]");
  if (!root) return;
  if (!isStorefrontConfigured(config)) {
    root.innerHTML = openingSoonMarkup("The bag will open with the NovaBeauty shop once Shopify checkout is connected.");
    setStatus("Shop opening soon");
    return;
  }
  try {
    const cart = await fetchCart(config);
    setBagCount(cart?.totalQuantity || 0);
    const lines = cart?.lines?.nodes || [];
    if (!lines.length) {
      root.innerHTML = `<section class="nbshop-empty"><h2>Your bag is empty</h2><p>Browse the NovaBeauty shop to add products.</p><p><a class="nbshop-button" href="/products/shop/">Continue shopping</a></p></section>`;
      return;
    }
    const total = formatGbp(cart.cost?.totalAmount?.amount, cart.cost?.totalAmount?.currencyCode || "GBP");
    root.innerHTML = `
      <div class="nbshop-bag">
        ${lines.map(cartLineMarkup).join("")}
        <aside class="nbshop-bag-summary">
          <p>Total <strong>${escapeHtml(total)}</strong></p>
          <p>UK prices include VAT. Delivery is calculated at checkout.</p>
          <button class="nbshop-button" type="button" data-nb-checkout>Checkout</button>
          <p class="nbshop-form-status" data-nb-checkout-status role="status" aria-live="polite"></p>
        </aside>
      </div>
    `;
    root.querySelectorAll("[data-nb-line]").forEach((row) => {
      const lineId = row.getAttribute("data-nb-line");
      row.querySelector("[data-nb-qty]")?.addEventListener("change", async (event) => {
        await updateCartLine(lineId, Number(event.target.value) || 0, config);
        await renderBag();
      });
      row.querySelector("[data-nb-remove]")?.addEventListener("click", async () => {
        await removeCartLine(lineId, config);
        await renderBag();
      });
    });
    root.querySelector("[data-nb-checkout]")?.addEventListener("click", async () => {
      const status = root.querySelector("[data-nb-checkout-status]");
      try {
        const latest = await fetchCart(config);
        if (!latest?.checkoutUrl || !isAllowedCheckoutUrl(latest.checkoutUrl, config.storeDomain)) {
          throw new Error("Checkout is not available yet.");
        }
        window.location.assign(latest.checkoutUrl);
      } catch (error) {
        if (status) status.textContent = error.message || "Checkout could not be started.";
      }
    });
  } catch {
    root.innerHTML = openingSoonMarkup("The bag is not available yet. Please check back shortly.");
    setStatus("Shop opening soon");
  }
}

async function start() {
  await refreshBagCount();
  if (page === "home") await renderHome();
  else if (page === "collection") await renderCollection();
  else if (page === "product") await renderProduct();
  else if (page === "bag") await renderBag();
}

start();
