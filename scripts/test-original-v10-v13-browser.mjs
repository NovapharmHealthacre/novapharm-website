import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {mkdtemp,readFile,mkdir,writeFile,stat} from "node:fs/promises";
import {resolve,join,extname} from "node:path";
import {tmpdir} from "node:os";
import {chromium,webkit} from "playwright";
import sharp from "sharp";
import {buildOriginalDesignCandidate} from "./build-original-v10-v13-candidate.mjs";
const root=process.cwd(),out=await mkdtemp(join(tmpdir(),"novapharm-original-design-"));
const report=buildOriginalDesignCandidate(out);
const artifacts=resolve(process.env.ORIGINAL_DESIGN_ARTIFACT_ROOT||"artifacts/original-design");
await mkdir(artifacts,{recursive:true});
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".avif":"image/avif",".svg":"image/svg+xml"};
// Fixed, owner-reviewed reference renditions only. Acquisition is isolated from
// browser sessions and never grants publication or independent usage rights.
const reviewedPhotoUrls=new Set([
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
const mediaAudit=JSON.parse(await readFile(join(root,"src/content/approved-v10-v13-media-audit.json"),"utf8"));
assert.deepEqual([...reviewedPhotoUrls].sort(),mediaAudit.remote.filter(x=>!x.localPath).map(x=>x.source).sort());
const acquisition=[];
// Untrusted remote bytes remain memory-only; never persist them as files.
const remotePhotoBuffers=new Map();
const photoDir=join(artifacts,"review-photo-bytes");
await mkdir(photoDir,{recursive:true});
const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
for(const [url,asset] of Object.entries(report.sourceMap)){
 const entry=mediaAudit.remote.find(x=>x.source===url);
 assert.ok(entry,"Original external image must be registered: "+url);
 if(asset.sourceFile){
  assert.equal(asset.hash,entry.sha256,"Existing product image hash must match audit");
  assert.equal(resolve(asset.sourceFile),resolve(root,entry.localPath));
 }else assert.ok(reviewedPhotoUrls.has(url),"Unreviewed photo URL: "+url);
}
assert.deepEqual(Object.keys(report.sourceMap).sort(),mediaAudit.remote.map(x=>x.source).sort());
const ownerManifest=JSON.parse(await readFile(join(root,"src/content/original-v10-v13-owner-media.json"),"utf8"));
assert.equal(ownerManifest.reviewOnly,true);
assert.equal(ownerManifest.independentRightsApproved,false);
assert.deepEqual(ownerManifest.records.map(x=>x.url).sort(),[...reviewedPhotoUrls].sort());
const ownerMedia=new Map(ownerManifest.records.map(x=>[x.url,x]));
await Promise.all([...reviewedPhotoUrls].map(async url=>{
 const asset=report.sourceMap[url],owner=ownerMedia.get(url);
 assert.match(owner.path,/^src\/content\/original-v10-v13-owner-media\/[a-z-]+\.(jpg|png)$/);
 let supplied;
 try{supplied=await readFile(join(root,owner.path));}catch(error){if(error.code!=="ENOENT")throw error;}
 if(supplied){
  assert.equal(supplied.length,owner.bytes,"Owner media byte length mismatch: "+owner.path);
  assert.equal(sha256(supplied),owner.sha256,"Owner media hash mismatch: "+owner.path);
  const meta=await sharp(supplied,{limitInputPixels:40000000}).metadata();
  const ext=extname(owner.path);
  assert.equal(meta.format,ext===".png"?"png":"jpeg");
  assert.equal(meta.width,owner.width);assert.equal(meta.height,owner.height);
  const name=owner.sha256+ext,sourceFile=join(photoDir,name);
  await writeFile(sourceFile,supplied);
  Object.assign(asset,{sourceFile,status:"owner-uploaded-bytes-verified-for-review",hash:owner.sha256});
  acquisition.push({url,sha256:owner.sha256,bytes:owner.bytes,mime:ext===".png"?"image/png":"image/jpeg",width:meta.width,height:meta.height,artifact:"review-photo-bytes/"+name,ownerByteMatch:true,reusedRendition:owner.reusedRendition,remoteByteEquivalenceEstablished:false,independentRightsApproved:false});
  return;
 }
 try{
  const response=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(25000),headers:{"User-Agent":"NovaPharm-design-review/1.0 (https://novapharmhealthcare.com/contact/)","Accept":"image/jpeg,image/png,image/webp,image/avif"}});
  assert.ok(response.ok,"HTTP "+response.status);
  const mime=(response.headers.get("content-type")||"").split(";")[0].toLowerCase();
  const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif"}[mime];
  assert.ok(ext,"Unexpected photo MIME "+mime);
  const limit=12*1024*1024;
  assert.ok(Number(response.headers.get("content-length")||0)<=limit,"Photo exceeds byte limit");
  const chunks=[];let size=0;
  for await(const chunk of response.body){size+=chunk.length;assert.ok(size<=limit,"Photo exceeds byte limit");chunks.push(Buffer.from(chunk));}
  const bytes=Buffer.concat(chunks),hash=sha256(bytes);
  const meta=await sharp(bytes,{limitInputPixels:40000000}).metadata();
  assert.ok(meta.width>0&&meta.height>0,"Missing dimensions");
  assert.ok(meta.format===({jpg:"jpeg",png:"png",webp:"webp",avif:"heif"}[ext]),"Image signature differs from MIME");
  remotePhotoBuffers.set(asset.path,{bytes,mime});
  Object.assign(asset,{status:hash===owner.sha256?"remote-bytes-match-owner-upload":"remote-reference-acquired-owner-bytes-not-verified",hash});
  acquisition.push({url,sha256:hash,bytes:size,mime,width:meta.width,height:meta.height,storage:"memory-only",ownerByteMatch:hash===owner.sha256,ownerFileMissing:true,reusedRendition:owner.reusedRendition,independentRightsApproved:false});
 }catch(error){acquisition.push({url,error:String(error.message||error),ownerFileMissing:true,ownerByteMatch:false,independentRightsApproved:false});}
}));
acquisition.sort((a,b)=>a.url.localeCompare(b.url));
for(const r of report.reports){
 for(const photo of r.photoRecords){const asset=report.sourceMap[photo.url];photo.status=asset.status;photo.sha256=asset.hash;}
 r.unresolvedPhotoCount=r.photoRecords.filter(f=>!f.sha256).length;
}
await writeFile(join(artifacts,"photo-acquisition.json"),JSON.stringify({acquisition,ownerMediaReady:acquisition.every(x=>x.ownerByteMatch===true),releaseReady:false,independentRightsApproved:false},null,2));

