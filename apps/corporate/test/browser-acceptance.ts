import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { type BrowserType, chromium, type Page, webkit } from "playwright";
import { articles } from "../data/articles";
import { corporatePages } from "../data/pages";
import { leadership, navigation } from "../data/site";

const productionOrigin = "https://novapharmhealthcare.com";
const artifactRoot = path.resolve(process.cwd(), "../../artifacts/corporate-browser");
const standaloneRoot = path.resolve(process.cwd(), ".next/standalone/apps/corporate");
const viewports = Object.freeze([
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "desktop-1366", width: 1366, height: 768 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1920", width: 1920, height: 1080 },
  { name: "tablet-1024", width: 1024, height: 1366 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-430", width: 430, height: 932 },
  { name: "mobile-375", width: 375, height: 667 },
  { name: "mobile-320", width: 320, height: 568 },
]);

const canonicalRoutes = Object.freeze([
  ...corporatePages.map((page) => page.slug ? `/${page.slug}/` : "/"),
  ...leadership.map((person) => `/leadership/${person.slug}/`),
  ...articles.map((article) => `/news-insights/${article.slug}/`),
]);
const routes = Object.freeze([...canonicalRoutes, "/acceptance-not-found/"]);

interface Finding {
  readonly engine: string;
  readonly viewport: string;
  readonly route: string;
  readonly type: string;
  readonly detail: string;
}

const findings: Finding[] = [];
let screenshots = 0;
let accessibilityRuns = 0;
let highDensityRuns = 0;
let noJavaScriptRuns = 0;
let serverProcess: ChildProcess | undefined;
let serverOutput = "";
let baseUrl = process.env.CORPORATE_BASE_URL ?? "";

function routeName(route: string): string {
  return route === "/" ? "home" : route.replace(/^\//, "").replace(/\/$/, "").replaceAll("/", "--");
}

async function reservePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Unable to reserve an acceptance-test port"));
        return;
      }
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

async function waitForServer(url: string): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (serverProcess?.exitCode !== null && serverProcess?.exitCode !== undefined) {
      throw new Error(`Corporate acceptance server exited early.\n${serverOutput}`);
    }
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status === 200) return;
    } catch {
      // The standalone server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Corporate acceptance server did not become ready.\n${serverOutput}`);
}

async function startServer(): Promise<void> {
  if (baseUrl) {
    await waitForServer(`${baseUrl}/`);
    return;
  }
  await fs.access(path.join(standaloneRoot, "server.js"));
  const port = await reservePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, ["server.js"], {
    cwd: standaloneRoot,
    env: {
      ...process.env,
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
      PUBLIC_INDEXABLE: "false",
      PORTAL_ORIGIN: "https://portal.example.invalid",
      NEXT_PUBLIC_API_ORIGIN: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  serverProcess.stdout?.on("data", (chunk) => { serverOutput += String(chunk); });
  serverProcess.stderr?.on("data", (chunk) => { serverOutput += String(chunk); });
  await waitForServer(`${baseUrl}/`);
}

async function scrollThroughPage(page: Page): Promise<void> {
  const dimensions = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    step: Math.max(400, Math.floor(window.innerHeight * 0.8)),
  }));
  for (let position = 0; position < dimensions.height; position += dimensions.step) {
    await page.evaluate((nextPosition) => window.scrollTo(0, nextPosition), position);
    await page.waitForTimeout(20);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(30);
}

async function waitForImages(page: Page, engine: string, route: string): Promise<void> {
  // Hidden responsive variants are intentionally not loaded at this viewport.
  // Continue asserting all broken visible images in verifyPage.
  const images = page.locator("img");
  for (let index = 0; index < await images.count(); index += 1) {
    const image = images.nth(index);
    const pendingVisibleImage = await image.evaluate((element) => {
      const img = element as HTMLImageElement;
      return !img.complete && img.getClientRects().length > 0 && getComputedStyle(img).visibility !== "hidden";
    });
    if (pendingVisibleImage) {
      await image.scrollIntoViewIfNeeded();
      await page.waitForTimeout(25);
    }
  }

  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    const complete = await page.evaluate(() => {
      for (const image of document.images) {
        if (image.getClientRects().length > 0 && getComputedStyle(image).visibility !== "hidden" && !image.complete) return false;
      }
      return true;
    });
    if (complete) return;
    await page.waitForTimeout(100);
  }
  const pending = await page.evaluate(() =>
    [...document.images]
      .filter((image) => image.getClientRects().length > 0 && getComputedStyle(image).visibility !== "hidden" && !image.complete)
      .slice(0, 8)
      .map((image) => image.currentSrc || image.src),
  );
  throw new Error(`${engine} ${route}: responsive images did not settle within the acceptance window: ${pending.join(" | ")}`);
}

