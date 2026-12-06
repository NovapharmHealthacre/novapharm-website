import assert from "node:assert/strict";
import { LIVE_ORIGIN, verifyPublishedHtml } from "./verify-public-brand-source-live.mjs";
import { verifyCommerceHomepageLiveStructure } from "./lib/original-v10-v13-production-contract.mjs";

const nonce = String(Date.now());
async function read(path, mime) {
  const url = new URL(path, LIVE_ORIGIN);
  assert.equal(url.origin, LIVE_ORIGIN);
  url.searchParams.set("homepage_readback", nonce);
  const response = await fetch(url, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20000)
  });
  assert.equal(response.status, 200, path);
  assert.ok(response.headers.get("content-type")?.startsWith(mime), path);
  return response;
}
const home = await (await read("/", "text/html")).text();
verifyCommerceHomepageLiveStructure(home);
const sha = home.match(/<meta name="novapharm-source-sha" content="([a-f0-9]{40})">/)[1];
assert.deepEqual(verifyPublishedHtml(home, "/", sha), []);
const hero = home.match(/<section\b[^>]*class="hero10 photo"[^>]*>[\s\S]*?<\/section>/)?.[0];
const photo = hero?.match(/<img\b[^>]*\bsrc="(\/assets\/original-design\/photos\/[a-f0-9]{24}\.(?:jpg|png|webp|avif))"/)?.[1];
const css = home.match(/href="(\/assets\/original-design\/homepage-v10\.css\?v=[a-f0-9]{16})"/)?.[1];
assert.ok(photo && css, "Canonical home is missing a local reviewed hero asset");
assert.ok((await (await read(photo, "image/")).arrayBuffer()).byteLength > 32768, "Home hero photograph is unexpectedly small");
assert.ok((await (await read(css, "text/css")).text()).includes(".hero10.photo"), "Home hero CSS missing");
assert.ok((await (await read("/contact/", "text/html")).text()).includes("Contact NovaPharm"));
assert.ok((await (await read("/products/nutraxin/", "text/html")).text()).includes("nutraxin-retail-store.js"));
console.log("Canonical V10 home, photograph, stylesheet, Contact and Nutraxin read back; observed source " + sha);