function reconcilePricing(canonical,original) {
 const section=canonical.match(/<section id="intelligence-pricing"[\s\S]*?<\/section>/)?.[0];
 if(!section)throw Error("Canonical pricing section missing");
 const required=[
 {id:"trial",price:0,allowance:25,tablePrice:"£0 / 30 days",tableAllowance:"25 total",priceLabel:"£0",allowanceText:"25 total",href:"https://intelligence.novapharmhealthcare.com/auth/customer/register"},
 {id:"starter",price:199,allowance:25,tablePrice:"£199 / month",tableAllowance:"25 / month",priceLabel:"£199",allowanceText:"25 governed searches each month",href:"https://buy.stripe.com/00waEQ1gQ1Lr2x87aIdby00"},
 {id:"professional",price:699,allowance:250,tablePrice:"£699 / month",tableAllowance:"250 / month",priceLabel:"£699",allowanceText:"250 governed searches each month",href:"https://buy.stripe.com/6oUeV64t2bm16NobqYdby01"},
 {id:"enterprise",price:null,allowance:null,tablePrice:"Custom",tableAllowance:"By agreement",priceLabel:"Custom",allowanceText:"Indicative planning from £2,799/month",href:"/contact/?enquiry=General%20enquiry&amp;intelligencePlan=enterprise"}
 ];
 const priceRow="<tr><td>Published price (GBP)</td>"+required.map(p=>"<td>"+p.tablePrice+"</td>").join("")+"</tr>";
 const allowanceRow="<tr><td>Governed searches</td>"+required.map(p=>"<td>"+p.tableAllowance+"</td>").join("")+"</tr>";
 if(!original.includes(priceRow)||!original.includes(allowanceRow))throw Error("V13 snapshot differs from reviewed plan values");
 const runtimeRows=[["Free Trial",0,25],["Starter",199,25],["Professional",699,250],["Enterprise",null,null]];
 for(const [name,price,allowance] of runtimeRows){
  if(!original.includes("['"+name+"',"+price+","+allowance+","))throw Error("V13 interactive pricing drift: "+name);
 }
 for(const p of required){
  const card=[...section.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/g)].map(m=>m[0]).find(x=>x.includes('data-npi-plan="'+p.id+'"'));
  if(!card||!card.includes("<strong>"+p.priceLabel+"</strong>")||!card.includes(p.allowanceText)||!card.includes('href="'+p.href+'"'))throw Error("Canonical plan contract drift: "+p.id);
 }
 const disclosures=["Approved monthly prices in GBP","excluding applicable VAT","actual tax depends","Paid subscriptions are charged immediately at Checkout and renew monthly until cancelled","Payment is not an automatic medicine-data entitlement","does not automatically convert into a paid subscription"];
 for(const d of disclosures)if(!section.includes(d))throw Error("Canonical disclosure missing: "+d);
 const management="https://billing.stripe.com/p/login/00waEQ1gQ1Lr2x87aIdby00";
 if(!section.includes('href="'+management+'"')||!original.includes("£2,799/month"))throw Error("Pricing management or Enterprise terms drift");
 return {schema:"original-v13-pricing-reconciliation-v1",currency:"GBP",numericSnapshotMatchesCanonical:true,interactivePlanValuesMatch:true,plans:required.map(({id,price,allowance,href})=>({id,monthlyGbp:price,governedSearchAllowance:allowance,canonicalHandoff:href.replaceAll("&amp;","&")})),trialDays:30,enterpriseIndicativeMonthlyGbp:2799,subscriptionManagement:management,canonicalDisclosuresPresent:true,productionHandoffIntegrated:false,liveStripeVerified:false,releaseReady:false};
}
const pricingEvidence=reconcilePricing(await readFile(join(root,"technology/index.html"),"utf8"),await readFile(join(root,"src/content/intelligence-v13/approved-review.html.txt"),"utf8"));
await writeFile(join(artifacts,"pricing-reconciliation.json"),JSON.stringify(pricingEvidence,null,2));
const fileByPath=new Map(Object.values(report.sourceMap).map(x=>[x.path,x]));
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://127.0.0.1"),p=decodeURIComponent(url.pathname);
  if(req.method!=="GET"||p.includes("..")){res.writeHead(403).end();return;}
  let file;
  if(remotePhotoBuffers.has(p)){const {bytes,mime}=remotePhotoBuffers.get(p);res.writeHead(200,{"content-type":mime,"cache-control":"no-store","x-content-type-options":"nosniff"}).end(bytes);return;}
  if(fileByPath.has(p)){file=fileByPath.get(p).sourceFile;if(!file){res.writeHead(404).end();return;}}
  else if(p.startsWith("/assets/original-design/"))file=join(out,p.slice(1));
  else if(p==="/assets/js/cookie-consent.js")file=join(root,p.slice(1));
  else if(p.startsWith("/reference/")||p.startsWith("/candidate/"))file=join(out,p.slice(1),p.endsWith("/")?"index.html":"");
  else {res.writeHead(404).end();return;}
  const content=await readFile(file);res.writeHead(200,{"content-type":types[extname(file)]||"application/octet-stream","cache-control":"no-store"}).end(content);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const results=[],failures=[];