async function verifyPage(page: Page, engine: string, viewport: (typeof viewports)[number], route: string): Promise<void> {
  const consoleErrors: string[] = [];
  const failedResources: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400 && !response.request().isNavigationRequest()) failedResources.push(`${response.status()} ${response.url()}`);
  });

  // WebKit can intermittently stall or report an internal navigation error
  // on a busy CI runner. Retry that navigation once; never skip the page
  // or any security, visual, keyboard or accessibility assertions.
  let response: Awaited<ReturnType<Page["goto"]>> = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
      break;
    } catch (error) {
      if (engine !== "webkit" || attempt === 1 || !(error instanceof Error) ||
          !(/Timeout.*exceeded/.test(error.message) ||
            /WebKit encountered an internal error/.test(error.message))) throw error;
      console.warn(`webkit: retrying transient navigation failure for ${viewport.name} ${route}`);
    }
  }
  assert.ok(response, `${engine} ${route}: no navigation response`);
  const expectedStatus = route === "/acceptance-not-found/" ? 404 : 200;
  assert.equal(response.status(), expectedStatus, `${engine} ${route}: unexpected response status`);
  assert.match(response.headers()["content-security-policy"] ?? "", /frame-ancestors 'none'/, `${engine} ${route}: missing CSP`);
  assert.equal(response.headers()["x-content-type-options"], "nosniff", `${engine} ${route}: missing nosniff`);
  assert.match(response.headers()["x-robots-tag"] ?? "", /noindex/, `${engine} ${route}: validation response is indexable`);

  await page.locator("main").waitFor({ state: "visible" });
  if (route === "/" && (viewport.name === "desktop-1440" || viewport.name === "mobile-390")) {
    // Real keyboard bypass: verify first Tab, visible focus and a focusable
    // main landmark in Chromium/WebKit without claiming live production proof.
    const bypass = page.getByRole("link", { name: "Skip to main content" });
    assert.equal(await bypass.count(), 1, `${engine} ${viewport.name}: missing corporate skip link`);
    await page.keyboard.press("Tab");
    assert.equal(await bypass.evaluate((el) => el === document.activeElement), true,
      `${engine} ${viewport.name}: first Tab must reach the skip link`);
    await page.waitForFunction(() => {
      const link = document.querySelector<HTMLAnchorElement>(".skip-link");
      if (!link || document.activeElement !== link) return false;
      const rect = link.getBoundingClientRect();
      const style = getComputedStyle(link);
      return rect.width >= 44 && rect.height >= 44 &&
        rect.left >= 0 && rect.top >= 0 &&
        rect.right <= innerWidth && rect.bottom <= innerHeight &&
        style.visibility === "visible" && Number(style.opacity) > 0.95;
    }, null, { timeout: 2500 });
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "main-content",
      `${engine} ${viewport.name}: Enter must move focus to main content`);
  }
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator("h1").count(), 1, `${engine} ${route}: expected exactly one H1`);
  const logo = page.locator('header img[alt="NovaPharm Healthcare"]');
  assert.equal(await logo.count(), 1, `${engine} ${route}: official header logo missing`);
  assert.match(await logo.getAttribute("src") ?? "", /novapharm-healthcare-logo\.svg$/, `${engine} ${route}: header must render the approved Healthcare SVG logo`);

  const navigationPresentation = await page.evaluate(() => {
    const header = document.querySelector("header.site-header");
    if (!header) return null;
    const styling = getComputedStyle(header);
    return { height: Math.round(header.getBoundingClientRect().height), background: styling.backgroundColor };
  });
  assert.equal(navigationPresentation?.height, 52, `${engine} ${viewport.name} ${route}: expected compact 52px Apple-style web navigation`);
  assert.equal(navigationPresentation?.background, "rgb(23, 23, 25)",
    `${engine} ${viewport.name} ${route}: expected dark charcoal navigation material`);
  if (viewport.width > 1300) {
    assert.equal(await page.locator("header .desktop-nav").isVisible(), true,
      `${engine} ${viewport.name} ${route}: desktop navigation missing`);
    if (route === "/" && viewport.name === "desktop-1440") {
      const navInk = await page.locator('header .desktop-nav > a[href="/about/"]').evaluate(
        (anchor) => getComputedStyle(anchor).color);
      assert.equal(navInk, "rgb(214, 214, 218)",
        `${engine}: editorial homepage desktop navigation must use legible light ink on charcoal`);
    }
  } else {
    assert.equal(await page.locator("header .mobile-menu summary").isVisible(), true,
      `${engine} ${viewport.name} ${route}: responsive navigation trigger missing`);
  }

  const keyViewport = viewport.name === "desktop-1440" || viewport.name === "mobile-390";
  if (keyViewport) {
    await scrollThroughPage(page);
    await waitForImages(page, engine, route);
  }
  if (route === "/capabilities/") {
    const title = page.locator(".ncap-hero h1");
    assert.equal((await title.innerText()).replace(/\s+/g, " ").trim(), "From evidence to access.",
      `${engine} ${viewport.name}: managed Capabilities still shows legacy hero`);
    assert.equal(await page.locator(".ncap-discipline").count(), 4,
      `${engine} ${viewport.name}: approved disciplines absent`);
    assert.equal(await page.locator(".ncap-earth h2").innerText(), "Start with one decision.",
      `${engine} ${viewport.name}: approved closing story missing`);
    assert.equal(await page.locator(".ncap-vial-illustration").count(), 1,
      `${engine} ${viewport.name}: approved pharmaceutical vial missing`);
    assert.equal(await page.locator(".ncap-earth-illustration").count(), 1,
      `${engine} ${viewport.name}: approved Earth missing`);
    const visual = await page.evaluate(() => {
      const grid = document.querySelector(".ncap-grid");
      const hero = document.querySelector(".ncap-hero h1");
      const vial = document.querySelector(".ncap-vial-illustration") as HTMLImageElement | null;
      const earth = document.querySelector(".ncap-earth-illustration") as HTMLImageElement | null;
      const stage = document.querySelector(".ncap-earth");
      return {
        columns: grid ? getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length : 0,
        headlineFont: hero ? getComputedStyle(hero).fontFamily : "",
        stageColor: stage ? getComputedStyle(stage).backgroundColor : "",
        vialLoaded: Boolean(vial?.complete && vial.naturalWidth > 100),
        earthLoaded: Boolean(earth?.complete && earth.naturalWidth > 100),
      };
    });
    const expectedColumns = viewport.width > 1200 ? 4 : viewport.width > 720 ? 2 : 1;
    assert.equal(visual.columns, expectedColumns,
      `${engine} ${viewport.name}: managed Capabilities responsive layout is wrong`);
    assert.match(visual.headlineFont, /-apple-system|BlinkMacSystemFont|Helvetica Neue/i,
      `${engine} ${viewport.name}: Capabilities was rendered with the old serif headings`);
    assert.equal(visual.stageColor, "rgb(7, 22, 37)",
      `${engine} ${viewport.name}: dark Earth section styling missing`);
    if (keyViewport) {
      assert.ok(visual.vialLoaded && visual.earthLoaded,
        `${engine} ${viewport.name}: approved editorial artwork failed to load`);
    }
  }

  const layout = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    blankMain: !(document.querySelector("main")?.textContent ?? "").trim(),
    brokenImages: [...document.images].filter((image) => image.complete && image.naturalWidth === 0).map((image) => image.currentSrc || image.src),
    passwordFields: document.querySelectorAll('input[type="password"]').length,
    rawTechnicalError: document.body.innerText.includes("The string did not match the expected pattern") || document.body.innerText.includes("Secure portal backend is not active on this static host yet"),
  }));
  assert.equal(layout.blankMain, false, `${engine} ${route}: main content is blank`);
  assert.ok(layout.documentWidth <= layout.viewportWidth + 1, `${engine} ${route}: horizontal overflow (${layout.documentWidth}px > ${layout.viewportWidth}px)`);
  assert.deepEqual(layout.brokenImages, [], `${engine} ${route}: broken image detected`);
  assert.equal(layout.passwordFields, 0, `${engine} ${route}: authentication field exposed by public app`);
  assert.equal(layout.rawTechnicalError, false, `${engine} ${route}: raw technical message exposed`);
  assert.deepEqual(failedResources, [], `${engine} ${route}: failed subresources`);
  const unexpectedErrors = expectedStatus === 404 ? consoleErrors.filter((message) => !message.includes("status of 404")) : consoleErrors;
  assert.deepEqual(unexpectedErrors, [], `${engine} ${route}: browser console errors`);

  if (expectedStatus === 200) {
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    assert.equal(canonical, `${productionOrigin}${route}`, `${engine} ${route}: canonical mismatch`);
    assert.ok(await page.locator('script[type="application/ld+json"]').count() >= 3, `${engine} ${route}: connected JSON-LD graph missing`);
  }

  const screenshotDirectory = path.join(artifactRoot, "screenshots", engine, viewport.name);
  await fs.mkdir(screenshotDirectory, { recursive: true });
  // Chromium's screenshot protocol can transiently fail on a very large
  // Next.js route while the CI renderer is under memory pressure. Retry the
  // SAME full-page/viewport capture, without weakening evidence or hiding the
  // ultimate failure. Other assertion errors still propagate normally.
  let screenshotCaptured = false;
  for (let attempt = 1; attempt <= 3 && !screenshotCaptured; attempt += 1) {
    try {
      await page.screenshot({
        path: path.join(screenshotDirectory, `${routeName(route)}.png`),
        animations: "disabled",
        fullPage: keyViewport,
        timeout: 20000,
      });
      screenshotCaptured = true;
    } catch (error) {
      // Screenshot timeouts are also transient on overloaded CI renderers.
      // Retry only the capture, never an accessibility/layout/security assertion.
      // Exhausting the three bounded attempts still fails the entire job.
      const reason = error instanceof Error ? error.message : String(error);
      const retriableCaptureFailure = /captureScreenshot|Unable to capture screenshot|page\.screenshot:\s*Timeout \d+ms exceeded/i.test(reason);
      if (attempt === 3 || !retriableCaptureFailure) throw error;
      console.warn(`${engine} ${viewport.name} ${route}: screenshot capture attempt ${attempt} failed (${reason.split("\n")[0]}); retrying the same capture`);
      await page.waitForTimeout(500 * attempt);
    }
  }
  assert.ok(screenshotCaptured, `${engine} ${route}: screenshot must be captured`);
  screenshots += 1;

  if (keyViewport) {
    // Image preloading can scroll to a lower anchor, and smooth scrolling can
    // leave the breadcrumb partially under the sticky header during Axe.
    // Restore the normal entry viewport without changing any accessibility rule.
    await page.evaluate(async () => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    assert.equal(await page.evaluate(() => window.scrollY), 0, `${engine} ${route}: accessibility entry viewport not restored`);
    if (route === "/news-insights/" && viewport.name === "mobile-390") {
      const home = page.locator('.breadcrumbs a[href="/"]');
      assert.equal(await home.count(), 1);
      const target = await home.evaluate(el => {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        // Inline the predicate so tsx does not serialize a Node-only function-name helper.
        const unobscured = [r.top + 2, r.top + r.height / 2, r.bottom - 2].every(y => {
          const hitElement = document.elementFromPoint(x, y);
          return hitElement !== null && el.contains(hitElement);
        });
        return { width: r.width, height: r.height, unobscured };
      });
      assert.ok(target.width >= 24 && target.height >= 44 && target.unobscured, `${engine} ${route}: Home breadcrumb touch target is clipped: ${JSON.stringify(target)}`);
    }
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    accessibilityRuns += 1;
    for (const violation of result.violations.filter((item) => item.impact === "serious" || item.impact === "critical")) {
      findings.push({ engine, viewport: viewport.name, route, type: `axe:${violation.id}`, detail: `${violation.help} | ${violation.nodes.map((node) => `${node.target.join(", ")}: ${node.failureSummary ?? "No detail"}`).join(" | ")}` });
    }
  }
}

