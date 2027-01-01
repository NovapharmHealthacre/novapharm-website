import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { statSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { type PortalArea, type PortalModule, portalModules, visiblePortalModules } from "@novapharm/portal-contracts";
import { type Browser, type BrowserContext, type BrowserType, type ConsoleMessage, chromium, type Page, type Response, webkit } from "playwright";
import { createOperationProfile, verifyNavigationSnapshot } from "./browser-operation-profile";
import { canReuseModulePage, pageReuseMode, runModulePageSequence } from "./browser-page-lifecycle";
import { runViewportBatches, viewportConcurrency, viewportScheduling } from "./viewport-batches";

type StoredBrowserState = Awaited<ReturnType<BrowserContext["storageState"]>>;
type AcceptanceViewport = Readonly<{ name: string; width: number; height: number }>;

const apiOrigin = process.env["PORTAL_API_BASE_URL"] ?? "http://127.0.0.1:4178";
const portalOrigin = process.env["PORTAL_BASE_URL"] ?? "http://127.0.0.1:4303";
const credentialPath = path.resolve(
  process.env["PORTAL_VISUAL_CREDENTIALS_PATH"] ?? "../../artifacts/portal-browser-runtime/credentials.json",
);
const artifactRoot = path.resolve(process.cwd(), process.env["PORTAL_BROWSER_ARTIFACT_ROOT"] ?? "../../artifacts/portal-browser");
const standaloneRoot = path.resolve(process.cwd(), ".next/standalone/apps/portal");
const viewports = [
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "desktop-1366", width: 1366, height: 768 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1600", width: 1600, height: 1000 },
  { name: "desktop-1920", width: 1920, height: 1080 },
  { name: "tablet-1024", width: 1024, height: 1366 },
  { name: "tablet-834", width: 834, height: 1194 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-430", width: 430, height: 932 },
  { name: "mobile-375", width: 375, height: 667 },
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-320", width: 320, height: 568 },
] as const;
const primaryViewport = viewports[0];
const ownerReferenceViewport = viewports[3];
const accessTypeByArea: Readonly<Record<PortalArea, "customer" | "employee" | "board" | "admin">> = {
  customer: "customer",
  employee: "employee",
  executive: "board",
  admin: "admin",
};
const destinationByArea: Readonly<Record<PortalArea, string>> = {
  customer: "/portal/dashboard/",
  employee: "/employee/dashboard/",
  executive: "/portal/executive-platform/",
  admin: "/admin/dashboard/",
};
const areas = Object.freeze(["customer", "employee", "executive", "admin"] as const satisfies readonly PortalArea[]);
const interactionOnly = process.env["PORTAL_BROWSER_INTERACTIONS_ONLY"] === "true";

interface Finding {
  readonly engine: string;
  readonly viewport: string;
  readonly route: string;
  readonly type: string;
  readonly detail: string;
}

const credentials = JSON.parse(await fs.readFile(credentialPath, "utf8")) as { username?: string; password?: string };
if (!credentials.username || !credentials.password) throw new Error("Protected synthetic portal credentials are incomplete.");
if ((statSync(credentialPath).mode & 0o077) !== 0) throw new Error("Synthetic portal credentials must remain owner-only.");

let portalProcess: ChildProcess | undefined;
let portalOutput = "";
const operationProfile = createOperationProfile();
let screenshots = 0;
let axeRuns = 0;
const findings: Finding[] = [];
const visualEvidence: Array<{ label: string; fontFamily: string; canvas: string; ink: string; reducedMotion: boolean; images: number; missingAlt: number }> = [];

async function waitForResponse(url: string, expectedStatus = 200): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (portalProcess?.exitCode !== null && portalProcess?.exitCode !== undefined) {
      throw new Error(`The portal server exited before acceptance began.\n${portalOutput}`);
    }
    try {
      const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(1_000) });
      if (response.status === expectedStatus) return;
    } catch {
      // The isolated validation service is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`The validation service did not become ready: ${url}\n${portalOutput}`);
}

async function startPortal(): Promise<void> {
  await waitForResponse(`${apiOrigin}/api/health/live`);
  if (process.env["PORTAL_BASE_URL"]) {
    await waitForResponse(portalOrigin);
    return;
  }
  await fs.access(path.join(standaloneRoot, "server.js"));
  portalProcess = spawn(process.execPath, ["server.js"], {
    cwd: standaloneRoot,
    env: {
      ...process.env,
      HOSTNAME: "127.0.0.1",
      PORT: "4303",
      INTERNAL_API_ORIGIN: apiOrigin,
      PUBLIC_API_ORIGIN: apiOrigin,
      PORTAL_ORIGIN: portalOrigin,
      PORTAL_VALIDATION_MODE: "true",
      NEXT_PUBLIC_ENTRA_LOGIN_ENABLED: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  portalProcess.stdout?.on("data", (chunk) => { portalOutput += String(chunk); });
  portalProcess.stderr?.on("data", (chunk) => { portalOutput += String(chunk); });
  await waitForResponse(portalOrigin);
}

function contextOptions(viewport: AcceptanceViewport = primaryViewport, storageState?: StoredBrowserState) {
  const base = {
    baseURL: portalOrigin,
    viewport: { width: viewport.width, height: viewport.height },
    locale: "en-GB",
    reducedMotion: "reduce" as const,
    colorScheme: "light" as const,
  };
  return storageState ? { ...base, storageState } : base;
}

async function login(browser: Browser, area: PortalArea): Promise<StoredBrowserState> {
  const context = await browser.newContext(contextOptions());
  try {
    const page = await context.newPage();
    await page.goto(portalOrigin, { waitUntil: "domcontentloaded" });
    const accessInput = page.locator(`input[name="accessType"][value="${accessTypeByArea[area]}"]`);
    await page.locator(".access-selector label").filter({ has: accessInput }).click();
    assert.equal(await accessInput.isChecked(), true);
    await page.getByLabel("Username or business email").fill(credentials.username as string);
    await page.getByLabel("Password", { exact: true }).fill(credentials.password as string);
    await Promise.all([
      page.waitForURL((url) => url.pathname === destinationByArea[area], { timeout: 20_000 }),
      page.getByRole("button", { name: "Sign in", exact: true }).click(),
    ]);
    await page.locator(".data-context").waitFor({ state: "visible" });
    assert.equal(await page.locator(".workflow-status").textContent(), "");
    return await context.storageState();
  } finally {
    await context.close();
  }
}

/**
 * Real Chromium/WebKit keyboard bypass, not a source-only assumption.
 * Anchor focus must transfer to the route's content region without
 * triggering credentials, navigation to a protected route or API mutations.
 */
async function verifyKeyboardBypass(page: Page, label: string, firstTab: boolean): Promise<void> {
  const bypass = page.getByRole("link", { name: "Skip to portal content" });
  assert.equal(await bypass.count(), 1, `${label}: one global skip link required`);
  if (firstTab) await page.keyboard.press("Tab");
  else await bypass.focus();
  assert.equal(await bypass.evaluate((el) => el === document.activeElement), true,
    `${label}: keyboard focus must reach the skip link`);
  // Keyboard focus may arrive before CSS has painted the reveal animation.
  // Wait for the *actual* computed geometry; this fails if the link remains
  // offscreen, hidden or clipped, rather than passing based on source CSS.
  await page.waitForFunction(() => {
    const link = document.querySelector<HTMLAnchorElement>(".portal-skip-link");
    if (!link || document.activeElement !== link) return false;
    const rect = link.getBoundingClientRect();
    const style = getComputedStyle(link);
    return rect.width >= 44 && rect.height >= 44 &&
      rect.left >= 0 && rect.top >= 0 &&
      rect.right <= innerWidth && rect.bottom <= innerHeight &&
      style.visibility === "visible" && Number(style.opacity) > 0.95;
  }, null, { timeout: 2500 });
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "portal-content",
    `${label}: Enter must move keyboard focus to the content region`);
  assert.equal(await page.locator("main").count(), 1,
    `${label}: preserve one semantic main landmark after skip navigation`);
}

async function verifyAuthenticationBoundaries(browser: Browser, engine: string): Promise<void> {
  const rejected = await fetch(`${portalOrigin}/admin/dashboard/`, { redirect: "manual" });
  assert.ok([307, 308].includes(rejected.status), `${engine}: protected route was not rejected before authentication`);
  const loginLocation = new URL(rejected.headers.get("location") ?? "/", portalOrigin);
  assert.equal(loginLocation.pathname, "/");
  assert.equal(loginLocation.search, "", `${engine}: protected paths must not be reflected into a login redirect`);

  const context = await browser.newContext(contextOptions());
  try {
    const page = await context.newPage();
    await page.goto(portalOrigin, { waitUntil: "domcontentloaded" });
    await verifyKeyboardBypass(page, `${engine} anonymous sign-in`, true);
    await page.getByLabel("Username or business email").fill(credentials.username as string);
    await page.getByLabel("Password", { exact: true }).fill("Synthetic-invalid-password-9!zQ");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByText("Invalid username or password.", { exact: true }).waitFor();
    assert.equal(await page.getByText("The string did not match the expected pattern.").count(), 0);
  } finally {
    await context.close();
  }
}

async function capture(page: Page, engine: string, viewport: string, name: string, fullPage: boolean): Promise<void> {
  const directory = path.join(artifactRoot, "screenshots", engine, viewport);
  await fs.mkdir(directory, { recursive: true });
  const screenshotPath = path.join(directory, `${name}.png`);
  // Chromium can intermittently reject a screenshot after a large visual
  // matrix. Keep exact screenshot coverage and fail if a bounded retry fails.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await operationProfile.measure("screenshot", () => page.screenshot({ path: screenshotPath, animations: "disabled", fullPage }));
      screenshots += 1;
      return;
    } catch (error) {
      const transientCaptureFailure = /Unable to capture screenshot/.test(String(error));
      if (!transientCaptureFailure || attempt === 3) throw error;
      console.warn(`${engine} ${viewport} ${name}: screenshot capture retry ${attempt}/3`);
      await page.waitForTimeout(attempt * 400);
    }
  }
}

