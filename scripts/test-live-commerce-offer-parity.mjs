import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {chromium,webkit} from "playwright";
const site="https://novapharmhealthcare.com", retail="https://7cs8kxkj5d.execute-api.eu-north-1.amazonaws.com", esco="https://vflz5z5jfc.execute-api.eu-north-1.amazonaws.com";
const source=JSON.parse(readFileSync("assets/data/nutraxin-retail-catalogue.json","utf8"));
const approved=JSON.parse(readFileSync("config/retail/approved-nutraxin-reprice-release-20261127.json","utf8"));
const expected=JSON.parse(readFileSync("config/retail/approved-connective-checkout-release-20261126.json","utf8")).approvedGtins;
// Explicit, optional post-admission verification for a small reviewed cohort.
 // The default full-release assertion is unchanged. Scoped runs never certify
 // omitted products or make missing target offers pass.
const scopedInput=process.env.PRIORITY_CONNECTIVE_EXPECTED??"";
const scopedExpected=new Map();
if(scopedInput){
 for(const pair of scopedInput.split(",")){
  const m=/^(\d{13}):([1-9]\d{0,7})$/.exec(pair);
  assert.ok(m&&expected.includes(m[1])&&!scopedExpected.has(m[1]),"Invalid or duplicate scoped GTIN/price");
  scopedExpected.set(m[1],Number(m[2]));
 }
 assert.ok(scopedExpected.size>=1&&scopedExpected.size<=25,"Scoped acceptance requires 1–25 exact approved GTINs");
}
const scopeMode=scopedExpected.size?"SCOPED_PRIORITY":"FULL_RELEASE";
const allowed=new Map([[retail,new Set(["/readiness","/retail/offers"])],[esco,new Set(["/readiness"])]]);
const rows=[],errors=[];
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// The production API has a shared 3 rps / burst 8 limit. Pace the actual
// read-only requests across all tabs and both engines; do not change AWS,
// cache offers, intercept responses or suppress 429 failures. Slow the audit
// after an observed shared-limit response; the original check still fails.
let nextRequest=Promise.resolve();
function pacedContinue(route){
 const turn=nextRequest.then(async()=>{await route.continue();});
 nextRequest=turn.catch(()=>{}).then(()=>new Promise(resolve=>setTimeout(resolve,2500)));
 return turn;
}
const gbp=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(n/100);
for(const [name,engine] of [["chromium",chromium],["webkit",webkit]]){
 const browser=await engine.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:false,serviceWorkers:"block",viewport:{width:390,height:844}});
 try{
  await ctx.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();
   if(method!=="GET"&&method!=="HEAD"&&method!=="OPTIONS")return route.abort();
   if(u.origin===site&& !/\/(?:api|checkout|webhook|order-requests)(?:\/|$)/i.test(u.pathname))return route.continue();
   if(allowed.get(u.origin)?.has(u.pathname))return pacedContinue(route);
   return route.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  await page.goto(site+"/products/nutraxin/",{waitUntil:"domcontentloaded"});
  const data=await page.evaluate(async ({retail,esco})=>{
   async function get(url){const res=await fetch(url,{cache:"no-store",credentials:"omit"});if(!res.ok)throw Error("HTTP "+res.status);return res.json();}
   const catalogue=await get("/assets/data/nutraxin-retail-catalogue.json");
   const readiness=await get(retail+"/readiness");
   const offers=await get(retail+"/retail/offers");
   const e=await get(esco+"/readiness");
   return {catalogue,readiness,offers,e};
  },{retail,esco});
  // Close setup traffic before product navigation; drain outstanding route spacing.
  await page.close();
  await nextRequest;
  const check=async(id,fn)=>{try{await fn();rows.push({browser:name,id,passed:true});}catch(e){rows.push({browser:name,id,passed:false,error:String(e).slice(0,240)});errors.push(name+":"+id);}};
  await check("runtime",async()=>{assert.equal(data.readiness.checkout_ready,true);assert.equal(data.readiness.multibrand_supported,true);assert.equal(data.readiness.retail_price_revision,approved.revision);assert.equal(data.readiness.nutraxin_shipping_gross_minor,approved.deliveryGrossPence);const actual=data.offers.products.map(p=>p.gtin).sort();const unexpected=actual.filter(gtin=>!expected.includes(gtin));assert.equal(new Set(actual).size,actual.length,"Duplicate runtime GTIN");if(scopedExpected.size){assert.deepEqual(unexpected,[],"Unexpected runtime GTIN");for(const [gtin,gross] of scopedExpected){const offer=data.offers.products.find(p=>p.gtin===gtin);assert.ok(offer,"Missing required priority offer: "+gtin);assert.equal(offer.grossMinor,gross,"Reviewed gross price mismatch: "+gtin);}}else{const missing=expected.filter(gtin=>!actual.includes(gtin));assert.deepEqual({missing,unexpected,count:actual.length},{missing:[],unexpected:[],count:expected.length},"Exact runtime offer manifest reconciliation");}assert.deepEqual([...data.e.approved_catalogue_ids].sort(),["ESCO-CAT-0003","ESCO-CAT-0048"]);});
  await check("nutraxin-catalogue",async()=>{assert.equal(data.catalogue.retail_price_revision,approved.revision);assert.equal(data.catalogue.products.length,19);for(const p of data.catalogue.products)assert.equal(p.retail_price_pence,approved.pricesGrossPence[p.sku],p.sku);});
  const tasks=[...source.products.map(p=>({id:p.sku,path:"/products/nutraxin/"+p.slug+"/",gross:approved.pricesGrossPence[p.sku],host:".npd-product-copy"})),...data.offers.products.filter(p=>!scopedExpected.size||scopedExpected.has(p.gtin)).map(p=>({id:p.sku,path:"/products/health-and-wellbeing/"+p.gtin+"/",gross:p.grossMinor,host:'[data-npr-retail-sku="'+p.sku+'"]'}))];
  // Serial product navigation avoids queueing multiple offer requests behind the browser\'s nine-second abort deadline. Every page still uses live transport.
  let cursor=0;
  await Promise.all(Array.from({length:1},async()=>{const tab=await ctx.newPage();let trace=[];tab.on("response",res=>{const u=new URL(res.url());if(u.origin===retail&&u.pathname==="/retail/offers")trace.push({status:res.status()});});tab.on("requestfailed",req=>{const u=new URL(req.url());if(u.origin===retail&&u.pathname==="/retail/offers")trace.push({failure:req.failure()?.errorText||"unknown"});});try{while(cursor<tasks.length){const p=tasks[cursor++];trace=[];await check(p.id,async()=>{await nextRequest;await wait(4000);const response=await tab.goto(site+p.path,{waitUntil:"domcontentloaded",timeout:30000});assert.equal(response.status(),200);const host=tab.locator(p.host).first();const panel=host.locator(".nx-store-panel").first();await panel.waitFor({state:"visible"});const price=panel.locator(".nx-store-price").first();await price.waitFor({state:"visible"});if(p.id.startsWith("NUT-UK-")){const unitLabel=panel.getByText(gbp(p.gross)+" per pack",{exact:true});await unitLabel.waitFor({state:"visible"});assert.equal((await unitLabel.innerText()).trim(),gbp(p.gross)+" per pack","rendered unit price mismatch");const deliveredExpected=gbp(p.gross+approved.deliveryGrossPence)+" total with standard UK delivery";assert.equal((await price.innerText()).trim(),deliveredExpected,"rendered delivered price mismatch");}else{assert.equal((await price.innerText()).trim(),gbp(p.gross),"rendered Connective gross price mismatch");}const add=host.getByRole("button",{name:"Add to Bag",exact:true}).first();await add.waitFor({state:"visible"});assert.ok(await add.isEnabled(),"Add to Bag disabled");});const row=rows.find(r=>r.browser===name&&r.id===p.id);if(row)row.offerTransport=trace.slice(0,5);if(trace.some(t=>t.status===429)){await nextRequest;await wait(15000);}}}finally{await tab.close();}}));
  const pageForBag=await ctx.newPage();
  await check("mixed-local-bag",async()=>{const n=tasks[0],c=tasks.find(p=>p.id.startsWith("NP-CP-"));assert.ok(c);for(const p of [n,c]){await nextRequest;await wait(4000);await pageForBag.goto(site+p.path,{waitUntil:"domcontentloaded"});await pageForBag.locator(p.host).first().getByRole("button",{name:"Add to Bag",exact:true}).first().click();}const saved=await pageForBag.evaluate(()=>JSON.parse(localStorage.getItem("novapharm.nutraxin.public-bag.v1")||"[]"));assert.ok(saved.some(x=>x.sku===n.id&&x.quantity===1));assert.ok(saved.some(x=>x.sku===c.id&&x.quantity===1));await nextRequest;await wait(4000);await pageForBag.goto(site+"/products/nutraxin/bag/",{waitUntil:"domcontentloaded"});await pageForBag.locator(".nx-bag-count").waitFor();});
 }catch(e){errors.push(name+":setup");rows.push({browser:name,id:"setup",passed:false,error:String(e).slice(0,240)});}
 finally{await ctx.close();await browser.close();}
}
mkdirSync("artifacts/commerce-parity",{recursive:true});writeFileSync("artifacts/commerce-parity/live.json",JSON.stringify({checkedAt:new Date().toISOString(),mode:"GET_ONLY_NO_PAYMENT_NO_CUSTOMER_DATA",scopeMode,requiredPriorityGtins:[...scopedExpected.keys()],passed:errors.length===0,rows},null,2));
console.log(JSON.stringify({scopeMode,passed:errors.length===0,checks:rows.length,failures:rows.filter(r=>!r.passed)}));
if(errors.length)process.exitCode=1;
