import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Editorial comparison questions, not doses, health claims or verified UK labels.
// Basis: consolidated Project 912 register and individual evidence records (#1475).
export const guidance = Object.freeze({
  "vitamin-d3-120-tablets": "Compare the 120-tablet format with the D3 oral spray. Check the amount per tablet and the recommended portion on the UK label; tablet count alone does not establish how long a pack lasts.",
  "vitamin-d3-spray-30ml": "Compare the 30 ml bottle with the tablet format. Confirm the amount per spray, number of sprays per labelled portion and directions; bottle volume alone does not establish the number of portions.",
  "vitamin-d3-k2-120-tablets": "Compare the D3 and K2 combination with the D3-only tablet. Check both nutrient amounts and the labelled portion; ask a pharmacist about suitability if you take medicines.",
  "vitamin-d3-k2-spray-30ml": "Compare the D3 and K2 spray with the corresponding tablet and the D3-only spray. Check the labelled amount of each nutrient per spray and per portion; do not assume the spray directions are interchangeable.",
  "vitamin-c-1000mg-30-tablets": "Compare this tablet pack with the chewable and Vitamin MAX formats. Publisher descriptions differ on additional ingredients. Confirm the full ingredient declaration and tablet format on the UK pack before choosing.",
  "vitamin-c-500mg-chewable-30-tablets": "Compare the chewable format with the standard tablet. Confirm the labelled amount per chewable and per portion, the complete ingredient list, allergens and sweetener declarations.",
  "vitamin-max-60-tablets": "Compare the 60-tablet combination with the effervescent format. Check the amount of each nutrient per labelled portion rather than assuming a published amount applies to one tablet.",
  "vitamin-max-15-effervescent-tablets": "Check the exact barcode and tablet count: the catalogue lists 15 effervescent tablets, while a publisher describes a different count. Confirm the actual UK presentation, preparation directions and sweetener declaration; do not assume the packs are interchangeable.",
  "magnesium-complex-60-tablets": "Compare the labelled elemental magnesium amount with Magnesium Daily. Compound weights are not additional elemental magnesium. Check the labelled portion and vitamin B6 amount, including other supplements you may use.",
  "magnesium-daily-60-tablets": "Compare this combination with Magnesium Complex. Sources differ on the amount per tablet versus per portion; use the actual UK label to confirm the serving basis and added nutrient amounts.",
  "multivitamin-mineral-energy-60-tablets": "Compare the complete nutrient and botanical lists with the other 60-tablet multivitamins. Confirm individual amounts, directions and any release-format description on the UK label; the product name is not evidence of an effect.",
  "womens-multivitamin-complex-60-tablets": "Compare individual nutrient amounts, chemical forms and botanicals with other multivitamins. Published vitamin-unit and ingredient-form discrepancies need UK label confirmation; ask a pharmacist about suitability, including during pregnancy or breastfeeding.",
  "mens-multivitamin-complex-60-tablets": "Compare the individual nutrient and botanical amounts rather than the total tablet count. Confirm vitamin units, ingredient forms, complete directions and medicine suitability on the UK pack.",
  "collagen-gold-30-tablets": "Compare the 30-tablet pack with Gold Quality sachets. Published retailer descriptions differ on collagen origin; confirm animal source, allergens, complete ingredients and labelled portion before choosing.",
  "collagen-gold-30-sachets": "Compare sachet count, net weight and labelled collagen amount per portion with the tablet format. Confirm animal source, allergens, sweetener declarations and preparation directions; do not infer dietary suitability.",
  "collagen-complex-90-tablets": "Compare the labelled portion and collagen source with the Gold Quality products. The reviewed publishers identify fish-derived collagen in this formulation; do not use if allergic to fish. Confirm the full UK allergen declaration and other collagen sources.",
  "artoflex-90-tablets": "Compare the complete ingredient list, glucosamine form and source, and labelled portion. Publisher and retailer descriptions differ; shellfish and other allergen information requires confirmation. Seek professional advice about medicine suitability, including warfarin, before choosing.",
  "l-carnitine-60-tablets": "Confirm the exact barcode, dosage form and labelled amount per tablet and portion. Some retailer descriptions use capsule terminology; do not assume those presentations match the catalogue tablet pack. Check full ingredients and warnings.",
  "vitamin-b12-60-sublingual-tablets": "Confirm the exact sublingual tablet presentation, labelled amount and directions. Check complete ingredients, sweeteners and any applicable polyol warning. Do not assume a difference in format establishes superior absorption."
});

const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]);
const route = slug => "/products/nutraxin/" + slug + "/";
const id = "nutraxin-buying-guide";
const marker = 'data-project-912-guide="true"';
const sectionPattern = /<section\b[^>]*data-project-912-guide="true"[^>]*>[\s\S]*?<\/section>/g;