async function settleAtViewportTop(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => {
    window.scrollTo(0, 0);
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

function axeDetail(violation: Readonly<{ help: string; nodes: readonly Readonly<{ target: readonly unknown[] }>[] }>): string {
  const targets = violation.nodes.map((node) => node.target.map(String).join(" ")).join(", ");
  return targets ? `${violation.help}: ${targets}` : violation.help;
}

async function inspectLayout(page: Page, label: string): Promise<void> {
  const layout = await operationProfile.measure("layout", () => page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
    probe.style.backgroundColor = "var(--np-color-canvas, rgb(1, 2, 3))";
    probe.style.color = "var(--np-color-label, rgb(1, 2, 3))";
    document.body.append(probe);
    const canvas = getComputedStyle(probe).backgroundColor;
    const ink = getComputedStyle(probe).color;
    probe.remove();
    return ({
    canvas, ink,
    fontFamily: getComputedStyle(document.body).fontFamily,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    images: document.images.length,
    missingAlt: [...document.images].filter(image => !image.hasAttribute("alt")).length,
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    layoutVersion: getComputedStyle(document.documentElement).getPropertyValue("--np-layout-contract").trim(),
    unboundedGrids: [...document.querySelectorAll(".metric-grid.np-hig-grid")].filter((grid) => {
      const bounds = grid.getBoundingClientRect();
      return bounds.width > 0 && (bounds.left < -2 || bounds.right > document.documentElement.clientWidth + 2);
    }).length,
    unboundedTables: [...document.querySelectorAll(".table-region.np-hig-table-region")].filter((region) => {
      const bounds = region.getBoundingClientRect();
      const computed = getComputedStyle(region);
      return bounds.width > 0 && (bounds.left < -2 || bounds.right > document.documentElement.clientWidth + 2 || !["auto", "scroll"].includes(computed.overflowX));
    }).length,
    blankMain: !(document.querySelector("main")?.textContent ?? "").trim(),
    brokenImages: [...document.images]
      .filter((image) => image.complete && image.naturalWidth === 0)
      .map((image) => image.currentSrc || image.src),
    rawError:
      document.body.innerText.includes("The string did not match the expected pattern") ||
      document.body.innerText.includes("Secure portal backend is not active on this static host yet") ||
      document.body.innerText.includes("Internal Server Error"),
    });
  }));
  visualEvidence.push({label, fontFamily:layout.fontFamily, canvas:layout.canvas, ink:layout.ink, reducedMotion:layout.reducedMotion, images:layout.images, missingAlt:layout.missingAlt});
  assert.equal(layout.canvas, "rgb(255, 255, 255)", `${label}: approved canvas colour`);
  assert.equal(layout.ink, "rgb(11, 11, 14)", `${label}: approved ink colour`);
  assert.match(layout.fontFamily, /apple-system|system-ui/i, `${label}: platform typography`);
  assert.equal(layout.reducedMotion, true, `${label}: reduced-motion preference`);
  assert.equal(layout.missingAlt, 0, `${label}: images without alt attributes`);
  assert.equal(layout.layoutVersion, "1", `${label}: shared Apple HIG layout CSS was not loaded`);
  assert.equal(layout.unboundedGrids, 0, `${label}: metrics grid extends outside the viewport`);
  assert.equal(layout.unboundedTables, 0, `${label}: data table is not bounded to its own scrolling region`);
  assert.equal(layout.blankMain, false, `${label}: main content is blank`);
  assert.ok(layout.documentWidth <= layout.viewportWidth + 1, `${label}: horizontal overflow (${layout.documentWidth} > ${layout.viewportWidth})`);
  assert.deepEqual(layout.brokenImages, [], `${label}: broken portal image`);
  assert.equal(layout.rawError, false, `${label}: raw technical error was shown`);
}

async function captureInteractionState(
  page: Page,
  engine: string,
  viewport: AcceptanceViewport,
  name: string,
): Promise<void> {
  await inspectLayout(page, `${engine} ${viewport.name} ${name}`);
  await capture(page, engine, viewport.name, name, true);
  const result = await operationProfile.measure("axe", () => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze());
  axeRuns += 1;
  for (const violation of result.violations.filter((item) => item.impact === "serious" || item.impact === "critical")) {
    findings.push({ engine, viewport: viewport.name, route: page.url(), type: `axe:${violation.id}`, detail: axeDetail(violation) });
  }
}

