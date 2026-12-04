import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root=process.cwd();
const output=resolve(root,"artifacts/approved-v10-v13");
const manifest=JSON.parse(readFileSync(resolve(root,"src/content/approved-v10-v13.json"),"utf8"));
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const write=(file,bytes)=>{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,bytes);};
const esc=s=>s.replaceAll("&","&amp;").replaceAll('"',"&quot;");
const decode=s=>s.replaceAll("&amp;","&");
const register=JSON.parse(readFileSync(resolve(root,"src/content/approved-v10-v13-media-register.json"),"utf8"));
const official=new Map(register.placements.filter(p=>p.status.startsWith("official-vector-byte-verified")).map(p=>[p.design+":"+p.source,p.localPath]));
for(const item of register.local){
 const bytes=readFileSync(resolve(root,item.path));
 assert.equal(bytes.length,item.expectedBytes,item.path);
 assert.equal(digest(bytes),item.expectedSha256,item.path);
}
// Owner direction on 4 December 2026 approves V10/V13 design and the eight
// listed imagery categories for integration and guarded release. This is not
// an independent licence, subject-release, security or deployment approval.
// Explicit reviewed renditions: no file-controlled URL may reach fetch.
// The register must match the fixed allowlist; redirects remain prohibited.
const ownerApprovedPhotoSources=new Set([
  "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=2800&q=90",
  "https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fm=jpg&w=2200&q=85",
  "https://images.unsplash.com/photo-1759272840712-c7e5ea852367?auto=format&fit=crop&fm=jpg&w=2400&q=85",
  "https://images.unsplash.com/photo-1721355007794-16b3591c8d8d?auto=format&fm=jpg&w=2400&q=85",
  "https://images.unsplash.com/photo-1721355007794-16b3591c8d8d?auto=format&fm=jpg&w=1800&q=85",
  "https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fm=jpg&w=1800&q=85",
  "https://images.unsplash.com/photo-1759272840712-c7e5ea852367?auto=format&fm=jpg&w=1800&q=85",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d6/Dilution_Refrigerator_%2839016294284%29.jpg/960px-Dilution_Refrigerator_%2839016294284%29.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/thumb/2/21/HeLa-II.jpg/1280px-HeLa-II.jpg",
  "https://assets.science.nasa.gov/dynamicimage/assets/science/missions/webb/science/2022/10/STScI-01GGF8H15VZ09MET9HFBRQX4S3.png?crop=faces%2Cfocalpoint&fit=clip&h=1800&w=1040"
]);
const registeredPhotoSources=new Set(register.placements.filter(p=>/^https:\/\/(images\.unsplash\.com|upload\.wikimedia\.org|assets\.science\.nasa\.gov)\//.test(p.source)).map(p=>p.source));
assert.deepEqual([...registeredPhotoSources].sort(),[...ownerApprovedPhotoSources].sort(),"External photo register differs from reviewed fixed allowlist");
const origin="https://novapharmhealthcare.com";
const canonicalPages={
 home:readFileSync(resolve(root,"index.html"),"utf8"),
 technology:readFileSync(resolve(root,"technology/index.html"),"utf8"),
 products:readFileSync(resolve(root,"products/index.html"),"utf8")
};
const canonicalHandoffs=[
 ["products","Products","/products/", "home"],
 ["bag","Bag and checkout","/products/nutraxin/bag/","products"],
 ["account","My account","/products/nutraxin/account/","products"],
 ["contact","Contact","/contact/","home"],
 ["privacy","Privacy","/legal/privacy/","home"],
 ["cookies","Cookies","/legal/cookies/","home"],
 ["portal","Secure Portal","https://portal.novapharmhealthcare.com/","home"],
 ["intelligence","Medicines Terminal sign-in","https://intelligence.novapharmhealthcare.com/","technology"]
];
for(const [id,label,href,source] of canonicalHandoffs)assert.ok(canonicalPages[source].includes('href="'+href+'"'),"Canonical route no longer registered: "+id);
function serviceLink(href){return href.startsWith("/")?origin+href:href;}
const serviceNav='<nav class="np-review-services" aria-label="Existing NovaPharm services">'+canonicalHandoffs.map(([id,label,href])=>'<a data-review-service="'+id+'" href="'+esc(serviceLink(href))+'">'+label+'</a>').join("")+'</nav>';
// Retain the approved local prototype interactions, but canonical services
// are handoffs to existing routes. No live payments, sessions or consent
// state are initialized in this isolated review artifact.
// Explicit, bounded acquisition of owner-approved reference images for the
// isolated candidate. No browser hotlinking, and no inferred licence clearance.
const acquired=new Map(),acquisitionErrors=[];
if(process.argv.includes("--fetch-owner-approved-media")){
 for(const url of ownerApprovedPhotoSources){
  try{
   const response=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(20000),headers:{"User-Agent":"NovaPharm-design-review/1.0 (https://novapharmhealthcare.com/contact/)",Accept:"image/jpeg,image/png,image/webp,image/avif"}});
   assert.ok(response.ok,"HTTP "+response.status);
   const type=(response.headers.get("content-type")||"").split(";")[0].toLowerCase();
   const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif"}[type];
   assert.ok(ext,"Unsupported image MIME type "+type);
   const limit=12*1024*1024;
   assert.ok(Number(response.headers.get("content-length")||0)<=limit,"Image too large");
   const chunks=[];let size=0;
   for await(const chunk of response.body){size+=chunk.length;assert.ok(size<=limit,"Image too large");chunks.push(Buffer.from(chunk));}
   const bytes=Buffer.concat(chunks);
   assert.ok(bytes.length>0,"Empty image");
   const valid=ext==="jpg"?bytes[0]===255&&bytes[1]===216:ext==="png"?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):ext==="webp"?bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP":bytes.toString("ascii",4,8)==="ftyp"&&/avif|avis/.test(bytes.toString("ascii",8,32));
   assert.ok(valid,"Image signature does not match MIME");
   acquired.set(url,{bytes,sha256:digest(bytes),ext,type});
  }catch(error){acquisitionErrors.push({url,error:String(error.message||error)});}
 }
}
const reports=[];
for(const ref of manifest.references){
  const source=readFileSync(resolve(root,ref.source));
  assert.equal(source.length,ref.bytes);
  assert.equal(digest(source),ref.sha256);
  const dir=resolve(output,ref.id);
  let html=source.toString("utf8");
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script\s*>/gi)];
  assert.equal(scripts.length,ref.id==="homepage-v10"?2:4);
  assert.equal((html.match(/<script\b/gi)||[]).length,scripts.length);
  const style=[...html.matchAll(/<style>([\s\S]*?)<\/style\s*>/gi)];
  assert.equal(style.length,1);
  let css=style[0][1];
  let scriptIndex=0;
  html=html.replace(/<script>([\s\S]*?)<\/script\s*>/gi,(_,js)=>{
    const name="interaction-"+(++scriptIndex)+".js";
    // Reviewed immutable prototype inputs only. Preserve original order and local calculations.
    js=js.replaceAll('style="display:grid;gap:8px"','class="np-review-grid"')
      .replace('class="notice" class="np-review-grid"','class="notice np-review-grid"')
      .replaceAll('style="margin-top:12px"','data-review-margin="12"')
      .replaceAll('style="margin-top:16px"','data-review-margin="16"')
      .replaceAll('style="margin-top:10px"','data-review-margin="10"')
      .replaceAll('style="cursor:pointer"','data-review-cursor="pointer"')
      .replace(/style="font-size:11px;color:\$\{c\|\|[^}]+\}"/g,'class="np-review-legend"');
    assert.doesNotMatch(js,/\bstyle="/,"Dynamic inline markup needs explicit CSP conversion");
    write(resolve(dir,name),js);
    return '<script src="./'+name+'" defer></script>';
  });
  html=html.replace(/<style>[\s\S]*?<\/style\s*>/gi,'<link rel="stylesheet" href="./design.css">');
  const inline=new Map();
  html=html.replace(/\sstyle="([^"]*)"/g,(_,v)=>{
    if(!inline.has(v))inline.set(v,"np-review-style-"+inline.size);
    return ' data-review-style="'+inline.get(v)+'"';
  });
  css+="\n"+[...inline].map(([v,k])=>'[data-review-style="'+k+'"]{'+v+'}').join("\n");
  css+="\n.np-review-services{display:flex;flex-wrap:wrap;gap:12px 22px;padding:12px var(--pad);border-bottom:1px solid #dedcd5;font-size:12px;background:#fff;color:#0b0b0e}.np-review-services a{text-decoration:underline;text-underline-offset:3px}.np-review-grid{display:grid;gap:8px}[data-review-margin='12']{margin-top:12px}[data-review-margin='16']{margin-top:16px}[data-review-margin='10']{margin-top:10px}[data-review-cursor='pointer']{cursor:pointer}.np-review-legend{font-size:11px}.np-review-notice{padding:10px 20px;background:#f8f7f3;color:#0b0b0e;font-size:13px;text-align:center;border-bottom:1px solid #dedcd5}.np-review-missing{display:block;min-height:1px;background:#dedcd5;color:#0b0b0e}";
  const media=new Map();
  // Use governed owner-authorised brand vectors, not obsolete prototype logos.
  html=html.replace(/<img\b[^>]*>/gi,tag=>{
    const embedded=tag.match(/data:image\/[^;,]+;base64,([A-Za-z0-9+/=]+)/);
    const path=embedded?official.get(ref.id+":embedded:"+digest(Buffer.from(embedded[1],"base64"))):null;
    if(!path)return tag;
    const registered=register.local.find(a=>a.path===path);
    assert.ok(registered&&path.endsWith(".svg"));
    const bytes=readFileSync(resolve(root,path));
    const hash=digest(bytes),name="media/"+hash+".svg";
    assert.equal(hash,registered.expectedSha256);
    write(resolve(dir,name),bytes);
    media.set("official:"+path,{source:path,local:name,sha256:hash,reviewStatus:"official-vector-byte-verified; candidate-only"});
    return tag.replace(/\bsrc="[^"]*"/,'src="./'+name+'"');
  });
  // Embedded reference bytes remain isolated inside the review directory. Do not
  // infer production rights from the owner's visual approval.
  html=html.replace(/(<(?:img|image)\b[^>]*?\s(?:src|href)=")(data:image\/(png|jpeg|svg\+xml);base64,([A-Za-z0-9+/=]+))(")/gi,(_,prefix,uri,type,b64,suffix)=>{
    const bytes=Buffer.from(b64,"base64");
    const hash=digest(bytes),ext=type==="jpeg"?"jpg":type==="svg+xml"?"svg":"png";
    const name="media/"+hash+"."+ext;
    write(resolve(dir,name),bytes);
    media.set("embedded:"+hash,{source:"embedded:"+hash,local:name,sha256:hash,reviewStatus:"design-reference-only"});
    return prefix+"./"+name+suffix;
  });
  html=html.replace(/<img\b[^>]*>/gi,tag=>{
    tag=tag.replace(/\sonerror="this\.hidden=true;this\.parentElement\.classList\.add\('offline12'\)"/g,"");
    return tag.replace(/\bsrc="(https:\/\/[^"]+)"/g,(_,raw)=>{
      const url=decode(raw);
      const local=url.startsWith("https://novapharmhealthcare.com/assets/media/products/nutraxin/")?new URL(url).pathname.slice(1):null;
      if(local&&/^assets\/media\/products\/nutraxin\/[a-z0-9-]+\.png$/.test(local)&&existsSync(resolve(root,local))){
        const bytes=readFileSync(resolve(root,local)),hash=digest(bytes),name="media/"+hash+".png";
        write(resolve(dir,name),bytes);
        media.set(url,{source:url,local:name,sha256:hash,reviewStatus:"existing-product-reference; route acceptance pending"});
        return 'src="./'+name+'"';
      }
      const approved=acquired.get(url);
      if(approved){
        const name="media/"+approved.sha256+"."+approved.ext;
        write(resolve(dir,name),approved.bytes);
        media.set(url,{source:url,local:name,sha256:approved.sha256,bytes:approved.bytes.length,contentType:approved.type,reviewStatus:"owner-approved candidate; independent rights and exact rendition review pending"});
        return 'src="./'+name+'"';
      }
      media.set(url,{source:url,local:null,sha256:null,reviewStatus:ownerApprovedPhotoSources.has(url)?"owner-approved-integration; exact-local-bytes-and-independent-rights-pending":"pending-exact-local-asset-and-independent-rights"});
      return 'data-review-image-source="'+esc(url)+'"';
    });
  });
  // No network access, real checkout, authentication or form submission is
  // initiated by this preview. Existing production routes are untouched.
  const csp="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";
  html=html.replace(/<head>/i,'<head><meta http-equiv="Content-Security-Policy" content="'+csp+'">');
  html=html.replace(/<body>/i,'<body><aside class="np-review-notice" role="note">Owner-approved design integration candidate — illustrative research only; not a production service. Owner-approved photography remains subject to exact local bytes and applicable independent rights checks. <a href="https://novapharmhealthcare.com/">Current website</a> · <a href="https://novapharmhealthcare.com/contact/">Contact</a></aside>');
  html=html.replace("</aside>","</aside>"+serviceNav);
  html=html.replace(/<img\b([^>]*data-review-image-source[^>]*)>/gi,(_,attrs)=>{
    const classAttr=/(^|\s)class="([^"]*)"/i;
    const marked=classAttr.test(attrs)
      ?attrs.replace(classAttr,(_,prefix,classes)=>prefix+'class="'+classes+(classes?' ':'')+'np-review-missing"')
      :attrs+' class="np-review-missing"';
    return '<img'+marked+'>';
  });
  assert.doesNotMatch(html,/<script(?! src=)|<style\b|\son[a-z]+=["']|\sstyle=["']|<(?:img|image)\b[^>]*\s(?:src|href)="https?:\/\//i);
  assert.match(html,/noindex,nofollow/);
  write(resolve(dir,"design.css"),css);
  write(resolve(dir,"index.html"),html);
  const report={id:ref.id,referenceSha256:ref.sha256,sections:(html.match(/<section\b/g)||[]).length,scripts:scripts.length,canonicalHandoffs:canonicalHandoffs.map(([id,label,href])=>({id,label,href:serviceLink(href),runtimeAccepted:false})),ownerDesignApproval:true,ownerPhotographyApproval:true,media:[...media.values()],productionEligible:false};
  reports.push(report);
}
write(resolve(output,"media-and-release-report.json"),JSON.stringify({schema:"approved-design-candidate-v1",productionEligible:false,acquisitionErrors,reports},null,2)+"\n");
console.log(JSON.stringify(reports.map(r=>({id:r.id,sections:r.sections,scripts:r.scripts,media:r.media.length,pending:r.media.filter(m=>!m.local).length,productionEligible:r.productionEligible}))));
if(process.argv.includes("--verify-production"))throw Error("Independent media, production shell, interaction, protected runtime and visual acceptance must be completed before guarded publication.");
