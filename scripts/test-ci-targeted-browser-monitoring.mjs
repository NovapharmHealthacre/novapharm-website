import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const repo = new URL("../", import.meta.url);
const source = file => readFileSync(new URL(file, repo), "utf8");

test("owner-scoped routine acceptance and explicit full acceptance remain separate", () => {
  const browser = source(".github/workflows/browser-acceptance.yml");
  const routine = source(".github/workflows/routine-browser-acceptance.yml");
  assert.match(routine, /  pull_request:\n    paths-ignore:\n      - 'README\.md'\n      - 'CONTRIBUTING\.md'\n      - 'docs\/ci\/\*\*'\n      - '\.github\/ISSUE_TEMPLATE\/\*\*'/);
  assert.doesNotMatch(routine, /\n    paths:\n/);
  assert.doesNotMatch(browser, /^  pull_request:/m);
  assert.match(browser, /^  workflow_dispatch:/m);
  assert.match(browser, /engine: \[chromium, webkit\]/);
  assert.match(browser, /test "\$\{\{ needs\.secure-portal\.result \}\}" = success/);
  for (const job of ["public-applications", "secure-portal", "portal-lighthouse", "backend-workflows", "acceptance-gate"]) {
    assert.ok(browser.includes("  " + job + ":"), "Missing full manual browser job: " + job);
  }
  assert.match(browser, /application:\n          - corporate\n          - technology\n          - founder\n          - status/);
  assert.doesNotMatch(routine, /^\s+(?:public-applications|secure-portal|portal-lighthouse):/m);
  assert.doesNotMatch(routine, /needs\.(?:public-applications|secure-portal|portal-lighthouse)/);
  assert.doesNotMatch(routine, /portal:test:(?:browser|lighthouse)/);
  assert.match(routine, /^  backend-workflows:/m);
  assert.match(routine, /test "\$\{\{ needs\.backend-workflows\.result \}\}" = success/);
  assert.match(routine, /npm run test:browser-workflows/);
  assert.match(browser, /npm run portal:test:lighthouse/);
  assert.match(browser, /github\.event\.repository\.private/);
  assert.doesNotMatch(routine, /(?:pages|deployments|id-token|contents): write/);
  const gate = source(".github/workflows/novapharm-unified-ci-gate.yml");
  assert.match(gate, /^  pull_request:\s*$/m);
  assert.doesNotMatch(gate, /paths-ignore:/);
  assert.doesNotMatch(gate, /pull_request:\s*\n\s+paths:/);
  for (const context of [
    "Policy coverage and invariant verification",
    "Cross-estate regulated, AI, Google, Apple and native contracts",
  ]) assert.ok(gate.includes("name: " + context), "Protected check removed: " + context);
});

test("weekly latency audit remains read-only, no PR-triggered audit storm", () => {
  const workflow = source(".github/workflows/ci-latency-audit.yml");
  assert.match(workflow, /schedule:\s*\n\s+- cron: '17 6 \* \* 1'/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /pull_request:/);
  assert.match(workflow, /^  actions: read$/m);
  assert.match(workflow, /^  contents: read$/m);
  assert.doesNotMatch(workflow, /\b(?:actions|contents|deployments|pages|id-token): write\b/);
  const sampler = source("scripts/ci/ci-latency-audit.mjs");
  assert.match(sampler, /const byJob = /);
  assert.match(sampler, /failedOrTimedOut:/);
  assert.match(sampler, /Slowest individual jobs/);
});

