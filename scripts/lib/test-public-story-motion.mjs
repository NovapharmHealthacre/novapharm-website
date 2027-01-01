import assert from "node:assert/strict";

// Capture the rendered interaction in the offline Chromium review. Wait
// only for named, finite animations, never for background loops or a fixed FPS.
async function finishPreview(page, name) {
  if (!page.video()) return;
  await page.evaluate(async key => {
    const active = document.getAnimations().filter(item => item.animationName === key);
    await Promise.allSettled(active.map(item => item.finished));
  }, name);
}

export async function testPublicStoryMotion(browser, origin, artifacts) {
  for (const width of [320, 390, 1440]) {
    const viewport = { width, height: width < 600 ? 844 : 900 };
    const capture = !!artifacts && browser.browserType().name() === "chromium" && width !== 320;
    const page = await browser.newPage({
      viewport,
      ...(capture ? {recordVideo: {dir: artifacts, size: viewport}} : {}),
      reducedMotion: "no-preference",
      serviceWorkers: "block",
      ignoreHTTPSErrors: /^https:\/\/127\.0\.0\.1:\d+$/.test(origin),
    });
    try {
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.route("**/*", r => r.request().url().startsWith(origin + "/") ? r.continue() : r.abort());
      await page.addInitScript(() => {
        window.started = [];
        document.addEventListener("animationstart", event => window.started.push(event.animationName));
      });
      await page.goto(origin + "/");
      await page.waitForFunction(() => window.started.includes("np-horizon"));
      assert.equal(await page.locator(".hero10image").evaluate(img => img.naturalWidth > 0), true);
      assert.equal(await page.locator(".purpose-detail figcaption").count(), 1);
      assert.equal(await page.locator(".v8band a").count(), 3);
      assert.equal(await page.locator("main").getByText(/Nutraxin/i).count(), 0);
      const box = await page.locator(".cookie-banner").boundingBox();
      const actions = await page.locator(".hero10actions").boundingBox();
      assert.ok(box && actions && box.y + box.height <= actions.y, "Consent must not cover the actions");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await page.locator('[data-consent-action="reject"]').first().click();
      await finishPreview(page, "np-horizon");
      const scale = await page.locator(".hero10copy h1").evaluate(node => {
        const style = getComputedStyle(node);
        return [parseFloat(style.fontSize), parseFloat(style.lineHeight)];
      });
      const expected = width < 735 ? [32, 36] : [56, 60];
      assert.ok(scale.every((value, n) => Math.abs(value - expected[n]) < .15), "Headline metrics: " + scale);
      assert.ok(await page.evaluate(() => window.started.includes("np-type-in")));
      if (width <= 390) {
        const menu = page.locator("[data-nav-toggle]");
        await menu.click();
        await page.waitForFunction(() => window.started.includes("np-link-in"));
        await finishPreview(page, "np-link-in");
        await page.keyboard.press("Escape");
        assert.equal(await menu.getAttribute("aria-expanded"), "false");
        assert.ok(await menu.evaluate(button => document.activeElement === button));
      } else {
        const category = page.locator('[data-mega-trigger="company"]');
        await category.focus();
        await page.keyboard.press("ArrowDown");
        assert.ok(await page.locator('[data-mega-panel="company"] a').first().evaluate(a => a === document.activeElement));
        await finishPreview(page, "np-sheet-in");
        await finishPreview(page, "np-link-in");
        await page.keyboard.press("Escape");
        assert.equal(await category.getAttribute("aria-expanded"), "false");
      }
      await page.locator("#research h2").first().evaluate(h => h.scrollIntoView({block:"center",behavior:"instant"}));
      await page.waitForFunction(() => window.started.includes("np-story-in"));
      await finishPreview(page, "np-story-in");
      const rail = page.locator("#research-chapters");
      const chapter = page.locator(".chapter-controls output");
      const next = page.getByRole("button", { name: "Next research chapter" });
      await rail.evaluate(node => node.scrollIntoView({block: "center", behavior: "instant"}));
      assert.equal(await chapter.textContent(), "Chapter 1 of 3");
      await next.click();
      await page.waitForFunction(() => document.querySelector(".chapter-controls output")?.textContent === "Chapter 2 of 3");
      await page.waitForFunction(() => {
        const rail = document.querySelector("#research-chapters");
        const panel = rail.children[1].getBoundingClientRect();
        const frame = rail.getBoundingClientRect();
        return Math.abs(panel.x + panel.width / 2 - frame.x - frame.width / 2) < 3;
      });
      const disclosure = rail.locator("article").nth(1).locator("details").first();
      await disclosure.locator("summary").click();
      assert.equal(await disclosure.evaluate(node => node.open), true);
      await finishPreview(page, "np-panel-in");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await rail.focus();
      await page.keyboard.press("Home");
      await page.waitForFunction(() => document.querySelector(".chapter-controls output")?.textContent === "Chapter 1 of 3");
      assert.equal(await page.getByRole("button", { name: "Previous research chapter" }).getAttribute("aria-disabled"), "true");
      await page.waitForFunction(() => !document.documentElement.dataset.motion);
      assert.equal(await page.locator("html").evaluate(el => getComputedStyle(el).scrollBehavior), "auto");
      assert.ok(await page.locator("[data-reveal]").evaluateAll(nodes =>
        nodes.length > 0 && nodes.every(n => getComputedStyle(n).opacity === "1" && !n.getAnimations().length)));
      await page.goto(origin + "/technology/");
      for (const target of ["#terminal", "#intelligence-workspaces"]) {
        assert.equal(await page.locator(target).count(), 1, "Missing or ambiguous technology destination " + target);
      }
      await page.locator(".skip").focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => document.activeElement?.id === "main");
      assert.equal(await page.locator(".techhero img").evaluate(img => getComputedStyle(img).animationName), "none");
      for (const name of ["Evidence comparison table", "Research plans comparison table"]) {
        const region = page.getByRole("region", { name, exact: true });
        assert.equal(await region.count(), 1);
        await region.focus();
        assert.ok(await region.evaluate(node => document.activeElement === node));
        if (await region.evaluate(node => node.scrollWidth > node.clientWidth + 1)) {
          await region.evaluate(node => { node.scrollLeft = 0; });
          await page.keyboard.press("ArrowRight");
          await page.waitForFunction(label => [...document.querySelectorAll(".tablewrap12")].some(
            node => node.getAttribute("aria-label") === label && node.scrollLeft > 0), name);
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      const video = page.video();
      await page.close();
      if (video) {
        await video.saveAs(artifacts + "/navigation-" + width + ".webm");
        await video.delete();
      }
    }
  }
}
