// The editorial and standard builds share one short, script-free directory.
export function publicPaths() {
  const routes = [
    ["/distribution/", "Distribution", "UK supply routes and partnerships"],
    ["/technology/", "NovaPharm Intelligence", "Medicine and market research"],
    ["/products/", "NovaBeauty", "Health and wellbeing products"]
  ];
  const links = routes.map(([href, title, description], index) =>
    `<a href="${href}"><span class="np-path-no" aria-hidden="true">0${index + 1}</span><span><strong>${title}</strong><small>${description}</small></span><span class="np-path-icon" aria-hidden="true">→</span></a>`);
  return `<section class="v8band np-paths" aria-label="Explore NovaPharm"><nav aria-label="Business areas">${links.join("")}</nav></section>`;
}
