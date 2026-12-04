import { readFileSync, writeFileSync } from "node:fs";
function scopeRecords(source){const rows=[...source.matchAll(/\{\s*slug:\s*"([a-z-]+)",\s*title:\s*"([^"]+)",\s*group:\s*"([^"]+)",\s*state:\s*"(existing-read-only|gated)"/g)].map(m=>({slug:m[1],title:m[2],group:m[3],state:m[4]}));if(rows.length!==22||new Set(rows.map(x=>x.slug)).size!==rows.length)throw Error("Canonical 22-workspace catalogue requires review");return rows}
// Shared retail and secure-service links are ordinary same-origin handoffs.
 // Keep existing cart, checkout, identity and consent implementations authoritative.
export function integrateApprovedServiceNavigation(html){
 const start="<!-- npx-canonical-services-start -->",end="<!-- npx-canonical-services-end -->";
 html=html.replace(/<!-- npx-canonical-services-start -->[\s\S]*?<!-- npx-canonical-services-end -->\r?\n?/g,"");
 const main=/<main\b[^>]*\bid="main"[^>]*>/;
 if(!main.test(html))throw Error("Canonical main shell missing");
 const nav=start+'<nav class="npx-canonical-services" aria-label="Shop and secure services"><div class="container npx-canonical-services-inner"><a href="/products/">Shop</a><a href="/products/nutraxin/bag/">Bag &amp; checkout</a><a href="/products/nutraxin/account/">My account</a><a href="/products/track/">Track an order</a><a href="https://intelligence.novapharmhealthcare.com/">Medicines Terminal sign-in</a><a href="https://portal.novapharmhealthcare.com/">Secure Portal</a></div></nav>'+end;
 return html.replace(main,tag=>nav+"\n"+tag);
}
function portApprovedEditorial(html,kind){
 const opening="<!-- npx-approved-editorial-chapters-start -->",closing="<!-- npx-approved-editorial-chapters-end -->";
 html=html.replace(/<!-- npx-approved-editorial-chapters-start -->[\s\S]*?<!-- npx-approved-editorial-chapters-end -->\r?\n?/g,"");
 const chapter=(id,kicker,title,copy,href,label)=>`<section id="${id}" class="npd-section npx-estate"><div class="npx-inner"><p class="npx-kicker">${kicker}</p><h2>${title}</h2><p class="npx-lede">${copy}</p><div class="npx-actions"><a href="${href}">${label}</a></div></div></section>`;
 const replaceExact=(old,next)=>{if(html.includes(old))html=html.replace(old,next);};
 const h2=(id,title)=>{const rx=new RegExp('(<h2\\b[^>]*\\bid="'+id+'"[^>]*>)[\\s\\S]*?(</h2>)');if(!rx.test(html))throw Error("Missing canonical heading "+id);html=html.replace(rx,(_,a,b)=>a+title+b);};
 let chapters;
 if(kind==="home"){
  replaceExact("Qualified sourcing, regulatory readiness and controlled B2B supply-chain development for the UK pharmaceutical market.","Connecting the science of medicine with the world that needs it.");
  replaceExact("Continuity begins before a product moves.","Behind every medicine, a life.");
  const sourcingHeading=/<h2\b[^>]*\bid="sourcing-title"[^>]*>[\s\S]*?<\/h2>/;
  if(sourcingHeading.test(html)){
   html=html.replace(sourcingHeading,tag=>tag
    .replace(/aria-label="[^"]*"/,'aria-label="The world. Within reach."')
    .replace(/>[\s\S]*<\/h2>/,">The world.<br>Within reach.</h2>"));
  }else replaceExact("Three routes. One evidence standard.","The world. Within reach.");
  replaceExact("Nineteen catalogue references. Presented as products, governed as evidence.","Health, in everyday life.");
  replaceExact("Bring the opportunity. We will start with the evidence.","Science. Access. Human possibility.");
  chapters=[
   chapter("v10-pandora","04 / PANDORA · Research concept","Better questions. Better decisions.","A decision is only as reliable as its evidence, assumptions and constraints. Explore our research approach and its illustrative scenarios.","/technology/v7/#pandora","Explore PANDORA"),
   chapter("v10-innovation","05 / NovaPharm Innovation Technology","Science is never finished.","Pharmaceutical strategy, product development, technology transfer and digital execution. Alongside our advisory work, NOVA explores a longer-term scientific research agenda.","https://nit.novapharmhealthcare.com/","Explore Innovation Technology"),
   chapter("v10-research","NOVA / Research agenda","Knowledge is only the beginning.","Understand the system, make it computable, challenge the result. Twelve connected disciplines form a proposed research agenda, not a claim of deployed capability.","/technology/v7/#research","Explore the research agenda")
  ];
 }else if(kind==="legacy"){
  const hero=/(<h1\b[^>]*\bid="npi-title"[^>]*>)[\s\S]*?(<\/h1>)/;
  if(!hero.test(html))throw Error("Missing canonical Intelligence hero");
  html=html.replace(hero,(_,a,b)=>a+"Understand what comes next."+b);
  html=html.replace(/(<p class="npi-hero-intro">)[\s\S]*?(<\/p>)/,(_,a,b)=>a+"Medicine, economics and scientific evidence. Connected through intelligence, designed for the decisions that move healthcare forward."+b);
  h2("npi-purpose-title","Data is everywhere. Understanding is not.");
  h2("npi-research-title","Start with a question. Follow the evidence.");
  h2("npi-terminal-title","See the whole system.");
  h2("npi-trust-title","Every conclusion should be accountable.");
  h2("npi-pricing-title","Choose the depth of your research.");
  h2("npi-final-title","Beyond information. Towards understanding.");
  // Retain the canonical three-layer family and the separately governed four-perspective directory.
  chapters=[
   chapter("v13-pandora","05 / PROJECT PANDORA","See the decision before you make it.","PANDORA is our decision-intelligence research direction: transform economic assumptions, mathematical constraints, uncertainty and evidence into alternatives that people can examine and challenge.","/technology/v7/#pandora","Explore decision scenarios"),
   chapter("v13-architecture","06 / THE ENGINEERING ESTATE","From raw information to reproducible intelligence.","Architecture programme: 19 sections and 120 milestones. Intended and source-candidate capabilities remain separate from independent production acceptance.","/technology/v7/#architecture","Explore the architecture"),
   chapter("v13-research","07 / NOVA SCIENTIFIC RESEARCH","Knowledge is a beginning. Discovery is the work.","Twelve disciplines, connected by mathematics, experimentation and independent verification. From the molecular scale to the universe.","/technology/v7/#research","Explore scientific research")
  ];
 }else return html;
 // The checked-in homepage and generated Apple homepage use different
 // product section markup. Both are canonical; neither permits an arbitrary fallback.
 const marker=kind==="home"?/<section\b[^>]*(?:\baria-labelledby="products-title"|\bclass="[^"]*\bnpd-product-feature\b[^"]*")[^>]*>/g:/<section\b[^>]*\bid="intelligence-trust"[^>]*>/g;
 const count=[...html.matchAll(marker)].length;
 if(count!==1)throw Error("Expected one canonical editorial insertion point: "+kind+"; found "+count);
 return html.replace(marker,tag=>opening+chapters.join("")+closing+"\n"+tag);
}
function transformApproved(html,rows,kind){const esc=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const start="<!-- npx-approved-integration-start -->",end="<!-- npx-approved-integration-end -->";
const css='<link rel="stylesheet" href="/assets/css/approved-home-intelligence.css">',js='<script src="/assets/js/approved-intelligence-scope.js" defer></script>';
html=html.replace(/<!-- npx-approved-integration-start -->[\s\S]*?<!-- npx-approved-integration-end -->/g,"");
if(!html.includes("/assets/css/approved-home-intelligence.css"))html=html.replace("</head>",css+"\n</head>");
if(!html.includes("/assets/js/approved-intelligence-scope.js"))html=html.replace("</body>",js+"\n</body>");
const count=rows.length;const isHome=kind==="home";const links=rows.map(x=>`<li data-npx-record data-npx-state="${esc(x.state)}" data-npx-group="${esc(x.group)}"><a href="/technology/#workspace-${esc(x.slug)}"><strong>${esc(x.title)}</strong><span>${esc(x.group)} · ${x.state==="gated"?"Release gated":"Existing read-only route; access required"}</span></a></li>`).join("");
const groups=[...new Set(rows.map(x=>x.group))];const groupOptions=groups.map(group=>`<option value="${esc(group)}">${esc(group)}</option>`).join("");
const purpose=isHome?`<div class="npx-purpose" data-npx-purpose><p class="npx-kicker">01 / Our purpose</p><h2>Healthcare is a human need. <span>Access is a systems challenge.</span></h2><p class="npx-lede">Science alone is not enough. A medicine must be understood, sourced, made available and delivered responsibly. We are building an organisation around that connection.</p><div class="npx-divisions" aria-label="NovaPharm divisions"><a href="/oncology/"><small>01</small><strong>NovaPharm Healthcare</strong><span>Medicines, specialist healthcare and consumer wellbeing.</span></a><a href="/services/"><small>02</small><strong>NovaPharm Distribution</strong><span>Global sourcing, procurement and supply infrastructure.</span></a><a href="/technology/"><small>03</small><strong>NovaPharm Intelligence</strong><span>Scientific evidence, economic analysis and decision technology.</span></a><a href="https://nit.novapharmhealthcare.com/"><small>04</small><strong>NovaPharm Innovation Technology</strong><span>Pharmaceutical strategy, execution advisory and technology.</span></a></div></div>`:"";
const assurance=isHome?`<div class="npx-assurance" data-npx-assurance><p class="npx-kicker">06 / Responsibility</p><h2>Trust is earned. Not assumed.</h2><p class="npx-lede">Our approach places evidence, quality and accountable governance at the centre of the work. Regulated activities remain subject to applicable authorisations. Research outputs are not clinical guidance.</p><a href="/trust-centre/">Our standards</a></div>`:`<div class="npx-assurance" data-npx-assurance><p class="npx-kicker">08 / Responsible intelligence</p><h2>Every conclusion should be accountable.</h2><p class="npx-lede">Not a promise of certainty. A way to see how a conclusion was reached, what remains unknown and who must review it.</p><p>Evidence before authority. Independent production acceptance and source rights remain separate.</p><a href="/trust-centre/">Explore the Trust Centre</a></div>`;
const scope=`${start}<div class="npx-estate" data-npx-scope><div class="npx-inner">${purpose}<p class="npx-kicker">NOVAPHARM INTELLIGENCE / RESEARCH AND DEVELOPMENT</p><h2>${isHome?"See the whole system.":"One medicine. Many perspectives."}</h2><p class="npx-lede">A connected research estate, from molecular evidence to economics and the decisions that move healthcare forward. Professional data and execution remain subject to source rights, access and acceptance.</p>${isHome?"":'<h3 class="npx-ecosystem-title">Four perspectives. One connected intelligence.</h3>'}<div class="npx-products"><a href="/technology/v7/#ecosystem"><strong>NOVA</strong><span>Scientific reasoning and governed retrieval</span></a><a href="/technology/v7/#terminal"><strong>Medicines Terminal</strong><span>Identity, evidence, markets and geography</span></a><a href="/technology/v7/#pandora"><strong>PANDORA</strong><span>Economic scenarios and reviewable decisions</span></a><a href="/technology/v7/#architecture"><strong>ASTRA</strong><span>Research planning and investigation · in development</span></a></div><details class="npx-directory"${isHome?"":" open"}><summary><strong>${count} canonical workspaces</strong><span>Explore the directory</span></summary><label class="npx-search">Find a workspace <input type="search" data-npx-filter placeholder="Search medicines, markets, evidence…" autocomplete="off"></label><div class="npx-filters"><label>Availability <select data-npx-availability><option value="">All workspaces</option><option value="existing-read-only">Existing read-only; access required</option><option value="gated">Release gated</option></select></label><label>Workspace group <select data-npx-group-filter><option value="">All groups</option>${groupOptions}</select></label><button type="button" data-npx-reset>Clear filters</button></div><p data-npx-result role="status" aria-live="polite">${count} workspaces</p><ul class="npx-records">${links}</ul><p data-npx-empty hidden>No workspaces match these filters.</p></details><p class="npx-boundary">Programme targets: 250 geographic scopes, 30 data domains and 51 therapeutic scopes; targets do not assert live coverage. The directory is generated from the same workspace catalogue used by the authenticated application. No public access to protected records.</p><div class="npx-actions"><a href="/technology/v7/#research">Explore public research</a><a href="https://intelligence.novapharmhealthcare.com/">Sign in to the Medicines Terminal</a></div>${assurance}</div></div>${end}`;
if(isHome){const h1=/<h1\b([^>]*)>Medicine\. Where it needs to be\.?<\/h1>/i;if(h1.test(html))html=html.replace(h1,'<h1$1>Medicine. Beyond borders.</h1>');if(!html.includes("Medicine. Beyond borders."))throw Error("Homepage hero marker missing");html=html.replace(/(<section\b[^>]*class="[^"]*(?:npd-apple-hero|npd-hero-media|pharma-hero)[^"]*"[^>]*>)/,tag=>tag.includes("npx-hero")?tag:tag.replace('class="','class="npx-hero '));
const at=html.indexOf("</section>",html.indexOf("<main"));if(at<0)throw Error("Missing homepage hero");html=html.slice(0,at+10)+scope+html.slice(at+10);
}else if(kind==="legacy"){const marker=/<section\b[^>]*\bid="intelligence-workspaces"[^>]*>/;if(!marker.test(html))throw Error("Missing legacy workspace section");html=html.replace(marker,tag=>scope+tag);}else{const marker='<div class="directory">';if(!html.includes(marker))throw Error("Missing V7 directory");html=html.replace(marker,scope+marker);}
return kind==="home"||kind==="legacy"?integrateApprovedServiceNavigation(portApprovedEditorial(html,kind)):html}
const rows=scopeRecords(readFileSync("apps/portal/data/intelligence-workspaces.ts","utf8"));
for(const [path,kind] of [["index.html","home"],["technology/v7/index.html","intelligence"],["technology/index.html","legacy"]]){
 const original=readFileSync(path,"utf8");
 const updated=transformApproved(original,rows,kind);
 if(transformApproved(updated,rows,kind)!==updated) throw Error("Non-idempotent approved design transform: "+path);
 writeFileSync(path,updated,"utf8");
}
console.log("Integrated approved design navigation from "+rows.length+" canonical workspace definitions");
