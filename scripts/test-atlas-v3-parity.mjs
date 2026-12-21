import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const sharedCatalog = "apps/portal/data/atlas-v3-catalog.json";
const sharedGeography = "apps/portal/data/atlas-v3-geography.json";
const catalog = JSON.parse(read(sharedCatalog));
const shapes = JSON.parse(read(sharedGeography));
test("Atlas scope covers the approved 250 markets, 51 therapy scopes and 8 distinct layers", () => {
  assert.equal(catalog.countries.length, 250);
  assert.equal(new Set(catalog.countries.map((item) => item.id)).size, 250);
  assert.equal(catalog.therapies.length, 51);
  assert.equal(catalog.layers.length, 8);
  assert.equal(new Set(catalog.layers.map((item) => item.kind)).size, 8);
  assert.equal(new Set(catalog.layers.map((item) => item.question)).size, 8);
  for (const country of catalog.countries) {
    assert.ok(Number.isFinite(country.lat) && Math.abs(country.lat) <= 90);
    assert.ok(Number.isFinite(country.lon) && Math.abs(country.lon) <= 180);
    assert.ok(country.name && country.iso2 && typeof country.aliases === "string");
  }
  assert.ok(shapes.length >= 150);
  for (const [, , polygons] of shapes) {
    for (const polygon of polygons) for (const ring of polygon) for (const [lon, lat] of ring) {
      assert.ok(Number.isFinite(lon) && Math.abs(lon) <= 180);
      assert.ok(Number.isFinite(lat) && Math.abs(lat) <= 90);
    }
  }
});
test("native resource copies are byte-identical to canonical assets", () => {
  for (const path of ["native/novapharm-intelligence-ios/App/AtlasV3Catalog.json", "native/novapharm-intelligence-android/app/src/main/assets/atlas-v3-catalog.json"]) assert.equal(read(path), read(sharedCatalog));
  for (const path of ["native/novapharm-intelligence-ios/App/AtlasV3Geography.json", "native/novapharm-intelligence-android/app/src/main/assets/atlas-v3-geography.json"]) assert.equal(read(path), read(sharedGeography));
});
test("all clients expose Atlas without releasing synthetic pharmaceutical scores", () => {
  const integrations = [
    ["apps/portal/components/medicines-intelligence.tsx", "AtlasV3Workspace"],
    ["native/novapharm-intelligence-mobile/MapsResearchScreen.tsx", "AtlasScopeScreen"],
    ["native/novapharm-intelligence-ios/App/NovaRootView.swift", "AtlasV3View"],
    ["native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaResearchActivity.kt", "NovaAtlasV3Screen"]
  ];
  for (const [path, marker] of integrations) assert.ok(read(path).includes(marker), path);
  for (const path of [
    "apps/portal/components/atlas-v3-workspace.tsx",
    "native/novapharm-intelligence-mobile/AtlasScopeScreen.tsx",
    "native/novapharm-intelligence-ios/App/AtlasV3View.swift",
    "native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaAtlasV3Screen.kt"
  ]) {
    const source = read(path);
    assert.match(source, /not available/i);
    assert.doesNotMatch(source, /atlas-v3-design-reference\.html|const sample=|Math\.random\(/);
  }
});

test("web Atlas differentiates layer scope without presenting fictional measures", () => {
  const source = read("apps/portal/components/atlas-v3-workspace.tsx");
  for (const layer of catalog.layers) assert.ok(source.includes(layer.kind), layer.kind);
  assert.match(source, /kind=\{layer\.kind\}/);
  assert.match(source, /Equal-sized reference symbols/);
  assert.match(source, /not observed values/);
  assert.match(source, /scopeKey = JSON\.stringify\(\[selected, therapy, layerIndex, mode,/);
  assert.match(source, /selfReviewedDrivers: notes\.reviewed/);
  assert.match(source, /not evidence admission or independent verification/);
});

test("Atlas controls distinguish semantic interface icons from map markers", () => {
  const web = read("apps/portal/components/atlas-v3-workspace.tsx");
  const ios = read("native/novapharm-intelligence-ios/App/AtlasV3View.swift");
  for (const name of ["TrendingUp", "Pill", "Stethoscope", "CreditCard", "Package", "ShieldCheck", "FlaskConical", "TriangleAlert"]) assert.ok(web.includes(name), name);
  for (const name of ["chart.line.uptrend.xyaxis", "pills", "stethoscope", "creditcard", "shippingbox", "checkmark.shield", "testtube.2", "exclamationmark.triangle"]) assert.ok(ios.includes('"' + name + '"'), name);
  assert.match(ios, /UIImage\(systemName: name\) == nil/);
  assert.match(web, /aria-hidden="true" size=\{18\}/);
  assert.match(web, /drawScopeMarker/);
});

test("Android uses native original semantic icons and separate research map markers", () => {
  const source = read("native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaAtlasV3Screen.kt");
  assert.match(source, /class AtlasLayerIcon/);
  assert.match(source, /setCompoundDrawablesRelativeWithIntrinsicBounds/);
  assert.match(source, /control\.isSelected = active/);
  assert.match(source, /map\.layerKind = selectedLayer\.getString\("kind"\)/);
  assert.match(source, /equal-sized scope markers identify selection, not observed values/);
  for (const layer of catalog.layers) assert.ok(source.includes('"' + layer.kind + '"'), layer.kind);
});

test("Expo layer icons and iOS reference map share the eight semantic layer kinds", () => {
  const mobile = read("native/novapharm-intelligence-mobile/AtlasScopeScreen.tsx");
  const ios = read("native/novapharm-intelligence-ios/App/AtlasV3View.swift");
  for (const layer of catalog.layers) {
    assert.ok(mobile.includes(layer.kind + ": {"), layer.kind);
    assert.ok(ios.includes('"' + layer.kind + '"'), layer.kind);
  }
  assert.match(mobile, /function AtlasLayerIcon/);
  assert.match(mobile, /AtlasLayerIcon kind=\{item.kind\}/);
  assert.match(mobile, /accessibilityState=\{\{ selected: active \}\}/);
  assert.match(ios, /scopeMarker\(kind: layer.kind, at: point\)/);
  assert.match(ios, /equal-sized scope markers identify selection, not observed values/);
  assert.match(ios, /layer\.mapColor/);
});

test("Maps Edition preserves evidence-only semantics and adds a decision workflow across clients", () => {
  for (const path of [
    "apps/portal/components/atlas-v3-workspace.tsx",
    "native/novapharm-intelligence-mobile/AtlasScopeScreen.tsx",
    "native/novapharm-intelligence-ios/App/AtlasV3View.swift",
    "native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaAtlasV3Screen.kt"
  ]) {
    const source = read(path);
    assert.match(source, /MAPS EDITION/);
    assert.match(source, /(?:The world, in perspective|Intelligence, at every scale)/);
    assert.match(source, /01 \/ Frame/);
    assert.match(source, /02 \/ Investigate/);
    assert.match(source, /03 \/ Decide/);
    assert.match(source, /self-reviewed/i);
    assert.match(source, /Google Maps/);
  }
  const web = read("apps/portal/components/atlas-v3-workspace.tsx");
  assert.match(web, /atlas-v4-mapdesk/);
  assert.match(web, /Evidence &amp; lineage/);
  assert.match(web, /Market in context/);
  assert.match(web, /scopeKey = JSON\.stringify/);
  assert.match(web, /objective, evidenceRequired/);
  assert.doesNotMatch(web, /Math\.random\(/);
});

test("Atlas geographic directory has scoped reference coordinates and official institution sources", () => {
  const directory = JSON.parse(read("apps/portal/data/atlas-geographic-directory.json"));
  assert.equal(directory.cities.length, 18);
  assert.equal(directory.facilities.length, 3);
  assert.equal(new Set(directory.cities.map((item) => item.id)).size, directory.cities.length);
  for (const site of directory.facilities) {
    assert.ok(directory.cities.some((city) => city.id === site.city));
    assert.ok(site.source.startsWith("https://"));
    assert.ok(Math.abs(site.lat) <= 90 && Math.abs(site.lon) <= 180);
  }
  const component = read("apps/portal/components/atlas-geographic-intelligence.tsx");
  for (const token of ["Map3DElement", "Marker3DInteractiveElement", "flyCameraTo", "flyCameraAround", "stopCameraAnimation", "prefers-reduced-motion", "gmp-error", "maps3d"]) assert.ok(component.includes(token), token);
  assert.doesNotMatch(component, /navigator\.geolocation|Math\.random\(/);
  const web = read("apps/portal/components/atlas-v3-workspace.tsx");
  assert.match(web, /Load 3D map/);
  assert.match(web, /AtlasInstitution/);
  assert.match(web, /geography: \{ level: geoLevel/);
});

test("3D camera handles void or asynchronous provider methods without stale selection updates", () => {
  const source = read("apps/portal/components/atlas-geographic-intelligence.tsx");
  assert.match(source, /void \| Promise<void>/);
  assert.match(source, /Promise\.resolve\(\)\.then\(\(\) => instance\.stopCameraAnimation\(\)\)/);
  assert.match(source, /superseded \|\| map\.current !== instance/);
  assert.match(source, /\[status, focus\.lat, focus\.lon, level\]/);
  assert.match(source, /event\.stopPropagation\(\); onPoint\(point\.id\)/);
  assert.doesNotMatch(source, /stopCameraAnimation\(\)\.catch/);
});

test("the supported Atlas clients distinguish local review progress from analytical evidence", () => {
  for (const path of [
    "apps/portal/components/atlas-v3-workspace.tsx",
    "native/novapharm-intelligence-ios/App/AtlasV3View.swift",
    "native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaAtlasV3Screen.kt",
  ]) {
    const source = read(path);
    for (const label of [
      "Local research review progress", "Not verified", "not yet self-reviewed",
      "Source & rights", "Comparable observations", "Reproducible measure", "Forecast validation",
      "still require accepted evidence",
    ]) assert.ok(source.includes(label), `${path}: ${label}`);
  }
});
