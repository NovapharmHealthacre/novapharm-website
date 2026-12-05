import assert from "node:assert/strict";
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
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml"};
const fileByPath=new Map(Object.values(report.sourceMap).map(x=>[x.path,x]));
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://127.0.0.1"),p=decodeURIComponent(url.pathname);
  if(req.method!=="GET"||p.includes("..")){res.writeHead(403).end();return;}
  let file;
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
        if(asset?.sourceFile)return route.fulfill({body:await readFile(asset.sourceFile),contentType:types[extname(asset.sourceFile)]||"application/octet-stream"});
        return route.abort();
       });
       const page=await context.newPage();pages.push(page);page.on("pageerror",err=>errors.push(kind+": "+err.message));
       await page.goto(origin+"/"+kind+(r.route==="/" ? "/" : r.route),{waitUntil:"load"});
       if(kind==="candidate"){const reject=page.locator('[data-consent-action="reject"]:visible').first();await reject.click();const consent=await page.evaluate(()=>JSON.parse(localStorage.getItem("np_cookie_consent")));assert.equal(consent.version,"2026-11-15-v1.3");assert.equal(consent.categories.analytics,false);}
       await page.evaluate(async()=>{await document.fonts.ready;for(const i of document.images)i.loading="eager";await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));});
      }
      const [reference,candidate]=pages;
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
      assert.deepEqual(errors,[],"No uncaught browser errors");
      results.push({label,sourceDriven:true,sections:r.sections,pixelComparisons:diffs,interactions:observed,unresolvedPhotoCount:r.unresolvedPhotoCount,fullPhotographicParity:false});
     }catch(err){failures.push(label+": "+err.message);}
     finally{for(const c of contexts)await c.close();}
    }
   }
  }finally{await browser.close();}
 }
}finally{server.close();}
await writeFile(join(artifacts,"report.json"),JSON.stringify({releaseReady:false,sourceDrivenCandidate:true,comparisonScope:"Exact uploaded originals versus source-driven candidate with identical unavailable-photo fallback; not full photographic or live production parity",reports:report.reports,results,failures},null,2));
if(failures.length)throw Error(failures.join("\n"));
console.log("Original-source layout and interaction comparisons passed with unresolved photography explicitly excluded from full release acceptance.");
