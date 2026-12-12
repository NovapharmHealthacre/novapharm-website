import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

const root = resolve(process.cwd());
const failures = [];

function read(path) {
  const absolute = join(root, path);
  if (!existsSync(absolute)) {
    failures.push(`Missing required file: ${path}`);
    return "";
  }
  return readFileSync(absolute, "utf8");
}

function requireText(content, text, label) {
  if (!content.includes(text)) failures.push(`${label}: missing ${JSON.stringify(text)}`);
}

function forbidText(content, text, label) {
  if (content.includes(text)) failures.push(`${label}: prohibited presentation remains ${JSON.stringify(text)}`);
}

const pages = Object.freeze({
  home: read("index.html"),
  capabilities: read("capabilities/index.html"),
  services: read("services/index.html"),
  regulatory: read("regulatory-services/index.html"),
  cro: read("cro/index.html"),
  oncology: read("oncology/index.html"),
  products: read("products/index.html"),
  nutraxin: read("products/nutraxin/index.html"),
  partners: read("partner-with-us/index.html"),
  technology: read("technology/index.html"),
  insights: read("news-insights/index.html"),
  contact: read("contact/index.html"),
});

const leadership = read("leadership/index.html");
const vishal = read("leadership/vishal-chakravarty/index.html");
const prabhakar = read("leadership/prabhakar-lahare/index.html");
const girish = read("leadership/girish-achliya/index.html");
const css = read("assets/css/corporate-product-discipline.css");
const bundleCss = read("assets/css/novapharm.bundle.css");
const javascript = read("assets/js/novapharm.js");
const build = read("scripts/build-site.mjs");

for (const [name, html] of Object.entries(pages)) {
  requireText(html, 'class="npd-main', `${name} authored layout`);
  requireText(html, name === "contact" ? 'class="np-contact-reference-hero"' : name === "home" ? 'class="npx-hero npd-apple-hero nph-earth-hero"' : name === "oncology" ? 'class="npoc-hero npoc-hope-hero"' : name === "technology" ? 'class="npi-hero npi-hero--editorial"' : name === "nutraxin" ? 'class="nx-hero"' : name === "capabilities" ? 'class="npd-hero ncap-hero"' : name === "products" ? 'class="nps-wrap nps-hero"' : 'class="npd-hero', `${name} deliberate hero`);
  requireText(html, "Regulated wholesale supply has not commenced", `${name} operating-status boundary`);
  requireText(html, 'class="npd-footer', `${name} institutional footer`);
  forbidText(html, "lucide", `${name} icon-free corporate presentation`);
  forbidText(html, "hero-cinematic-layer", `${name} retired cinematic template`);
  forbidText(html, "module-signal-disclosure", `${name} retired module template`);
  forbidText(html, "doodle", `${name} illustration vocabulary`);
}