async function compare(a,b){
 const left=await sharp(a).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const right=await sharp(b).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 if(left.info.width!==right.info.width||left.info.height!==right.info.height)return {differentFraction:1,geometryMismatch:true};
 let count=0;for(let i=0;i<left.data.length;i+=4){let d=0;for(let k=0;k<3;k++)d=Math.max(d,Math.abs(left.data[i+k]-right.data[i+k]));if(d>12)count++;}
 return {differentFraction:count/(left.info.width*left.info.height),geometryMismatch:false};
}
async function exercise(page,id){
 const snap=async selectors=>Object.fromEntries(await Promise.all(selectors.map(async s=>[s,await page.locator(s).innerText()])));
 await page.locator("#tabecon").click();
 await page.locator("#cost").fill("1000");await page.locator("#effect").fill("0.2");await page.locator("#threshold").fill("20000");
 const economic=await snap(["#nmb","#icer","#benefit"]);
 await page.locator("#tabmed").click();await page.locator("#filter").fill("evidence");
 const medicine=await page.locator("#wslist").innerText();
 await page.locator("#tabgeo").click();
 const country=page.locator("#country-select");await country.selectOption({index:Math.min(2,await country.locator("option").count()-1)});
 const map=await snap(["#mapcountry","#mapdesc"]);
 await page.locator("#zoomIn10").click();const viewBox=await page.locator("#atlas10svg").getAttribute("viewBox");await page.locator("#reset10").click();
 if(id==="homepage-v10"){
  await page.locator("#budget8").fill("900");await page.locator("#demand8").fill("100");await page.locator("#minb8").fill("20");await page.locator("#solve8").click();
  const allocation=await snap(["#solverstate","#solvercost","#allocA","#allocB"]);
  await page.locator("#confidence8").selectOption("1.28");await page.locator("#confidence8").selectOption("1.96");const forecast=await snap(["#point8","#mae8","#range8"]);
  const evidence=page.locator("#evidence8");await evidence.selectOption({index:1});
  return {economic,medicine,map,viewBox,allocation,forecast,evidence:await snap(["#evstatus","#evvalue","#evmeaning"])};
 }
 await page.locator("#sourcequery").fill("metformin");await page.locator("#sourceform button[type=submit]").click();
 const sources=await snap(["#querytitle12","#sourceresults"]);
 await page.locator("#budget12").fill("0");const inventory=await snap(["#ecmetrics12","#ecdetail12"]);await page.locator("#reseteco12").click();
 await page.locator("#model12").selectOption("ses");const forecast=await snap(["#forecastmetrics12","#modelrank12"]);
 await page.locator("#cleanbtn12").click();const evidence=await snap(["#cleanmetrics12","#cleanrows12"]);
 await page.locator("#archrail12 button").nth(1).click();const architecture=await snap(["#archview12"]);
 return {economic,medicine,map,viewBox,sources,inventory,forecast,evidence,architecture};
}
try{
 for(const [engine,driver] of [["chromium",chromium],["webkit",webkit]]){
  const browser=await driver.launch({headless:true});
  try{
   for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    for(const r of report.reports){
     const contexts=[],pages=[],errors=[];
     const label=engine+"-"+viewport.width+"-"+r.id;
     try{
      for(const kind of ["reference","candidate"]){
       const context=await browser.newContext({viewport,locale:"en-GB",colorScheme:"light",reducedMotion:"reduce",serviceWorkers:"block"});contexts.push(context);
       await context.route("**/*",async route=>{
        const url=route.request().url();
        if(url.startsWith(origin+"/"))return route.continue();
        const asset=report.sourceMap[url];
        const remote=asset&&remotePhotoBuffers.get(asset.path);
        if(remote)return route.fulfill({body:remote.bytes,contentType:remote.mime});
        if(asset?.sourceFile)return route.fulfill({body:await readFile(asset.sourceFile),contentType:types[extname(asset.sourceFile)]||"application/octet-stream"});
        return route.abort();
       });
       const page=await context.newPage();pages.push(page);page.on("pageerror",err=>errors.push(kind+": "+err.message));
       await page.goto(origin+"/"+kind+(r.route==="/" ? "/" : r.route),{waitUntil:"load"});
       if(kind==="candidate"){const reject=page.locator('[data-consent-action="reject"]:visible').first();await reject.click();const consent=await page.evaluate(()=>JSON.parse(localStorage.getItem("np_cookie_consent")));assert.equal(consent.version,"2026-11-15-v1.3");assert.equal(consent.categories.analytics,false);}
       await page.evaluate(async()=>{await document.fonts.ready;for(const i of document.images)i.loading="eager";await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));});
      }
      const [reference,candidate]=pages;
      // Verify that each resolved photo is genuinely decoded in both browsers,
      // not merely present as a URL or replaced by a matching blank.
      for(const photo of r.photoRecords.filter(f=>f.sha256)){
       const dimensions=async(page,src)=>page.locator("img").evaluateAll((nodes,source)=>nodes.filter(n=>n.getAttribute("src")?.replaceAll("&amp;","&")===source).map(n=>[n.naturalWidth,n.naturalHeight]),src);
       const a=await dimensions(reference,photo.url),b=await dimensions(candidate,photo.path);
       assert.ok(a.length>0&&a.every(([w,h])=>w>0&&h>0),"Original photo failed to decode: "+photo.url);
       assert.deepEqual(b,a,"Candidate photo dimensions differ: "+photo.url);
      }
      const sections=page=>page.locator("main > section").evaluateAll(nodes=>nodes.map(n=>({id:n.id,heading:n.querySelector("h1,h2")?.textContent.trim()||"",className:n.className})));
      assert.deepEqual(await sections(candidate),await sections(reference));assert.equal((await sections(candidate)).length,r.sections);
      const diffs=[];
      for(let j=0;j<2;j++){await pages[j].evaluate(()=>window.scrollTo(0,0));await pages[j].screenshot({path:join(artifacts,label+"-initial-"+(j?"candidate":"reference")+".png"),animations:"disabled",caret:"hide"});}
      const initial=await compare(join(artifacts,label+"-initial-reference.png"),join(artifacts,label+"-initial-candidate.png"));diffs.push({section:"initial-header-and-hero",...initial});if(initial.differentFraction>.015)failures.push(label+" initial viewport pixel difference "+initial.differentFraction);
      for(let i=0;i<r.sections;i++){
       const names=[];
       for(let j=0;j<2;j++){const page=pages[j],kind=j?"candidate":"reference",section=page.locator("main > section").nth(i);await section.evaluate(n=>n.scrollIntoView({block:"start",behavior:"instant"}));const bounds=await section.boundingBox();assert.ok(bounds);const top=Math.max(0,Math.round(bounds.y)),height=Math.min(viewport.height-top,Math.floor(bounds.height+Math.min(0,bounds.y)));assert.ok(height>0,"Section must be visible");const file=join(artifacts,label+"-"+String(i+1).padStart(2,"0")+"-"+kind+".png");const screenshot=await page.screenshot({animations:"disabled",caret:"hide"});await sharp(screenshot).extract({left:0,top,width:viewport.width,height}).png().toFile(file);names.push(file);}
       const diff=await compare(...names);diffs.push({section:i+1,...diff});
       if(diff.differentFraction>.015)failures.push(label+" section "+(i+1)+" pixel difference "+diff.differentFraction);
      }
      const expected=await exercise(reference,r.id),observed=await exercise(candidate,r.id);assert.deepEqual(observed,expected,"Original interaction outputs must match");
      if(r.id==="intelligence-v13"){
       for(let i=0;i<pricingEvidence.plans.length;i++){
        const p=pricingEvidence.plans[i];
        await candidate.locator('[data-plan12="'+i+'"]').click();
        const link=candidate.locator("#plandetail12 a.under");
        assert.equal(await link.getAttribute("href"),"#original-plan-"+i);
        const action=candidate.locator("#original-plan-"+i+" a");
        assert.equal(await action.getAttribute("href"),p.canonicalHandoff);
        assert.ok(await action.isVisible());
       }
       const disclosures=await candidate.locator("[data-original-plan-actions]").innerText();
       assert.ok(disclosures.includes("Payment is not an automatic medicine-data entitlement"));
       assert.ok(disclosures.includes("renew monthly until cancelled"));
       assert.equal(await candidate.locator("[data-original-plan-actions] a").last().getAttribute("href"),pricingEvidence.subscriptionManagement);
      }
      assert.deepEqual(errors,[],"No uncaught browser errors");
      results.push({label,sourceDriven:true,sections:r.sections,pixelComparisons:diffs,interactions:observed,unresolvedPhotoCount:r.unresolvedPhotoCount,allReferencedPhotosDecoded:r.unresolvedPhotoCount===0});
     }catch(err){failures.push(label+": "+err.message);}
     finally{for(const c of contexts)await c.close();}
    }
   }
  }finally{await browser.close();}
 }
}finally{server.close();}
await writeFile(join(artifacts,"report.json"),JSON.stringify({releaseReady:false,sourceDrivenCandidate:true,comparisonScope:"Exact original versus source-driven candidate, owner-supplied or acquired renditions decoded in both browsers; owner hash match reported separately; unavailable photos explicitly excluded; independent rights and live production acceptance pending",photoAcquisition:acquisition,pricingReconciliation:pricingEvidence,independentRightsApproved:false,reports:report.reports,results,failures},null,2));
if(failures.length)throw Error(failures.join("\n"));
console.log(JSON.stringify({message:"Original-source layout and interaction comparisons passed",externalPhotoRenditionsAcquired:acquisition.filter(x=>x.sha256).length,externalPhotoRenditionsMissing:acquisition.filter(x=>!x.sha256).length,ownerMatchedPlacements:acquisition.filter(x=>x.ownerByteMatch===true).length,independentRightsApproved:false,releaseReady:false}));