async function inspectModule(
  page: Page,
  engine: string,
  viewport: (typeof viewports)[number],
  module: PortalModule,
): Promise<void> {
  const consoleErrors: string[] = [];
  const failedResources: string[] = [];
  const onConsole = (message: ConsoleMessage) => { if (message.type() === "error") consoleErrors.push(message.text()); };
  const onError = (error: Error) => consoleErrors.push(error.message);
  const onResponse = (response: Response) => {
    if (response.status() >= 400 && !response.request().isNavigationRequest()) failedResources.push(`${response.status()} ${response.url()}`);
  };
  page.on("console", onConsole);
  page.on("pageerror", onError);
  page.on("response", onResponse);
  try {
    const response = await operationProfile.measure("navigation", () => page.goto(`${portalOrigin}${module.route}`, { waitUntil: "domcontentloaded", timeout: 30_000 }));
    assert.equal(response?.status(), 200, `${engine} ${module.route}: navigation failed`);
    assert.equal(page.url(), new URL(module.route, portalOrigin).href, `${engine} ${module.route}: unexpected document URL`);
    assert.match(response?.headers()["content-security-policy"] ?? "", /frame-ancestors 'none'/);
    assert.match(response?.headers()["x-robots-tag"] ?? "", /noindex/);
    // Retain the original strict visibility gate; report the failing scope without
    // logging rendered protected content, session details, query strings or screenshots.
    try {
      await page.locator(".data-context").waitFor({ state: "visible", timeout: 20_000 });
    } catch (error) {
      const actualPath = new URL(page.url()).pathname;
      throw new Error(
        `${engine} ${viewport.name} ${module.code} ${module.route}: data-context visibility failed (actual path: ${actualPath})`,
        { cause: error },
      );
    }
    if (module.code === "executive.nhs-data") {
      await page.getByRole("button", { name: "Filters", exact: true }).waitFor({ state: "visible", timeout: 20_000 });
    } else {
      await page.locator(".icon-command:not(:disabled)").waitFor({ state: "visible", timeout: 20_000 });
    }
    const expectedHeading = module.code === "executive.nhs-data" ? "Search a medicine" : module.code === "customer.dashboard" ? "Everything for your NovaPharm business." : module.code === "employee.dashboard" ? "One network. Clear decisions." : module.code === "employee.orders" ? "Telesales, without friction." : module.title;
    const [heading, workflowStatus, robots] = await Promise.all([
      page.locator("h1").textContent(),
      page.locator(".workflow-status").textContent(),
      page.locator('meta[name="robots"]').getAttribute("content"),
    ]);
    assert.equal(heading, expectedHeading);
    assert.equal(workflowStatus, "");
    assert.match(robots ?? "", /noindex/);
    if (module.code === "executive.nhs-data") {
      assert.equal(await page.locator('img[alt="PharmaScope"]').count(), 1);
      assert.match(await page.locator('img[alt="PharmaScope"]').getAttribute("src") ?? "", /pharmascope-logo-reverse\.svg/);
      assert.equal(await page.getByText("by NovaPharm Healthcare", { exact: true }).count(), 1);
      assert.equal(await page.getByText("Know where medicine is moving.", { exact: true }).count(), 0);
    } else {
      const isDistributionRoute = [
        "employee.dashboard", "employee.orders", "employee.warehouse",
      ].includes(module.code);
      if (isDistributionRoute) {
        assert.equal(await page.locator('img[alt="NovaPharm Distribution"]').count(), 1);
        assert.match(await page.locator('img[alt="NovaPharm Distribution"]').getAttribute("src") ?? "", /novapharm-distribution-logo\.svg/);
        assert.equal(await page.locator('img[alt="NovaPharm Healthcare"]').count(), 0);
      } else {
        assert.equal(await page.locator('img[alt="NovaPharm Healthcare"]').count(), 1);
        assert.match(await page.locator('img[alt="NovaPharm Healthcare"]').getAttribute("src") ?? "", /novapharm-healthcare-logo\.svg/);
        assert.equal(await page.locator('img[alt="NovaPharm Distribution"]').count(), 0);
      }
      if (module.code === "customer.dashboard") {
        assert.equal(await page.locator(".customer-editorial-packshots img").count(), 3);
        assert.equal(await page.locator(".customer-primary-nav a").count(), 6);
        assert.equal(await page.getByRole("navigation", { name: "Common customer tasks" }).count(), 1);
        await page.locator(".customer-editorial-hero h1").waitFor({ state: "visible" });
      }
    }
    if (module.area === "customer") {
      const primary = page.getByRole("navigation", { name: "Customer workspace primary navigation" });
      assert.equal(await primary.count(), 1, `${module.code}: primary navigation missing`);
      assert.equal(await primary.locator("a").count(), 6, `${module.code}: primary destinations missing`);
      if (module.code !== "customer.dashboard") {
        const related = page.getByRole("navigation", { name: "Related customer tasks" });
        assert.equal(await related.count(), 1, `${module.code}: related tasks missing`);
        assert.ok(await related.locator("a").count() >= 2, `${module.code}: missing related destinations`);
      }
      const destinations = ["customer.dashboard", "customer.products", "customer.orders", "customer.documents", "customer.account", "customer.support"].map((code) => {
        const entry = visiblePortalModules.find((candidate) => candidate.code === code);
        assert.ok(entry, `Missing canonical destination ${code}`);
        return { route: entry.route, current: module.code === code ? "page" : null };
      });
      const links = await operationProfile.measure("customer-navigation", () => primary.locator("a").evaluateAll((anchors) =>
        anchors.map((anchor) => ({ href: anchor.getAttribute("href"), current: anchor.getAttribute("aria-current") }))));
      verifyNavigationSnapshot(links, destinations, module.code);
    }
    // Authenticated account/help routes must allow the optional first-run
    // guidance to be replayed without granting a new role or loading records.
    if ([
      "customer.account", "customer.settings", "customer.support",
      "employee.administration", "executive.command-centre",
    ].includes(module.code)) {
      const disclosure = page.locator("details.account-access-help");
      assert.equal(await disclosure.count(), 1, `${module.code}: replayable account help missing`);
      const summary = disclosure.locator("summary");
      assert.equal(await summary.textContent(), "Review account access and onboarding");
      if (viewport.name === "desktop-1440") {
        await summary.focus();
        await page.keyboard.press("Enter");
        assert.equal(await disclosure.getAttribute("open"), "", "Keyboard Enter did not open account guidance");
        await page.getByText("Optional tips for your current workspace.", { exact: false }).waitFor({ state: "visible" });
      }
    }
    if (module.code === "customer.dashboard" && (viewport.name === "desktop-1440" || viewport.name === "mobile-390")) {
      await verifyKeyboardBypass(page, `${engine} ${viewport.name} authenticated customer dashboard`, true);
    }
    const expectedDataState = module.code === "executive.nhs-data" ? "No governed intelligence data loaded" : "Synthetic validation data";
    assert.equal(await page.getByText(expectedDataState, { exact: true }).count(), 1);
    await inspectLayout(page, `${engine} ${viewport.name} ${module.route}`);
    if (viewport.name === "desktop-1440") {
      // Inspect only CSS values, never account data, DOM contents or credentials.
      // This catches stylesheet extraction/cascade regressions before Axe's
      // final all-routes report, without weakening accessibility acceptance.
      const selected = page.locator(".workspace-sidebar nav a[aria-current='page']");
      if (await selected.count()) {
        const inkAndSurface = await selected.evaluate((link) => {
          const status = link.querySelector("small");
          return {
            background: getComputedStyle(link).backgroundColor,
            title: getComputedStyle(link).color,
            status: status ? getComputedStyle(status).color : null,
          };
        });
        assert.deepEqual(inkAndSurface, {
          background: "rgb(248, 247, 243)",
          title: "rgb(11, 11, 14)",
          status: "rgb(11, 11, 14)",
        }, `${module.route}: accessible active sidebar palette changed`);
      }
    }
    assert.deepEqual(failedResources, [], `${engine} ${module.route}: failed subresources`);
    assert.deepEqual(consoleErrors, [], `${engine} ${module.route}: console errors`);

    const keyViewport = viewport.name === "desktop-1440" || viewport.name === "mobile-390";
    await capture(page, engine, viewport.name, module.code, keyViewport);
    if (keyViewport) {
      const result = await operationProfile.measure("axe", () => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze());
      axeRuns += 1;
      for (const violation of result.violations.filter((item) => item.impact === "serious" || item.impact === "critical")) {
        findings.push({ engine, viewport: viewport.name, route: module.route, type: `axe:${violation.id}`, detail: axeDetail(violation) });
      }
    }
    // Also observe late resource/console failures during screenshot and Axe.
    assert.deepEqual(failedResources, [], `${engine} ${module.route}: failed subresources after evidence capture`);
    assert.deepEqual(consoleErrors, [], `${engine} ${module.route}: console errors after evidence capture`);
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onError);
    page.off("response", onResponse);
  }
}

