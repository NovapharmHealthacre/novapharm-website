import assert from "node:assert/strict";
import {chromium,webkit} from "playwright";
for(const [name,engine] of [["chromium",chromium],["webkit",webkit]]){
 const browser=await engine.launch();
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport});
   const errors=[],external=[];page.on("pageerror",e=>errors.push(e.message));
   page.on("request",r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith("http://127.0.0.1:4310/"))external.push(r.url());});
   await page.goto("http://127.0.0.1:4310/artifacts/oncology-v3/integrated.html");
   const root=page.locator(".npoc-v3");await root.waitFor();
   assert.equal(await root.locator("#intelligence .intro h2").evaluate(e=>getComputedStyle(e).color),"rgb(255, 255, 255)");
   assert.equal(await root.locator("[data-group]").count(),28);
   for(const id of ["top","oncology-focus","scope-boundary","approach","evidence","programmes","governance","oncology-faqs","oncology-enquiry","continuity-architecture","product-readiness","formulation-navigator"]){
    assert.equal(await root.locator('[id="'+id+'"]').count(),1,"Missing or duplicate fragment: "+id);
   }
   assert.equal(await root.locator("#oncology-faqs details details").count(),6);
   assert.equal(await root.locator('a[href="/contact/?enquiry=Oncology%20%26%20specialist%20medicines"]').count(),1);
   const fragments=await root.locator('a[href^="#"]').evaluateAll(links=>links.map(link=>link.getAttribute("href").slice(1)));
   for(const fragment of fragments)assert.equal(await root.locator('[id="'+fragment+'"]').count(),1,"Unresolved internal link: "+fragment);
   for(const card of await root.locator("[data-group]").all()){
    await card.click();await root.locator("dialog[open]").waitFor();
    assert.ok(await root.locator("#detailTitle").textContent());
    await page.keyboard.press("Escape");
    await root.locator("dialog[open]").waitFor({state:"hidden",timeout:5000});
    assert.equal(await root.locator("dialog[open]").count(),0, name+" "+viewport.width+" Escape dismissal");
    await page.waitForFunction(button=>document.activeElement===button,await card.elementHandle(),{timeout:5000});
   }
   for(const stage of await root.locator("[data-stage]").all()){await stage.click();assert.equal(await stage.getAttribute("aria-pressed"),"true");}
   for(const tab of await root.locator("[data-tab]").all()){await tab.click();assert.equal(await tab.getAttribute("aria-selected"),"true");}
   await root.locator("[data-tab='2']").click();assert.equal(await root.locator("#budgetOut").textContent(),"£400,000");
   await root.locator("#pop").focus();await page.keyboard.press("ArrowRight");assert.equal(await root.locator("#budgetOut").textContent(),"£440,000");
   await root.locator("[data-tab='3']").click();assert.equal(await root.locator("#bufferOut").textContent(),"8 days");
   await root.locator("#lead").focus();await page.keyboard.press("ArrowRight");assert.equal(await root.locator("#bufferOut").textContent(),"7 days");
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Horizontal overflow");
   await page.screenshot({path:"artifacts/oncology-v3/"+name+"-"+viewport.width+".png",fullPage:true});
   await page.close();
  }
 }finally{await browser.close();}
}
console.log("Local integrated candidate interactions passed; actual photographic and production acceptance remain separate.");
