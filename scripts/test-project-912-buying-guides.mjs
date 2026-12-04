import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { prepare, upsert, guidance } from "./apply-project-912-buying-guides.mjs";
const json = path => JSON.parse(readFileSync(fileURLToPath(new URL("../" + path, import.meta.url)), "utf8"));
const register = json("docs/nutraxin-product-register.json");
const categories = json("assets/data/nutraxin-uk-category-intents.json");
const intents = json("assets/data/nutraxin-uk-search-intents.json");
const sections = prepare(register, categories, intents);
const shell = '<html><head><title>Existing page</title></head><body><main><div data-checkout="unchanged">Existing product</div></main></body></html>';

test("exactly 19 unique evidence-bounded product guides and five category sections", () => {
  assert.equal(sections.size, 24);
  assert.equal(new Set(Object.values(guidance)).size, 19);
  for (const p of register.products) {
    const html = sections.get(p.slug);
    assert(html.includes("Catalogue pack:"));
    assert(html.includes("If required information is unavailable, do not proceed with an order."));
    assert(!/<script|<form|<button|<img|schema.org|data-checkout|£/i.test(html));
  }
});

test("category links target existing canonical product buying-guide anchors", () => {
  for (const c of categories.categories) {
    const html = sections.get(c.slug);
    for (const slug of c.products) {
      assert(html.includes('/products/nutraxin/' + slug + '/#nutraxin-buying-guide'));
      assert(sections.get(slug).includes('/products/nutraxin/' + c.slug + '/#nutraxin-buying-guide'));
    }
  }
});

test("three single-product targets use their own existing canonical guides", () => {
  for (const p of categories.singleProductTargets) {
    assert(sections.get(p.slug).includes('href="/products/nutraxin/"'));
    assert(!sections.get(p.slug).includes(p.slug + "/#nutraxin-buying-guide"));
  }
});

test("upsert is idempotent and preserves existing commercial markup", () => {
  for (const section of sections.values()) {
    const output = upsert(shell, section);
    assert.equal(output.replace(section, ""), shell);
    assert.equal(upsert(output, section), output);
    assert.throws(() => upsert(shell.replace("</main>", section + section + "</main>"), section));
  }
});

test("coverage, membership and identity errors fail closed", () => {
  const r = structuredClone(register);
  r.products.pop();
  assert.throws(() => prepare(r, categories, intents));
  const c = structuredClone(categories);
  c.categories[1].products[0] = c.categories[0].products[0];
  assert.throws(() => prepare(register, c, intents));
  const i = structuredClone(intents);
  i.products[0].sku = "WRONG";
  assert.throws(() => prepare(register, categories, i));
  assert.throws(() => upsert("<html></html>", sections.values().next().value));
});