async function inspectSystemPage(
  context: BrowserContext,
  engine: string,
  viewport: (typeof viewports)[number],
  route: string,
  expectedStatus: number,
  expectedH1: string,
  name: string,
): Promise<void> {
  const page = await operationProfile.measure("page-open", () => context.newPage());
  try {
    const response = await operationProfile.measure("navigation", () => page.goto(`${portalOrigin}${route}`, { waitUntil: "domcontentloaded" }));
    assert.equal(response?.status(), expectedStatus);
    await page.getByRole("heading", { level: 1, name: expectedH1 }).waitFor();
    assert.match(response?.headers()["x-robots-tag"] ?? "", /noindex/);
    await inspectLayout(page, `${engine} ${viewport.name} ${route}`);
    const keyViewport = viewport.name === "desktop-1440" || viewport.name === "mobile-390";
    await capture(page, engine, viewport.name, name, keyViewport);
    if (keyViewport) {
      const result = await operationProfile.measure("axe", () => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze());
      axeRuns += 1;
      for (const violation of result.violations.filter((item) => item.impact === "serious" || item.impact === "critical")) {
        findings.push({ engine, viewport: viewport.name, route, type: `axe:${violation.id}`, detail: axeDetail(violation) });
      }
    }
  } finally {
    await operationProfile.measure("page-close", () => page.close());
  }
}

