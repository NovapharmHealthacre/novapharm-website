import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const base="http://127.0.0.1:4318/artifacts/approved-v10-v13/";
const report=JSON.parse(readFileSync("artifacts/approved-v10-v13/media-and-release-report.json","utf8"));
assert.equal(report.productionEligible,false);
const manifest=JSON.parse(readFileSync("src/content/approved-v10-v13.json","utf8"));
// Offline original-to-candidate comparisons are evidence, not approval.
// Remote browser requests are blocked; the original reuses the exact local
// acquired media bytes where available.
const comparisons=[];
const geometry=page=>page.evaluate(()=>({
 viewport:{width:innerWidth,height:innerHeight},
 document:{width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},
 sections:[...document.querySelectorAll("main h1, main h2")].map(e=>{
  const r=e.getBoundingClientRect();
  return {heading:e.innerText.replace(/\s+/g," ").trim(),x:Math.round(r.x),y:Math.round(r.y+scrollY),width:Math.round(r.width),height:Math.round(r.height)};
 }),
 unloadedImages:[...document.images].filter(e=>!e.naturalWidth).map(e=>e.alt)
}));
// Exercise the real checked-in public shell, not a replacement checkout or login.
const shellChecks=[];
const shellOrigin="http://127.0.0.1:4318";
async function verifyPublicShell(browser,engine,ref,viewport){
 const page=await browser.newPage({viewport});
 const external=[];
 try{
  await page.route("**/*",route=>{
   const url=new URL(route.request().url());
   if(url.origin===shellOrigin){
    if(route.request().method()!=="GET"&&route.request().method()!=="HEAD")return route.abort();
    return route.continue();
   }
   external.push(url.hostname);
   return route.abort();
  });
  await page.goto(shellOrigin+ref.route,{waitUntil:"domcontentloaded"});
  const nav=page.getByRole("navigation",{name:"Shop and secure services"});
  const expected=["/products/","/products/nutraxin/bag/","/products/nutraxin/account/","/products/track/","https://intelligence.novapharmhealthcare.com/","https://portal.novapharmhealthcare.com/"];
  assert.deepEqual(await nav.locator("a").evaluateAll(links=>links.map(a=>a.getAttribute("href"))),expected);
  assert.equal(await page.locator("[data-site-header]").count(),1);
  assert.ok(await page.locator("footer a[href='/legal/privacy/']").count()>0);
  const reject=page.locator(".cookie-banner [data-consent-action='reject']");
  await reject.waitFor({state:"visible"});
  await reject.click();
  const consent=await page.evaluate(()=>JSON.parse(localStorage.getItem("np_cookie_consent")));
  assert.equal(consent.categories.necessary,true);
  assert.equal(consent.categories.analytics,false);
  assert.equal(consent.categories.marketing,false);
  await page.locator("footer [data-cookie-settings]").click();
  await page.locator(".cookie-dialog[open]").waitFor({state:"visible"});
  await page.locator(".cookie-dialog [data-consent-action='close']").click();
  await page.screenshot({path:resolve("artifacts/approved-v10-v13",ref.id+"-"+engine.name()+"-"+viewport.width+"-canonical-shell.png"),fullPage:true,animations:"disabled"});
  shellChecks.push({id:ref.id,engine:engine.name(),viewport,canonicalNavigation:true,consentRejection:true,consentSettings:true,externalHostsBlocked:[...new Set(external)],checkoutExecuted:false,authenticatedRuntimeAccepted:false});
  report.canonicalShellChecks=shellChecks;
  writeFileSync("artifacts/approved-v10-v13/media-and-release-report.json",JSON.stringify(report,null,2)+"\n");
 }finally{await page.close();}
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{
  for(const ref of manifest.references)for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   await verifyPublicShell(browser,engine,ref,viewport);
   const page=await browser.newPage({viewport});
   const errors=[],external=[];
   page.on("pageerror",error=>errors.push(error.message));
   page.on("request",req=>{if(!req.url().startsWith(base))external.push(req.url());});
   await page.route("**/*",route=>route.request().url().startsWith(base)?route.continue():route.abort());
   await page.goto(base+ref.id+"/index.html");
   await page.waitForFunction(()=>document.querySelectorAll(".ws-module").length>0);
   const h=await page.locator("h1").innerText();
   assert.equal(h.replace(/\s+/g," ").trim(),ref.h1);
   const headings=(await page.locator("main h2").allInnerTexts()).map(x=>x.replace(/\s+/g," ").trim());
   assert.deepEqual(headings,ref.headings);
   assert.deepEqual(await page.locator("img[data-review-image-source]").evaluateAll(
    images=>images.filter(image=>!image.classList.contains("np-review-missing")).map(image=>image.alt)
   ),[]);

   const candidateRecord=report.reports.find(r=>r.id===ref.id);
   assert.ok(candidateRecord);
   assert.equal(candidateRecord.canonicalHandoffs.length,8);
   for(const handoff of candidateRecord.canonicalHandoffs){
    const link=page.locator('[data-review-service="'+handoff.id+'"]');
    assert.equal(await link.count(),1);
    assert.equal(await link.getAttribute("href"),handoff.href);
    assert.equal(handoff.runtimeAccepted,false);
   }
   const reference=await browser.newPage({viewport});
   try{
    const referenceErrors=[];
    reference.on("pageerror",e=>referenceErrors.push(e.message));
    await reference.route("**/*",async route=>{
     const url=route.request().url();
     if(url.startsWith("data:"))return route.continue();
     const media=candidateRecord.media.find(m=>m.source===url&&m.local);
     if(!media)return route.abort();
     assert.match(media.local,/^media\/[a-f0-9]{64}\.(png|jpg|svg|webp|avif)$/);
     const type=media.contentType||({"png":"image/png","jpg":"image/jpeg","svg":"image/svg+xml","webp":"image/webp","avif":"image/avif"}[media.local.split(".").pop()]);
     return route.fulfill({body:readFileSync(resolve("artifacts/approved-v10-v13",ref.id,media.local)),contentType:type});
    });
    await reference.setContent(readFileSync(ref.source,"utf8"),{waitUntil:"load"});
    await reference.waitForFunction(()=>document.querySelectorAll(".ws-module").length>0);
    assert.equal((await reference.locator("h1").innerText()).replace(/\s+/g," ").trim(),ref.h1);
    assert.deepEqual((await reference.locator("main h2").allInnerTexts()).map(x=>x.replace(/\s+/g," ").trim()),ref.headings);
    assert.deepEqual(referenceErrors,[]);
    const baseline=await geometry(reference),candidate=await geometry(page);
    const stem=ref.id+"-"+engine.name()+"-"+viewport.width;
    const originalFile=stem+"-original.png",candidateFile=stem+"-candidate-initial.png";
    await reference.screenshot({path:resolve("artifacts/approved-v10-v13",originalFile),fullPage:true,animations:"disabled"});
    await page.screenshot({path:resolve("artifacts/approved-v10-v13",candidateFile),fullPage:true,animations:"disabled"});
    const headingDeltas=baseline.sections.map((a,i)=>{
     const b=candidate.sections[i];
     assert.equal(a.heading,b?.heading);
     return {heading:a.heading,deltaX:b.x-a.x,deltaY:b.y-a.y,deltaWidth:b.width-a.width,deltaHeight:b.height-a.height};
    });
    comparisons.push({id:ref.id,engine:engine.name(),viewport,originalFile,candidateFile,baseline,candidate,headingDeltas,unlocalizedMedia:candidateRecord.media.filter(m=>!m.local).map(m=>m.source),canonicalHandoffsVerified:true,authenticatedRuntimeAccepted:false,visualParityApproved:false});
    report.visualComparisons=comparisons;
    writeFileSync("artifacts/approved-v10-v13/media-and-release-report.json",JSON.stringify(report,null,2)+"\n");
   }finally{await reference.close();}
   const before=await page.locator("#wsrecord").innerText();
   await page.locator("#next").evaluate(e=>e.click());
   assert.notEqual(await page.locator("#wsrecord").innerText(),before);
   const map=page.locator("#atlas10svg");
   const view=await map.getAttribute("viewBox");
   await page.locator("#zoomIn10").evaluate(e=>e.click());
   assert.notEqual(await map.getAttribute("viewBox"),view);
   if(ref.id==="intelligence-v13"){
    const beforeLens=await page.locator("#lenscontent13").innerText();
    await page.locator("[data-lens13]").nth(1).evaluate(e=>e.click());
    assert.notEqual(await page.locator("#lenscontent13").innerText(),beforeLens);
    await page.locator("#sourcequery").fill("apixaban");
    await page.locator("#sourceform").evaluate(e=>e.requestSubmit());
    assert.ok((await page.locator("#sourceresults").innerText()).includes("publisher"));
   }
   assert.deepEqual(errors,[]);
   assert.deepEqual(external,[]);
   await page.screenshot({path:resolve("artifacts/approved-v10-v13",ref.id+"-"+engine.name()+"-"+viewport.width+".png"),fullPage:true});
   console.log(ref.id,engine.name(),viewport.width,"heading and interaction checks passed; screenshot captured, not visual parity approval");
   await page.close();
  }
 }finally{await browser.close();}
}
