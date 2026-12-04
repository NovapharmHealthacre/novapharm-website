import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const base="http://127.0.0.1:4318/artifacts/approved-v10-v13/";
const report=JSON.parse(readFileSync("artifacts/approved-v10-v13/media-and-release-report.json","utf8"));
assert.equal(report.productionEligible,false);
const manifest=JSON.parse(readFileSync("src/content/approved-v10-v13.json","utf8"));
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{
  for(const ref of manifest.references)for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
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