async function verifyInteractions(browser: Browser, engine: string, states: ReadonlyMap<PortalArea, StoredBrowserState>): Promise<void> {
  const mobileViewport = { name: "mobile-390", width: 390, height: 844 };
  const employeeContext = await browser.newContext(contextOptions(mobileViewport, states.get("employee")));
  try {
    const page = await employeeContext.newPage();
    await page.goto(`${portalOrigin}/employee/dashboard/`, { waitUntil: "domcontentloaded" });
    await page.locator(".data-context").waitFor();
    // The new text-first employee header replaces the legacy icon-driven drawer.
    // All 13 governed employee routes must remain keyboard-accessible on mobile.
    await page.getByRole("navigation", { name: "Employee distribution navigation" }).waitFor();
    assert.equal(await page.locator(".distribution-employee-all a").count(), 13,
      engine + ": all 13 employee workspaces must remain accessible");
    await page.getByRole("link", { name: "Telesales", exact: true }).waitFor();
    await page.getByLabel("Search authorised records").fill("Nutraxin");
    await page.locator('.portal-search > button[type="submit"]').click();
    // The results panel opens before the async authorised search completes.
    // Wait for a genuine seeded product link, not merely the empty panel shell.
    await page.locator(".search-results a").first().waitFor({ state: "visible", timeout: 15_000 });
    assert.ok(await page.locator(".search-results a").count() > 0, `${engine}: authorised search returned no seeded products`);
    assert.equal(await page.locator('.portal-search > button[type="submit"]').getAttribute("aria-expanded"), "true",
      `${engine}: open search popup must expose expanded state`);
    await captureInteractionState(page, engine, mobileViewport, "interaction.search-results");

    // A keyboard user can dismiss results from an actual result link.
    await page.locator(".search-results a").first().focus();
    await page.keyboard.press("Escape");
    await page.locator(".search-results").waitFor({ state: "detached" });
    assert.equal(await page.locator('.portal-search > button[type="submit"]').getAttribute("aria-expanded"), "false",
      `${engine}: Escape must collapse the search popup`);
    assert.equal(await page.getByLabel("Search authorised records").inputValue(), "",
      `${engine}: Escape must clear the previous authorised search`);
    assert.equal(await page.getByLabel("Search authorised records").evaluate((node) => node === document.activeElement),
      true, `${engine}: Escape must restore focus to the search input`);

    // The close button uses the same focus-safe cancellation contract.
    await page.getByLabel("Search authorised records").fill("Nutraxin");
    await page.locator('.portal-search > button[type="submit"]').click();
    await page.locator(".search-results a").first().waitFor({ state: "visible", timeout: 15_000 });
    await page.getByRole("button", { name: "Close search results" }).click();
    await page.locator(".search-results").waitFor({ state: "detached" });
    assert.equal(await page.getByLabel("Search authorised records").evaluate((node) => node === document.activeElement),
      true, `${engine}: close button must return focus to search`);

    await page.getByLabel("Search authorised records").fill("no-authorised-record-matches-this-query");
    await page.locator('.portal-search > button[type="submit"]').click();
    // Require the API success announcement, not a transient empty-state render.
    await page.getByText("0 authorised records found.", { exact: true }).waitFor();
    await page.getByText("No authorised records found in this scope.", { exact: true }).waitFor();
    await captureInteractionState(page, engine, mobileViewport, "interaction.empty-search");
  } finally {
    await employeeContext.close();
  }

  const desktopViewport = viewports[0];
  const loadingContext = await browser.newContext(contextOptions(desktopViewport, states.get("customer")));
  try {
    const page = await loadingContext.newPage();
    let releaseSession!: () => void;
    const sessionGate = new Promise<void>((resolve) => { releaseSession = resolve; });
    await page.route("**/gateway/portal/session", async (route) => {
      await sessionGate;
      await route.continue();
    });
    await page.goto(`${portalOrigin}/portal/dashboard/`, { waitUntil: "domcontentloaded" });
    await page.locator(".loading-state").waitFor();
    await captureInteractionState(page, engine, desktopViewport, "interaction.loading");
    releaseSession();
    await page.locator(".data-context").waitFor();
  } finally {
    await loadingContext.close();
  }

  const deniedContext = await browser.newContext(contextOptions(desktopViewport, states.get("customer")));
  try {
    const page = await deniedContext.newPage();
    await page.route("**/gateway/portal/session", async (route) => {
      const response = await route.fetch();
      const payload = await response.json() as { user: Readonly<{ accessScopes: readonly string[]; [key: string]: unknown }> };
      await route.fulfill({ response, json: { user: { ...payload.user, accessScopes: ["customer"] } } });
    });
    await page.goto(`${portalOrigin}/admin/dashboard/`, { waitUntil: "domcontentloaded" });
    await page.getByText("This identity is not authorised for the requested workspace.", { exact: true }).waitFor();
    await captureInteractionState(page, engine, desktopViewport, "interaction.access-denied");
  } finally {
    await deniedContext.close();
  }

  const customerContext = await browser.newContext(contextOptions(desktopViewport, states.get("customer")));
  try {
    const page = await customerContext.newPage();
    await page.goto(`${portalOrigin}/portal/support/`, { waitUntil: "domcontentloaded" });
    await page.locator(".data-context").waitFor();
    assert.equal(await page.locator(".available-actions").count(), 0, `${engine}: informational module exposed a write panel`);
    assert.equal(
      await page.locator(".data-context").getByText("Read only", { exact: true }).count(),
      1,
      `${engine}: informational module did not state its read-only boundary`,
    );
    await captureInteractionState(page, engine, desktopViewport, "interaction.read-only");

    await page.goto(`${portalOrigin}/portal/change-password/`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("Current temporary password").fill(credentials.password as string);
    await page.getByLabel("New password", { exact: true }).fill("Synthetic-New-Password-47!Alpha");
    await page.getByLabel("Confirm new password").fill("Synthetic-New-Password-47!Beta");
    await page.getByRole("button", { name: "Update password" }).click();
    await page.getByText("The new password and confirmation do not match.", { exact: true }).waitFor();
    await captureInteractionState(page, engine, desktopViewport, "interaction.password-error");

    await page.goto(`${portalOrigin}/portal/dashboard/`, { waitUntil: "domcontentloaded" });
    await page.locator(".data-context").waitFor();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    const rejected = await page.goto(`${portalOrigin}/portal/dashboard/`, { waitUntil: "domcontentloaded" });
    assert.equal(new URL(rejected?.url() ?? portalOrigin).pathname, "/", `${engine}: logout did not reject the protected route`);
    await captureInteractionState(page, engine, desktopViewport, "interaction.session-ended");
  } finally {
    await customerContext.close();
  }

  const expiredContext = await browser.newContext(contextOptions(desktopViewport, states.get("employee")));
  try {
    const page = await expiredContext.newPage();
    await page.route("**/gateway/portal/session", async (route) => {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Authentication required." }) });
    });
    await page.goto(`${portalOrigin}/employee/dashboard/`, { waitUntil: "domcontentloaded" });
    await page.waitForURL((url) => url.pathname === "/");
    await captureInteractionState(page, engine, desktopViewport, "interaction.session-expired");
  } finally {
    await expiredContext.close();
  }

  const boardContext = await browser.newContext(contextOptions(desktopViewport, states.get("executive")));
  try {
    const page = await boardContext.newPage();
    await page.goto(`${portalOrigin}/portal/executive-platform/medicines-intelligence/`, { waitUntil: "domcontentloaded" });
    await page.getByText("No governed intelligence data loaded", { exact: true }).waitFor();
    await page.getByRole("heading", { level: 1, name: "Search a medicine" }).waitFor();
    assert.equal(await page.getByText("Analysis mode", { exact: true }).count(), 0, `${engine}: decorative analysis modes reappeared`);
    await page.keyboard.press("Control+k");
    assert.equal(await page.getByLabel("Medicine name, brand or code").evaluate((element) => element === document.activeElement), true, `${engine}: Ctrl+K must focus the medicine search`);
    await page.keyboard.press("Escape");
    assert.equal(await page.getByLabel("Medicine name, brand or code").getAttribute("aria-keyshortcuts"), "Meta+K Control+K");
    await page.getByLabel("Medicine name, brand or code").fill("Apixaban");
    await page.locator(".medicine-search-workspace").getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("This search environment has no current medicine identities loaded. Results remain unavailable until source approval and ingestion.", { exact: true }).waitFor();
    await captureInteractionState(page, engine, desktopViewport, "interaction.medicines-empty-search");

    const validationMedicineId = "medicine-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    let evidenceState: "available" | "held" | "corrected" | "revoked" = "available";
    let releaseHoldResponse = () => {};
    const holdResponse = new Promise<void>((resolve) => { releaseHoldResponse = resolve; });
    await page.route("**/gateway/enterprise/medicines/**", async (route) => {
      const requestUrl = new URL(route.request().url());
      if (requestUrl.pathname.endsWith("/analytics") && evidenceState === "revoked") {
        await route.fulfill({ status: 403, json: { error: "Access to these observations has been withdrawn." } });
        return;
      }
      if (requestUrl.pathname.endsWith("/analytics") && evidenceState === "held") {
        await holdResponse;
        await route.fulfill({ status: 200, json: {
          query: { dataset: "epd", metric: "items", page: 1, pageSize: 50, sortBy: "items", sortDirection: "desc" },
          source: "Repository validation fixture", sourcePeriods: [], dataState: "source_not_ingested",
          rows: [], series: [], limitations: ["Fixture publisher correction pending."],
          pagination: { page: 1, pageSize: 50, totalRows: 0, totalPages: 0 },
          reconciliation: { applicable: false, tableTotal: null, seriesTotal: null, reconciles: null },
        } });
        return;
      }
      const response = requestUrl.pathname.endsWith("/search") ? {
        query: "Repository validation medicine", source: "Repository validation fixture", sourcePeriod: "2026-06", catalogueState: "current_repository_identities_present", demandFactsIncluded: false,
        results: [{ medicineId: validationMedicineId, canonicalName: "Repository validation medicine", presentationCode: "0208020Z0AAACAC", productName: "Validation medicine", productCode: "0208020Z0AA", chemicalSubstance: "Validation substance", chemicalSubstanceCode: "0208020Z0", identityStatus: "bnf_current_identity_only" }],
        dataFreshness: "2026-08-24T00:00:00.000Z",
        pagination: { page: Number(requestUrl.searchParams.get("page") || 1), pageSize: Number(requestUrl.searchParams.get("limit") || 30), totalRows: 1, totalPages: 1 },
      } : requestUrl.pathname.endsWith("/analytics") ? {
        query: { dataset: "epd", metric: "items", page: 1, pageSize: 50, sortBy: requestUrl.searchParams.get("sortBy") || "month_key", sortDirection: requestUrl.searchParams.get("sortDirection") || "desc" }, source: "Repository validation fixture", sourcePeriods: ["2026-06"], dataState: "accepted_facts",
        rows: [{ month_key: "2026-06", medicine_id: validationMedicineId, canonical_name: "Repository validation medicine", practice_code: "A00001", practice_name: "Repository validation practice", practice_postcode: "SW1A 2AA", icb_code: "Q00", icb_name: "Repository validation ICB", region_code: "Y00", region_name: "Repository validation region", items: 12, quantity: 24, nic: 36, actual_cost: 30, registered_population: 1200, metric_value: 12 }],
        series: [{ month_key: "2026-06", items: 12, quantity: 24, nic: 36, actual_cost: 30, metric_value: 12 }],
        summary: { totalItems: 12, totalQuantity: 24, totalNic: 36, totalActualCost: 30, practiceCount: 1, geographyCount: 1, latestItemsPer1000: 10, firstMonth: "2026-06", latestMonth: "2026-06", sourceCutoffAt: "2026-07-31T00:00:00.000Z" },
        breakdowns: {
          geographies: [{ code: "Q00", name: "Repository validation ICB", items: 12, quantity: 24, nic: 36, actual_cost: 30, selected_metric: 12 }],
          presentations: [{ medicine_id: validationMedicineId, canonical_name: "Repository validation medicine", items: 12, quantity: 24, nic: 36, actual_cost: 30, selected_metric: 12 }],
          practices: [{ practice_code: "A00001", practice_name: "Repository validation practice", practice_postcode: "SW1A 2AA", icb_code: "Q00", icb_name: "Repository validation ICB", items: 12, quantity: 24, nic: 36, actual_cost: 30, selected_metric: 12 }],
        },
        pagination: { page: 1, pageSize: 50, totalRows: 1, totalPages: 1 }, reconciliation: { applicable: true, tableTotal: 12, seriesTotal: 12, reconciles: true, seriesTruncated: false },
        limitations: ["Repository validation fixture only; no production fact is asserted."],
      } : {
        medicine: { medicineId: validationMedicineId, canonicalName: "Repository validation medicine", medicineLevel: "BNF_PRESENTATION", snomedCode: null, dmDStatus: "unverified", supplierName: null, formulation: null, route: null, strength: null, unitOfMeasure: null, validFrom: "2026-06-01", validTo: null, sourceId: "repository.validation", sourceLastSeenAt: "2026-08-24T00:00:00.000Z" },
        aliases: [], codeHistory: [], hierarchy: [{ code: "02", name: "Repository validation chapter", level: "2", validFrom: "2026-06-01", validTo: null }],
        analyticalAvailability: { epd: true, pca: false, scmd: false, forecast: false }, limitations: ["Repository validation fixture only; no production identity is asserted."],
      };
      if (requestUrl.pathname.endsWith("/analytics") && requestUrl.searchParams.get("startMonth") === "2026-05") {
        const evidence = response as Extract<typeof response, { series: { month_key: string }[] }>;
        const initialRow = evidence.rows[0];
        if (!initialRow) throw new Error("Expected accepted-facts validation fixture to contain an initial row.");
        const items = evidenceState === "corrected" ? 9 : 8;
        const previous = { ...initialRow, month_key: "2026-05", items, quantity: 16, nic: 24, actual_cost: 20, metric_value: items };
        evidence.rows = [previous, ...evidence.rows];
        evidence.series = [previous, ...evidence.series];
        evidence.sourcePeriods = ["2026-05", "2026-06"];
        evidence.summary = { ...evidence.summary, totalItems: 12 + items, totalQuantity: 40, totalNic: 60, totalActualCost: 50, firstMonth: "2026-05" };
        evidence.pagination = { ...evidence.pagination, totalRows: 2 };
        evidence.reconciliation = { ...evidence.reconciliation, tableTotal: 12 + items, seriesTotal: 12 + items };
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(response) });
    });
    await page.getByLabel("Medicine name, brand or code").fill("Repository validation medicine");
    await page.locator(".medicine-search-workspace").getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("button", { name: /Repository validation medicine/ }).click();
    await page.getByRole("heading", { level: 1, name: "Repository validation medicine" }).waitFor();
    await page.getByRole("heading", { name: "Examine accepted facts", exact: true }).waitFor();
    await page.getByRole("heading", { name: "Current BNF hierarchy", exact: true }).waitFor();
    assert.equal(await page.getByText("Repository validation chapter", { exact: true }).count(), 1, `${engine}: governed BNF hierarchy did not render`);
    const filterDisclosure = page.locator(".intelligence-filter-disclosure");
    assert.equal(await filterDisclosure.getAttribute("open"), null, `${engine}: optional analytical filters were not initially collapsed`);
    await filterDisclosure.getByText("Filters", { exact: true }).click();
    await page.getByLabel("Region").fill("Repository validation region");
    await page.getByRole("button", { name: "Reset filters", exact: true }).click();
    assert.equal(await page.getByLabel("Region").inputValue(), "", `${engine}: one-action filter reset did not clear the grouped filters`);
    await page.getByLabel("Table order").selectOption("items");
    await page.getByLabel("Sort direction").selectOption("desc");
    await page.getByLabel("Start month").fill("2026-06");
    await page.getByLabel("End month").fill("2026-06");
    await page.getByRole("button", { name: "Run governed query", exact: true }).click();
    await page.getByText("1 accepted analytical rows matched this query.", { exact: true }).waitFor();
    await page.getByText("Accepted analytical facts loaded", { exact: true }).waitFor();
    assert.equal(await page.getByText("No governed intelligence data loaded", { exact: true }).count(), 0, `${engine}: stale empty-source state remained after accepted analytics loaded`);
    await page.getByText("One accepted period is available", { exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "Accepted analytical rows", exact: true }).count(), 1, `${engine}: accepted analytical rows did not render`);
    await page.getByText(/Server-sorted by items \(desc\)/).waitFor();
    assert.equal(await page.getByText("999", { exact: true }).count(), 0, `${engine}: a validation-sample sentinel leaked into rendered analytics`);
    const evidenceGates = page.locator("details").filter({ hasText: "Regulatory, patent and SPC evidence" });
    assert.equal(await evidenceGates.getAttribute("open"), null, `${engine}: optional evidence gates were not initially collapsed`);
    await evidenceGates.getByText("Regulatory, patent and SPC evidence", { exact: true }).click();
    await page.getByText("Authority not connected", { exact: true }).waitFor();
    await page.getByText("Legal interpretation not activated", { exact: true }).waitFor();
    await page.setViewportSize({ width: ownerReferenceViewport.width, height: ownerReferenceViewport.height });
    await settleAtViewportTop(page);
    await inspectLayout(page, `${engine} ${ownerReferenceViewport.name} medicines-intelligence owner reference`);
    await capture(page, engine, ownerReferenceViewport.name, "interaction.medicines-analytics.viewport", false);
    await page.setViewportSize({ width: desktopViewport.width, height: desktopViewport.height });
    await settleAtViewportTop(page);
    await capture(page, engine, desktopViewport.name, "interaction.medicines-analytics.viewport", false);
    await page.setViewportSize({ width: mobileViewport.width, height: mobileViewport.height });
    await settleAtViewportTop(page);
    await inspectLayout(page, `${engine} ${mobileViewport.name} medicines-intelligence populated`);
    await capture(page, engine, mobileViewport.name, "interaction.medicines-analytics-mobile.viewport", false);
    await captureInteractionState(page, engine, mobileViewport, "interaction.medicines-analytics-mobile");
    await page.setViewportSize({ width: desktopViewport.width, height: desktopViewport.height });
    await settleAtViewportTop(page);
    await captureInteractionState(page, engine, desktopViewport, "interaction.medicines-analytics");
    await page.getByLabel("Start month").fill("2026-05");
    const acceptedRowsHeading = page.getByRole("heading", { name: "Accepted analytical rows", exact: true });
    await acceptedRowsHeading.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Run governed query", exact: true }).click();
    await page.getByText("View 2 accepted monthly values in a table", { exact: true }).waitFor();
    await page.getByText("View 2 accepted monthly values in a table", { exact: true }).click();
    const trendData = page.getByRole("table", { name: "Accepted monthly items data from Repository validation fixture" });
    await trendData.getByRole("rowheader", { name: "2026-05" }).waitFor();
    await trendData.getByRole("rowheader", { name: "2026-06" }).waitFor();
    assert.equal(await trendData.locator("tbody tr").count(), 2, `${engine}: accepted trend table must match two source periods`);
    await page.getByText("Observed items range: 8 to 12", { exact: true }).waitFor();

    // A retry with the same filters must hide old observations while the
    // publisher correction is pending, then accept only the corrected reply.
    const runQuery = page.getByRole("button", { name: "Run governed query", exact: true });
    evidenceState = "held";
    try {
      await runQuery.click();
      await page.getByText("Loading accepted non-sample facts from the governed analytical boundary.", { exact: true }).waitFor();
      await acceptedRowsHeading.waitFor({ state: "hidden" });
      assert.equal(await page.getByText("Observed items range: 8 to 12", { exact: true }).count(), 0);
    } finally {
      releaseHoldResponse();
    }
    await page.getByText("The selected national source has not completed a governed non-sample ingest.", { exact: true }).waitFor();
    await page.getByText("This source has not completed a governed non-sample ingest.", { exact: true }).waitFor();
    assert.equal(await page.getByText("Observed items range: 8 to 12", { exact: true }).count(), 0);

    evidenceState = "corrected";
    await runQuery.click();
    await page.getByText("Observed items range: 9 to 12", { exact: true }).waitFor();
    await acceptedRowsHeading.waitFor();
    assert.equal(await page.getByText("Observed items range: 8 to 12", { exact: true }).count(), 0);

    evidenceState = "revoked";
    await runQuery.click();
    await page.getByText("Access to these observations has been withdrawn.", { exact: true }).waitFor();
    await acceptedRowsHeading.waitFor({ state: "hidden" });
    assert.equal(await page.getByText("Observed items range: 9 to 12", { exact: true }).count(), 0);

    await page.unroute("**/gateway/enterprise/medicines/**");

    const intelligenceViews = [
      ["geography", "Pharmacy geography"],
      ["prescribers", "Prescriber intelligence"],
      ["pharmacies", "Pharmacy geography"],
      ["forecasts", "Forecasts"],
      ["opportunities", "Commercial opportunities"],
      ["campaigns", "Campaigns"],
      ["data-sources", "Data sources and quality"],
    ] as const;
    for (const [subview, heading] of intelligenceViews) {
      const response = await page.goto(`${portalOrigin}/portal/executive-platform/medicines-intelligence/${subview}/`, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200, `${engine}: Medicines Intelligence ${subview} did not resolve`);
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
      assert.equal(await page.locator(`.intelligence-local-nav a[href$="/${subview}/"][aria-current="page"]`).count(), 1);
      if (subview === "geography") {
        const atlas = page.getByRole("region", { name: "NovaPharm Atlas" });
        const review = atlas.getByRole("group", { name: /Evidence review checklist/ });
        const progress = atlas.getByRole("progressbar", { name: "Local research review progress" });
        const market = atlas.getByRole("combobox", { name: "Select market" });
        const originalMarket = await market.inputValue();
        const otherMarket = await market.locator("option").evaluateAll((options, current) =>
          options.map((option) => (option as HTMLOptionElement).value).find((value) => value !== current), originalMarket,
        );
        assert.ok(otherMarket, `${engine}: Atlas must expose a second reference market`);
        assert.equal(await progress.getAttribute("value"), "0");
        await review.getByRole("checkbox").first().check();
        assert.equal(await progress.getAttribute("value"), "1");
        assert.ok(await atlas.getByText(/still require accepted evidence/).count());
        assert.equal(await atlas.getByText("Not verified", { exact: true }).count(), 4);
        await market.selectOption(otherMarket);
        assert.equal(await progress.getAttribute("value"), "0", `${engine}: research progress leaked across markets`);
        await market.selectOption(originalMarket);
        assert.equal(await progress.getAttribute("value"), "1", `${engine}: returning to a market lost its local review context`);
        await page.getByLabel("UK postcode").fill("SW1A 2AA");
        await page.getByRole("button", { name: "Find organisations", exact: true }).click();
        await page.getByText(/No governed postcode coordinate is available/).waitFor();
      }
      await inspectLayout(page, `${engine} medicines-intelligence ${subview}`);
    }
    await page.route("**/gateway/v1/intelligence/regulatory/us/fda-labels**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          query: "apixaban",
          sourceId: "us.fda.openfda-labels",
          publisher: "US Food and Drug Administration",
          jurisdiction: "United States",
          retrievedAt: "2026-11-09T09:00:00Z",
          recordType: "published-drug-label",
          dataState: "public_source_observations",
          records: [{
            recordId: "example-source-record",
            setId: "example-source-set",
            effectiveDate: "20261015",
            genericNames: ["Apixaban"],
            brandNames: ["Example label brand"],
            applicationNumbers: ["NDA012345"],
            productTypes: ["HUMAN PRESCRIPTION DRUG"],
          }],
          truncated: false,
          limitations: ["A source label record is not proof of marketing approval."],
        }),
      });
    });
    const regulatoryResponse = await page.goto(
      portalOrigin + "/portal/executive-platform/medicines-intelligence/regulatory-intelligence/",
      { waitUntil: "domcontentloaded" },
    );
    assert.equal(regulatoryResponse?.status(), 200, engine + ": Regulatory Intelligence route did not resolve");
    await page.getByRole("heading", { name: "Official drug-label records." }).waitFor();
    await page.getByLabel("Generic medicine name").fill("apixaban");
    await page.getByRole("button", { name: "Search FDA labels" }).click();
    await page.getByRole("heading", { name: "Observed source records" }).waitFor();
    await page.getByText("Example label brand", { exact: true }).waitFor();
    await page.getByText("A source label record is not proof of marketing approval.", { exact: true }).waitFor();
    await inspectLayout(page, engine + " medicines-intelligence us-regulatory-labels");
    await page.unroute("**/gateway/v1/intelligence/regulatory/us/fda-labels**");
    // The extended FDA explorer must function within the same board-only portal
    // without direct browser calls, patient-level FAERS records, or approval inferences.
    await page.route("**/gateway/v1/intelligence/regulatory/us/fda-evidence**", async (route) => {
      const kind = new URL(route.request().url()).searchParams.get("kind");
      if (kind === "recalls") {
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "FDA extended evidence research has not been activated." }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sourceId: "us.fda.openfda." + kind,
          publisher: "US Food and Drug Administration",
          jurisdiction: "US",
          query: "apixaban",
          retrievedAt: "2026-11-21T12:00:00.000Z",
          dataState: "public_source_observations",
          matchedCountReported: 9,
          records: kind === "adverse-events" ? [] : [{
            productNdc: "12345-678",
            genericName: "APIXABAN",
            labelerName: "Example labeler",
            packageNdcs: ["12345-678-90"]
          }],
          limitations: [
            "Research-only public source observation. No commercial, clinical or production data admission.",
            "NDC listing is not FDA approval; FAERS reports do not establish causality."
          ],
          sourceDocumentation: "https://open.fda.gov/apis/drug/ndc/"
        })
      });
    });
    await page.getByLabel("FDA dataset", { exact: true }).selectOption("ndc");
    await page.getByLabel("Medicine name for additional FDA datasets").fill("apixaban");
    await page.getByRole("button", { name: "Search FDA evidence" }).click();
    await page.getByText("12345-678", { exact: true }).waitFor();
    await page.getByText("Example labeler", { exact: true }).waitFor();
    await page.getByLabel("FDA dataset", { exact: true }).selectOption("adverse-events");
    await page.getByRole("button", { name: "Search FDA evidence" }).click();
    await page.getByText(/Source matching records: 9\. Displayed: 0\./).waitFor();
    await page.getByText(/FAERS totals represent reports, not event rates or causation/).waitFor();
    await page.getByLabel("FDA dataset", { exact: true }).selectOption("recalls");
    await page.getByRole("button", { name: "Search FDA evidence" }).click();
    await page.getByText("FDA extended evidence research has not been activated.", { exact: true }).waitFor();
    await inspectLayout(page, engine + " medicines-intelligence us-fda-extended-evidence");
    await page.unroute("**/gateway/v1/intelligence/regulatory/us/fda-evidence**");


    const rejectedSubview = await page.goto(`${portalOrigin}/portal/executive-platform/medicines-intelligence/unapproved-view/`, { waitUntil: "domcontentloaded" });
    assert.equal(rejectedSubview?.status(), 404, `${engine}: unapproved Medicines Intelligence child route did not fail closed`);

    const hiddenModules = portalModules.filter((entry) => !entry.visibleInNavigation);
    // Keep the same authenticated executive context, but avoid reusing a
    // heavily navigated page for every denied route in WebKit.
    // Each dependency-blocked route MUST still return 404; no retries,
    // security bypasses or exception suppression are introduced.
    for (const [index, module] of hiddenModules.entries()) {
      const hiddenPage = await boardContext.newPage();
      try {
        const response = await hiddenPage.goto(`${portalOrigin}${module.route}`, { waitUntil: "domcontentloaded" });
        assert.equal(response?.status(), 404, `${engine}: dependency-blocked module resolved: ${module.code}`);
        await hiddenPage.getByRole("heading", { name: "Portal route not found" }).waitFor();
        if (index === 0) await captureInteractionState(hiddenPage, engine, desktopViewport, "interaction.hidden-module-not-found");
      } finally {
        await hiddenPage.close();
      }
    }
  } finally {
    await boardContext.close();
  }

  const boardMobileContext = await browser.newContext(contextOptions(mobileViewport, states.get("executive")));
  try {
    const page = await boardMobileContext.newPage();
    await page.goto(`${portalOrigin}/portal/executive-platform/medicines-intelligence/`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { level: 1, name: "Search a medicine" }).waitFor();
    // Mobile drawers are overlays, not off-screen keyboard destinations. A
    // closed drawer must leave the accessibility/Tab tree, and Escape must
    // return focus to the button that opened it (Chromium + WebKit).
    const medicineNav = page.locator("#medicines-navigation-panel");
    const contextPanel = page.locator("#medicines-context-panel");
    const navToggle = page.locator('button[aria-controls="medicines-navigation-panel"]');
    const filterToggle = page.locator('button[aria-controls="medicines-context-panel"]');
    assert.equal(await medicineNav.isVisible(), false, `${engine}: closed mobile navigation remains accessible`);
    assert.equal(await contextPanel.isVisible(), false, `${engine}: closed filters remain accessible`);
    assert.equal(await navToggle.getAttribute("aria-expanded"), "false");
    await navToggle.click();
    assert.equal(await navToggle.getAttribute("aria-expanded"), "true");
    assert.equal(await medicineNav.isVisible(), true);
    await page.waitForFunction(() => {
      const panel = document.getElementById("medicines-navigation-panel");
      return panel?.contains(document.activeElement) && document.activeElement?.textContent?.trim() === "Close navigation";
    });
    assert.equal(await medicineNav.getByRole("button", { name: "Close navigation", exact: true }).evaluate(
      (node) => node === document.activeElement), true, `${engine}: mobile navigation did not receive focus`);
    await page.keyboard.press("Shift+Tab");
    assert.equal(await medicineNav.evaluate((panel) => panel.contains(document.activeElement)), true,
      `${engine}: reverse Tab escaped the navigation drawer`);
    await page.keyboard.press("Escape");
    assert.equal(await navToggle.getAttribute("aria-expanded"), "false");
    await medicineNav.waitFor({ state: "hidden" });
    assert.equal(await medicineNav.isVisible(), false);
    assert.equal(await navToggle.evaluate((node) => node === document.activeElement), true,
      `${engine}: navigation Escape did not return focus`);
    await filterToggle.click();
    assert.equal(await filterToggle.getAttribute("aria-expanded"), "true");
    assert.equal(await contextPanel.isVisible(), true);
    await page.waitForFunction(() => {
      const panel = document.getElementById("medicines-context-panel");
      return panel?.contains(document.activeElement) && document.activeElement?.textContent?.trim() === "Close filters";
    });
    assert.equal(await contextPanel.getByRole("button", { name: "Close filters", exact: true }).evaluate(
      (node) => node === document.activeElement), true, `${engine}: filters did not receive focus`);
    await page.keyboard.press("Escape");
    assert.equal(await filterToggle.getAttribute("aria-expanded"), "false");
    await contextPanel.waitFor({ state: "hidden" });
    assert.equal(await contextPanel.isVisible(), false);
    assert.equal(await filterToggle.evaluate((node) => node === document.activeElement), true,
      `${engine}: filter Escape did not return focus`);
    await inspectLayout(page, `${engine} ${mobileViewport.name} medicines-intelligence`);
    const touchTargets = await page.locator(".intelligence-local-nav a:visible, .medicines-intelligence button:visible, .intelligence-query input:visible, .intelligence-query select:visible").evaluateAll((elements) => elements.map((element) => ({
      element: `${element.tagName.toLowerCase()}.${element.className || "unclassed"}`,
      label: (element.getAttribute("aria-label") || element.textContent || "").trim().slice(0, 80),
      height: element.getBoundingClientRect().height,
    })));
    const undersizedTargets = touchTargets.filter((target) => target.height < 44);
    assert.deepEqual(undersizedTargets, [], `${engine}: Medicines Intelligence touch targets below 44px: ${JSON.stringify(undersizedTargets)}`);
    await settleAtViewportTop(page);
    await capture(page, engine, mobileViewport.name, "interaction.medicines-mobile.viewport", false);
    await captureInteractionState(page, engine, mobileViewport, "interaction.medicines-mobile");
  } finally {
    await boardMobileContext.close();
  }
}

