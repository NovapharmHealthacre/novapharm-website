import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, openSync, closeSync, fstatSync, constants } from "node:fs";
import { resolve } from "node:path";

const origin = "https://novapharmhealthcare.com";
const canonical = origin + "/technology/";
const candidatePath = "technology/v7/index.html";
const livePath = "technology/index.html";
const legacyPath = "technology/legacy/index.html";
const cssPath = "assets/css/intelligence-v7.css";
const sha256 = value => createHash("sha256").update(value).digest("hex");
const count = (html, fragment) => html.split(fragment).length - 1;
const must = (html, fragment) => assert.ok(html.includes(fragment), "V7 contract missing: " + fragment);
const replaceOnce = (html, from, to) => {
  assert.equal(count(html, from), 1, "V7 template marker must occur exactly once: " + from);
  return html.replace(from, to);
};
export function verifyV7Canonical(html, sourceSha, cssDigest) {
  assert.match(sourceSha, /^[0-9a-f]{40}$/);
  must(html, 'data-intelligence-design="v7-final"');
  must(html, '<meta name="novapharm-source-sha" content="' + sourceSha + '">');
  must(html, '<meta name="theme-color" content="#FFFFFF">');
  must(html, '<link rel="canonical" href="' + canonical + '">');
  must(html, '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">');
  assert.equal(count(html, '<meta name="novapharm-source-sha"'), 1);
  assert.equal((html.match(/<section\b/g) || []).length, 15);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.equal((html.match(/<main\b/g) || []).length, 1);
  assert.equal((html.match(/<header\b/g) || []).length, 1);
  assert.equal((html.match(/<footer\b/g) || []).length, 1);
  for (const token of ['id="hero-sequence"', 'id="research"', 'id="terminal"', 'id="roadmap"', 'id="pricing"',
    'data-npi-research-form', 'data-npi-market', 'src="/assets/js/intelligence-v7.js"', 'src="/assets/js/intelligence-v7-research.js"',
    'src="/assets/js/intelligence-live-research.js"', 'src="/assets/js/cookie-consent.js"',
    'https://intelligence.novapharmhealthcare.com/auth/customer/register',
    'https://buy.stripe.com/00waEQ1gQ1Lr2x87aIdby00', 'https://buy.stripe.com/6oUeV64t2bm16NobqYdby01',
    'https://billing.stripe.com/p/login/00waEQ1gQ1Lr2x87aIdby00',
    '25 total governed searches', '25 searches monthly, once activated', '250 searches monthly, once activated',
    'immediate billing and monthly renewal until cancelled', 'payment is not automatic data entitlement',
    'Invitation-only access', 'href="/technology/legacy/#intelligence-workspace-directory"',
    'href="/technology/workspaces/"', 'href="/legal/privacy/"', 'data-cookie-settings',
    "form-action 'none'", "object-src 'none'", "connect-src 'self' https://5pcszvyqm1.execute-api.eu-north-1.amazonaws.com",
    'data-np-untranslated']) must(html, token);
  assert.doesNotMatch(html, /<img\b[^>]*\bsrc=["']https?:\/\//i, "No unreviewed remote photo requests in canonical V7");
  assert.doesNotMatch(html, /\son\w+=["']|\sstyle=["']|data-action=|type=["']password["']/i);
  if (cssDigest) must(html, 'href="/' + cssPath + '?v=20261130-v7-final&amp;sha256=' + cssDigest + '"');
}
export function composeV7Canonical({ legacy, candidate, sourceSha, cssDigest }) {
  assert.match(sourceSha, /^[0-9a-f]{40}$/);
  assert.match(cssDigest, /^[0-9a-f]{64}$/);
  must(legacy, 'id="npi-exp-shell"');
  must(legacy, 'id="intelligence-workspace-directory"');
  must(candidate, 'id="hero-sequence"');
  must(candidate, 'name="robots" content="noindex, nofollow"');
  // Retain the canonical page's existing SEO and social metadata and authentic
  // source receipt. The approved V7 template owns its visual CSS and JS.
  const legacyHead = legacy.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  assert.ok(legacyHead);
  const metadata = (legacyHead.match(/<meta\b[^>]*>|<link\b[^>]*>|<script type="application\/ld\+json">[\s\S]*?<\/script>/gi) || [])
    .filter(tag => /<meta\b[^>]*(?:name="(?:author|referrer|twitter:[^"]+)"|property="og:[^"]+")|<link\b[^>]*rel="alternate"|<script type="application\/ld\+json">/i.test(tag)).join("\n");
  const title = legacyHead.match(/<title>[\s\S]*?<\/title>/i)?.[0];
  const description = legacyHead.match(/<meta name="description" content="[^"]*">/i)?.[0];
  assert.ok(title && description);
  let html = candidate;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, title);
  html = html.replace(/<meta name="description" content="[^"]*">/i, description);
  html = replaceOnce(html, '<meta name="robots" content="noindex, nofollow">', '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">');
  html = html.replace(/<body([^>]*)>/i, '<body$1 data-intelligence-design="v7-final">');
  html = html.replace(/<meta\b[^>]*name="theme-color"[^>]*>/gi, "");
  html = html.replace(/<meta\b[^>]*name="novapharm-source-sha"[^>]*>/gi, "");
  html = html.replace(/<head\b[^>]*>/i, tag => tag +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; img-src \'self\' data:; font-src \'self\'; connect-src \'self\' https://5pcszvyqm1.execute-api.eu-north-1.amazonaws.com; object-src \'none\'; base-uri \'none\'; form-action \'none\'; frame-src \'none\'">' +
    '<meta name="theme-color" content="#FFFFFF"><meta name="novapharm-source-sha" content="' + sourceSha + '">\n' + metadata);
  html = replaceOnce(html, 'href="/' + cssPath + '"', 'href="/' + cssPath + '?v=20261130-v7-final&amp;sha256=' + cssDigest + '"');
  // The approved offline draft already has an explicit photo-failure layout.
  // Until third-party image bytes are obtained and registered, use that same
  // fallback, not new stock artwork or uncontrolled external image requests.
  html = html.replace(/<img\b[^>]*\bsrc="https:\/\/upload\.wikimedia\.org\/[^"]+"[^>]*>/gi, "");
  html = html.replace(/class="filmphoto" data-photo=""/g, 'class="filmphoto photo-failed" data-photo=""');
  html = replaceOnce(html, "Release candidate; celestial imagery is illustrative.", "Celestial imagery is illustrative.");
  must(html, "Reference photographs are linked to their source records; external image files are not loaded here.");
  html = replaceOnce(html, '<a href="/technology/">Current Intelligence page</a>', '<a href="/technology/legacy/#intelligence-workspace-directory">Full 22-workspace experience</a>');
  // Old links across the corporate estate still resolve to the new sections.
  for (const [oldId, newId] of Object.entries({
    "intelligence-research":"research", "intelligence-platform":"terminal", "intelligence-ecosystem":"ecosystem",
    "intelligence-workspaces":"terminal", "intelligence-workspace-directory":"platform", "intelligence-trust":"trust",
    "intelligence-roadmap":"roadmap", "intelligence-pricing":"pricing"
  })) {
    const section = new RegExp('<section\\b[^>]*\\bid="' + newId + '"[^>]*>');
    assert.match(html, section);
    html = html.replace(section, tag => tag + '<span id="' + oldId + '" aria-hidden="true"></span>');
  }
  const rtl = '<script src="/assets/js/rtl-localization.js"></script>';
  if (!html.includes(rtl)) html = html.replace("</head>", rtl + "</head>");
  if (!html.includes('href="/assets/css/rtl-localization.css"')) html = html.replace("</head>", '<link rel="stylesheet" href="/assets/css/rtl-localization.css"></head>');
  html = html.replace(/<main\b[^>]*>/i, tag => {
    if (!/\blang=/.test(tag)) tag = tag.slice(0,-1) + ' lang="en-GB">';
    if (!tag.includes("data-np-untranslated")) tag = tag.slice(0,-1) + " data-np-untranslated>";
    return tag;
  });
  verifyV7Canonical(html, sourceSha, cssDigest);
  return html;
}
export function promoteIntelligenceV7(root, sourceSha) {
  const read = relative => {
    const file = resolve(root, relative);
    // Open without following a final-component symlink, then validate and read
    // the same open descriptor. A pathname replacement cannot change the object read.
    const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      assert.ok(fstatSync(fd).isFile(), "V7 inputs must be regular files");
      return readFileSync(fd, "utf8");
    } finally {
      closeSync(fd);
    }
  };
  const legacy = read(livePath);
  const candidate = read(candidatePath);
  const cssDigest = sha256(read(cssPath));
  must(legacy, '<meta name="novapharm-source-sha" content="' + sourceSha + '">');
  // Resolve generated directory links after the canonical/legacy route swap, without touching other navigation.
  const promotedLinks = value => value.replace(/<!-- npx-approved-integration-start -->[\s\S]*?<!-- npx-approved-integration-end -->/g, block => block.replaceAll('href="/technology/v7/#', 'href="/technology/#').replaceAll('href="/technology/#workspace-', 'href="/technology/legacy/#workspace-'));
  const html = promotedLinks(composeV7Canonical({ legacy, candidate, sourceSha, cssDigest }));
  const retained = promotedLinks(legacy).replace(/<meta name="robots" content="[^"]*">/i, '<meta name="robots" content="noindex, follow">');
  must(retained, 'id="npi-exp-shell"');
  mkdirSync(resolve(root, "technology/legacy"), { recursive: true });
  writeFileSync(resolve(root, legacyPath), retained, "utf8");
  writeFileSync(resolve(root, livePath), html, "utf8");
  writeFileSync(resolve(root, candidatePath), promotedLinks(candidate), "utf8");
  const home = read("index.html");
  writeFileSync(resolve(root, "index.html"), promotedLinks(home), "utf8");
  console.log("Promoted approved V7 into staged canonical route; retained full legacy workspace on separate noindex route.");
}