[
  [pages.home, "Medicine. Beyond borders.", "Homepage V10 single proposition"],
  [pages.home, '<h2 id="sourcing-title" aria-label="The world. Within reach.">The world.<br>Within reach.</h2>', "Homepage approved sourcing heading and accessible name"],
  [pages.home, 'class="npx-hero npd-apple-hero nph-earth-hero"', "Homepage premium editorial hero"],
  [pages.home, 'class="npd-apple-oncology"', "Homepage specialist-medicine visual chapter"],
  [pages.home, 'class="npd-apple-product-grid"', "Homepage evidence-governed real-product gallery"],
  [pages.home, 'class="npd-apple-nova-art"', "Homepage NOVA explicitly conceptual showcase"],
  [pages.home, 'class="npd-apple-regulatory-notice"', "Homepage operating-authority boundary"],
  [pages.home, "In development. The adjacent graphic is an artistic concept", "Homepage transparent technology maturity"],
  [pages.services, 'class="npd-service-ledger"', "Services editorial ledger"],
  [pages.regulatory, 'class="npd-roadmap npd-roadmap-large"', "Regulatory full roadmap"],
  [pages.partners, 'class="npd-horizontal-steps"', "Partner qualification sequence"],
  [pages.technology, 'class="npi-roadmap-grid"', "Intelligence product development roadmap"],
  [pages.technology, 'class="npi-provenance-list"', "Intelligence evidence provenance taxonomy"],
  [pages.products, "Beautifully considered.", "Approved NovaBeauty hero"],
  [pages.products, 'href="/products/esco/"', "Products canonical ESCO route"],
  [pages.products, 'href="/products/strategic-portfolio/"', "Products strategic route"],
  [pages.nutraxin, 'class="nx-product-grid"', "Nutraxin product-led category presentation"],
  [pages.nutraxin, 'class="nx-featured-grid"', "Nutraxin featured product stage"],
  [pages.contact, "How can we help?", "Contact information hierarchy"],
  [leadership, "/assets/media/leadership/vishal-chakravarty-1200.jpg", "Vishal approved portrait"],
  [leadership, "/assets/media/leadership/prabhakar-lahare-960.jpg", "Prabhakar approved portrait"],
  [leadership, "/assets/media/leadership/girish-achliya-960.jpg", "Girish approved portrait"],
  [vishal, "/assets/media/leadership/vishal-chakravarty-1200.jpg", "Vishal profile portrait"],
  [prabhakar, "/assets/media/leadership/prabhakar-lahare-960.jpg", "Prabhakar profile portrait"],
  [girish, "/assets/media/leadership/girish-achliya-960.jpg", "Girish profile portrait"],
  [css, "--corporate-product-discipline-contract: 1", "Corporate design contract"],
  [css, "--npd-container: 1200px", "Measured corporate grid"],
  [css, "--npd-header: 68px", "Shared desktop navigation geometry matches the approved homepage"],
  [css, "--npd-header: 60px", "Shared mobile navigation geometry matches the approved homepage"],
  [css, "-apple-system", "Lawful system-font stack"],
  [css, "@media (max-width: 360px)", "Compact mobile art direction"],
  [css, "@media (prefers-reduced-motion: reduce)", "Reduced-motion design"],
  [css, "@media (forced-colors: active)", "Forced-colours support"],
  [css, "@media print", "Print acceptance layer"],
  [bundleCss, "--corporate-product-discipline-contract: 1", "Bundled corporate design contract"],
  // The mobile-menu label must retain its English fallback and the reviewed
  // Arabic/Hebrew variants. The old hard-coded "Close" / "Menu" check became
  // invalid when the RTL handler was made locale-aware.
  [javascript, 'const localizedMenuLabels = {', "Textual mobile menu localization table"],
  [javascript, 'menu: "Menu", closed: "Close", nav: "Primary navigation"', "English mobile menu fallback"],
  [javascript, 'if (visibleLabel) visibleLabel.textContent = isOpen ? menuLabels.closed : menuLabels.menu;', "Textual mobile menu control"],
  [javascript, 'if (label) label.textContent = isOpen ? menuLabels.close : menuLabels.open;', "Accessible mobile menu control"],
  [javascript, 'navToggle.setAttribute("aria-label", menuLabels.open)', "Accessible mobile navigation label"],
  [build, 'import("./apply-corporate-product-discipline.mjs")', "Deterministic corporate transformation"],
].forEach(([content, text, label]) => requireText(content, text, label));

// The public email-draft variant has a single form class. The managed AWS
// variant retains the two base form classes and adds the approved editorial
// class. Reject a missing, renamed or unapproved form instead of requiring
// the obsolete single-class spelling in both modes.
if (!/<form class="(?:np-contact-reference-form|form-grid contact-form np-contact-reference-form)"(?:\s|>)/u.test(pages.contact)) {
  failures.push("Contact form presentation: missing the approved public or managed form class");
}

if (pages.contact.includes('data-contact-form')) {
  requireText(pages.contact, 'class="form-grid contact-form np-contact-reference-form"', "Managed contact form presentation");
  requireText(pages.contact, "Your information is transmitted to the secure NovaPharm API", "Managed contact authority boundary");
} else {
  requireText(pages.contact, "This public information release does not collect or transmit enquiry details.", "Public contact fail-closed state");
  requireText(pages.contact, "mailto:vishal@novapharmhealthcare.com", "Public contact verified fallback");
}

