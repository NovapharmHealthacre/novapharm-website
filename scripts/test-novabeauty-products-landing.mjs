import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const catalogue = JSON.parse(readFileSync(new URL("../assets/data/novabeauty-shop-catalogue.json", import.meta.url), "utf8"));
const editorial = readFileSync(new URL("../src/content/products-editorial.html", import.meta.url), "utf8");

test("shop catalogue snapshot lists the 25 Shopify products in the four collections", () => {
  assert.equal(catalogue.productCount, 25);
  assert.equal(catalogue.products.length, 25);
  assert.deepEqual(catalogue.collections.map((item) => item.handle), [
    "nutraceuticals-supplements",
    "dermatological-skincare",
    "haircare",
    "personal-care"
  ]);
  const counts = Object.fromEntries(catalogue.collections.map((item) => [item.handle, 0]));
  for (const product of catalogue.products) {
    assert.ok(counts[product.collection] !== undefined, product.handle);
    counts[product.collection] += 1;
    assert.match(editorial, new RegExp(`/products/shop/product/\\?handle=${product.handle}`));
  }
  assert.deepEqual(counts, {
    "nutraceuticals-supplements": 10,
    "dermatological-skincare": 10,
    haircare: 2,
    "personal-care": 3
  });
});

test("products landing keeps the pharmaceutical portfolio and drops retired brand marks", () => {
  assert.match(editorial, /Shop now/);
  assert.match(editorial, /Shop opening soon/);
  assert.match(editorial, /Pharmaceutical portfolio/);
  assert.match(editorial, /href="\/products\/strategic-portfolio\/"/);
  assert.doesNotMatch(editorial, /nps-brand-mark/);
  assert.doesNotMatch(editorial, /Brand marks identify catalogue collections/);
  assert.doesNotMatch(editorial, /Floradix|Salus|Seven Seas/);
  assert.doesNotMatch(editorial.replace(/<select data-nps-filter="price">[\s\S]*?<\/select>/, ""), /£\s*\d/);
});