async function runEngine(engine: string, browserType: BrowserType): Promise<void> {
  // The matrix and the interaction suite share serialised, role-scoped test
  // sessions, not a long-lived browser process. WebKit can become unstable
  // after the complete responsive and accessibility sweep.
  const states = new Map<PortalArea, StoredBrowserState>();
  const browser = await browserType.launch({ headless: true });
  try {
    await operationProfile.measure("authentication", () => verifyAuthenticationBoundaries(browser, engine));
    for (const area of areas) states.set(area, await operationProfile.measure("authentication", () => login(browser, area)));

    // Ordinary viewports use isolated browser contexts with at most two in flight.
    // Keep keyboard-focus and Axe evidence viewports serial, and interactions
    // strictly after all matrix work. Local runs retain the serial default.
    const concurrency = viewportConcurrency(process.env);
    const scheduling = viewportScheduling(process.env);
    console.log(`${engine}: viewport matrix concurrency ${concurrency}, scheduler ${scheduling}, page reuse ${pageReuseMode(process.env)}`);
    await runViewportBatches(interactionOnly ? [] : viewports, concurrency,
      (viewport) => viewport.name === "desktop-1440" || viewport.name === "mobile-390",
      async (viewport) => {
      const viewportStartedAt = performance.now();
      const anonymous = await browser.newContext(contextOptions(viewport));
      try {
        await inspectSystemPage(anonymous, engine, viewport, "/", 200, "Welcome to NovaPharm.", "login");
      } finally {
        await anonymous.close();
      }

      for (const area of areas) {
        const context = await browser.newContext(contextOptions(viewport, states.get(area)));
        try {
          const modules = visiblePortalModules.filter((entry) => entry.area === area);
          const reuseMode = pageReuseMode(process.env);
          await runModulePageSequence(modules, {
            eligible: (module) => canReuseModulePage(reuseMode, engine, viewport.name, area, module),
            open: () => operationProfile.measure("page-open", () => context.newPage()),
            inspect: (page, module) => inspectModule(page, engine, viewport, module),
            clean: async (page) => !page.isClosed() && context.pages().length === 1 &&
              await page.evaluate(() => sessionStorage.length === 0 && window.name === "" && window.opener === null),
            close: (page) => operationProfile.measure("page-close", () => page.close()),
          });
          if (area === "customer") {
            await inspectSystemPage(context, engine, viewport, "/portal/change-password/", 200, "Replace your temporary password", "password-change");
          }
          if (area === "admin") {
            await inspectSystemPage(context, engine, viewport, "/acceptance-not-found/", 404, "Portal route not found", "not-found");
          }
        } finally {
          await context.close();
        }
      }
      console.log(`${engine}: completed ${viewport.name} in ${Math.round(performance.now() - viewportStartedAt)} ms`);
    }, scheduling);
  } finally {
    await browser.close();
  }

  // Start a fresh process for interaction acceptance without skipping any
  // viewport, role, route or interaction assertion. Reuse only the scoped
  // synthetic cookies captured by the login fixtures.
  const interactionStartedAt = performance.now();
  const interactionBrowser = await browserType.launch({ headless: true });
  try {
    await operationProfile.measure("interactions", () => verifyInteractions(interactionBrowser, engine, states));
    console.log(`${engine}: completed all authenticated interaction assertions in ${Math.round(performance.now() - interactionStartedAt)} ms`);
  } finally {
    await interactionBrowser.close();
  }
}

