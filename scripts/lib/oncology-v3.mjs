import {readFileSync,existsSync,mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,dirname} from "node:path";
import assert from "node:assert/strict";
import {oncologyResearchContrast} from "./editorial-accessibility.mjs";
import {approvedOncologyMedia,readOwnerMediaPolicy} from "./oncology-media-approval.mjs";
import { oncologyContent } from "../../src/content/oncology-content.mjs";
const read=(root,p)=>readFileSync(resolve(root,p),"utf8");
const esc=s=>s.replace(/&/g,"&amp;").replace(/"/g,"&quot;");
const decode=s=>s.replace(/&amp;/g,"&");

// This extracts the single attribute-free script from the immutable review
// archive; it is not an HTML sanitizer. Reject ambiguous script markup.
export function extractApprovedReviewScript(html) {
 const tags=[...html.matchAll(/<script\b[^>]*>/gi)];
 const blocks=[...html.matchAll(/<script>([\s\S]*?)<\/script\s*>/gi)];
 assert.equal(tags.length,1,"Expected one review script tag");
 assert.equal(blocks.length,1,"Expected one complete attribute-free review script");
 return blocks[0][1];
}

export function compileOncologyV3(root,{preview=false}={}){
 const source=read(root,"src/content/oncology-v3/approved-review.html.txt");
 const register=JSON.parse(read(root,"src/content/oncology-v3/media-register.json"));
 const release=JSON.parse(read(root,"src/content/oncology-v3/release.json"));
 const brand=JSON.parse(read(root,"config/brand-identities.json")).brands;
 const urls=[...new Set([...source.matchAll(/<img\b[^>]*>/g)].flatMap(m=>[...m[0].matchAll(/\b(?:src|data-fallback)="(https:\/\/[^"]+)"/g)].map(x=>decode(x[1]))))].sort();
 assert.deepEqual(register.assets.map(x=>x.source).sort(),urls);
 const approved=new Map();
 const policy=readOwnerMediaPolicy(root);
 for(const [i,a] of register.assets.entries()){
  const accepted=approvedOncologyMedia(root,a,i+1,policy);
  if(accepted)approved.set(a.source,accepted);
 }
 if(!preview){
  if(!release.enabled)return {enabled:false,body:"",css:"",js:"",blocked:urls.length-approved.size};
  assert.equal(approved.size,urls.length,"All media must have valid scoped approval and verified bytes");
  for(const k of ["independentAcceptance","scienceReview","mediaReview","legacyContractMigration","exactHeadBrowserEvidence"])assert.ok(typeof release[k]==="string"&&release[k].trim(),"Missing "+k);
 }
 const main=source.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
 const sub=source.match(/<div class="sub"[\s\S]*?<\/nav><\/div><\/div>/)?.[0];
 const dialog=source.match(/<dialog[\s\S]*?<\/dialog>/)?.[0];
 assert.ok(main&&sub&&dialog,"Approved source structure missing");
 const faq = '<section class="wrap v3-faq" id="oncology-faqs" aria-label="Operating boundaries"><details><summary>Operating boundaries and common questions</summary>'+oncologyContent.faqs.map(([question,answer])=>'<details><summary>'+esc(question)+'</summary><p>'+esc(answer)+'</p></details>').join("")+'</details></section>';
 let body='<span id="top" class="v3-anchor" aria-hidden="true"></span>'+sub+main.replace('<section class="closing" id="partner">',faq+'<section class="closing" id="partner">')+dialog;
 body=body.replace(/<img\b[^>]*>/g,tag=>{
  if(tag.includes('alt="NovaPharm Intelligence"'))return '<img alt="NovaPharm Intelligence" class="intellogo" src="'+esc(brand.intelligence.darkSurfaceVector)+'"/>';
  const original=tag.match(/\bsrc="(https:\/\/[^"]+)"/)?.[1];
  const decision=original&&approved.get(decode(original))?.ownerMediaDecision;
  const fallbackOriginal=tag.match(/\bdata-fallback="(https:\/\/[^"]+)"/)?.[1];
  const fallbackDecisionV100=fallbackOriginal&&approved.get(decode(fallbackOriginal))?.ownerMediaDecision;
  let rendered=tag.replace(/\b(src|data-fallback)="(https:\/\/[^"]+)"/g,(_,attr,url)=>{
   const a=approved.get(decode(url));return a?attr+'="/'+esc(a.localPath)+'"':'data-unapproved-'+attr+'="'+esc(decode(url))+'"';
  });
  if(fallbackDecisionV100){
   rendered=/\bdata-fallback-alt="[^"]*"/.test(rendered)?rendered.replace(/\bdata-fallback-alt="[^"]*"/,()=> 'data-fallback-alt="'+esc(fallbackDecisionV100.alt)+'"'):rendered.replace(/<img\b/,'<img data-fallback-alt="'+esc(fallbackDecisionV100.alt)+'"');
  }
  if(!decision)return rendered;
  return /\balt="[^"]*"/.test(rendered)?rendered.replace(/\balt="[^"]*"/,()=> 'alt="'+esc(decision.alt)+'"'):rendered.replace(/<img\b/,'<img alt="'+esc(decision.alt)+'"');
 });
 body=body.replace(/href="https:\/\/novapharmhealthcare\.com\/([^"]*)"/g,'href="/$1"')
 .replace('href="/contact/">Explore qualified collaboration','href="/contact/?enquiry=Oncology%20%26%20specialist%20medicines">Explore qualified collaboration')
 .replace('<section class="soft program">','<section class="soft program" id="programmes">')
 .replace('<section class="soft landscape" id="landscape">','<section class="soft landscape" id="landscape"><span id="oncology-focus" class="v3-anchor" aria-hidden="true"></span>')
 .replace('<section class="wrap purpose" id="purpose">','<section class="wrap purpose" id="purpose"><span id="approach" class="v3-anchor" aria-hidden="true"></span>')
 .replace('<section class="wrap" id="quality">','<section class="wrap" id="quality"><span id="evidence" class="v3-anchor" aria-hidden="true"></span><span id="governance" class="v3-anchor" aria-hidden="true"></span><span id="continuity-architecture" class="v3-anchor" aria-hidden="true"></span>')
 .replace('<section class="soft program" id="programmes">','<section class="soft program" id="programmes"><span id="product-readiness" class="v3-anchor" aria-hidden="true"></span><span id="formulation-navigator" class="v3-anchor" aria-hidden="true"></span>')
 .replace('<div class="wrap scope" id="scope">','<div class="wrap scope" id="scope"><span id="scope-boundary" class="v3-anchor" aria-hidden="true"></span>')
 .replace('<section class="closing" id="partner">','<section class="closing" id="partner"><span id="oncology-enquiry" class="v3-anchor" aria-hidden="true"></span>')
 .replace('id="detail"','id="detail" aria-labelledby="detailTitle"')
 .replace(/Photograph unavailable — internet connection required for this review image\./g,"Representative photograph unavailable.");
 body=body.replace("Colourised scanning electron micrograph · representative cancer research imagery.","Representative cancer research microscopy. See photograph credits for the source and technique.");
 const htmlText=s=>esc(s).replace(/</g,"&lt;").replace(/>/g,"&gt;");
 const credits=[...approved.values()].filter(a=>a.approvalMode==="owner-licensed-editorial").map(a=>{
  const d=a.ownerMediaDecision;
  return '<li>'+htmlText(d.caption)+' Credit: '+htmlText(d.credit)+'. <a href="'+esc(d.replacementSource)+'">Source</a> · <a href="'+esc(d.licenceUrl)+'">Licence</a>. '+htmlText(d.changes)+'. Derivative: '+htmlText(d.derivativeLicence)+'.</li>';
 });
 if(credits.length)body+='<section class="wrap v3-media-credits" aria-label="Photograph credits"><h2>Photograph credits</h2><ul>'+credits.join("")+'</ul></section>';
 const styles=new Map();
 body=body.replace(/\sstyle="([^"]*)"/g,(_,v)=>{if(!v)return "";if(!styles.has(v))styles.set(v,"npoc-v3-inline-"+styles.size);return ' data-v3-style="'+styles.get(v)+'"';});
 let css=source.match(/<style>([\s\S]*?)<\/style>/)[1];
 css=css.replace(/:root\{/g,":scope{").replace(/html\{scroll-behavior:smooth;scroll-padding-top:80px\}/g,"").replace(/body\{/g,":scope{").replace(/html\{scroll-behavior:auto\}/g,"").replace(/--ink:#151518/g,"--ink:#0B0B0E");
 css+="\n"+[...styles].map(([v,k])=>'[data-v3-style="'+k+'"]{'+v+'}').join("\n");
 css+="\n.v3-anchor{display:block;position:absolute;width:0;height:0;scroll-margin-top:90px}.v3-faq summary{cursor:pointer;padding:16px 0;border-bottom:1px solid #DEDCD5;font-weight:600}.v3-faq details p{max-width:840px}[hidden]{display:none!important}.visual img:not([src]),.cinema>img:not([src]),.hero>img:not([src]),.closing>img:not([src]),.purpose-photo img:not([src]){display:none}.hero:has(>img:not([src])),.closing:has(>img:not([src])){min-height:520px}.cinema:has(>img:not([src])){min-height:420px}.purpose-photo:has(img:not([src])){min-height:220px;background:#F8F7F3}.bar,.scenario-track i{width:0}.scenario-track i{background:#16758a}.scenario-track i.crimson{background:#9d1b32}";
 for(let n=0;n<=1000;n++)css+=".v3w"+n+"{width:"+(n/10)+"%!important}";
 css="@scope (.npoc-v3) {\n"+css+"\n"+oncologyResearchContrast+"\n}\n";
 let js=extractApprovedReviewScript(source);
 // The primary peer-reviewed GLOBOCAN 2024 paper reports 4.7% for stomach
 // cancer incidence; the IARC news summary reports 4.8%. Preserve the
 // archived owner-approved source and correct only the candidate data.
 assert.ok(js.includes("['Stomach',4.8]"),"Expected archived GLOBOCAN value");
 js=js.replace("['Stomach',4.8]","['Stomach',4.7]");
 js=js.replace("Source: IARC / ACS, GLOBOCAN 2024 (2026 publication).",'Source: IARC / ACS, GLOBOCAN 2024 (2026 publication), <a href="https://doi.org/10.3322/caac.70090">peer-reviewed paper</a>.');
 js=js.replace("const $=s=>document.querySelector(s);","const $=s=>root.querySelector(s);").replaceAll("document.querySelectorAll(","root.querySelectorAll(").replace("root.querySelectorAll('main img')","root.querySelectorAll('img')");
 js=js.replace("im.src=b.querySelector('img').src;","const url=b.querySelector('img').getAttribute('src');if(url){im.src=url;}else{im.removeAttribute('src');im.hidden=true;}");
 // WebKit can defer or omit native Escape dismissal depending on focus.
 // Handle Escape within this dialog only; preserve the native close event and focus restoration.
 const detailClose="dialog.addEventListener('close',()=>lastButton?.focus());";
 assert.ok(js.includes(detailClose),"Expected archived dialog close handler");
 js=js.replace(detailClose,"dialog.addEventListener('keydown',e=>{if(e.key==='Escape'&&dialog.open){e.preventDefault();dialog.close();}});"+detailClose);
 // Convert the three controlled analytical bar widths to predeclared CSS classes.
 const expr="$"+"{";
 js=js.replace('class="bar" style="width:'+expr+'v/max*100}%"','class="bar v3w'+expr+'Math.round(v/max*1000)}"')
 .replace('style="width:'+expr+'f/1.25*100}%;background:'+expr+"j===1?'#9d1b32':'#16758a'}"+'"','class="v3w'+expr+'Math.round(f/1.25*1000)} '+expr+"j===1?'crimson':''}"+'"')
 .replace('style="width:'+expr+'v/45*100}%;background:'+expr+'c}"','class="v3w'+expr+'Math.round(v/45*1000)} '+expr+"c==='#9d1b32'?'crimson':''}"+'"');
 assert.doesNotMatch(js,/\bstyle="/,"Inline dynamic style must not enter managed CSP");
 js="(()=>{const root=document.querySelector('.npoc-v3');if(!root||root.dataset.v3Initialised)return;root.dataset.v3Initialised='true';\n"+js+"\n})();";
 assert.doesNotMatch(body,/<script\b|\son[a-z]+=|\sstyle="|\s(?:src|data-fallback)="https?:\/\//i);
 return {enabled:release.enabled,body,css,js,blocked:urls.length-approved.size};
}
export function writeOncologyV3Assets(root,compiled,target){
 for(const [path,content] of [["css/oncology-v3.css",compiled.css],["js/oncology-v3.js",compiled.js]]){
  const file=resolve(root,target,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,content);
 }
}
export function applyStaticOncologyV3(root,compiled){
 if(!compiled.enabled)return false;
 const file=resolve(root,"oncology/index.html"),old=readFileSync(file,"utf8");
 assert.match(old,/<main\b[^>]*>[\s\S]*?<\/main>/);
 const output=old.replace(/<main\b[^>]*>[\s\S]*?<\/main>/,()=>'<main id="main" class="npoc-v3">'+compiled.body+'</main>')
 .replace("</head>",'<link rel="stylesheet" href="/assets/css/oncology-v3.css">\n</head>')
 .replace("</body>",'<script src="/assets/js/oncology-v3.js" defer></script>\n</body>');
 writeOncologyV3Assets(root,compiled,"assets");writeFileSync(file,output);return true;
}
