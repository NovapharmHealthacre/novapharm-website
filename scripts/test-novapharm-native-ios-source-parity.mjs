import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(path, "utf8");
const ts = read("apps/portal/data/intelligence-workspaces.ts");
const swift = read("native/novapharm-intelligence-ios/App/WorkspaceCatalog.swift");
const policy = read("native/novapharm-intelligence-ios/App/ReleasePolicy.swift");
const view = read("native/novapharm-intelligence-ios/App/NovaRootView.swift");
const config = read("native/novapharm-intelligence-ios/project.yml");
const constraints = JSON.parse(read("config/intelligence/owner-production-constraints.json"));

const webSlugs = [...ts.matchAll(/\{\s*slug:\s*"([^"]+)"/g)].map(m => m[1]);
const nativeSlugs = [...swift.matchAll(/item\(\.intelligence,\s*"([^"]+)"/g)].map(m => m[1]);
const portal = [...swift.matchAll(/item\(\.customerPortal,\s*"([^"]+)"/g)].map(m => m[1]);
const distribution = [...swift.matchAll(/item\(\.distribution,\s*"([^"]+)"/g)].map(m => m[1]);

test("Swift iOS Intelligence slugs stay exact, ordered and lossless against the canonical web catalogue", () => {
  assert.equal(webSlugs.length, 22);
  assert.deepEqual(nativeSlugs, webSlugs);
  assert.equal(new Set(nativeSlugs).size, 22);
});

test("Swift-native Portal and Distribution preserve offline planning module coverage", () => {
  assert.deepEqual(portal, [
    "dashboard", "account", "products", "prices", "orders", "invoices",
    "statements", "delivery", "documents", "support"
  ]);
  assert.deepEqual(distribution, [
    "inventory", "batches", "quality", "replenishment",
    "pick", "dispatch", "delivery", "returns", "performance"
  ]);
});

test("native iOS is a SwiftUI app, not an Expo wrapper, with SwiftData and Charts", () => {
  assert.match(config, /type: application/);
  assert.match(config, /platform: iOS/);
  assert.match(config, /IPHONEOS_DEPLOYMENT_TARGET: "17.0"/);
  assert.match(config, /PRODUCT_BUNDLE_IDENTIFIER: com\.example\.NovaPharmNativePreview/);
  assert.match(config, /CODE_SIGNING_ALLOWED: "NO"/);
  assert.match(view, /import SwiftUI/);
  assert.match(view, /import SwiftData/);
  assert.match(view, /import Charts/);
  assert.match(view, /Chart\(NovaArea\.allCases/);
  assert.match(view, /NavigationStack/);
  assert.match(view, /@Query/);
  assert.doesNotMatch(view, /WKWebView|ReactNative|Expo|URLSession|fetch\(/);
});

test("Swift Charts VoiceOver text stays source-derived and respects Dynamic Type", () => {
  assert.match(view, /@ScaledMetric\(relativeTo: \.body\) private var moduleChartHeight: CGFloat = 180/);
  assert.match(view, /\.frame\(height: moduleChartHeight\)/);
  assert.match(view, /\.accessibilityLabel\(moduleChartAccessibilitySummary\)/);
  assert.match(view, /\.accessibilityIdentifier\("novapharm\.intelligence\.modules-chart"\)/);
  assert.ok(view.includes('"Module catalogue sizes: " + NovaArea.allCases.map'),
    "Chart accessibility labels must enumerate the same areas as rendered bars");
  assert.ok(view.includes('"\\(area.title) \\(NovaCatalog.modules(in: area).count)"'),
    "VoiceOver values must derive from the actual NovaCatalog per area");
  assert.doesNotMatch(view, /\.accessibilityLabel\("Module catalogue sizes:/,
    "Fixed visible or spoken figures become misleading when counts change");
  assert.ok(view.includes('NavigationLink("Explore \\(NovaCatalog.modules(in: .intelligence).count) research workspaces")'),
    "The workspace shortcut label must reflect the same source count");
});

test("source preview never circumvents release or sensitive-data gates", () => {
  assert.equal(constraints.productionSignoff, "not_granted");
  assert.equal(constraints.initialInfrastructureBudget.monthlyCapGbp, 0);
  assert.equal(constraints.productionPermissions.activatePublicCustomerAccess, false);
  assert.equal(constraints.productionPermissions.enableCustomerBilling, false);
  for (const gate of [
    "productionApproved", "authenticatedMobileClientAvailable",
    "protectedNetworkOperationsEnabled", "billingEnabled", "privateDataCachingEnabled"
  ]) {
    assert.match(policy, new RegExp("static let " + gate + " = false"));
  }
  assert.match(policy, /canOpenProtectedWorkspace/);
  assert.match(policy, /false\s*\n\s*}/);
});


test("all 101 native Swift country references precisely match the canonical source, with zero approvals", () => {
  const source = JSON.parse(read("docs/intelligence/country-101-client-catalog-20261118.json"));
  const swiftSource = read("native/novapharm-intelligence-ios/App/CountryCatalog.swift");
  const view = read("native/novapharm-intelligence-ios/App/NovaCountryDirectoryView.swift");
  const literal = String.raw`"(?:\\.|[^"\\])*"`;
  const re = new RegExp(
    "\\.init\\(iso2: (" + literal + "), country: (" + literal +
    "), region: (" + literal + "), coverage: \\.(sourceCandidatesOnly|geographyResearchOnly), candidateSourceCount: (\\d+)\\)",
    "g"
  );
  const swiftCountries = [...swiftSource.matchAll(re)].map(m => ({
    iso2: JSON.parse(m[1]),
    country: JSON.parse(m[2]),
    region: JSON.parse(m[3]),
    coverage: m[4] === "sourceCandidatesOnly" ? "source-candidates-only" : "research-geography-only",
    candidateSourceCount: Number(m[5])
  }));
  const expected = source.countries.map(c => ({
    iso2: c.iso2, country: c.country, region: c.region,
    coverage: c.coverage, candidateSourceCount: c.candidateSourceCount
  }));
  assert.equal(source.summary.distinctNationalCountries, 101);
  assert.equal(source.summary.registeredNationalCountries, 77);
  assert.equal(source.summary.addedResearchOnlyNationalCountries, 24);
  assert.equal(source.summary.verifiedLicensedNationalSources, 0);
  assert.equal(source.summary.customerLiveNationalCountries, 0);
  assert.equal(source.liveMedicineRowsIncluded, false);
  assert.deepEqual(swiftCountries, expected);
  // The persistent search field replaces the navigation-bar searchable modifier.
  // Require the actual binding, keyboard submission, accessibility and filter path.
  assert.match(view, /TextField\("Country, ISO code or region", text: \$searchText\)\s*\.focused\(\$searchFocused\)\s*\.submitLabel\(\.search\)\s*\.onSubmit\s*\{\s*searchFocused = false\s*\}\s*\.accessibilityIdentifier\("novapharm\.countries\.search"\)/);
  assert.match(view, /let query = searchText\.trimmingCharacters\(in: \.whitespacesAndNewlines\)/);
  for (const key of ["country", "iso2", "region"]) {
    assert.ok(view.includes("country." + key + ".localizedCaseInsensitiveContains(query)"));
  }
  assert.match(view, /return matchesCoverage && matchesQuery/);
  assert.match(view, /ForEach\(visibleCountries\.filter/);
  assert.match(view, /LabeledContent\("Matching countries", value: "\\\(visibleCountries\.count \+ additionalWorldwide\.count\)"\)\s*\.accessibilityIdentifier\("novapharm\.countries\.count"\)/);
  assert.match(view, /guard filter != \.candidates else \{ return \[\] \}/);
  assert.match(view, /No medicine facts or private information are loaded/);
  assert.doesNotMatch(view, /\bURLSession\b|\bfetch\s*\(|\bWKWebView\b|\bASWebAuthenticationSession\b/);
});


test("native UI acceptance uses an actual XCTest UI target and stable accessible identifiers", () => {
  const appTest = read("native/novapharm-intelligence-ios/UITests/NovaPharmNativeUITests.swift");
  const countryView = read("native/novapharm-intelligence-ios/App/NovaCountryDirectoryView.swift");
  const workflow = read(".github/workflows/nova-ios-swift-native.yml");
  assert.match(config, /NovaPharmNativeUITests:\s*\n\s*type: bundle\.ui-testing/);
  assert.match(config, /testTargets:\s*\n\s*-\s+NovaPharmNativeUITests/);
  assert.match(config, /TEST_TARGET_NAME: NovaPharmNative/);
  assert.match(view, /novapharm\.bookmark\.toggle/);
  assert.match(view, /novapharm\.saved\./);
  assert.match(view, /novapharm\.workspace\./);
  assert.match(countryView, /novapharm\.country\.live-status/);
  assert.match(countryView, /novapharm\.countries\.readonly-notice/);
  assert.match(appTest, /testNativeTabsAndGatedWorkspaceNavigation/);
  assert.match(appTest, /testCountryDirectoryAndOfflineRights/);
  assert.match(appTest, /app\.textFields\["novapharm\.countries\.search"\]/);
  assert.match(appTest, /search\.typeText\("Algeria"\)/);
  assert.match(appTest, /numbers == \["1"\]/);
  assert.match(appTest, /XCTNSPredicateExpectation\(predicate: oneResult, object: nil\)/);
  assert.match(appTest, /app\.buttons\["novapharm\.country\.DZ"\]/);
  assert.match(appTest, /app\.navigationBars\["Algeria"\]/);
  assert.match(appTest, /novapharm\.country\.rights-status/);
  assert.match(appTest, /testSavedShortcutPersistsAcrossAppRelaunchAndCanBeDeleted/);
  assert.match(workflow, /xcodebuild test/);
  assert.match(workflow, /-only-testing:NovaPharmNativeUITests/);
  assert.match(workflow, /-parallel-testing-enabled NO/);
  assert.match(workflow, /CODE_SIGNING_ALLOWED=NO/);
  assert.doesNotMatch(appTest, /URLSession|http[s]?:\/\/|WKWebView|Cognito|client_secret|access_token/);
});


test("country directory reconciles accessibility-size search and worldwide coverage without granting rights", () => {
  const countryView = read("native/novapharm-intelligence-ios/App/NovaCountryDirectoryView.swift");
  const countryCatalog = read("native/novapharm-intelligence-ios/App/CountryCatalog.swift");
  assert.match(countryView, /@Environment\(\\\.dynamicTypeSize\) private var dynamicTypeSize/);
  assert.match(countryView, /if dynamicTypeSize\.isAccessibilitySize\s*\{/);
  assert.match(countryView, /TextField\("Search", text: \$searchText\)[\s\S]*?\.focused\(\$searchFocused\)[\s\S]*?\.onSubmit\s*\{\s*searchFocused = false\s*\}[\s\S]*?\.accessibilityIdentifier\("novapharm\.countries\.inline-search"\)/);
  assert.match(countryView, /\.pickerStyle\(\.menu\)[\s\S]*?else\s*\{[\s\S]*?\.pickerStyle\(\.segmented\)/);
  const extra = [...countryView.matchAll(/\("([A-Z]{2})", "/g)].map(m => m[1]);
  const original = [...countryCatalog.matchAll(/\.init\(iso2: "([A-Z]{2})"/g)].map(m => m[1]);
  assert.equal(extra.length, 149);
  assert.equal(original.length, 101);
  assert.equal(new Set([...extra, ...original]).size, 250);
  assert.match(countryView, /NovaCountryCatalog\.all\.count \+ Self\.worldwideExtension\.count/);
  assert.match(countryCatalog, /static let licensedSources = 0/);
  assert.match(countryCatalog, /static let liveNationalCountries = 0/);
  assert.match(countryView, /Backend adapter source candidate exists; not a live feed/);
});
