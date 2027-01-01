import assert from "node:assert/strict";
import {createServer} from "node:https";
import {execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {readFile,open,stat,mkdir,mkdtemp,rm} from "node:fs/promises";
import {constants} from "node:fs";
import {resolve,join,extname,sep} from "node:path";
import {chromium,webkit} from "playwright";
import {testPublicReflow} from "./lib/test-public-reflow.mjs";
import {testPublicStoryMotion} from "./lib/test-public-story-motion.mjs";

const root=resolve(process.argv[2]);
const productionPreview=process.argv.includes("--production-preview");
// Compare the finished, analytics-enabled artifact to the public release of
// 10 December. Only the source stamp varies across otherwise identical builds.
if(productionPreview) {
 const hash = bytes => createHash("sha256").update(bytes).digest("hex");
 const page = await readFile(join(root,"oncology/index.html"), "utf8");
 const normalized = page.replace(/<meta name="novapharm-source-sha" content="[a-f0-9]{40}">/g,
   '<meta name="novapharm-source-sha" content="RELEASE">');
 assert.equal(hash(normalized),"e66e9e05f831ef4c8175bbbf54de5191724b550eb3eb4d5169f07a921f52b574","Oncology HTML changed");
 for (const [path, expected] of [
   ["assets/css/novapharm.bundle.css","57a10fc93493c9ac78e99d930217a732bfbfa648f80ed3d6042dde6fcda97667"],
   ["assets/js/novapharm.js","e3cfb3ff23c46f492691e44c8e37ec227f1cf9dd9b7bfff4fdafc3f66af7e125"]
 ]) assert.equal(hash(await readFile(join(root,path))),expected,path);
 const reading="assets/css/novapharm-reading.bundle.css";
 const readingSha="8afec9067314794776bf3c57384fe4f24573d191d0bba1a1d2c38372c12171af";
 assert.equal(hash(await readFile(join(root,reading))),readingSha,"Complete approved reading stylesheet changed");
 for(const route of ["capabilities/index.html","products/index.html","contact/index.html"]){
  const page=await readFile(join(root,route),"utf8");
  assert.ok(page.includes('href="/'+reading+'?v=20261111-forensic-design-v3&amp;sha256='+readingSha+'"'),"Missing exact reading stylesheet on "+route);
 }
 const contact = await readFile(join(root,"contact/index.html"),"utf8");
 assert.equal(contact.match(/src="\/assets\/js\/novapharm\.js/g)?.length,1);
 assert.match(contact,/upgrade-insecure-requests/,"Managed Contact must keep its approved HTTPS upgrade policy");
 assert.doesNotMatch(contact,/\/assets\/(?:js|css)\/public-interactions\./);
 const shop = await readFile(join(root,"products/index.html"),"utf8");
 assert.ok(shop.includes("/assets/css/public-interactions.css") && shop.includes("/assets/js/public-interactions.js"));
 assert.doesNotMatch(shop,/src="\/assets\/js\/novapharm\.js/);
}
const artifacts=resolve("artifacts/original-design/"+(productionPreview?"production-shaped":"staged-canonical"));
await mkdir(artifacts,{recursive:true});
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".avif":"image/avif",".svg":"image/svg+xml",".woff2":"font/woff2",".ico":"image/x-icon"};
// The managed Contact template has upgrade-insecure-requests. Serve the
// real reviewed bytes over HTTPS; never rewrite or disable its CSP in tests.
// This short-lived certificate is used solely inside the disposable runner.
const tlsDir=await mkdtemp(join(tmpdir(),"np-review-tls-"));
const keyFile=join(tlsDir,"key.pem"),certFile=join(tlsDir,"cert.pem");
try{
 execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout",keyFile,"-out",certFile,"-days","1","-subj","/CN=127.0.0.1","-addext","subjectAltName=IP:127.0.0.1"],{stdio:"ignore"});
}catch(error){await rm(tlsDir,{recursive:true,force:true});throw error;}
const server=createServer({key:await readFile(keyFile),cert:await readFile(certFile)},async(req,res)=>{
 try{
  if(req.method!=="GET"){res.writeHead(405).end();return;}
  const p=decodeURIComponent(new URL(req.url,"https://127.0.0.1").pathname);
  let f=resolve(root,"."+p);
  if(f!==root&&!f.startsWith(root+sep)){res.writeHead(403).end();return;}
  // Resolve only explicit directory URLs and read the same checked descriptor.
  if(p.endsWith("/"))f=join(f,"index.html");
  const fd=await open(f,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  let bytes;
  try{
   if(!(await fd.stat()).isFile()){res.writeHead(404).end();return;}
   bytes=await fd.readFile();
  }finally{await fd.close();}
  res.writeHead(200,{"Content-Type":types[extname(f)]??"application/octet-stream","Content-Length":bytes.length,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}).end(bytes);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="https://127.0.0.1:"+server.address().port;
try{
 for(const [name,driver] of [["chromium",chromium],["webkit",webkit]]){
  const browser=await driver.launch({headless:true});
  try{
   if(productionPreview){
    await testPublicStoryMotion(browser,origin,artifacts);
    await testPublicReflow(browser,origin,artifacts);
   }
   for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    const context=await browser.newContext({viewport,locale:"en-GB",reducedMotion:"reduce",serviceWorkers:"block",ignoreHTTPSErrors:true});
    try{
     await context.route("**/*",r=>r.request().url().startsWith(origin+"/")?r.continue():r.abort());
     for(const [route,id,hero,sections] of [["/","homepage-v10",".hero10.photo",12],["/technology/","intelligence-v13",".techhero",11]]){
      const page=await context.newPage(),errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      const response=await page.goto(origin+route,{waitUntil:"load"});
      assert.equal(response.status(),200);
      assert.equal(await page.locator("body").getAttribute(productionPreview?"data-original-design-release":"data-original-design-review"),id);
      // All twelve homepage topics are still present; the business directory now nests inside the hero.
      if(productionPreview && id==="homepage-v10"){
       const structure=await page.locator("main > section, main > section.hero10 .np-paths").evaluateAll(nodes=>nodes.map(node=>node.id || (node.classList.contains("np-paths")?"directory":node.classList.contains("hero10")?"hero":node.classList.contains("v8close")?"closing":node.className)));
       assert.deepEqual(structure,["hero","directory","company","healthcare","distribution","intelligence","pandora","innovation","research","shop","trust","closing"]);
       assert.equal(await page.locator("main > section").count(),sections-1);
       const directory=page.locator('main > section.hero10 .np-paths nav[aria-label="Business areas"]');
       assert.equal(await directory.count(),1);
       assert.deepEqual(await directory.locator("a").evaluateAll(links=>links.map(a=>a.getAttribute("href"))),["/distribution/","/technology/","/products/"]);
      }else assert.equal(await page.locator("main > section").count(),sections);
      assert.doesNotMatch(await page.content(),/nit\.novapharmhealthcare\.com|Innovation Technology|NIT artwork/i);
      if(id==="homepage-v10"){
       assert.equal(await page.locator(".orgs > a.org").count(),3);
       assert.equal(await page.locator("#innovation a").getAttribute("href"),"#research");
       assert.equal(await page.locator("#research").count(),1);
      }
      assert.ok(await page.locator(hero).isVisible());
      assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),productionPreview?"index, follow, max-snippet:-1, max-image-preview:large":"noindex, nofollow");
      const reject=page.locator('[data-consent-action="reject"]:visible').first();
      if(await reject.count())await reject.click();
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("np_cookie_consent")).categories.analytics),false);
      const media=await page.locator('img[src^="/assets/original-design/photos/"]').evaluateAll(async imgs=>{for(const i of imgs)i.loading="eager";await Promise.all(imgs.map(i=>i.decode()));return imgs.map(i=>({src:i.getAttribute("src"),w:i.naturalWidth,h:i.naturalHeight}));});
      assert.ok(media.length>0&&media.every(x=>x.w>0&&x.h>0));
      for(const image of media){assert.match(image.src,/^\/assets\/original-design\/photos\/[a-f0-9]{24}\.(jpg|png|webp|avif)$/);assert.ok((await stat(join(root,image.src.slice(1)))).size<=800_000);}
      assert.ok(await page.locator('[data-original-services] a[href="/products/nutraxin/bag/"]').count());
      assert.ok(await page.locator('[data-original-services] a[href="https://intelligence.novapharmhealthcare.com/"]').count());
      await page.locator("#tabecon").click();await page.locator("#cost").fill("1000");await page.locator("#effect").fill("0.2");await page.locator("#threshold").fill("20000");assert.ok((await page.locator("#nmb").innerText()).trim());
      if(productionPreview){
       assert.ok(await page.locator("header").count()===1);
       assert.equal(await page.locator("header.site-header.npd-header").count(),1);
       assert.equal(await page.locator("footer.site-footer.npd-footer").count(),1);
       assert.equal(await page.locator("header").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(23, 23, 25)");
       assert.equal(await page.locator("footer").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(245, 245, 247)");
       assert.equal(await page.locator("header [data-mega-trigger=distribution]").count(),1);
       assert.equal(await page.locator("header [href='https://portal.novapharmhealthcare.com/']").count(),1);
       assert.ok(await page.locator("footer [data-cookie-settings]").count());
       assert.ok(await page.locator("footer [data-np-locale-control]").count());
       if(viewport.width<1180){
        await page.locator("header [data-nav-toggle]").click();
        assert.equal(await page.locator("header [data-nav-toggle]").getAttribute("aria-expanded"),"true");
        await page.keyboard.press("Escape");
        assert.equal(await page.locator("header [data-nav-toggle]").getAttribute("aria-expanded"),"false");
       }else{
        await page.locator("header [data-mega-trigger=distribution]").focus();
        assert.equal(await page.locator("header [data-mega-trigger=distribution]").getAttribute("aria-expanded"),"true");
        await page.keyboard.press("Escape");
       }
       if(id==="homepage-v10"){
        const {officialMasters}=await import("./lib/original-v10-v13-shared-chrome.mjs");
        const masters=await officialMasters();
        for(const name of ["NovaPharm Healthcare","NovaPharm Distribution","NovaPharm Intelligence"]){
         const imgs=await page.locator('main img[alt="'+name+'"]').evaluateAll(async nodes=>{await Promise.all(nodes.map(n=>n.decode()));return nodes.map(n=>n.getAttribute("src"));});
         assert.ok(imgs.includes(masters.get(name)),name+" exact vector missing");
        }
       }
       await page.locator("footer").screenshot({path:join(artifacts,name+"-"+viewport.width+"-"+id+"-footer.png"),animations:"disabled"});
       assert.ok(await page.locator("header a[href=\"https://portal.novapharmhealthcare.com/\"]").count()||id==="intelligence-v13");
       if(id==="homepage-v10")assert.ok(await page.locator('#distribution a[href="/distribution/"]').isVisible());
       else assert.ok(await page.locator('[data-original-services] a[href="/technology/legacy/#intelligence-workspace-directory"]').isVisible());
      }
      if(id==="intelligence-v13"){
       for(const i of [0,1,2,3]){await page.locator('[data-plan12="'+i+'"]').click();assert.equal(await page.locator("#plandetail12 a.under").getAttribute("href"),"#original-plan-"+i);}
       assert.equal(await page.locator("#original-plan-1 a").getAttribute("href"),"https://buy.stripe.com/00waEQ1gQ1Lr2x87aIdby00");
      }
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:join(artifacts,name+"-"+viewport.width+"-"+id+".png"),animations:"disabled"});
      assert.deepEqual(errors,[]);
      await page.close();
     }
    }finally{await context.close();}
   }
  }finally{await browser.close();}
 }
 console.log("Both staged canonical routes passed local delivery, consent, service handoffs and representative interactions in Chromium/WebKit; no external actions or publication.");
}finally{await new Promise(resolve=>server.close(resolve));await rm(tlsDir,{recursive:true,force:true});}
