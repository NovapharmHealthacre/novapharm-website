const PLACEHOLDER_TOKEN = /^(?:PASTE_|YOUR_|REPLACE_|TODO|CHANGEME|xxx+$)/i;

export function readShopConfig(source = globalThis.NOVABEAUTY_SHOPIFY) {
  const config = source && typeof source === "object" ? source : {};
  const storeDomain = String(config.storeDomain || "").trim().toLowerCase();
  const storefrontAccessToken = String(config.storefrontAccessToken || "").trim();
  const apiVersion = String(config.apiVersion || "2027-01").trim();
  return {
    storeDomain,
    storefrontAccessToken,
    apiVersion,
    currencyCode: String(config.currencyCode || "GBP").trim().toUpperCase(),
    countryCode: String(config.countryCode || "GB").trim().toUpperCase(),
    languageCode: String(config.languageCode || "EN").trim().toUpperCase(),
    cartStorageKey: String(config.cartStorageKey || "nb_shopify_cart_id"),
    collections: Array.isArray(config.collections) ? config.collections : []
  };
}

export function isStorefrontConfigured(config = readShopConfig()) {
  const token = config.storefrontAccessToken;
  return Boolean(
    config.storeDomain.endsWith(".myshopify.com") &&
    token &&
    token.length >= 16 &&
    !PLACEHOLDER_TOKEN.test(token)
  );
}

export function storefrontEndpoint(config = readShopConfig()) {
  return `https://${config.storeDomain}/api/${config.apiVersion}/graphql.json`;
}

export function formatGbp(amount, currencyCode = "GBP") {
  const value = Number(amount);
  if (!Number.isFinite(value)) return "";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: currencyCode || "GBP"
  }).format(value);
}

export function isAllowedCheckoutUrl(url, storeDomain) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === storeDomain || host.endsWith(".myshopify.com") || host === "checkout.shopify.com" || host.endsWith(".shopify.com");
  } catch {
    return false;
  }
}

export function collectionHref(handle) {
  return `/products/shop/collection/?handle=${encodeURIComponent(handle)}`;
}

export function productHref(handle) {
  return `/products/shop/product/?handle=${encodeURIComponent(handle)}`;
}

export function readQueryHandle(search = globalThis.location?.search || "") {
  const handle = new URLSearchParams(search).get("handle") || "";
  return /^[a-z0-9][a-z0-9-]*$/i.test(handle) ? handle : "";
}

const PRODUCT_CARD_FIELDS = `
  id
  handle
  title
  vendor
  availableForSale
  featuredImage { url altText width height }
  priceRange { minVariantPrice { amount currencyCode } }
`;

const CART_FIELDS = `
  id
  checkoutUrl
  totalQuantity
  cost { subtotalAmount { amount currencyCode } totalAmount { amount currencyCode } }
  lines(first: 50) {
    nodes {
      id
      quantity
      cost { totalAmount { amount currencyCode } }
      merchandise {
        ... on ProductVariant {
          id
          title
          availableForSale
          image { url altText width height }
          price { amount currencyCode }
          product { handle title }
        }
      }
    }
  }
`;

export async function storefrontRequest(query, variables, config = readShopConfig(), fetchImpl = fetch) {
  if (!isStorefrontConfigured(config)) {
    const error = new Error("STOREFRONT_UNCONFIGURED");
    error.code = "STOREFRONT_UNCONFIGURED";
    throw error;
  }
  const response = await fetchImpl(storefrontEndpoint(config), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Shopify-Storefront-Access-Token": config.storefrontAccessToken
    },
    body: JSON.stringify({ query, variables })
  });
  if (!response.ok) {
    const error = new Error("STOREFRONT_HTTP_" + response.status);
    error.code = "STOREFRONT_HTTP";
    throw error;
  }
  const payload = await response.json();
  if (payload.errors?.length) {
    const error = new Error(payload.errors.map((item) => item.message).join("; "));
    error.code = "STOREFRONT_GRAPHQL";
    throw error;
  }
  return payload.data;
}

export async function fetchShopCatalogue(config = readShopConfig(), fetchImpl = fetch) {
  const data = await storefrontRequest(
    `query NovaBeautyCatalogue($country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
      collections(first: 20) {
        nodes { id handle title description image { url altText width height } }
      }
      products(first: 50) {
        nodes { ${PRODUCT_CARD_FIELDS} }
      }
    }`,
    { country: config.countryCode, language: config.languageCode },
    config,
    fetchImpl
  );
  return {
    collections: data.collections?.nodes || [],
    products: data.products?.nodes || []
  };
}

export async function fetchCollection(handle, config = readShopConfig(), fetchImpl = fetch) {
  const data = await storefrontRequest(
    `query NovaBeautyCollection($handle: String!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
      collection(handle: $handle) {
        id handle title description
        products(first: 50) { nodes { ${PRODUCT_CARD_FIELDS} } }
      }
    }`,
    { handle, country: config.countryCode, language: config.languageCode },
    config,
    fetchImpl
  );
  return data.collection;
}