test("portal retains full engine and viewport coverage with duration evidence", () => {
  const runner = source("apps/portal/test/browser-acceptance.ts");
  assert.match(runner, /const viewportStartedAt = performance\.now\(\)/);
  assert.match(runner, /const interactionStartedAt = performance\.now\(\)/);
  assert.match(runner, /runViewportBatches\(interactionOnly \? \[\] : viewports/);
  assert.match(runner, /for \(const area of areas\)/);
  assert.match(runner, /await operationProfile\.measure\("interactions", \(\) => verifyInteractions\(interactionBrowser, engine, states\)\)/);
  assert.match(runner, /Portal browser acceptance passed:/);
});


test("operation profiling keeps full capture, Axe and navigation evidence inside the existing runner", () => {
  const runner = source("apps/portal/test/browser-acceptance.ts");
  assert.match(runner, /operationProfile\.measure\("screenshot", \(\) => page\.screenshot\(/);
  assert.equal((runner.match(/operationProfile\.measure\("axe", \(\) => new AxeBuilder/g) ?? []).length, 3);
  assert.match(runner, /verifyNavigationSnapshot\(links, destinations, module\.code\)/);
  assert.match(runner, /operationProfile: operationProfile\.summary\(\)/);
  const profile = source("apps/portal/test/browser-operation-profile.ts");
  assert.match(profile, /throw error;/);
  assert.doesNotMatch(profile, /\bfetch\s*\(|process\.env|writeFile/);
});

test("page lifecycle candidate preserves role-scoped full document and independent evidence", () => {
  const runner = source("apps/portal/test/browser-acceptance.ts");
  const workflow = source(".github/workflows/browser-acceptance.yml");
  const helper = source("apps/portal/test/browser-page-lifecycle.ts");
  assert.match(workflow, /PORTAL_BROWSER_PAGE_REUSE: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.experimental_webkit_reuse == true && matrix\.engine == 'webkit' && 'bounded' \|\| 'fresh' \}\}/);
  assert.match(workflow, /experimental_webkit_reuse:\n\s+description:[^\n]+\n\s+required: false\n\s+type: boolean\n\s+default: false/);
  assert.match(workflow, /group: novapharm-full-browser-\$\{\{ github\.run_id \}\}/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(runner, /for \(const area of areas\)/);
  assert.match(runner, /await runModulePageSequence\(modules,/);
  assert.match(runner, /context\.newPage\(\)/);
  assert.match(runner, /sessionStorage\.length === 0 && window\.name === "" && window\.opener === null/);
  assert.match(runner, /page\.goto\(\x60\$\{portalOrigin\}\$\{module\.route\}\x60/);
  assert.match(runner, /page\.off\("console", onConsole\)/);
  assert.match(runner, /page\.off\("pageerror", onError\)/);
  assert.match(runner, /page\.off\("response", onResponse\)/);
  assert.match(helper, /uses >= 3/);
  assert.match(helper, /module\.writeCapability === "none_read_only"/);
  assert.match(helper, /module\.validationDataState === "synthetic_non_confidential_only"/);
  assert.match(helper, /"desktop-1280", "desktop-1440", "mobile-390", "mobile-320"/);
  assert.match(helper, /const value = env\["PORTAL_BROWSER_PAGE_REUSE"\] \?\? "fresh"/);
});

test("duplicate manual Apple URL job removed; separate source health and implementation coverage remain", () => {
  const hig = source(".github/workflows/apple-hig-cross-platform-detail.yml");
  const health = source(".github/workflows/apple-hig-210-link-health.yml");
  assert.doesNotMatch(hig, /remote-apple-link-audit|remote_check|HIG_VERIFY_LIVE_LINKS/);
  assert.match(hig, /^  source-contracts:/m);
  assert.doesNotMatch(hig, /^  public-html-sample:/m);
  const monitor = source(".github/workflows/apple-hig-public-post-deployment.yml");
  assert.match(monitor, /^  public-html-sample:/m);
  assert.match(monitor, /^  workflow_run:/m);
  assert.match(monitor, /^  workflow_dispatch:/m);
  assert.doesNotMatch(monitor, /^  pull_request:/m);
  assert.match(monitor, /github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(monitor, /github\.event\.workflow_run\.head_repository\.full_name == github\.repository/);
  assert.match(monitor, /ref: main\n\s+persist-credentials: false/);
  assert.match(monitor, /HIG_SAMPLE_PUBLIC_ORIGIN: '1'/);
  assert.match(monitor, /HIG_RENDER_PUBLIC_ORIGIN: '1'/);
  assert.doesNotMatch(monitor, /(?:pages|deployments|id-token|contents): write/);
  assert.match(health, /HIG_VERIFY_LIVE_LINKS: '1'/);
  assert.match(health, /^  schedule:/m);
  assert.match(health, /^  workflow_dispatch:/m);
});

test("consolidated medicine PR coverage preserves the unique analytics and both shared commands", () => {
  const primary = source(".github/workflows/intelligence-accepted-facts-sort.yml");
  const secondary = source(".github/workflows/intelligence-chart-evidence-acceptance.yml");
  for (const path of ["src/**", "apps/portal/**", "packages/**", "config/**", "scripts/**", "package.json", "package-lock.json", "pnpm-lock.yaml"]) {
    assert.ok(primary.includes("'" + path + "'"), "Missing conservative medicines scope: " + path);
  }
  assert.match(primary, /^  pull_request:/m);
  assert.match(primary, /^  workflow_dispatch:/m);
  assert.match(primary, /npm run test:medicines-intelligence/);
  for (const command of ["npm run portal:check", "npm run intelligence:requirements:validate"]) {
    assert.ok(primary.includes(command));
    assert.ok(secondary.includes(command));
  }
  assert.match(secondary, /^  workflow_dispatch:/m);
  assert.doesNotMatch(secondary, /^  pull_request:/m);
});