export function upsert(html, section) {
  assert.equal((html.match(/<\/main>/g) || []).length, 1, "Expected one main close");
  const found = html.match(sectionPattern) || [];
  assert(found.length <= 1, "Duplicate Project 912 guide");
  const result = found.length ? html.replace(sectionPattern, () => section)
    : html.replace("</main>", () => section + "</main>");
  assert.equal((result.match(sectionPattern) || []).length, 1);
  return result;
}

export function prepare(register, categories, intents) {
  const products = register.products;
  const bySlug = new Map(products.map(p => [p.slug, p]));
  assert.equal(products.length, 19);
  assert.equal(bySlug.size, 19);
  assert.deepEqual(Object.keys(guidance).sort(), [...bySlug.keys()].sort());
  const intentBySlug = new Map(intents.products.map(p => [p.slug, p]));
  assert.equal(intentBySlug.size, 19);
  for (const p of products) {
    assert.equal(intentBySlug.get(p.slug)?.sku, p.sku);
    assert(/^[a-z0-9-]+$/.test(p.slug) && p.name && p.packSize);
  }
  assert.equal(categories.categories.length, 5);
  assert.equal(categories.singleProductTargets.length, 3);
  const membership = new Map();
  for (const c of categories.categories) {
    assert(/^[a-z0-9-]+$/.test(c.slug) && c.heading && c.products.length > 1);
    assert(!bySlug.has(c.slug), "Category cannot shadow product route");
    for (const slug of c.products) {
      assert(bySlug.has(slug) && !membership.has(slug), "Invalid or repeated category member");
      membership.set(slug, c);
    }
  }
  assert.equal(membership.size, 16);
  for (const p of categories.singleProductTargets) {
    assert(bySlug.has(p.slug) && !membership.has(p.slug), "Invalid single-product target");
    membership.set(p.slug, null);
  }
  assert.equal(membership.size, 19);
  const section = (heading, body) => '<section class="npd-section npd-section-soft" ' +
    marker + ' aria-labelledby="' + id + '"><div class="container"><h2 id="' + id + '">' +
    esc(heading) + '</h2>' + body + '</div></section>';
  const link = (slug, label, anchor = "") => '<a href="' + route(slug) + anchor + '">' + esc(label) + '</a>';
  const boundary = '<p>Catalogue details are provisional. Check the complete UK ingredient and allergen information, recommended portion, warnings and suitability before ordering. If required information is unavailable, do not proceed with an order. Check the current price and delivery terms on the product page or at checkout.</p>';
  const output = new Map();
  for (const p of products) {
    const c = membership.get(p.slug);
    const nav = c ? link(c.slug, "Compare " + c.heading.toLowerCase(), "#" + id)
      : '<a href="/products/nutraxin/">Explore the full Nutraxin collection</a>';
    output.set(p.slug, section("Buying guide: " + p.name,
      '<p>Catalogue pack: ' + esc(p.packSize) + '.</p><p>' + esc(guidance[p.slug]) +
      '</p>' + boundary + '<p>' + nav + '</p>'));
  }
  for (const c of categories.categories) {
    const links = c.products.map(slug => {
      const p = bySlug.get(slug);
      return '<li>' + link(slug, p.name + " — " + p.packSize + ": buying guide", "#" + id) + '</li>';
    }).join("");
    output.set(c.slug, section("Compare packs before choosing",
      '<p>Compare the exact presentation, labelled portion and full ingredient list on each product page. Do not infer equivalent portions or suitability from pack size alone.</p><ul>' +
      links + '</ul>' + boundary + '<p><a href="/products/nutraxin/">Browse all Nutraxin products</a></p>'));
  }
  assert.equal(output.size, 24);
  return output;
}

export function materialise(root, check = false) {
  const json = path => JSON.parse(readFileSync(join(root, path), "utf8"));
  const sections = prepare(json("docs/nutraxin-product-register.json"),
    json("assets/data/nutraxin-uk-category-intents.json"),
    json("assets/data/nutraxin-uk-search-intents.json"));
  // Validate the complete set before writing any page. No new routes or commercial fields.
  const pages = [...sections].map(([slug, section]) => {
    const path = join(root, "products/nutraxin", slug, "index.html");
    const original = readFileSync(path, "utf8");
    const html = upsert(original, section);
    assert.equal(upsert(html, section), html, "Non-idempotent guide: " + slug);
    if (check) assert.equal(original, html, "Regenerate buying guide: " + slug);
    return { path, html };
  });
  if (!check) for (const {path, html} of pages) writeFileSync(path, html, "utf8");
  console.log("Project 912: 19 canonical product guides and five category comparison sections " + (check ? "verified" : "generated") + ".");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  materialise(fileURLToPath(new URL("../", import.meta.url)), process.argv.includes("--check"));
}