async function verifyInteractions(page: Page, engine: string): Promise<void> {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });

  const banner = page.locator(".cookie-banner");
  await banner.waitFor({ state: "visible" });
  await banner.getByRole("button", { name: "Manage preferences" }).click();
  const dialog = page.getByRole("dialog", { name: "Cookie settings" });
  await dialog.waitFor({ state: "visible" });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Close cookie settings", `${engine}: cookie dialog did not receive focus`);
  await page.keyboard.press("Escape");
  await banner.waitFor({ state: "visible" });
  await page.locator("[data-cookie-manage]:focus").waitFor({ state: "attached", timeout: 5_000 });
  await banner.getByRole("button", { name: "Reject non-essential" }).click();
  await banner.waitFor({ state: "hidden" });
  const storedConsent = await page.evaluate(() => JSON.parse(localStorage.getItem("np_cookie_consent") ?? "null"));
  assert.deepEqual(storedConsent.categories, { necessary: true, preferences: false, analytics: false, marketing: false }, `${engine}: rejection was not preserved`);
  assert.equal(storedConsent.version, "2026-11-15-v1.3", `${engine}: consent must use the active shared schema`);
  assert.match(storedConsent.id, /^[a-f0-9-]{16,64}$/i, `${engine}: consent must carry a valid random record id`);
  assert.deepEqual(await page.context().cookies(), [], `${engine}: non-essential cookies were set after rejection`);
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await dialog.waitFor({ state: "visible" });
  await dialog.getByRole("button", { name: "Close cookie settings" }).click();
  await dialog.waitFor({ state: "hidden" });
  await expectHidden(banner, `${engine}: saved consent incorrectly reopened the banner`);

  const menu = page.locator("details.mobile-menu summary");
  assert.equal(await menu.getAttribute("aria-label"), "Open navigation", `${engine}: mobile menu is not labelled`);
  await menu.click();
  assert.equal(await page.locator("details.mobile-menu").getAttribute("open"), "", `${engine}: mobile menu did not open`);
  await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Company" }).click();
  await page.waitForURL(/\/about\/$/);
  assert.equal(await page.locator("details.mobile-menu").getAttribute("open"), null, `${engine}: mobile menu did not close after navigation`);

  // Desktop links must keep their ordinary browser destinations even when
  // pointer or keyboard focus has opened a preview directory.
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [section, destination] of [
    ["company", "/about/"], ["capabilities", "/capabilities/"],
    ["distribution", "/distribution/"], ["oncology", "/oncology/"],
    ["products", "/products/"], ["intelligence", "/technology/"],
  ]) {
    await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
    const trigger = page.locator(`header .desktop-nav > a[data-mega-trigger="${section}"]`);
    const panel = page.locator(`header [data-mega-panel="${section}"]`);
    await trigger.hover();
    await panel.waitFor({ state: "visible" });
    await trigger.click();
    await page.waitForURL(`${baseUrl}${destination}`);
    assert.equal(await page.locator("header.site-header.npd-header").count(), 1);
    assert.equal(await page.locator("footer.site-footer.npd-footer").count(), 1);
  }
  await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
  const companyTrigger = page.locator('header .desktop-nav > a[data-mega-trigger="company"]');
  const companyPanel = page.locator('header [data-mega-panel="company"]');
  await companyTrigger.focus();
  await companyTrigger.press("ArrowDown");
  await companyPanel.locator("a").first().waitFor({ state: "visible" });
  await companyPanel.locator("a:focus").waitFor({ state: "attached" });
  await page.keyboard.press("Escape");
  await companyPanel.waitFor({ state: "hidden" });
  assert.equal(await companyTrigger.evaluate((element) => document.activeElement === element), true);
  await companyTrigger.press("Enter");
  await page.waitForURL(`${baseUrl}/about/`);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto(`${baseUrl}/contact/`, { waitUntil: "domcontentloaded" });
  assert.equal(await page.getByRole("heading", { level: 1, name: "Let's talk." }).count(), 1, "approved contact hero missing");
  assert.equal(await page.getByRole("heading", { level: 2, name: "How can we help?" }).count(), 1, "approved form heading missing");
  assert.equal(await page.locator("footer.site-footer.npd-footer").count(), 1, "shared Contact footer missing");
  assert.equal(await page.locator("main footer").count(), 0, "Contact must not have a second footer");
  if (process.env.NOVAPHARM_MANAGED_CONTACT_VERIFIED === "true") {
    assert.equal(await page.locator("form.contact-form").count(), 1, "verified managed contact form required");
    await page.getByLabel("Full name").fill("Validation User");
    await page.getByLabel("Work email").fill("validation@example.com");
    await page.getByLabel("Company", { exact: true }).fill("Synthetic Validation Ltd");
    await page.getByLabel("Role or job title").fill("Validation Lead");
    await page.getByLabel("Country / region").fill("United Kingdom");
    await page.getByLabel("What is your enquiry about?").selectOption({ label: "General enquiry" });
    await page.getByLabel("Your message", { exact: true }).fill("Synthetic, non-confidential browser acceptance message for the corporate workflow.");
    await page.getByLabel(/I confirm this message contains/).check();
    await page.getByLabel(/I have read the business-enquiry privacy notice/).check();
    await page.getByRole("button", { name: "Send enquiry" }).click();
    const status = page.locator(".form-status-error");
    await status.waitFor({ state: "visible" });
    assert.match(await status.innerText(), /enquiry|service|received/i, "controlled managed failure must be presented");
    assert.equal(await page.getByRole("link", { name: "Use the verified corporate email route" }).count(), 1, "managed fallback missing");
  } else {
    assert.equal(await page.locator("form.contact-form").count(), 0, "unverified managed form forbidden");
    const draft = page.locator("form[data-email-enquiry-form]");
    assert.equal(await draft.count(), 1, "email-only fallback is missing");
    assert.equal(await draft.getAttribute("action"), "mailto:vishal@novapharmhealthcare.com", "draft cannot send to web API");
    assert.equal(await page.getByRole("button", { name: "Open email draft" }).count(), 1, "draft action missing");
    assert.match(await page.locator(".np-contact-reference-status").innerText(), /does not collect or transmit enquiry details/i, "public non-collection notice missing");
    assert.equal(await page.locator("input[name=role]").count(), 0, "public form must not imply managed submission");
  }
}

