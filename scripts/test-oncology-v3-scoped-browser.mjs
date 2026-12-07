import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
const mode=process.env.V12_BROWSER_MODE;assert.ok(['candidate','live'].includes(mode));
const origin=mode==='candidate'?'http://127.0.0.1:4310':'https://novapharmhealthcare.com';
const screenshots=process.env.V12_SCREENSHOTS;assert.ok(screenshots&&path.isAbsolute(screenshots));fs.mkdirSync(screenshots,{recursive:true});
for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await engine.launch();try{for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
 const page=await browser.newPage({viewport,reducedMotion:'reduce',locale:'en-GB'});const errors=[],external=[],broken=[];
 await page.route('**/*',async route=>{const u=new URL(route.request().url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin){external.push(u.origin);await route.abort();}else await route.continue();});
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.request().resourceType()==='image'&&r.status()>=400)broken.push(r.url());});
 try{const response=await page.goto(origin+'/oncology/?v12-browser='+Date.now(),{waitUntil:'load',timeout:45000});assert.equal(response?.status(),200);
 const root=page.locator('.npoc-v3[data-oncology-design="owner-approved-oncology-v3"]');await root.waitFor();await page.waitForFunction(()=>document.querySelector('.npoc-v3')?.dataset.v3Initialised==='true');
 assert.equal(await page.locator('header.site-header.npd-header').count(),1);assert.equal(await page.locator('footer.site-footer.npd-footer').count(),1);assert.equal(await root.locator('[data-group]').count(),28);assert.equal(await root.locator('[data-stage]').count(),5);assert.equal(await root.locator('[data-tab]').count(),4);
 for(const id of ['top','oncology-focus','scope-boundary','approach','evidence','programmes','governance','oncology-faqs','oncology-enquiry','continuity-architecture','product-readiness','formulation-navigator'])assert.equal(await root.locator('[id="'+id+'"]').count(),1,'Missing or duplicate fragment: '+id);
 assert.equal(await root.locator('#oncology-faqs details details').count(),6);assert.equal(await root.locator('a[href="/contact/?enquiry=Oncology%20%26%20specialist%20medicines"]').count(),1);assert.match(await root.textContent(),/Oncology wholesale supply has not commenced/);
 const fragments=await root.locator('a[href^="#"]').evaluateAll(links=>links.map(l=>l.getAttribute('href').slice(1)));for(const f of fragments)assert.equal(await root.locator('[id="'+f+'"]').count(),1,'Unresolved fragment: '+f);
 assert.equal(await root.locator('.v3-media-credits li').count(),25,'Photographic credits incomplete');
 for(const img of await root.locator('img[src]').all()){await img.scrollIntoViewIfNeeded({timeout:15000});await img.evaluate(async el=>{await Promise.race([el.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Image decode timeout')),15000))]);if(!el.complete||!el.naturalWidth)throw Error('Image decode failed');});}
 for(const card of await root.locator('[data-group]').all()){await card.click();await root.locator('dialog[open]').waitFor();assert.ok(await root.locator('#detailTitle').textContent());await page.keyboard.press('Escape');await root.locator('dialog[open]').waitFor({state:'hidden',timeout:5000});await page.waitForFunction(button=>document.activeElement===button,await card.elementHandle(),{timeout:5000});}
 for(const stage of await root.locator('[data-stage]').all()){await stage.click();assert.equal(await stage.getAttribute('aria-pressed'),'true');}for(const tab of await root.locator('[data-tab]').all()){await tab.click();assert.equal(await tab.getAttribute('aria-selected'),'true');}
 await root.locator("[data-tab='2']").click();assert.equal(await root.locator('#budgetOut').textContent(),'£400,000');await root.locator('#pop').focus();await page.keyboard.press('ArrowRight');assert.equal(await root.locator('#budgetOut').textContent(),'£440,000');await root.locator("[data-tab='3']").click();assert.equal(await root.locator('#bufferOut').textContent(),'8 days');await root.locator('#lead').focus();await page.keyboard.press('ArrowRight');assert.equal(await root.locator('#bufferOut').textContent(),'7 days');
 assert.deepEqual(errors,[]);assert.deepEqual(broken,[]);assert.deepEqual(external,[],'Unexpected network destinations; no external requests permitted');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(screenshots,`${name}-${viewport.width}.png`),fullPage:true});console.log('PASS',mode,name,viewport.width);
 }finally{await page.close();}
 }}finally{await browser.close();}
}
console.log('Full corporate-chrome Oncology V3 Chromium/WebKit browser acceptance passed. Not a scientific or media sign-off.');
