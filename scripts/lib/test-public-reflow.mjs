import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

// Run against the assembled review tree, with no live service calls. The
// linked catalogue item may change without affecting the contract.
const publicRoutes = [
  "/", "/technology/", "/about/", "/about/company/", "/our-story/",
  "/capabilities/", "/oncology/", "/products/", "/products/health-and-wellbeing/",
  "/products/esco/", "/products/nutraxin/account/", "/products/track/",
  "/contact/", "/distribution/", "/markets/", "/services/", "/news-insights/",
  "/leadership/", "/regulatory-services/", "/trust-centre/", "/careers/",
  "/legal/privacy/", "/account-application/", "/technology/v7/",
  "/technology/experience/", "/technology/workspaces/", "/technology/legacy/",
];

export async function testPublicReflow(browser, origin, artifacts) {
  const engine = browser.browserType().name();
  const results = [];
  const diagnostics = [];
  const routes = [...publicRoutes];
  try {
    for (const path of routes) {
      // Use a fresh isolated context for every unrelated page. The same
      // routes, responsive widths and blocked-live policy remain mandatory.
      const context = await browser.newContext({
        locale: "en-GB", reducedMotion: "reduce", serviceWorkers: "block",
        // Trust only this short-lived, blocked-external loopback fixture.
        ignoreHTTPSErrors: /^https:\/\/127\.0\.0\.1:\d+$/.test(origin),
      });
      const errors = [];
      const localFailures = [];
      let page;
      try {
        await context.route("**/*", route => {
          const url = new URL(route.request().url());
          if (url.origin === origin) return route.continue();
          if (url.pathname === "/retail/offers" && route.request().method() === "GET") {
            return route.fulfill({
              status: 200, contentType: "application/json",
              headers: { "Access-Control-Allow-Origin": origin },
              json: { schema: "novapharm-retail-offers-v1", currency: "GBP", products: [] },
            });
          }
          return route.abort();
        });
        page = await context.newPage();
        page.on("pageerror", error => errors.push(error.message));
        const critical = request => new URL(request.url()).origin === origin &&
          ["document", "stylesheet", "script"].includes(request.resourceType());
        page.on("requestfailed", request => {
          if (critical(request)) localFailures.push(request.url() + ": " + request.failure()?.errorText);
        });
        page.on("response", response => {
          if (critical(response.request()) && response.status() >= 400)
            localFailures.push(response.url() + ": HTTP " + response.status());
        });
        await page.setViewportSize({ width: 390, height: 844 });
        const response = await page.goto(origin + path, {waitUntil:"load"});
        assert.equal(response?.status(), 200, path);
        // Detect unstyled pages explicitly instead of treating transport errors
        // as genuine viewport regressions.
        const missingSheets = await page.locator('link[rel~="stylesheet"]').evaluateAll(links =>
          links.filter(link => !link.disabled && new URL(link.href).origin === location.origin &&
            (!link.media || matchMedia(link.media).matches) && !link.sheet).map(link => link.href));
        assert.deepEqual(missingSheets, [], engine + " missing local stylesheet on " + path);
        assert.deepEqual(localFailures, [], engine + " failed local critical resource on " + path);
        const brandLogo = page.locator(".site-header .brand img").first();
        if (await brandLogo.count()) await brandLogo.evaluate(async img => {
          try { await img.decode(); } catch (error) {
            throw new Error("Brand image could not decode: " + (img.currentSrc || img.src) + "; " + error.message);
          }
          if (!img.naturalWidth) throw new Error("Brand image has no decoded dimensions: " + img.currentSrc);
        });
        const consent = page.locator('[data-consent-action="reject"]:visible').first();
        if (await consent.count()) await consent.click();
        if (path === "/products/") {
          const gallery = page.locator(".nb-showcase");
          const photo = gallery.locator(".nps-hero-art img");
          await photo.evaluate(img => img.decode());
          const rect = await photo.boundingBox();
          assert.ok(rect.width >= 180 && rect.height >= 180, "Store photo must occupy its mobile hero");
          const browse = page.getByRole("button", {name:"Browse",exact:true});
          await browse.click();
          await page.locator("#nb-shop-links").waitFor({state:"visible"});
          await page.keyboard.press("Escape");
          assert.equal(await browse.getAttribute("aria-expanded"),"false");
          assert.ok(await browse.evaluate(node => document.activeElement === node));
          await browse.evaluate(button=>button.blur());
          await page.screenshot({path:join(artifacts,engine+"-shop-390.png")});
          const next = gallery.getByRole("button",{name:"Next product"});
          await next.click();
          await gallery.getByRole("link",{name:"Wellman Original"}).waitFor();
          assert.ok((await photo.getAttribute("src")).includes("/5021265221301/"));
          assert.equal(await photo.evaluate(el=>el.getAnimations().length),0);
          await next.focus();
          await page.keyboard.press("ArrowLeft");
          await gallery.getByRole("link",{name:"Floradix IntestCare"}).waitFor();
          await page.setViewportSize({width:1440,height:900});
          await page.locator("#nb-shop-links").waitFor({state:"visible"});
          await page.evaluate(()=>window.scrollTo(0,0));
          await next.evaluate(button=>button.blur());
          await page.screenshot({path:join(artifacts,engine+"-shop-1440.png")});
        }
        if (path === "/products/health-and-wellbeing/") {
          const products = await page.locator("a[href]").evaluateAll(links =>
            links.map(a => a.getAttribute("href")).filter(href =>
              /^\/products\/health-and-wellbeing\/\d+\/$/.test(href)));
          const sample = "/products/health-and-wellbeing/5021265223305/";
          const product = products.includes(sample) ? sample : products[0];
          assert.ok(product, "Expected a detail page linked by the catalogue");
          // Check the linked product immediately in its own context.
          routes.splice(routes.indexOf(path)+1,0,product);
        }
        if (/^\/products\/health-and-wellbeing\/\d+\/$/.test(path)) {
          const link = page.locator(".npr-detail-hero .npr-image-link");
          assert.equal(await link.count(), 1, "Expected a working pack image link");
          const original = await link.getAttribute("href");
          const modal = page.locator(".np-pack-dialog[open]");
          const button = modal.getByRole("button", { name: "Close product photograph" });
          await link.waitFor({state:"visible"});
          assert.equal(await link.getAttribute("aria-haspopup"), "dialog",
            engine + " photo enhancement was not installed on " + path + "; errors: " + errors.join("; "));
          await link.focus();
          assert.ok(await link.evaluate(node => node === document.activeElement),
            engine + " product image link must receive keyboard focus");
          await page.keyboard.press("Enter");
          await modal.waitFor();
          assert.equal(new URL(page.url()).pathname,path,"The photograph opens in place");
          assert.equal(await modal.locator("a").getAttribute("href"), original);
          assert.ok(await button.evaluate(node => node === document.activeElement));
          assert.equal(await modal.evaluate(node => getComputedStyle(node).animationName), "none");
          assert.ok(await modal.locator("img").evaluate(async img => {
            await img.decode();
            return img.naturalWidth > 0 && img.getBoundingClientRect().width <= innerWidth;
          }));
          await page.screenshot({ path: join(artifacts, engine + "-pack-view.png") });
          await page.keyboard.press("Escape");
          await page.waitForFunction(() => !document.querySelector(".np-pack-dialog"));
          assert.ok(await link.evaluate(node => node === document.activeElement));
          await page.emulateMedia({ reducedMotion: "no-preference" });
          await link.click();
          await modal.waitFor();
          assert.equal(await modal.evaluate(node => getComputedStyle(node).animationName), "np-pack-present");
          await button.click();
          await page.waitForFunction(() => !document.querySelector(".np-pack-dialog"));
          await page.emulateMedia({ reducedMotion: "reduce" });
        }
        for (const width of [390, 320, 375, 768, 1024, 1440, 1920]) {
          await page.setViewportSize({ width, height: width > 800 ? 900 : 844 });
          const metrics = await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
            const root = document.documentElement;
            const title = (document.querySelector("main h1") || document.querySelector("h1"))?.getBoundingClientRect();
            const wordmark = document.querySelector(".site-header .brand img");
            const controls = document.querySelectorAll(".hero10actions a, .hero-ctas a");
            return {
              overflow: root.scrollWidth - root.clientWidth,
              heading: !!title && title.width > 0 && title.left >= -1 && title.right <= innerWidth + 1,
              brand: !wordmark || (wordmark.naturalWidth > 0 && wordmark.offsetWidth > 0),
              targets: [...controls].every(a => {
                const rect = a.getBoundingClientRect();
                return rect.height >= 43 && rect.left >= -1 && rect.right <= innerWidth + 1;
              }),
              motion: !document.querySelector(".npd-header") || getComputedStyle(root).scrollBehavior !== "smooth",
            };
          });
          results.push({ path, width, ...metrics, errors: errors.splice(0) });
        }
        assert.deepEqual(localFailures, [], engine + " failed local critical resource on " + path);
        console.log(engine, path, "7 responsive widths");
      } catch (error) {
        const safeName = path.replace(/[^a-z0-9-]+/gi,"-").slice(0,100);
        if (page) await page.screenshot({path:join(artifacts,engine+"-failed-"+safeName+".png")}).catch(()=>{});
        throw error;
      } finally {
        diagnostics.push({path,localFailures:[...localFailures],remainingErrors:[...errors],url:page?.url()});
        await context.close();
        await writeFile(join(artifacts,engine+"-resource-diagnostics.json"),JSON.stringify(diagnostics,null,2)+"\n");
      }
    }
    assert.equal(results.length,routes.length*7,engine+" all route-width checks must execute");
    const failures = results.filter(r => r.overflow > 1 || !r.heading || !r.brand || !r.targets || !r.motion || r.errors.length);
    console.log(engine, results.length, "public reflow checks");
    assert.deepEqual(failures, [], engine + " reflow and reduced motion");
  } finally {
    await writeFile(join(artifacts, engine + "-reflow.json"), JSON.stringify(results, null, 2) + "\n");
  }
}