async function expectHidden(locator: ReturnType<Page["locator"]>, message: string): Promise<void> {
  assert.equal(await locator.isVisible(), false, message);
}

async function runEngine(name: string, browserType: BrowserType): Promise<void> {
  const browser = await browserType.launch({ headless: true });
  try {
    for (const viewport of viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        colorScheme: "light",
        reducedMotion: "reduce",
      });
      await context.addInitScript(() => {
        localStorage.setItem("np_cookie_consent", JSON.stringify({
          version: "2026-11-15-v1.3",
          categories: { necessary: true, preferences: false, analytics: false, marketing: false },
          timestamp: new Date().toISOString(),
          id: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
        }));
      });
      try {
        for (const route of routes) {
          const page = await context.newPage();
          try {
            await verifyPage(page, name, viewport, route);
          } finally {
            await page.close();
          }
        }
      } finally {
        await context.close();
      }
      console.log(`${name}: completed ${viewport.name}`);
    }
  } finally {
    await browser.close();
  }
}

async function runInteractionPreflight(name: string, browserType: BrowserType): Promise<void> {
  const browser = await browserType.launch({ headless: true });
  try {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    try {
      await verifyInteractions(await context.newPage(), name);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

async function runCraftPreflight(name: string, browserType: BrowserType): Promise<void> {
  const browser = await browserType.launch({ headless: true });
  try {
    const highDensityContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    try {
      const page = await highDensityContext.newPage();
      const response = await page.goto(`${baseUrl}/product-portfolio/`, { waitUntil: "networkidle" });
      assert.equal(response?.status(), 200, `${name}: product portfolio high-density response failed`);
      const productImage = page.getByAltText(
        "Nutraxin Vitamin D3 box and 120-tablet bottle shown as an owner-supplied catalogue reference",
        { exact: true },
      );
      await productImage.waitFor({ state: "visible" });
      const imageMetrics = await productImage.evaluate((element) => {
        const image = element as HTMLImageElement;
        return {
          naturalWidth: image.naturalWidth,
          renderedWidth: image.getBoundingClientRect().width,
          currentSrc: image.currentSrc,
        };
      });
      assert.match(imageMetrics.currentSrc, /vitamin-d3-120-tablets-800\.webp$/, `${name}: product feature did not load the approved high-density asset`);
      assert.ok(imageMetrics.renderedWidth <= 350.5, `${name}: product feature exceeds its approved 350px display width`);
      assert.ok(
        imageMetrics.naturalWidth >= imageMetrics.renderedWidth * 1.95,
        `${name}: product feature does not retain a genuine high-density source (${imageMetrics.naturalWidth}px for ${imageMetrics.renderedWidth}px)`,
      );

      const linkHeights = await page.locator(".portfolio-priority-links a").evaluateAll((links) =>
        links.map((link) => link.getBoundingClientRect().height),
      );
      assert.equal(linkHeights.length, 2, `${name}: expected two product context links`);
      assert.ok(linkHeights.every((height) => height >= 44), `${name}: product context link falls below the 44px touch target`);
      highDensityRuns += 1;
    } finally {
      await highDensityContext.close();
    }

    const noJavaScriptContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      javaScriptEnabled: false,
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    try {
      const page = await noJavaScriptContext.newPage();
      const response = await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200, `${name}: scriptless homepage response failed`);
      assert.equal(await page.locator("h1").count(), 1, `${name}: scriptless homepage must retain one H1`);
      const menu = page.locator("details.mobile-menu summary");
      assert.equal(await menu.count(), 1, `${name}: scriptless mobile navigation control is missing`);
      await menu.click();
      const visibleNavigationLinks = page.locator('header nav a:visible');
      assert.deepEqual(
        await visibleNavigationLinks.allTextContents(),
        navigation.filter(([, href]) => href !== "/news-insights/").map(([label]) => label === "NovaPharm Intelligence" ? "Intelligence" : label),
        `${name}: scriptless primary navigation does not match the uniform eight-destination architecture`,
      );
      const layout = await page.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth,
      }));
      assert.ok(
        layout.documentWidth <= layout.viewportWidth + 1,
        `${name}: scriptless homepage overflows horizontally (${layout.documentWidth}px > ${layout.viewportWidth}px)`,
      );
      noJavaScriptRuns += 1;
    } finally {
      await noJavaScriptContext.close();
    }
  } finally {
    await browser.close();
  }
}

