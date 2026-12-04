import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { composeV7Canonical } from "./promote-intelligence-v7.mjs";

// Validate the new V7 route separately from the preserved 22-workspace preview.
// All external traffic is blocked except an intercepted official-source fixture.
// This test never opens a real checkout, submits registration or calls AWS.
const base = process.env.PUBLIC_PAGES_BASE_URL ?? "http://127.0.0.1:4310";
const origin = new URL(base).origin;
const read = file => readFileSync(file, "utf8");
const legacy = read("technology/index.html");
const sourceSha = legacy.match(/<meta name="novapharm-source-sha" content="([0-9a-f]{40})">/)?.[1];
const composed = composeV7Canonical({legacy, candidate:read("technology/v7/index.html"), sourceSha, cssDigest:createHash("sha256").update(read("assets/css/intelligence-v7.css")).digest("hex")});
const output = path.resolve(process.env.PUBLIC_PAGES_BROWSER_ARTIFACT_ROOT ?? "artifacts/public-pages-browser", "intelligence-v7");
await mkdir(output, { recursive: true });
for (const [engine, type] of [["chromium", chromium], ["webkit", webkit]]) {
  const browser = await type.launch({ headless: true });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
      const page = await context.newPage();
      const errors = [];
      const lookups = [];
      page.on("pageerror", e => errors.push(e.message));
      try {
        await page.route("**/*", async route => {
          const url = new URL(route.request().url());
          if (url.origin === origin && url.pathname === "/technology/") return route.fulfill({ status:200, contentType:"text/html", body:composed });
          if (url.origin === origin) return route.continue();
          if (url.hostname.endsWith(".execute-api.eu-north-1.amazonaws.com") && url.pathname === "/intelligence/public/research") {
            lookups.push({ medicine: url.searchParams.get("medicine"), source: url.searchParams.get("source") });
            return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
              body: JSON.stringify({ source: "fda", publisher: "Fixture publisher", results: [] }) });
          }
          return route.abort();
        });
        const response = await page.goto(base + "/technology/", { waitUntil: "load", timeout: 30_000 });
        assert.equal(response?.status(), 200, "V7 must be served by the public build");
        await page.locator("#v7-intel .intel-head").waitFor();
        assert.equal(await page.locator("main > section, main > #hero-sequence > section").count(), 15);
        assert.equal(await page.locator("h1").count(), 1);
        assert.equal(await page.locator("main").count(), 1);
        assert.equal(await page.locator("[data-action]").count(), 0, "Prototype checkout dialogs must not remain");
        const reject = page.locator('.cookie-banner [data-consent-action="reject"]');
        if (await reject.isVisible()) await reject.click();

        const scope = page.locator("[data-npx-scope]");
        assert.equal(await scope.count(), 1);
        assert.equal(await scope.locator(".npx-ecosystem-title").innerText(), "Four perspectives. One connected intelligence.");
        assert.equal(await scope.locator(".npx-products a").count(), 4);
        assert.match(await scope.locator("[data-npx-assurance]").innerText(), /Every conclusion should be accountable/);
        assert.equal(await scope.locator("[data-npx-assurance] a").getAttribute("href"), "/trust-centre/");
        assert.equal(await scope.locator("[data-npx-record]").count(), 22);
        const lab=scope.locator("[data-npx-perspectives]");
        assert.equal(await lab.locator("[data-npx-engine]").count(),4);
        assert.match(await lab.locator("[data-npx-engine-output]").innerText(),/Global minimum: 4.00/);
        await lab.locator("[data-npx-coefficient]").fill("8");
        assert.match(await lab.locator("[data-npx-engine-output]").innerText(),/Global minimum: -3.00/);
        await lab.locator('[data-npx-engine="1"]').click();
        await lab.locator("[data-npx-engine-choice]").selectOption("2");
        assert.match(await lab.locator("[data-npx-engine-output]").innerText(),/do not infer treatment guidance/);
        await lab.locator('[data-npx-engine="2"]').click();
        assert.match(await lab.locator("[data-npx-engine-output]").innerText(),/service floor/);
        await lab.locator('[data-npx-engine="3"]').click();
        await lab.locator("[data-npx-engine-choice]").selectOption("1");
        assert.match(await lab.locator("[data-npx-engine-output]").innerText(),/time-ordered holdout/);
        assert.equal(await lab.locator('[data-npx-engine="3"]').getAttribute("aria-pressed"),"true");
        await scope.locator("[data-npx-filter]").fill("pricing");
        assert.equal(await scope.locator("[data-npx-record]:not([hidden])").count(), 1);
        assert.match(await scope.locator("[data-npx-result]").innerText(), /1 of 22/);
        await scope.locator("[data-npx-filter]").fill("");
        assert.equal(await scope.locator("[data-npx-record]:not([hidden])").count(), 22);
        await scope.locator("[data-npx-availability]").selectOption("existing-read-only");
        assert.equal(await scope.locator("[data-npx-record]:not([hidden])").count(), 5);
        await scope.locator("[data-npx-group-filter]").selectOption("Medicine research");
        assert.equal(await scope.locator("[data-npx-record]:not([hidden])").count(), 5);
        await scope.locator("[data-npx-availability]").selectOption("gated");
        assert.equal(await scope.locator("[data-npx-record]:not([hidden])").count(), 1);
        await scope.locator("[data-npx-filter]").fill("no-such-workspace");
        assert.equal(await scope.locator("[data-npx-record]:not([hidden])").count(), 0);
        assert.ok(await scope.locator("[data-npx-empty]").isVisible());
        await scope.locator("[data-npx-reset]").click();
        assert.equal(await scope.locator("[data-npx-record]:not([hidden])").count(), 22);
        assert.ok(!(await scope.locator("[data-npx-empty]").isVisible()));
        assert.equal(await scope.locator("[data-npx-filter]").evaluate(el => el === document.activeElement), true);
        await page.evaluate(() => window.scrollTo(0, 0));
        // Scroll to each chapter using the actual scroll-driven presentation.
        for (const [index, title] of [[1, "One connected"], [2, "The governed"], [0, "Understand what"]]) {
          await page.locator('[data-scene="' + index + '"]').click();
          await page.waitForFunction(i => document.querySelector('[data-scene="' + i + '"]').getAttribute("aria-pressed") === "true", index);
          assert.match(await page.locator("#hero-title").innerText(), new RegExp(title));
        }

        await page.locator("#medicine").fill("apixaban");
        await page.locator("#market-toggle").click();
        await page.locator("#market-list").getByRole("option", { name: "United Kingdom", exact: true }).click();
        await page.locator("#area").selectOption("regulatory");
        await page.locator("#searchform button[type=submit]").click();
        assert.match(await page.locator("[data-npi-results-list]").innerText(), /MHRA Products/);
        assert.equal(lookups.length, 0, "UK discovery is a publisher-link route");

        await page.locator("#market").fill("Japan");
        await page.locator("#market-list").getByRole("option", { name: "Japan", exact: true }).click();
        await page.locator("#searchform button[type=submit]").click();
        assert.match(await page.locator("[data-npi-research-status]").innerText(), /No source is configured/);
        assert.equal(await page.locator("[data-npi-results-list] li").count(), 0, "No fabricated local regulator");
        await page.locator("#area").selectOption("evidence");
        await page.locator("#searchform button[type=submit]").click();
        assert.match(await page.locator("[data-npi-results-list]").innerText(), /PubMed/);
        assert.equal(lookups.length, 0);

        await page.locator("#market").fill("United States");
        await page.locator("#market-list").getByRole("option", { name: "United States", exact: true }).click();
        await page.locator("#area").selectOption("regulatory");
        await page.locator("#searchform button[type=submit]").click();
        await page.waitForFunction(() => document.querySelector("[data-npi-research-status]").textContent.includes("No live records were returned"));
        assert.deepEqual(lookups, [{ medicine: "apixaban", source: "fda" }]);

        await page.locator('[data-nstage="1"]').click();
        assert.match(await page.locator("#question").innerText(), /From question to evidence/);
        await page.locator('[data-nstage="2"]').click();
        assert.match(await page.locator("#question").innerText(), /From evidence to review/);

        await page.locator('#tabs [data-tab="Geography"]').click();
        assert.match(await page.locator("#v7-intel").innerText(), /DEMONSTRATION DATA/);
        assert.match(await page.locator(".map-wrap image").getAttribute("href"), /map-uk\.webp$/);
        await page.locator('[data-scope="global"]').click();
        assert.match(await page.locator(".map-wrap image").getAttribute("href"), /map-world\.webp$/);
        const mapUrl = await page.locator(".map-wrap image").getAttribute("href");
        assert.equal((await context.request.get(new URL(mapUrl, origin).href)).status(), 200);
        await page.locator("#v7-location").selectOption({ label: "India" });
        assert.equal(await page.locator(".intel-rail h4").innerText(), "India");
        await page.locator("#v7-period").selectOption("6");
        assert.match(await page.locator(".trend-grid").innerText(), /6 synthetic periods/);
        await page.locator("#v7-metric").selectOption({ index: 1 });
        assert.match(await page.locator(".intel-note").innerText(), /All indices and changes are synthetic/);
        await page.locator('[data-point="0"]').focus();
        await page.keyboard.press("Enter");
        assert.equal(await page.locator(".intel-rail h4").innerText(), "United Kingdom");
        assert.equal(await page.locator('[data-point="0"]').evaluate(node => node === document.activeElement), true, "Keyboard selection retains focus");

        await page.locator('[data-pipe="2"]').click();
        assert.match(await page.locator("#pipetitle").innerText(), /Govern the evidence/);
        await page.locator('[data-cap="2"]').click();
        assert.match(await page.locator("#captitle").innerText(), /Understand where demand occurs/);
        for (const [index, title] of [[1, "Intelligence foundation"], [2, "Advanced decision systems"], [0, "Corporate foundation"]]) {
          await page.locator('[data-journey="' + index + '"]').click();
          assert.equal(await page.locator("#journey-title").innerText(), title);
          assert.equal(await page.locator(".journey-image img.on").count(), 1);
        }
        assert.equal(await page.locator("#pricing .v7-plan").count(), 4);
        const plans = await page.locator("#pricing .v7-cost").allTextContents();
        assert.deepEqual(plans, ["£0", "£199/mo", "£699/mo", "Custom"]);
        const links = await page.locator("#pricing .v7-plan a").evaluateAll(nodes => nodes.map(n => n.getAttribute("href")));
        assert.deepEqual(links, [
          "https://intelligence.novapharmhealthcare.com/auth/customer/register",
          "https://buy.stripe.com/00waEQ1gQ1Lr2x87aIdby00",
          "https://buy.stripe.com/6oUeV64t2bm16NobqYdby01",
          "/contact/?enquiry=General%20enquiry&intelligencePlan=enterprise"
        ]);
        await page.locator("#pricing details summary").click();
        assert.equal(await page.locator("#pricing details table").isVisible(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), true, "Page must not overflow horizontally");
        assert.deepEqual(errors, [], engine + ": V7 uncaught exceptions");
        await page.screenshot({ path: path.join(output, engine + "-" + viewport.width + ".png"), animations: "disabled", fullPage: true });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}
console.log("V7 route: Chromium and WebKit scroll, research fixture, geographic dashboard, architecture, roadmap, pricing and layout checks passed.");
