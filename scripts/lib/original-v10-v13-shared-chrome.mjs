import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {composePublicStory} from "./public-stories.mjs";
const digest=b=>createHash("sha256").update(b).digest("hex");
const version=b=>digest(b).slice(0,16);
const svg=(b)=>"data:image/svg+xml;base64,"+b.toString("base64");
const masterSpecs=[
 ["NovaPharm Healthcare","novapharm-healthcare-logo.svg","74c0fb2eb213242eb88a71dfd8cc1af068c8632696e08ec98aaf90f2cda63f82"],
 ["NovaPharm Distribution","novapharm-distribution-logo.svg","28bf14552ad480c4e1fd62c23c8ef22af924826f5238d27d2b8cdc05ebc618c3"],
 ["NovaPharm Intelligence","novapharm-intelligence-logo.svg","8fa70018b05d1bc51b1c114a917ae94f68b77ee2ed65350da341aa23040d860e"],
 ["NovaPharm Innovation Technology","NIT-logo.svg","26662aa0cb8217169f67699c7a6f602f1fd556683239cba2c17efc1c1e930b74"],
 ["Healthcare reverse","novapharm-healthcare-logo-reverse.svg","2aa3e14774fed64bd9454ed52ec3ca24a5dfa3b7477689093284c71eeebdf6f2"],
 ["Intelligence reverse","novapharm-intelligence-logo-reverse.svg","0fc0272d8ab5c441193959f4afa3bac7939a5ca02ab706d5fb67c78cd6c62e1f"]
];
export async function officialMasters(){
 const masters=new Map();
 for(const [name,file,sha] of masterSpecs){
  const p=name==="NovaPharm Innovation Technology"?join("apps","technology","public","assets",file):join("assets","brand",file);
  const b=await readFile(p);
  assert.equal(digest(b),sha,"Official vector differs from registered master: "+name);
  masters.set(name,svg(b));
 }
 return masters;
}
const first=(html,tag)=>{const items=[...html.matchAll(new RegExp("<"+tag+"\\b[^>]*>[\\s\\S]*?<\\/"+tag+">","gi"))];assert.equal(items.length,1,"Expected exactly one "+tag);return items[0][0]};
const foundation=String.raw`
.npd-header.site-header{position:sticky;top:0;z-index:70;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;}
.npd-header .header-inner{display:flex;align-items:center;justify-content:space-between;padding:0;}
.npd-header .brand{min-width:0;margin:0;}
.npd-header .brand-logo{display:block;width:100%;}
.npd-header .brand-logo img{width:100%;height:auto;max-width:100%;filter:none;}
.npd-header .site-nav{display:flex;flex:0 1 auto;margin:0;padding:0;}
.npd-header .nav-toggle{display:none;}
.npd-header .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}
.npd-header .npd-mega{display:none;position:absolute;top:100%;inset-inline:0;background:#242426;color:#f5f5f7;border-bottom:1px solid #404044;box-shadow:0 18px 34px rgb(0 0 0 / 20%);}
.npd-header .npd-mega.is-open{display:block;}
.npd-header .npd-mega-inner{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:36px;width:min(calc(100% - 64px),1180px);margin-inline:auto;padding:28px 0 36px;}
.npd-header .npd-mega-column{display:grid;align-content:start;gap:10px;}
.npd-header .npd-mega-column p{color:#b5b5ba;font-size:12px;}
.npd-header .npd-mega-column a{color:#f5f5f7;font-size:14px;line-height:1.35;}
.npd-header .npd-mega-column a.npd-mega-feature{font-size:20px;font-weight:600;}
.npd-header .npd-mega-column a:hover{text-decoration:underline;}
.npd-footer.site-footer{width:100%;margin:0;}
.npd-footer img{object-fit:contain;}
@media(max-width:1180px){
 .npd-header .nav-toggle{display:inline-flex;align-items:center;min-height:44px;padding:0 8px;color:#f5f5f7;background:transparent;border:0;}
 .npd-header .site-nav{display:none;position:absolute;top:100%;inset-inline:0;max-height:calc(100svh - 52px);height:auto;overflow:auto;flex-direction:column;align-items:stretch;padding:12px 20px 24px;background:#242426;}
 .npd-header .site-nav.open{display:flex;}
 .npd-header .site-nav>a:not(.btn){justify-content:flex-start;min-height:48px;font-size:16px;}
 .npd-header .npd-mega{display:none!important;}
}
`;
export async function prepareSharedChrome(target,scratch){
 const built=await readFile(join(target,"index.html"),"utf8");
 const header=first(built,"header"),footer=first(built,"footer");
 assert.ok(header.includes('class="site-header npd-header"')&&footer.includes('class="site-footer npd-footer"'));
 for(const href of ["/about/","/capabilities/","/distribution/","/oncology/","/products/","/technology/","/contact/","https://portal.novapharmhealthcare.com/"])assert.ok(header.includes('href="'+href+'"'),"Shared header missing "+href);
 const masters=await officialMasters();
 function replaceBrandPicture(markup,variant){
  const picture=markup.match(/<picture class="brand-logo">[\s\S]*?<\/picture>/i)?.[0];
  assert.ok(picture,"Existing brand picture missing");
  return markup.replace(picture,'<picture class="brand-logo"><img src="'+masters.get(variant)+'" alt="NovaPharm Healthcare" width="2048" height="258" decoding="async"></picture>');
 }
 const sharedHeader=replaceBrandPicture(header,"Healthcare reverse").replace(/\saria-current="page"/g,"");
 const sharedFooter=replaceBrandPicture(footer,"NovaPharm Healthcare");
 const css=await readFile(join(target,"assets/css/novapharm.bundle.css"),"utf8");
 const cssMarker="/* Source: apple-web-navigation.css */";
 assert.equal(css.split(cssMarker).length,2);
 const js=await readFile(join(target,"assets/js/novapharm.js"),"utf8");
 const navEnd="const networkStory = document.querySelector";
 const footerStart="/* Keep the approved public wordmark visible in full-page WebKit captures";
 assert.equal(js.split(navEnd).length,2);
 assert.equal(js.split(footerStart).length,2);
 // Reuse only the shared navigation, motion and footer logic, not global form/account/network code.
 const sharedJs="(()=>{\n"+js.split(navEnd)[0]+"\ndocument.querySelectorAll('[data-year]').forEach(n=>n.textContent=new Date().getFullYear());\n"+footerStart+js.split(footerStart)[1]+"\n})();";
 const interactionMarker="/* Source: public-interactions.css */";
 assert.equal(css.split(interactionMarker).length,2);
 const rtlMarker="/* Source: rtl-localization.css */";
 const sections=css.split(interactionMarker)[1].split(rtlMarker);
 assert.equal(sections.length,2,"Shared interactions must precede localization");
 const interactions=sections[0];
 const stories=await readFile("assets/css/public-stories.css","utf8");
 const sharedCss=foundation+cssMarker+css.split(cssMarker)[1]+interactions+stories+
 "\n@media(max-width:1180px){.npd-header .npd-global-nav.site-nav{height:auto;background:#242426;align-items:stretch;}.npd-header .npd-global-nav.site-nav>a:last-child{margin:8px 0 0;min-height:44px;justify-content:center;}}";
 const dir=join(scratch,"assets/original-design");
 await writeFile(join(dir,"shared-chrome.css"),sharedCss);
 await writeFile(join(dir,"shared-chrome.js"),sharedJs);
 return {sharedHeader,sharedFooter,masters,cssVersion:version(sharedCss),jsVersion:version(sharedJs)};
}
export async function applySharedChrome(html,id,scratch,shared){
 // Replace prototype logos on the approved production rendition only. The
 // reference HTML, existing source-image register and 26-record rights dossier remain intact.
 html=html.replace(/<img\b[^>]*>/gi,tag=>{
  const alt=tag.match(/\balt="([^"]+)"/)?.[1];
  if(!shared.masters.has(alt))return tag;
  const reverse=alt==="NovaPharm Intelligence"&&tag.includes('class="intellogo"');
  return tag.replace(/\bsrc="[^"]+"/,'src="'+shared.masters.get(reverse?"Intelligence reverse":alt)+'"');
 });
 html=html.replace(first(html,"header"),shared.sharedHeader);
 html=html.replace(first(html,"footer"),"");
 html=composePublicStory(html,id);
 // Place the established footer last, after the existing secure service/plan handoffs.
 html=html.replace("</body>",shared.sharedFooter+'<script src="/assets/original-design/shared-chrome.js?v='+shared.jsVersion+'" defer></script></body>');
 html=html.replace("</head>",'<link rel="stylesheet" href="/assets/original-design/shared-chrome.css?v='+shared.cssVersion+'"></head>');
 html=html.replace(/<body\b([^>]*)>/i,(_,attrs)=>'<body'+attrs+' data-original-shared-chrome="true">');
 const path=join(scratch,"assets/original-design",id+"-1.js");
 const originalJs=await readFile(path,"utf8");
 const start="const menu=document.querySelector('.menu');";
 const end="const tabs=all('.tab');";
 assert.equal(originalJs.split(start).length,2);
 assert.equal(originalJs.split(end).length,2);
 const updatedJs=originalJs.slice(0,originalJs.indexOf(start))+originalJs.slice(originalJs.indexOf(end));
 await writeFile(path,updatedJs);
 html=html.replace('/assets/original-design/'+id+'-1.js?v='+version(originalJs),'/assets/original-design/'+id+'-1.js?v='+version(updatedJs));
 assert.ok(html.includes('/assets/original-design/'+id+'-1.js?v='+version(updatedJs)));
 // Let CSS and the current motion preference govern the two research jumps.
 if(id==="intelligence-v13"){
  const researchPath=join(scratch,"assets/original-design/intelligence-v13-4.js");
  const source=await readFile(researchPath,"utf8");
  const jump=".scrollIntoView({behavior:'smooth'})";
  assert.equal(source.split(jump).length,3);
  const adapted=source.replaceAll(jump,".scrollIntoView()");
  await writeFile(researchPath,adapted);
  const asset="/assets/original-design/intelligence-v13-4.js?v=";
  html=html.replace(asset+version(source),asset+version(adapted));
  assert.ok(html.includes(asset+version(adapted)));
 }
 return html;
}