async function runRtlPreflight(name: string, browserType: BrowserType): Promise<void> {
  const browser = await browserType.launch({ headless: true });
  try {
    for (const locale of ["ar", "he"] as const) {
      for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
        const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
        try {
          await context.addCookies([{ name: "np_locale", value: locale, url: baseUrl, sameSite: "Lax" }]);
          const page = await context.newPage();
          const response = await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
          assert.equal(response?.status(), 200, `${name}: RTL homepage failed to load`);
          assert.equal(await page.locator("html").getAttribute("dir"), "rtl", `${name}: missing RTL direction for ${locale}`);
          assert.equal(await page.locator("html").getAttribute("lang"), locale, `${name}: missing document language`);
          assert.equal(await page.locator("main").getAttribute("lang"), "en-GB", "untranslated article marked as local-language copy");
          const selectName = locale === "ar" ? "معاينة اللغة واتجاه العرض" : "תצוגה מקדימה של שפה וכיוון";
          const control = page.getByRole("combobox", { name: selectName });
          assert.equal(await control.inputValue(), locale, `${name}: selected preference not restored`);
          const translatedCompany = locale === "ar" ? "الشركة" : "החברה";
          // Both menu variants stay in the DOM; one is intentionally hidden at
          // each breakpoint. Use DOM text checks instead of accessible-role
          // queries (which omit display:none navigation on the other viewport).
          const translatedNav = page.locator(".desktop-nav a").filter({ hasText: translatedCompany });
          assert.equal(await translatedNav.count(), 1, `${name}: ${locale} corporate desktop link not translated`);
          const translatedMobileNav = page.locator("details.mobile-menu nav a").filter({ hasText: translatedCompany });
          assert.equal(await translatedMobileNav.count(), 1, `${name}: ${locale} mobile menu link not translated`);

          const widths = await page.evaluate(() => ({
            document: document.documentElement.scrollWidth,
            viewport: document.documentElement.clientWidth,
          }));
          assert.ok(widths.document <= widths.viewport + 1,
            `${name}: ${locale} RTL horizontal overflow ${widths.document} > ${widths.viewport}`);
          const imageTransform = await page.locator(".brand img").first().evaluate((img) =>
            getComputedStyle(img).transform);
          assert.ok(imageTransform === "none" || imageTransform === "matrix(1, 0, 0, 1, 0, 0)",
            `${name}: ${locale} logo must never be mirrored`);

          await Promise.all([
            page.waitForNavigation({ waitUntil: "domcontentloaded" }),
            control.selectOption("en-GB"),
          ]);
          // WebKit can report DOMContentLoaded before the final document/locale
          // transition has settled. Keep the cookie and document assertions;
          // do not weaken the RTL acceptance or silently retry a broken switch.
          const resetCookie = (await context.cookies(baseUrl)).find((cookie) => cookie.name === "np_locale");
          assert.equal(resetCookie?.value, "en-GB", `${name}: language switch did not persist English preference`);
          await page.waitForFunction(
            () => document.documentElement.getAttribute("dir") === "ltr" &&
              document.documentElement.getAttribute("lang") === "en-GB",
            undefined,
            { timeout: 10_000 },
          );
          assert.equal(await page.locator("html").getAttribute("dir"), "ltr", "switcher did not restore English direction");
          assert.equal(await page.locator("html").getAttribute("lang"), "en-GB", "switcher did not restore English document language");
          await page.close();
        } finally {
          await context.close();
        }
      }
    }
    console.log(`${name}: Arabic/Hebrew RTL locale, overflow, brand and reset preflight passed`);
  } finally {
    await browser.close();
  }
}

