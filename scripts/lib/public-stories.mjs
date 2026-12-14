import assert from "node:assert/strict";
import { stripWithdrawnPublicLinks } from "./nutraxin-public-withdrawal.mjs";

// Work on the compiled page only. Keep the signed source, photography, credits,
// demonstrations, service links and all twelve homepage sections intact.
function replaceOnce(html, pattern, replacement) {
  let count = 0;
  const result = html.replace(pattern, (...args) => {
    count++;
    return typeof replacement === "function" ? replacement(...args) : replacement;
  });
  assert.equal(count, 1, "Unexpected compiled story markup: " + pattern);
  return result;
}

export function composePublicStory(html, id) {
  // The original-design overlay runs after the ordinary storefront withdrawal.
  // Apply the same rule here so rebuilding cannot surface historical offers.
  html = stripWithdrawnPublicLinks(html);
  if (id === "intelligence-v13") {
    // Label only the two wide tables, including in the script-free rendition.
    for (const [kind, label] of [["data12", "Evidence comparison table"], ["data12 planmatrix12", "Research plans comparison table"]]) {
      if (html.includes('aria-label="' + label + '"')) continue;
      const table = '<table class="' + kind + '">';
      const wrapper = '<div class="tablewrap12">' + table;
      assert.equal(html.split(wrapper).length, 2, "Expected one " + label);
      const opening = '<div class="tablewrap12" tabindex="0" role="region" data-research-table-scroll aria-label="' + label + '">';
      html = html.replace(wrapper, opening + table);
    }
    html = replaceOnce(html, /<main lang="en-GB"/g, '<main id="main" tabindex="-1" lang="en-GB"');
    html = replaceOnce(html, /<div aria-label="Interactive intelligence concept" class="terminal">/g,
      '<div id="terminal" aria-label="Interactive intelligence concept" class="terminal">');
    html = replaceOnce(html, /<div class="wsgrid">/g, '<div id="intelligence-workspaces" class="wsgrid">');
    return replaceOnce(html, /<header class="site-header npd-header"/g,
      '<a class="skip" href="#main" tabindex="0">Skip to content</a><header class="site-header npd-header"');
  }
  assert.equal(id, "homepage-v10");
  html = replaceOnce(html, /<main id="main"/g, '<main id="main" tabindex="-1"');
  html = replaceOnce(html, /<a class="skip" href="#main">/g, '<a class="skip" href="#main" tabindex="0">');
  const horizon = '<img class="hero10image" src="/assets/media/home/earth-reference-1400.jpg" width="1400" height="305" fetchpriority="high" alt=""/>';
  let portrait;
  html = replaceOnce(html, /<img [^>]*class="hero10image"[^>]*>/g, tag => {
    portrait = tag.replace('class="hero10image" fetchpriority="high"', 'loading="lazy"');
    assert.match(portrait, /loading="lazy"/);
    return horizon;
  });
  const credit = "Representative photography; no affiliation or endorsement is implied.";
  html = replaceOnce(html, / Representative photography; no affiliation or endorsement is implied\./g, "");
  html = replaceOnce(html, /<span>Representative photography · Unsplash<\/span><\/div><\/section>\s*<section aria-label="Our approach"/g,
    '</div></section><section aria-label="Our approach"');
  html = replaceOnce(html, /<div class="orgs">/g,
    '<div class="purpose-detail"><figure>' + portrait + '<figcaption>Unsplash · ' + credit + '</figcaption></figure><div class="orgs">');
  html = replaceOnce(html, /<\/a><\/div><\/section>\s*<section class="v8health"/g,
    '</a></div></div></section><section class="v8health"');
  html = replaceOnce(html, /<h1>Medicine\.<br\/>Beyond borders\.<\/h1>/g,
    '<h1>Medicine. <span>Beyond borders.</span></h1>');
  html = replaceOnce(html, /<div class="hero10foot"><span>([^<]+)<\/span><\/div>/g, "");
  // The three overview links are useful even with scripting disabled.
  const targets = ["healthcare", "distribution", "intelligence"];
  html = replaceOnce(html, /<section aria-label="Our approach" class="v8band">([\s\S]*?)<\/section>/g, (_, steps) => {
    const links = steps.replace(/<span>0([123]) \/ ([^<]+)<\/span>/g, (_, n, label) =>
      '<a href="#' + targets[Number(n) - 1] + '">' + label + '<span aria-hidden="true"> ›</span></a>');
    assert.equal(links.match(/<a /g)?.length, 3);
    return '<section aria-label="Our approach" class="v8band">' + links + '</section>';
  });
  return html;
}
