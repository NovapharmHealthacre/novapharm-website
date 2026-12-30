import { publicPaths } from "./lib/public-paths.mjs";
// The existing Oncology release remains pinned to its own approved shell.
// Keep a single navigation script per page. Leave script-free documents alone.
import {readFileSync,writeFileSync} from "node:fs";
import {relative,sep} from "node:path";
import {publicRtlFiles} from "./finalize-public-rtl.mjs";

const sheet = "/assets/css/public-interactions.css";
for (const file of publicRtlFiles()) {
  const route = relative(process.cwd(),file).split(sep);
  // The managed Contact form composes its header from the original shell.
  // Preserve its one reviewed script and stylesheet along with Oncology.
  if (route[0] === "oncology" || route[0] === "contact") continue;
  const original = readFileSync(file,"utf8");
  let html = original.replace(/(<script\b[^>]*\bsrc=")\/assets\/js\/novapharm\.js(?=")/g,
    "$1/assets/js/public-interactions.js");
  if (!html.includes(sheet)) {
    html = html.replace(/<link\b[^>]*href="\/assets\/css\/novapharm\.bundle\.css(?:\?[^"]*)?"[^>]*>/,
      link => link + '<link rel="stylesheet" href="' + sheet + '">');
  }
  if (file === "index.html" || route.join("/") === "index.html") {
    if (!html.includes('class="np-front"')) {
      const opening = '<div class="container nph-earth-hero-content">';
      const photo = '<img class="nph-earth-hero-landscape"';
      if (html.split(opening).length !== 2 || html.split(photo).length !== 2) throw Error("Check the homepage hero before inserting the business directory.");
      html = html.replace(opening, '<div class="np-front">' + opening)
        .replace(photo, publicPaths() + '</div>' + photo);
    }
  }
  if (html !== original) writeFileSync(file,html,"utf8");
}
