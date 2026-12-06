import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile,cp,mkdir,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve,dirname} from "node:path";
import {composeOriginalDesignStagingReview} from "./compose-original-v10-v13-staging-review.mjs";
import {paths,convertReview,verifyAuthority,receipt} from "./lib/original-v10-v13-production-contract.mjs";
const sha256=b=>createHash("sha256").update(b).digest("hex");
const [mode,folder,sha]=process.argv.slice(2);
assert.ok(["--preview","--publish"].includes(mode));
assert.match(sha,/^[a-f0-9]{40}$/);
const target=resolve(folder),publish=mode==="--publish";
if(publish)assert.equal(target,resolve("_site"));
else assert.ok(target.startsWith(resolve(tmpdir())+"/"));
const scratch=await mkdtemp(join(tmpdir(),"original-design-publication-"));
const copied=["assets/js/rtl-localization.js","assets/css/rtl-localization.css","assets/js/cookie-consent.js","assets/js/consent-analytics.js"];
try{
 for(const p of [...paths,...copied]){
  await mkdir(dirname(join(scratch,p)),{recursive:true});
  await cp(join(target,p),join(scratch,p),{force:false,errorOnExist:true});
 }
 await composeOriginalDesignStagingReview(scratch,sha);
 // Externalize exact embedded raster bytes to keep the released HTML below
 // the existing 1.6MB response ceiling, with no recompression or artwork change.
 const seen=new Set();
 for(const [i,p] of paths.entries()){
  const file=join(scratch,p);
  let html=await readFile(file,"utf8");
  const embedded=[...html.matchAll(/data:image\/(png|jpeg|svg\+xml);base64,([A-Za-z0-9+/=]+)/g)];
  assert.ok(embedded.length>0);
  for(const m of embedded){
   const bytes=Buffer.from(m[2],"base64");
   assert.ok(bytes.length>0&&bytes.length<=800000);
   const type=m[1],ext=type==="jpeg"?"jpg":type==="svg+xml"?"svg":"png";
   // Retain inline SVG logo data: a data URI in an image is inert and
   // avoids publishing a new standalone SVG document.
   if(ext==="svg")continue;
   const route="/assets/original-design/embedded/"+sha256(bytes)+"."+ext;
   if(!seen.has(route)){
    await mkdir(dirname(join(scratch,route.slice(1))),{recursive:true});
    await writeFile(join(scratch,route.slice(1)),bytes,{flag:"wx"});seen.add(route);
   }
   html=html.replaceAll(m[0],route);
  }
  if(i===0){
   const old='href="https://novapharmhealthcare.com/services/">Explore distribution';
   assert.equal(html.split(old).length,2);
   html=html.replace(old,'href="/distribution/">Explore distribution');
  }else{
   // Preserve the original credits and make the licence and derivative terms explicit.
   const cc='>CC BY 2.0</a> · crop';
   const webb='NASA, ESA, CSA, STScI · <a href="https://science.nasa.gov/asset/webb/pillars-of-creation-nircam-image/">Pillars of Creation</a> · crop';
   assert.equal(html.split(cc).length,2);
   assert.equal(html.split(webb).length,2);
   html=html.replace(cc,'>Source</a> · <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a> · crop / delivery format');
   html=html.replace(webb,'NASA, ESA, CSA, STScI; processing: Joseph DePasquale, Anton Koekemoer, Alyssa Pagan (STScI) · <a href="https://science.nasa.gov/asset/webb/pillars-of-creation-nircam-image/">Pillars of Creation</a> · crop / delivery format');
   html=html.replace('<nav data-original-services aria-label="Existing secure services">','<nav data-original-services aria-label="Existing secure services"><a href="/technology/legacy/#intelligence-workspace-directory">All 22 workspaces and public research</a>');
  }
  // Keep precisely the already-approved optional public analytics module.
  // No external tag is requested before opt-in; no research API origin is
  // admitted to the original demonstration.
  const built=await readFile(p,"utf8");
  const ga='<meta name="novapharm-ga4-id" content="G-897L1VS8BX">';
  const analytics='<script type="module" src="/assets/js/consent-analytics.js"></script>';
  if(built.includes(ga)){
   assert.ok(built.includes(analytics));
   html=html.replace("</head>",ga+"</head>").replace("</body>",analytics+"</body>");
   html=html.replace("script-src 'self'","script-src 'self' https://www.googletagmanager.com")
    .replace("connect-src 'none'","connect-src https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com")
    .replace("img-src 'self' data:","img-src 'self' data: https://www.google-analytics.com https://www.googletagmanager.com");
  }
  assert.ok(Buffer.byteLength(html)<1600000,"Original page exceeds existing live response budget");
  await writeFile(file,html);
 }
 const evidence=convertReview(scratch,sha);
 console.log("Exact original-design production-shaped receipt:",JSON.stringify(evidence));
 if(publish){
  verifyAuthority(sha,evidence.digest);
  await cp(join(scratch,"assets/original-design"),join(target,"assets/original-design"),{recursive:true,force:false,errorOnExist:true});
  for(const p of paths)await writeFile(join(target,p),await readFile(join(scratch,p)));
  assert.deepEqual(receipt(target,sha),evidence);
 }else{
  await cp(join(scratch,"assets/original-design"),join(target,"assets/original-design"),{recursive:true,force:false,errorOnExist:true});
  for(const p of paths)await writeFile(join(target,p),await readFile(join(scratch,p)));
 }
 // Receipt is an external build output, never a customer-facing artifact file.
 if(process.env.ORIGINAL_DESIGN_RECEIPT_PATH)await writeFile(process.env.ORIGINAL_DESIGN_RECEIPT_PATH,JSON.stringify(evidence)+"\n",{flag:"wx"});
}finally{await rm(scratch,{recursive:true,force:true});}