function markdownReport(generatedAt: string): string {
  return `# Corporate browser acceptance\n\n- Generated: ${generatedAt}\n- Candidate: local standalone Node production artifact\n- Engines: Chromium and WebKit\n- Canonical routes: ${canonicalRoutes.length}\n- Viewports: ${viewports.length}\n- Screenshots: ${screenshots}\n- Axe runs: ${accessibilityRuns}\n- High-density product-media runs: ${highDensityRuns}\n- Scriptless-navigation runs: ${noJavaScriptRuns}\n- Serious or critical findings: ${findings.length}\n- Search indexing: disabled with meta robots and X-Robots-Tag during validation\n- Data: synthetic and non-confidential only\n`;
}

await fs.rm(artifactRoot, { recursive: true, force: true });
await fs.mkdir(artifactRoot, { recursive: true });
try {
  await startServer();
  await runRtlPreflight("chromium", chromium);
  await runRtlPreflight("webkit", webkit);
  await runInteractionPreflight("chromium", chromium);
  await runInteractionPreflight("webkit", webkit);
  await runCraftPreflight("chromium", chromium);
  await runCraftPreflight("webkit", webkit);
  await runEngine("chromium", chromium);
  await runEngine("webkit", webkit);
  const generatedAt = new Date().toISOString();
  const report = { generatedAt, baseUrl, canonicalRoutes, viewports, routes, screenshots, accessibilityRuns, highDensityRuns, noJavaScriptRuns, findings };
  await fs.writeFile(path.join(artifactRoot, "report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await fs.writeFile(path.join(artifactRoot, "report.md"), markdownReport(generatedAt), "utf8");
  assert.deepEqual(findings, [], `Serious or critical accessibility findings:\n${JSON.stringify(findings, null, 2)}`);
  console.log(`Corporate browser acceptance passed: ${screenshots} screenshots, ${accessibilityRuns} Axe runs, ${highDensityRuns} high-density runs, ${noJavaScriptRuns} scriptless runs, 2 engines.`);
} finally {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill("SIGTERM");
    await new Promise<void>((resolve) => {
      serverProcess?.once("exit", () => resolve());
      setTimeout(resolve, 5_000).unref();
    });
  }
}
