import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const repositoryRoot = path.resolve(process.cwd(), "../..");
const brandTarget = path.resolve("public/assets/brand");
await rm(brandTarget, { recursive: true, force: true });
await mkdir(brandTarget, { recursive: true });
await cp(path.join(repositoryRoot, "assets/brand"), brandTarget, { recursive: true });

// The approved portal photograph is decorative, public and separate from the
// governed medicinal datasets. Copy it into the standalone Next.js build.
const humanHeroTarget = path.resolve("public/assets/media/portal");
await mkdir(humanHeroTarget, { recursive: true });
await cp(
  path.join(repositoryRoot, "assets/media/portal/npi-human-portal.webp"),
  path.join(humanHeroTarget, "npi-human-portal.webp"),
);
await cp(
  path.join(repositoryRoot, "assets/media/portal/npi-human-portrait-hd.avif"),
  path.join(humanHeroTarget, "npi-human-portrait-hd.avif"),
);
await cp(
  path.join(repositoryRoot, "assets/media/portal/npi-human-portrait-approved.webp"),
  path.join(humanHeroTarget, "npi-human-portrait-approved.webp"),
);

/* Founder visual assets are local first-party photographs, not mock capability data. */
const founderTarget = path.resolve("public/assets/media/founder");
await mkdir(founderTarget, { recursive: true });
for (const [source, output] of [
  ["assets/media/technology/novapharm-intelligence-hero.avif", "hero-editorial.avif"],
  ["assets/media/modules/product-portfolio-evidence-960.jpg", "medicine.jpg"],
  ["assets/media/modules/technology-traceability-960.jpg", "market.jpg"],
  ["assets/media/about/novapharm-warehouse-original.jpg", "supply.jpg"],
  ["assets/media/modules/careers-specialist-team-960.jpg", "biotech.jpg"],
  ["assets/media/modules/investors-capital-readiness-960.jpg", "decisions.jpg"],
]) {
  await cp(path.join(repositoryRoot, source), path.join(founderTarget, output));
}

// Use reviewed catalogue imagery without republishing withdrawn product packshots.
const withdrawnTarget = path.resolve("public/assets/media/products/nutraxin");
await rm(withdrawnTarget, { recursive: true, force: true });
const connectiveTarget = path.resolve("public/assets/media/products/connective");
for (const gtin of ["5021265220076", "5021265220175", "5021265220403"]) {
  const target = path.join(connectiveTarget, gtin);
  await mkdir(target, { recursive: true });
  await cp(path.join(repositoryRoot, "assets/media/products/connective", gtin, "front-800.webp"), path.join(target, "front-800.webp"));
}

console.log("Portal brand, founder photographs and approved catalogue assets synchronised.");

/* Reuse the exact owner-approved V7 assets in the private portal build. */
const intelligenceTarget = path.resolve("public/assets/media/intelligence-v7");
await mkdir(intelligenceTarget, { recursive: true });
for (const file of ["wordmark-white.svg", "earth.webp", "map-uk.webp", "map-world.webp"]) {
  await cp(path.join(repositoryRoot, "assets/media/intelligence-v7", file), path.join(intelligenceTarget, file));
}
