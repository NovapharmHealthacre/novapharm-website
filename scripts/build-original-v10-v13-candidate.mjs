import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {resolve,dirname,join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
const root=resolve(new URL("..",import.meta.url).pathname);
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const manifest=JSON.parse(readFileSync(join(root,"src/content/approved-v10-v13.json"),"utf8"));
const esc=s=>s.replaceAll("&","&amp;").replaceAll('"',"&quot;");
const dec=s=>s.replaceAll("&amp;","&");
const routes=[
 {id:"homepage-v10",file:"index.html",className:"hero10",oldHero:"nph-earth-hero",sections:12},
 {id:"intelligence-v13",file:"technology/index.html",className:"techhero",oldHero:"hero-sequence",sections:11}
];
const stylesheet=':root{--container:1200px;--text:#0b0b0e;--surface:#fff}.cookie-banner{position:fixed;bottom:0;left:0;right:0;z-index:100;background:#fff;color:#0b0b0e;border-top:1px solid #dedcd5;padding:20px;box-shadow:0 -8px 25px #0002}.cookie-banner-inner{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:center}.cookie-banner h2,.cookie-dialog h2{font-size:24px;letter-spacing:normal}.cookie-banner p{font-size:14px}.cookie-actions,.cookie-dialog-actions{display:flex;flex-wrap:wrap;gap:8px}.cookie-banner button,.cookie-dialog button,[data-original-services] button{padding:10px 14px;min-height:44px;border:1px solid #0b0b0e;background:#fff;color:#0b0b0e}.cookie-dialog{max-width:min(680px,calc(100% - 24px));max-height:86vh;overflow:auto;background:#fff;color:#0b0b0e;border:1px solid #dedcd5;padding:24px}.cookie-dialog::backdrop{background:#0008}.cookie-dialog-heading{display:flex;justify-content:space-between;gap:16px}.cookie-preferences fieldset label{display:flex;justify-content:space-between;padding:12px;gap:12px}.cookie-preferences small{display:block}.cookie-dialog-actions{margin-block:14px}[data-original-services]{display:flex;flex-wrap:wrap;gap:16px;align-items:center;padding:16px var(--pad);font-size:12px;border-top:1px solid #dedcd5;background:white;color:#0b0b0e}@media(max-width:760px){.cookie-banner-inner{grid-template-columns:1fr}}';
const governedServiceLinks=[
 ["/products/","Shop"],
 ["/products/nutraxin/bag/","Bag &amp; checkout"],
 ["/products/nutraxin/account/","My account"],
 ["/products/track/","Track an order"],
 ["/account-application/","Open a business account"],
 ["https://intelligence.novapharmhealthcare.com/","Medicines Terminal sign-in"],
 ["https://portal.novapharmhealthcare.com/","Secure Portal"],
 ["/legal/privacy/","Privacy"],
 ["/legal/cookies/","Cookie notice"]
];
export function renderOriginalServiceHandoffs(canonical){
 const published=new Set(
  [...canonical.matchAll(/<a\b[^>]*>/gi)]
   .map(([tag])=>tag.match(/\shref\s*=\s*(?:"([^"]+)"|'([^']+)')/i))
   .filter(Boolean)
   .map(([,double,single])=>dec(double??single))
 );
 const links=governedServiceLinks.map(([href,label])=>{
  assert.ok(published.has(href),"Canonical public service handoff missing: "+href);
  return '<a href="'+esc(href)+'">'+label+'</a>';
 });
 return '<nav data-original-services aria-label="Existing secure services">'+links.join("")+'<button type="button" data-cookie-settings>Cookie settings</button></nav>';
}
// Keep payment and identity authority with existing canonical links. These
// are explicit user navigations, never form submissions or entitlement grants.
function canonicalPlanHandoffs(prior){
 const section=prior.match(/<section id="intelligence-pricing"[\s\S]*?<\/section>/)?.[0];assert.ok(section,"Canonical pricing authority missing");
 const specs=[["trial","Free Trial","Create free account"],["starter","Starter","Continue to secure Stripe Checkout"],["professional","Professional","Continue to secure Stripe Checkout"],["enterprise","Enterprise","Contact sales"]];
 const allowed=(raw,id)=>{
  const u=new URL(raw.replaceAll("&amp;","&"),"https://novapharmhealthcare.com");
  assert.ok(!u.username&&!u.password&&!u.hash);
  if(id==="trial")assert.equal(u.href,"https://intelligence.novapharmhealthcare.com/auth/customer/register");
  else if(id==="enterprise"){assert.equal(u.origin,"https://novapharmhealthcare.com");assert.equal(u.pathname,"/contact/");assert.equal(u.searchParams.get("intelligencePlan"),"enterprise");}
  else{assert.equal(u.origin,"https://buy.stripe.com");assert.match(u.pathname,/^\/[A-Za-z0-9]+$/);assert.equal(u.search,"");}
  return raw;
 };
 const plans=specs.map(([id,name,label],i)=>{
  const card=[...section.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/g)].map(m=>m[0]).find(x=>x.includes('data-npi-plan="'+id+'"'));
  assert.ok(card,"Missing canonical plan "+id);
  const href=card.match(/<a\b[^>]*class="npi-plan-cta"[^>]*href="([^"]+)"/)?.[1];assert.ok(href);
  const price=card.match(/<div class="npi-plan-price[^"]*">[\s\S]*?<strong>([^<]+)<\/strong>/)?.[1];assert.equal(price,["£0","£199","£699","Custom"][i]);
  return '<div id="original-plan-'+i+'"><strong>'+name+'</strong> <a href="'+esc(dec(allowed(href,id)))+'">'+label+'</a></div>';
 });
 const management=section.match(/href="(https:\/\/billing\.stripe\.com\/p\/login\/[A-Za-z0-9]+)">Manage subscription<\/a>/)?.[1];assert.ok(management);
 const disclosures=[...section.matchAll(/<p class="npi-pricing-footnote[^"]*"[^>]*>([^<]+)<\/p>/g)].map(m=>m[1]);
 assert.equal(disclosures.length,2);
 for(const required of ["excluding applicable VAT","renew monthly until cancelled","Payment is not an automatic medicine-data entitlement","does not automatically convert into a paid subscription"])assert.ok(disclosures.join(" ").includes(required));
 return '<aside data-original-plan-actions aria-label="Official subscription and account actions"><h2>Official plan actions</h2>'+plans.join("")+disclosures.map(d=>"<p>"+esc(d)+"</p>").join("")+'<a href="'+esc(management)+'">Manage subscription</a></aside>';
}
export function buildOriginalDesignCandidate(output){
 // Do not write into any tracked/public directory. This is a separately built,
 // canonical-shaped acceptance artifact, NOT an alternate production publisher.
 output=resolve(output);assert.ok(output.startsWith(resolve(tmpdir())+"/"),"Original design candidate must be outside the repository under the temporary directory");
 const reports=[];
 const mediaRoot=join(output,"assets/original-design");
 mkdirSync(mediaRoot,{recursive:true});
 const sourceMap={};
 const candidateRoot=join(output,"candidate"),referenceRoot=join(output,"reference");
 for(const route of routes){
  const ref=manifest.references.find(x=>x.id===route.id);
  const bytes=readFileSync(join(root,ref.source));assert.equal(bytes.length,ref.bytes);assert.equal(digest(bytes),ref.sha256);
  const original=bytes.toString("utf8");
  assert.ok(original.includes('class="'+route.className+(route.id==="homepage-v10"?" photo":"")+'"'));
  const styles=[];const scripts=[];const inline=new Map();
  const styleAttr=(_,value)=>{
   // Only exact source literals; dynamic colour handled below.
   assert.ok(!value.includes("\${")&&!/[{}<>]/.test(value),"Unsupported inline declaration");
   const key="s"+digest(value).slice(0,12);inline.set(key,value);return 'data-original-style="'+key+'"';
  };
  let html=original.replace(/<style>([\s\S]*?)<\/style>/gi,(_,css)=>{styles.push(css);return "";});
  assert.equal(styles.length,1);
  html=html.replace(/<script>([\s\S]*?)<\/script>/gi,(_,js)=>{
   js=js.replace('style="font-size:11px;color:\${c||[\'#2546d8\',\'#d51c2f\',\'#008c83\'][i%3]}"','data-original-series-colour="\${c||[\'#2546d8\',\'#d51c2f\',\'#008c83\'][i%3]}"');
   js=js.replace(/\bstyle="([^"]+)"/g,styleAttr);
   // Original demonstrations are local, bounded and explicitly simulated.
   assert.doesNotMatch(js,/\b(?:fetch|XMLHttpRequest|WebSocket|eval|Function)\s*\(/);
   assert.doesNotMatch(js,/\b(?:localStorage|sessionStorage|document\.cookie)\b/);
   if(route.id==="intelligence-v13"&&js.includes("const plans12=")){
    const legacy='href="https://novapharmhealthcare.com/technology/#intelligence-pricing">View official plan';
    assert.equal(js.split(legacy).length,2,"Expected one legacy plan self-link");
    js=js.replace(legacy,'href="#original-plan-${i}">View official plan');
   }
   scripts.push(js);return '<script src="/assets/original-design/'+route.id+'-'+scripts.length+'.js" defer></script>';
  });
  assert.equal(scripts.length,route.id==="homepage-v10"?2:4);
  html=html.replace(/\bstyle="([^"]+)"/g,styleAttr);
  html=html.replace(/ onerror="this\.hidden=true;this\.parentElement\.classList\.add\('offline12'\)"/g,' data-original-offline');
  assert.doesNotMatch(html,/\s(?:on[a-z]+|style)\s*=/i,"No inline executable or CSS attributes");
  const files=[];
  html=html.replace(/<img\b[^>]*>/gi,tag=>tag.replace(/\bsrc="(https:\/\/[^"]+)"/i,(_,raw)=>{
   const url=dec(raw),key=digest(url).slice(0,24),path="/assets/original-design/photos/"+key;
   let sourceFile=null;
   const parsed=new URL(url);
   // Existing same-origin product images may be reused by exact path only.
   if(parsed.origin==="https://novapharmhealthcare.com"&&parsed.pathname.startsWith("/assets/media/products/")){
    const target=join(root,parsed.pathname.slice(1));if(existsSync(target))sourceFile=target;
   }
   const status=sourceFile?"repository-product-image":"unresolved-exact-photograph";
   const hash=sourceFile?digest(readFileSync(sourceFile)):null;
   sourceMap[url]={path,sourceFile,status,hash};
   files.push({url,path,status,sha256:hash});
   return 'src="'+path+'"';
  }));
  const css=styles[0]+"\n"+[...inline].map(([k,v])=>'[data-original-style="'+k+'"]{'+v+'}').join("\n")+'\n[data-original-series-colour]{font-size:11px}[data-original-series-colour="#2546d8"]{color:#2546d8}[data-original-series-colour="#d51c2f"]{color:#d51c2f}[data-original-series-colour="#008c83"]{color:#008c83}';
  writeFileSync(join(mediaRoot,route.id+".css"),css);
  scripts.forEach((js,i)=>writeFileSync(join(mediaRoot,route.id+"-"+(i+1)+".js"),js));
  writeFileSync(join(mediaRoot,route.id+"-media.js"),'for(const i of document.querySelectorAll("[data-original-offline]")){const fallback=()=>{i.hidden=true;i.parentElement.classList.add("offline12")};i.addEventListener("error",fallback,{once:true});if(i.complete&&!i.naturalWidth)fallback();}');
  // Copy governed SEO metadata into the candidate, but keep noindex until
  // independent acceptance. Old visual CSS, old hero and old page JS are NOT imported.
  const prior=readFileSync(join(root,route.file),"utf8");
  const oldHead=prior.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];assert.ok(oldHead);
  const metadata=(oldHead.match(/<title>[\s\S]*?<\/title>|<meta\b[^>]*>|<link\b[^>]*>|<script type="application\/ld\+json">[\s\S]*?<\/script>/gi)||[]).filter(t=>/^<title>|^<script type="application\/ld\+json"|^<meta\b[^>]*(?:name="(?:description|author|referrer|twitter:[^"]+|theme-color)"|property="og:[^"]+")|^<link\b[^>]*rel="(?:canonical|alternate|icon|apple-touch-icon|mask-icon|manifest)"/i.test(t)).join("\n");
  html=html.replace(/<title>[\s\S]*?<\/title>/i,"").replace(/<meta\b[^>]*name="description"[^>]*>/i,"");
  // Candidate CSP prohibits network and form submission. Research form is a
  // local demonstration; existing customer sign-in and checkout remain links.
  const csp="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'";
  html=html.replace("</head>",'<meta http-equiv="Content-Security-Policy" content="'+esc(csp)+'">'+metadata+'<link rel="stylesheet" href="/assets/original-design/'+route.id+'.css"><link rel="stylesheet" href="/assets/original-design/services.css"></head>');
  html=html.replace("</body>",(route.id==="intelligence-v13"?canonicalPlanHandoffs(prior):"")+renderOriginalServiceHandoffs(prior)+'<script src="/assets/original-design/'+route.id+'-media.js" defer></script><script type="module" src="/assets/js/cookie-consent.js"></script></body>');
  assert.ok(!html.includes(route.oldHero),"Obsolete hero must never enter original design candidate");
  const sectionCount=(html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1].match(/<section\b/g)||[]).length;
  // The original also contains nested sections: compare the entire source count.
  const originalCount=(original.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1].match(/<section\b/g)||[]).length;
  assert.equal(sectionCount,originalCount);
  const candidate=join(candidateRoot,route.file),reference=join(referenceRoot,route.file);
  mkdirSync(dirname(candidate),{recursive:true});mkdirSync(dirname(reference),{recursive:true});
  writeFileSync(candidate,html);writeFileSync(reference,bytes);
  reports.push({id:route.id,route:ref.route,sourceSha256:ref.sha256,sections:route.sections,photoRecords:files,unresolvedPhotoCount:files.filter(f=>!f.sha256).length,sourceDriven:true,obsoleteHeroRemoved:true});
 }
 writeFileSync(join(mediaRoot,"services.css"),stylesheet+'[data-original-plan-actions]{padding:24px var(--pad);display:grid;gap:14px;background:#f8f7f3;color:#0b0b0e;font-size:14px;border-top:1px solid #dedcd5}[data-original-plan-actions] h2{font-size:24px;letter-spacing:normal}[data-original-plan-actions] a{text-decoration:underline;text-underline-offset:3px}[data-original-plan-actions] div{scroll-margin-top:24px;display:flex;flex-wrap:wrap;gap:12px}[data-original-plan-actions] a:focus-visible{outline:3px solid #2546d8}');
 // No fabricated independent clearance or activation. The artifact is blocked
 // until all exact image assets and production service contracts are accepted.
 const report={releaseReady:false,publication:"not-authorized-by-this-candidate",reports,sourceMap};
 writeFileSync(join(output,"candidate-report.json"),JSON.stringify(report,null,2));
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const report=buildOriginalDesignCandidate(process.argv[2]);
 console.log(JSON.stringify({publication:report.publication,reports:report.reports},null,2));
}
