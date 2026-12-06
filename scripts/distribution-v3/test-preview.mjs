import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,statSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join,extname} from 'node:path';
import {chromium,webkit} from 'playwright';
const out=resolve(process.argv[2]),root=process.cwd();
const stagedOnly=process.argv.includes('--staged-only');
const delivery=JSON.parse(readFileSync(join(root,'scripts/distribution-v3/delivery-register.json'),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.png':'image/png','.json':'application/json'};
const server=createServer((req,res)=>{try{let path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);assert.ok(!path.split('/').includes('..'));path=path.replace(/^\/+/, '');if(!path||path.endsWith('/'))path+='index.html';let p=join(out,path);if(!existsSync(p)&&!stagedOnly)p=join(root,path);if(!existsSync(p)||!statSync(p).isFile()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',types[extname(p)]||'application/octet-stream');res.end(readFileSync(p));}catch{res.writeHead(400);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;const receipts=[];mkdirSync(join(out,'screenshots'),{recursive:true});
try{for(const [engine,launcher] of Object.entries({chromium,webkit})){const b=await launcher.launch();try{for(const [device,viewport] of Object.entries({desktop:{width:1440,height:900},mobile:{width:390,height:844}})){const p=await b.newPage({viewport});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());await p.goto(url+'/distribution/',{waitUntil:'load'});const v=p.locator('.distribution-v3');assert.equal(await v.count(),1);assert.match(await v.locator('h1').innerText(),/The world\.[\s\S]*Within reach\./);assert.equal(await v.locator('#origin option').count(),176);assert.equal(await v.locator('#destination option').count(),176);await v.locator('#sat').click();assert.equal(await v.locator('#sat').getAttribute('aria-pressed'),'true');assert.equal(await v.locator('#atlas10svg').evaluate(e=>e.classList.contains('flat')),false);await v.locator('#flat').click();assert.equal(await v.locator('#flat').getAttribute('aria-pressed'),'true');const rasterResponse=await p.request.get(url+'/assets/distribution-v3/natural-earth-landcover.jpg');assert.ok(rasterResponse.ok());assert.equal(await v.locator('img[data-v3-media]').count(),20);const mediaResults=[];
for(const [index,img] of (await v.locator('img[data-v3-media]').all()).entries()){
 const info=await img.evaluate(e=>({slot:e.dataset.v3Media,src:e.getAttribute('src'),currentSrc:e.currentSrc,loading:e.loading}));
 try{
  assert.ok(info.src&&info.src.startsWith('/assets/'),JSON.stringify(info));
  const response=await p.request.get(new URL(info.src,url).href);
  assert.ok(response.ok(),'HTTP '+response.status()+' '+info.src);
  assert.match(response.headers()['content-type']||'',/^image\//);
  const bytes=await response.body();assert.ok(bytes.length>0);
  const records=delivery.slots.filter(x=>x.key===info.slot&&'/'+x.delivery.path===info.src);
  assert.ok(records.length>0,'Unregistered slot/source: '+JSON.stringify(info));
  for(const r of records)assert.equal(hash(bytes),r.delivery.sha256,'Served image hash differs: '+info.src);
  await img.scrollIntoViewIfNeeded();
  // In a test only, make the browser schedule any deferred request immediately.
  // Keep the production HTML lazy-loading behavior unchanged.
  await img.evaluate(e=>{e.loading='eager';});
  const result=await img.evaluate(async e=>{
   if(!e.complete){await new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(new Error('Image load timeout')),15000);function finish(error){clearTimeout(timer);e.removeEventListener('load',loaded);e.removeEventListener('error',failed);error?reject(error):resolve();}function loaded(){finish();}function failed(){finish(new Error('Image error event'));}e.addEventListener('load',loaded,{once:true});e.addEventListener('error',failed,{once:true});if(e.complete)finish(e.naturalWidth>0?null:new Error('Completed without pixels'));});}
   if(!e.naturalWidth||!e.naturalHeight)throw new Error('Image completed with no pixels: '+e.currentSrc);
   await e.decode();
   return {width:e.naturalWidth,height:e.naturalHeight,currentSrc:e.currentSrc};
  });
  assert.ok(result.width>0&&result.height>0);
  assert.equal(new URL(result.currentSrc).pathname,info.src,'Unexpected rendered source');
  mediaResults.push({...info,...result,sha256:hash(bytes),status:'pass'});
 }catch(e){
  const state=await img.evaluate(el=>({currentSrc:el.currentSrc,complete:el.complete,naturalWidth:el.naturalWidth,naturalHeight:el.naturalHeight,loading:el.loading}));
  console.error('IMAGE FAILURE',JSON.stringify({engine,device,index,info,state,error:String(e)},null,2));
  writeFileSync(join(out,'image-failure.json'),JSON.stringify({engine,device,index,info,state,error:String(e)},null,2)+'\n');
  await p.screenshot({path:join(out,'image-failure.png'),fullPage:false});
  throw e;
 }
}
const rasterBytes=await rasterResponse.body();assert.equal(hash(rasterBytes),delivery.landcover.deliverySha256);
const rasterDecoded=await p.evaluate(async()=>{const image=new Image();image.src='/assets/distribution-v3/natural-earth-landcover.jpg';await image.decode();return {width:image.naturalWidth,height:image.naturalHeight};});
assert.deepEqual(rasterDecoded,{width:1800,height:900});
writeFileSync(join(out,engine+'-'+device+'-media-receipt.json'),JSON.stringify({engine,device,images:mediaResults,raster:rasterDecoded},null,2)+'\n');
assert.equal(await v.locator('[data-v3-held]').count(),0);const initial=await v.locator('#origin').inputValue();const other=await v.locator('#destination').inputValue();await v.locator('#swap').click();assert.equal(await v.locator('#origin').inputValue(),other);assert.equal(await v.locator('#destination').inputValue(),initial);await v.locator('#profile').selectOption('Refrigerated cold chain');assert.match(await v.locator('#routeDesc').innerText(),/Refrigerated/);await v.locator('#focusRoute').click();await v.locator('#resetMap').click();assert.equal(await v.locator('#atlas10svg').getAttribute('viewBox'),'0 0 900 390');assert.equal(await v.locator('[data-workspace]').count(),16);for(let i=0;i<16;i++){await v.locator('[data-workspace="'+i+'"]').click();assert.match(await v.locator('#work').innerText(),/No operational authority/);assert.equal(await v.locator('#work .functiontags span').count(),4);}await v.locator('#workspaceSearch').fill('audit');assert.equal(await v.locator('[data-workspace]:visible').count(),1);await v.locator('#workspaceSearch').fill('');const before=await v.locator('#econStats').innerText();await v.locator('#demand').evaluate(e=>{e.value=e.value===e.max?e.min:e.max;e.dispatchEvent(new Event('input',{bubbles:true}));});assert.notEqual(await v.locator('#econStats').innerText(),before);const q=v.locator('#qualityChecks input');assert.equal(await q.count(),6);for(let i=0;i<6;i++)await q.nth(i).check();assert.match(await v.locator('#qualityState').innerText(),/6 of 6/);assert.match(await v.locator('#qualityState').innerText(),/Real regulated release/);assert.equal(errors.length,0,errors.join('\n'));await p.screenshot({path:join(out,'screenshots',engine+'-'+device+'.png'),fullPage:true});receipts.push({engine,device,atlas:176,workspaces:16,capabilityLabels:64,qualityChecks:6,status:'pass'});await p.close();}}finally{await b.close();}}}finally{server.close();}writeFileSync(join(out,'browser-receipts.json'),JSON.stringify(receipts,null,2)+'\n');console.log(receipts);
