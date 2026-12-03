import assert from "node:assert/strict";
import test from "node:test";
import directory from "../data/atlas-geographic-directory.json";
import { atlasReferenceCamera, resolveAtlasLocalScope } from "../lib/atlas-local-scope";

const select = (patch: Partial<{ country: string; region: string; city: string; facility: string; facilityType: string }> = {}) =>
  resolveAtlasLocalScope(directory.cities, directory.facilities, { country: "GBR", region: "", city: "", facility: "", facilityType: "All", ...patch });

test("reference region grouping is scoped by country and does not invent administrative coverage", () => {
  const result = select();
  assert.deepEqual(result.regions, ["England", "Northern Ireland", "Scotland", "Wales"]);
  assert.equal(result.countryCities.length, 6);
  assert.equal(result.city, undefined);
  assert.equal(result.facility, undefined);
  assert.equal(select({ region: "England" }).cities.length, 3);
  assert.equal(select({ country: "IND", region: "England", city: "GBR-london", facility: "uch" }).facility, undefined);
  assert.deepEqual(select({ country: "FRA" }).regions, []);
  const staleRegion = select({ region: "Not a represented region", city: "GBR-london", facility: "uch" });
  assert.deepEqual(staleRegion.cities, []);
  assert.equal(staleRegion.city, undefined);
  assert.equal(staleRegion.facility, undefined);
});

test("institution selection never falls back to an unrelated record", () => {
  assert.equal(select({ city: "GBR-london" }).facilities.length, 3);
  assert.equal(select({ city: "GBR-london" }).facility, undefined);
  assert.equal(select({ city: "GBR-london", facility: "uch" }).facility?.id, "uch");
  assert.equal(select({ city: "GBR-london", facility: "uch", facilityType: "Research" }).facility, undefined);
  assert.equal(select({ city: "GBR-birmingham", facility: "uch" }).facility, undefined);
  assert.equal(select({ region: "Scotland", city: "GBR-london", facility: "uch" }).city, undefined);
});

test("camera preserves actual focus level and never zooms into an unselected facility", () => {
  const market = { id: "GBR", name: "United Kingdom", lat: 55, lon: -3 };
  const london = directory.cities.find(item => item.id === "GBR-london");
  const hospital = directory.facilities.find(item => item.id === "uch");
  assert.ok(london && hospital);
  assert.equal(atlasReferenceCamera("facility", market).effectiveLevel, "global");
  assert.equal(atlasReferenceCamera("facility", market, london).effectiveLevel, "national");
  assert.equal(atlasReferenceCamera("facility", market, london, hospital).effectiveLevel, "facility");
  assert.equal(atlasReferenceCamera("facility", market, london, hospital).point.id, "uch");
  assert.equal(atlasReferenceCamera("global", market, london, hospital).point.id, "GBR");
});
