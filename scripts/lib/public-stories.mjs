import { publicPaths } from "./public-paths.mjs";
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

// Apply current divisions to compiled pages. The archived originals, photo
// credits, section order and media rights records stay intact.
export function presentResearch(html) {
  html = replaceOnce(html, /<a class="org" href="https:\/\/nit\.novapharmhealthcare\.com\/">[\s\S]*?<\/a>/g, "");
  html = replaceOnce(html, /<div class="nit-on-photo">[\s\S]*?<\/div>/g, "");
  html = replaceOnce(html, /05 \/ NovaPharm Innovation Technology/g, "05 / Scientific research");
  html = replaceOnce(html, /<p>Pharmaceutical strategy, product development, technology transfer and digital execution\.[^<]*<\/p><a class="simple" href="https:\/\/nit\.novapharmhealthcare\.com\/">[^<]*<\/a>/g,
    '<p>How can researchers connect evidence across disciplines? Explore the questions behind NOVA’s proposed research programme.</p><a class="simple" href="#research">Explore the research agenda ↓</a>');
  html = html.replace(" NIT artwork from its saved letterhead;", "");
  assert.doesNotMatch(html, /nit\.novapharmhealthcare\.com|innovation technology|NIT artwork/i);
  return html;
}

export function composePublicStory(html, id) {
  // The original-design overlay runs after the ordinary storefront withdrawal.
  // Apply the same rule here so rebuilding cannot surface historical offers.
  html = stripWithdrawnPublicLinks(html);
  if (id === "intelligence-v13") {
    html = replaceOnce(html, /Medicine, economics and scientific evidence\. Connected through intelligence, designed for the decisions that move healthcare forward\./g,
      "Start with a medicine. Find its regulatory records, clinical literature and market context in this research preview.");
    html = replaceOnce(html, /href="#intelligence">Explore the platform /g, 'href="#source-research">Research a medicine ');
    html = replaceOnce(html, /<table class="data12">/g, '<table class="data12"><caption>Illustrative records before and after review</caption>');
    html = replaceOnce(html, /<table class="data12 planmatrix12">/g, '<table class="data12 planmatrix12"><caption>Compare research plans and monthly prices</caption>');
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
  // Keep one header and one headline. The business links work without JS.
  html = replaceOnce(html, /<section aria-label="Our approach" class="v8band">[\s\S]*?<\/section>/g, "");
  html = replaceOnce(html, /<div class="hero10copy">([\s\S]*?)<div class="hero10actions">[\s\S]*?<\/div><\/div>/g,
    (_, intro) => {
      const lead = replaceOnce(intro, /Connecting the science of medicine with the world that needs it\./g,
        "We help manufacturers assess demand, regulatory requirements and distribution options for medicines in the UK.");
      const actions = '<div class="hero10actions"><a class="hero10primary" href="/partner-with-us/">Partner with us</a><a class="hero10secondary" href="#company">Our company</a></div>';
      return '<div class="np-front"><div class="hero10copy">' + lead + actions + '</div>' + publicPaths() + '</div>';
    });
  html = replaceOnce(html, /Science alone is not enough\. A medicine must be understood, sourced, made available and delivered responsibly\. We are building an organisation around that connection\./g,
    "For a medicine to reach patients, three questions matter. Who needs it? Can it be supplied reliably? What permissions are required?");
  html = replaceOnce(html, /<p class="kicker">06 \/ Responsibility<\/p>/g, '<p class="kicker">07 / Responsibility</p>');
  html = replaceOnce(html, /<p class="kicker">THE NEXT CHAPTER<\/p>/g, '<p class="kicker">Partnerships</p>');
  html = replaceOnce(html, /For manufacturers, healthcare organisations, research partners and the people we ultimately serve\./g,
    "Tell us which product and market you have in mind, and what you need to establish next.");
  html = replaceOnce(html, /<img alt="Healthcare professionals in a care setting"/g, '<img alt="One person holding another’s hand"');
  html = replaceOnce(html, /<img alt="Healthcare professional in a clinical setting"/g, '<img alt="A clinician using a phone"');
  return html;
}
