import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { exportCandidate, serializeTsv, parseMerchantTsv, assertUkUploadEnabled } from "./build-nutraxin-openai-feed.mjs";

const tsv = readFileSync(resolve("shopping/nutraxin-uk.tsv"), "utf8");
const retail = JSON.parse(readFileSync(resolve("assets/data/nutraxin-retail-catalogue.json"), "utf8"));
const candidate = exportCandidate(tsv, retail);

test("all withdrawn products are absent from both merchant candidates", () => {
  assert.equal(retail.products.length, 19);
  assert(retail.products.every(p => p.available_to_sell === false && p.ordering_enabled === false));
  assert.equal(parseMerchantTsv(tsv).length, 0);
  assert.equal(candidate.length, 0);
  assert.equal(serializeTsv(candidate).trimEnd().split("\n").length, 1);
});
test("withdrawal rejects any attempted reintroduction of a merchant row", () => {
  const fields = tsv.trimEnd().split("\t");
  const rogue = fields.map(k => k === "id" ? "NUT-UK-VD3-T120" : "synthetic").join("\t");
  assert.throws(() => exportCandidate(tsv + rogue + "\n", retail), /Withdrawn portfolio/);
});

test("no unverified UK merchant upload", () => {
  assert.throws(() => assertUkUploadEnabled({businessVerified:"yes",ukMarketSupported:"no",uploadApproved:"yes"}));
  assert.throws(() => assertUkUploadEnabled({businessVerified:"no",ukMarketSupported:"yes",uploadApproved:"yes"}));
  assert.throws(() => assertUkUploadEnabled({businessVerified:"yes",ukMarketSupported:"yes",uploadApproved:"no"}));
  assert.doesNotThrow(() => assertUkUploadEnabled({businessVerified:"yes",ukMarketSupported:"yes",uploadApproved:"yes"}));
});

test("source input has canonical fields and product urls", () => {
  const records = parseMerchantTsv(tsv);
  assert(records.every(record => record.link.startsWith("https://novapharmhealthcare.com/products/nutraxin/")));
});
