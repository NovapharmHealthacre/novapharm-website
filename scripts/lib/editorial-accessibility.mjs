import assert from "node:assert/strict";

export const homeResearchContrast = ".researchline10 summary span{color:#626760}";
export const intelligenceResearchContrast = `
.small12,.foot12,.atlasnote10,#saveinfo12,#intelligence>.notice,
button:is([data-engine],[data-plan12])>small,button[data-rel13]>span,
.record13>span,.data12 thead th,.planmatrix12 thead th,
button:is([data-arch12],[data-disc12])>span{color:#4b5b72}
.tablewrap12[tabindex]:focus-visible{outline:2px solid #2546d8;outline-offset:3px}
`;
export const oncologyResearchContrast = "#intelligence .intro h2{color:#fff}.axis span{color:#626268}";
export const intelligenceTableKeyboard = `
for (const tableRegion of document.querySelectorAll('.tablewrap12[data-research-table-scroll]')) {
  tableRegion.addEventListener('keydown', event => {
    if (event.target !== tableRegion || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        tableRegion.scrollWidth <= tableRegion.clientWidth ||
        !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    tableRegion.scrollBy({ left: event.key === 'ArrowRight' ? 48 : -48, behavior: 'instant' });
  });
}
`;

// Name only the two review tables that overflow at narrow widths. Preserve
// their native table semantics and do not add tab stops to other containers.
export function labelIntelligenceResearchTables(html) {
  for (const [section, name] of [
    ["evidencelab12", "Evidence comparison table"],
    ["plans", "Research plans comparison table"]
  ]) {
    const start = html.indexOf('id="' + section + '"');
    assert.ok(start >= 0, "Missing reviewed table container: " + section);
    const wrapper = '<div class="tablewrap12">';
    const at = html.indexOf(wrapper, start);
    assert.ok(at >= 0 && at < html.indexOf("</section>", start), "Missing reviewed table wrapper: " + section);
    const label = '<div class="tablewrap12" data-research-table-scroll tabindex="0" role="region" aria-label="' + name + '">';
    html = html.slice(0, at) + label + html.slice(at + wrapper.length);
  }
  return html;
}