await fs.rm(artifactRoot, { recursive: true, force: true });
await fs.mkdir(artifactRoot, { recursive: true });
try {
  await startPortal();
  const engineCatalog = { chromium, webkit } as const;
  const selectedEngines = String(process.env["PORTAL_BROWSER_ENGINES"] ?? "chromium,webkit")
    .split(",")
    .map((value) => value.trim())
    .filter((value): value is keyof typeof engineCatalog => value in engineCatalog);
  if (!selectedEngines.length) throw new Error("At least one supported portal browser engine is required.");
  for (const engine of selectedEngines) await runEngine(engine, engineCatalog[engine]);
  const report = {
    generatedAt: new Date().toISOString(),
    candidate: "local standalone portal with isolated synthetic API",
    engines: selectedEngines,
    viewports,
    governedModuleCount: portalModules.length,
    visibleInformationalModuleCount: visiblePortalModules.length,
    screenshots,
    axeRuns,
    visualEvidence,
    operationProfile: operationProfile.summary(),
    visualEvidenceScope: "Rendered synthetic module checks; not independent live deployment or human image approval",
    seriousOrCriticalAccessibilityFindings: findings,
    data: "synthetic and non-confidential only",
    indexing: "disabled",
  };
  await fs.writeFile(path.join(artifactRoot, "report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await fs.writeFile(
    path.join(artifactRoot, "report.md"),
    `# Portal browser acceptance\n\n- Mode: ${interactionOnly ? "interactions only" : "full matrix"}\n- Governed modules: ${portalModules.length}\n- Visible informational modules: ${visiblePortalModules.length}\n- Dependency-blocked modules: ${portalModules.length - visiblePortalModules.length}\n- Engines: ${selectedEngines.join(", ")}\n- Viewports: ${interactionOnly ? 0 : viewports.length}\n- Screenshots: ${screenshots}\n- Axe runs: ${axeRuns}\n- Serious or critical findings: ${findings.length}\n- Data: synthetic and non-confidential only\n- Indexing: disabled\n`,
    "utf8",
  );
  assert.deepEqual(findings, [], `Serious or critical accessibility findings:\n${JSON.stringify(findings, null, 2)}`);
  console.log(`Portal browser acceptance passed: ${screenshots} screenshots, ${axeRuns} Axe runs, ${portalModules.length} governed modules (${visiblePortalModules.length} visible), ${selectedEngines.length} engine(s).`);
} finally {
  console.log("Portal browser operation profile (aggregate milliseconds, overlapping operations are not wall time): " + JSON.stringify(operationProfile.summary()));
  if (portalProcess && portalProcess.exitCode === null) {
    portalProcess.kill("SIGTERM");
    await Promise.race([
      new Promise<void>((resolve) => { portalProcess?.once("exit", () => resolve()); }),
      new Promise<void>((resolve) => setTimeout(resolve, 5_000)),
    ]);
  }
}