const sourcingRoutes = (pages.home.match(/<div class="npd-apple-sourcing-grid">[\s\S]*?<\/div>/)?.[0].match(/<article>/g) ?? []).length;
if (sourcingRoutes !== 3) failures.push(`Homepage sourcing: expected 3 evidence-gated routes, found ${sourcingRoutes}.`);
const featuredProducts = (pages.home.match(/<div class="npd-apple-product-grid">[\s\S]*?<\/div>/)?.[0].match(/class="npd-apple-product"/g) ?? []).length;
if (featuredProducts !== 3) failures.push(`Homepage products: expected 3 actual catalogue references, found ${featuredProducts}.`);
const regulatoryStages = (pages.regulatory.match(/<ol class="npd-roadmap npd-roadmap-large">[\s\S]*?<\/ol>/)?.[0].match(/<li>/g) ?? []).length;
if (regulatoryStages !== 7) failures.push(`Regulatory page: expected 7 governance stages, found ${regulatoryStages}.`);

const nutraxinProducts = (pages.nutraxin.match(/class="nx-product-card"/g) ?? []).length;
if (nutraxinProducts !== 19) failures.push(`Nutraxin catalogue: expected 19 product cards, found ${nutraxinProducts}.`);

const collectionPanels = ['href="/products/health-and-wellbeing/"','href="/products/esco/"','href="/products/strategic-portfolio/"'];
if (/data-nps-brand="nutraxin"|\/assets\/media\/products\/nutraxin\//i.test(pages.products)) failures.push("Withdrawn promotional brand or pack image remains in Products.");
const collections = pages.products.slice(pages.products.indexOf('id="np-products-collections"'));
const panelPositions = collectionPanels.map((marker) => collections.indexOf(marker));
if (panelPositions.some((position) => position < 0) ||
    panelPositions.some((position, index) => index > 0 && position <= panelPositions[index - 1])) {
  failures.push("Products hierarchy: approved consumer and professional collections must appear in order.");
}

// The sole inline-vector exception is the byte-exact, owner-approved NovaBeauty wordmark.
// Preserve the icon-free corporate policy and reject any other inline SVG.
const approvedRetailLogoHash = "92ff373fba5e5e02e2160d88f7387ac47e25d37345cab95d9eeaabf3c6c7fb8b";
const retailLogoPattern = /<a\b[^>]*class="nb-wordmark"[^>]*>(<svg\b[\s\S]*?<\/svg>)<\/a>/;
const retailLogo = pages.products.match(retailLogoPattern)?.[1];
const retailLogoVerified = Boolean(retailLogo && createHash("sha256").update(retailLogo, "utf8").digest("hex") === approvedRetailLogoHash);
if (!retailLogoVerified) failures.push("Products: missing or modified owner-approved NovaBeauty vector.");

for (const prohibited of [
  "<svg",
  "lucide-react",
  "Founder & Chief Executive Officer",
  ">NovaPharm is an MHRA-authorised pharmaceutical wholesaler<",
  "currently supplying NHS",
]) {
  for (const [name, html] of Object.entries(pages)) {
    const inspected = prohibited === "<svg" && name === "products" && retailLogoVerified ? html.replace(retailLogo, "") : html;
    forbidText(inspected, prohibited, `${name} production surface`);
  }
}

if (pages.home.includes("<video")) failures.push("Homepage hero: video is not authorised until a measured, accessible production asset justifies its cost.");
if ((pages.home.match(/<section/g) ?? []).length < 8) failures.push("Homepage narrative is missing one or more required editorial chapters.");

if (failures.length) {
  console.error("Visual refinement validation failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log("Visual refinement validation passed: authored corporate hierarchy, real-product presentation, seven-stage regulatory pathway, icon-free navigation, responsive contracts and regulatory boundaries verified.");
