// Browser acceptance of the exact recovered nontransactional price guide.
// Every network request is local and read-only. Never run against production.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
import {validateRows,manifest} from './prepare-connective-scoped-price-guide.mjs';
import {createHash} from 'node:crypto';
const origin='http://127.0.0.1:4311',collection='/products/health-and-wellbeing/',guide=collection+'price-guide/';
const dir=process.env.CONNECTIVE_REVIEW_DIR;
assert.ok(dir&&path.isAbsolute(dir),'Missing isolated candidate directory');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=validateRows(read('src/content/connective-source-references.json'),read('assets/data/connective-owner-price-guide.json'),read('src/content/approved-consumer-catalogue.json'));
const receipt=read(path.join(dir,'review','receipt.json'));
assert.equal(receipt.overlay.rows,297);
const digest=()=>createHash('sha256').update(JSON.stringify(manifest(path.join(dir,'candidate')))).digest('hex');
assert.equal(digest(),receipt.overlay.candidateDigest,'Candidate changed before browser acceptance');
const checks=[];
for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await engine.launch();try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport,locale:'en-GB',reducedMotion:'reduce',serviceWorkers:'block'});
   const errors=[],blocked=[];
   await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin||!['GET','HEAD'].includes(req.method())){blocked.push(req.url());await route.abort();return;}
    await route.continue();
   });
   page.on('pageerror',e=>errors.push(e.message));
   try{
    assert.equal((await page.goto(origin+guide,{waitUntil:'load'}))?.status(),200);
    assert.equal(await page.locator('h1').textContent(),'Indicative retail prices.');
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'),'noindex, follow');
    assert.match(await page.locator('main').textContent(),/not current checkout prices, stock confirmations or offers for sale/);
    assert.equal(await page.locator('form, script, button, [data-add-to-cart], [data-checkout]').count(),0,'Unexpected transaction control');
    assert.equal(await page.locator('table tbody tr').count(),297);
    const observed=await page.locator('tbody tr').evaluateAll(rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent)));
    assert.deepEqual(observed,rows.map(r=>[r.brand,r.name,r.pack,r.gtin,'£'+(r.minor/100).toFixed(2)]),'Displayed price guide diverges from approved rows');
    const region=page.getByRole('region',{name:'Indicative prices'});assert.equal(await region.getAttribute('tabindex'),'0');
    await region.focus();assert.ok(await region.evaluate(el=>el===document.activeElement));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page horizontal overflow');
    assert.equal(await page.locator('a[href="'+collection+'"]').count(),1);
    assert.equal(await page.locator('link[rel="stylesheet"]').getAttribute('href'),'/assets/css/connective-price-guide-scoped.css');
    assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).maxWidth),'1100px');
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[],'Guide initiated external or non-read-only requests');
    checks.push({engine:name,width:viewport.width,rows:observed.length,pass:true});
    console.log('PASS scoped guide',name,viewport.width,observed.length);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
// Verify the collection link without executing any storefront JavaScript.
const browser=await chromium.launch();try{
 const page=await browser.newPage({javaScriptEnabled:false,serviceWorkers:'block'});
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
 assert.equal((await page.goto(origin+collection,{waitUntil:'domcontentloaded'}))?.status(),200);
 const link=page.locator('a[href="'+guide+'"]');assert.equal(await link.count(),1);
 await link.click();assert.equal(new URL(page.url()).pathname,guide);
 assert.equal(await page.locator('tbody tr').count(),297);
 await page.close();
}finally{await browser.close();}
assert.equal(digest(),receipt.overlay.candidateDigest,'Browser testing changed the exact candidate');
fs.writeFileSync(path.join(dir,'review','browser-acceptance.json'),JSON.stringify({sourceSha:receipt.sourceSha,candidateDigest:receipt.overlay.candidateDigest,checks,collectionLink:true,productionAuthorization:false},null,2)+'\n');
console.log('PASS exact guide browser acceptance; publication remains unauthorized');