export async function fetchProduct(handle, config = readShopConfig(), fetchImpl = fetch) {
  const data = await storefrontRequest(
    `query NovaBeautyProduct($handle: String!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
      product(handle: $handle) {
        id handle title vendor description descriptionHtml availableForSale
        featuredImage { url altText width height }
        images(first: 8) { nodes { url altText width height } }
        options { name values }
        variants(first: 50) {
          nodes {
            id title availableForSale
            price { amount currencyCode }
            selectedOptions { name value }
            image { url altText width height }
          }
        }
      }
    }`,
    { handle, country: config.countryCode, language: config.languageCode },
    config,
    fetchImpl
  );
  return data.product;
}

function cartStorage(config) {
  return {
    read() {
      try { return globalThis.localStorage?.getItem(config.cartStorageKey) || ""; }
      catch { return ""; }
    },
    write(id) {
      try {
        if (id) globalThis.localStorage?.setItem(config.cartStorageKey, id);
        else globalThis.localStorage?.removeItem(config.cartStorageKey);
      } catch { /* Storage can be unavailable; checkout still works for this visit. */ }
    }
  };
}

export async function fetchCart(config = readShopConfig(), fetchImpl = fetch) {
  const id = cartStorage(config).read();
  if (!id) return null;
  const data = await storefrontRequest(
    `query NovaBeautyCart($id: ID!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
      cart(id: $id) { ${CART_FIELDS} }
    }`,
    { id, country: config.countryCode, language: config.languageCode },
    config,
    fetchImpl
  );
  if (!data.cart) cartStorage(config).write("");
  return data.cart;
}

export async function addCartLine(merchandiseId, quantity = 1, config = readShopConfig(), fetchImpl = fetch) {
  const storage = cartStorage(config);
  const existingId = storage.read();
  if (existingId) {
    const data = await storefrontRequest(
      `mutation NovaBeautyCartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
        cartLinesAdd(cartId: $cartId, lines: $lines) {
          cart { ${CART_FIELDS} }
          userErrors { field message }
        }
      }`,
      { cartId: existingId, lines: [{ merchandiseId, quantity }], country: config.countryCode, language: config.languageCode },
      config,
      fetchImpl
    );
    const result = data.cartLinesAdd;
    if (result?.userErrors?.length) throw new Error(result.userErrors.map((item) => item.message).join("; "));
    if (result?.cart) {
      storage.write(result.cart.id);
      return result.cart;
    }
  }
  const created = await storefrontRequest(
    `mutation NovaBeautyCartCreate($lines: [CartLineInput!]!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
      cartCreate(input: { lines: $lines, buyerIdentity: { countryCode: $country } }) {
        cart { ${CART_FIELDS} }
        userErrors { field message }
      }
    }`,
    { lines: [{ merchandiseId, quantity }], country: config.countryCode, language: config.languageCode },
    config,
    fetchImpl
  );
  const result = created.cartCreate;
  if (result?.userErrors?.length) throw new Error(result.userErrors.map((item) => item.message).join("; "));
  if (!result?.cart) throw new Error("The bag could not be updated.");
  storage.write(result.cart.id);
  return result.cart;
}

export async function updateCartLine(lineId, quantity, config = readShopConfig(), fetchImpl = fetch) {
  const cartId = cartStorage(config).read();
  if (!cartId) return null;
  if (quantity <= 0) return removeCartLine(lineId, config, fetchImpl);
  const data = await storefrontRequest(
    `mutation NovaBeautyCartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) {
        cart { ${CART_FIELDS} }
        userErrors { field message }
      }
    }`,
    { cartId, lines: [{ id: lineId, quantity }], country: config.countryCode, language: config.languageCode },
    config,
    fetchImpl
  );
  const result = data.cartLinesUpdate;
  if (result?.userErrors?.length) throw new Error(result.userErrors.map((item) => item.message).join("; "));
  return result?.cart || null;
}

export async function removeCartLine(lineId, config = readShopConfig(), fetchImpl = fetch) {
  const cartId = cartStorage(config).read();
  if (!cartId) return null;
  const data = await storefrontRequest(
    `mutation NovaBeautyCartLinesRemove($cartId: ID!, $lineIds: [ID!]!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
        cart { ${CART_FIELDS} }
        userErrors { field message }
      }
    }`,
    { cartId, lineIds: [lineId], country: config.countryCode, language: config.languageCode },
    config,
    fetchImpl
  );
  const result = data.cartLinesRemove;
  if (result?.userErrors?.length) throw new Error(result.userErrors.map((item) => item.message).join("; "));
  return result?.cart || null;
}
