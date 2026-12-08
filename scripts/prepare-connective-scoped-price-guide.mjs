import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const collection='products/health-and-wellbeing/index.html';
const guide='products/health-and-wellbeing/price-guide/index.html';
const style='assets/css/connective-price-guide-scoped.css';
const route='/products/health-and-wellbeing/';
const allowed=new Set([collection,guide,style]);
const hash=b=>createHash('sha256').update(b).digest('hex');
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const start='<!-- npr-scoped-guide-start -->';
const end='<!-- npr-scoped-guide-end -->';
export function manifest(root){
 const files=[];
 function walk(dir,rel=''){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   const p=rel?rel+'/'+entry.name:entry.name;
   assert.ok(!/[\r\n\\]/.test(p),'Unsafe path');
   if(entry.isDirectory())walk(path.join(dir,entry.name),p);
   else {assert.ok(entry.isFile(),'Nonregular file: '+p);const b=fs.readFileSync(path.join(root,p));files.push({path:p,bytes:b.length,sha256:hash(b)});}
  }
 }
 walk(root);return files.sort((a,b)=>a.path.localeCompare(b.path,'en'));
}
export function verifyDelta(before,after){
 const a=new Map(before.map(x=>[x.path,x])),b=new Map(after.map(x=>[x.path,x]));
 assert.equal(a.size,before.length);assert.equal(b.size,after.length);
 const changed=[];
 for(const [p,x] of a){assert.ok(b.has(p),'Unexpected deletion: '+p);const y=b.get(p);if(x.sha256!==y.sha256||x.bytes!==y.bytes){assert.ok(allowed.has(p),'Unrelated change: '+p);changed.push(p);}}
 for(const p of b.keys())if(!a.has(p)){assert.ok(allowed.has(p),'Unrelated addition: '+p);changed.push(p);}
 assert.deepEqual(changed.sort(),[...allowed].sort(),'Expected exactly three scoped changes');
 return changed;
}
export function validateRows(source,prices,approved,expectedCount=297){
 assert.equal(source.schema,'novapharm-connective-source-references-v1');
 assert.ok(Array.isArray(source.products)&&Array.isArray(approved));
 assert.equal(prices.schema,'novapharm.connective.owner-price-guide.v1');
 assert.equal(prices.currency,'GBP');assert.equal(prices.status,'OWNER_AUTHORISED_GUIDE_NOT_LIVE_PAYMENT_OFFER');
 assert.equal(prices.entries.length,expectedCount);
 const by=new Map(source.products.map(p=>[p.ean,p]));assert.equal(by.size,source.products.length);
 const excluded=new Set(approved.map(p=>p.ean)),seen=new Set();
 return prices.entries.map(r=>{
  const p=by.get(r.gtin);assert.ok(p&&!excluded.has(r.gtin)&&!seen.has(r.gtin),'Unknown, approved or duplicate guide GTIN');
  assert.match(r.gtin,/^\d{13}$/);assert.ok(['routine_class_review','herbal_tea_vat_and_ingredients_review'].includes(p.classificationReview),'Unreviewed or regulated class');
  assert.ok(Number.isSafeInteger(r.guideGrossMinor)&&r.guideGrossMinor>0&&r.guideGrossMinor<=100000000,'Invalid amount');
  for(const k of ['brand','name','pack'])assert.ok(typeof p[k]==='string'&&p[k].trim()&&p[k].length<=180,'Invalid product text');
  seen.add(r.gtin);return {gtin:r.gtin,brand:p.brand,name:p.name,pack:p.pack,minor:r.guideGrossMinor};
 }).sort((a,b)=>a.brand.localeCompare(b.brand,'en-GB')||a.name.localeCompare(b.name,'en-GB')||a.gtin.localeCompare(b.gtin));
}
export function collectionOverlay(old){
 assert.equal((old.match(/<\/main>/g)||[]).length,1,'Expected exactly one collection main');
 assert.ok(!old.includes(start)&&!old.includes(end)&&!old.includes('npr-price-reference-start'),'Existing guide link requires explicit reconciliation');
 return old.replace('</main>',start+'<section class="npr-wrap npr-section"><h2>Indicative retail price reference</h2><p>Browse proposed prices separately from purchasing availability.</p><a href="'+route+'price-guide/">View indicative prices</a></section>'+end+'</main>');
}
export function renderGuide(rows){
 const body=rows.map(r=>'<tr><td>'+escape(r.brand)+'</td><td>'+escape(r.name)+'</td><td>'+escape(r.pack)+'</td><td>'+escape(r.gtin)+'</td><td>£'+(r.minor/100).toFixed(2)+'</td></tr>').join('');
 return '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, follow"><title>Indicative retail prices | NovaPharm Healthcare</title><link rel="canonical" href="https://novapharmhealthcare.com'+route+'price-guide/"><link rel="stylesheet" href="/'+style+'"></head><body><main><p>NovaPharm Healthcare / Health and wellbeing</p><h1>Indicative retail prices.</h1><p>'+rows.length+' proposed UK retail prices including estimated VAT. These are guide amounts, not current checkout prices, stock confirmations or offers for sale. Final price, VAT and ordering availability must be confirmed through a current verified offer.</p><p><a href="'+route+'">Return to the collection</a></p><div class="price-table" role="region" aria-label="Indicative prices" tabindex="0"><table><caption>Non-transactional GBP price reference</caption><thead><tr><th scope="col">Brand</th><th scope="col">Product</th><th scope="col">Pack</th><th scope="col">GTIN</th><th scope="col">Indicative GBP</th></tr></thead><tbody>'+body+'</tbody></table></div></main></body></html>';
}
const css='body{margin:0;background:#fff;color:#161616;font:16px/1.6 system-ui,sans-serif}main{max-width:1100px;margin:auto;padding:40px 24px}h1{font-size:clamp(2rem,5vw,3.5rem);line-height:1.15}a{color:inherit;text-decoration:underline}.price-table{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left;font-variant-numeric:tabular-nums}caption{text-align:left;padding:12px 0}th,td{padding:12px;border-bottom:1px solid #dedcd5;vertical-align:top}td:last-child,th:last-child{text-align:right;white-space:nowrap}';
function readJSON(root,p){return JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));}
export function buildCandidate(baseline,out,sourceRoot=process.cwd()){
 baseline=path.resolve(baseline);out=path.resolve(out);assert.ok(out!==baseline&&!out.startsWith(baseline+path.sep)&&!baseline.startsWith(out+path.sep),'Overlapping paths');
 assert.ok(!fs.existsSync(out),'Candidate destination already exists');
 const before=manifest(baseline);
 assert.equal(fs.readFileSync(path.join(baseline,'CNAME'),'utf8').trim(),'novapharmhealthcare.com');
 for(const p of ['index.html','technology/index.html','oncology/index.html','contact/index.html','account-application/index.html','portal/index.html','shopping/nutraxin-uk.tsv',collection])assert.ok(before.some(x=>x.path===p),'Missing baseline: '+p);
 for(const p of [guide,style])assert.ok(!before.some(x=>x.path===p),'Existing guide file requires reconciliation');
 const source=readJSON(sourceRoot,'src/content/connective-source-references.json'),prices=readJSON(sourceRoot,'assets/data/connective-owner-price-guide.json'),approved=readJSON(sourceRoot,'src/content/approved-consumer-catalogue.json');
 assert.equal(source.products.length,395);assert.equal(approved.length,87);
 const rows=validateRows(source,prices,approved);
 const old=fs.readFileSync(path.join(baseline,collection),'utf8');
 const updated=collectionOverlay(old);
 assert.equal(updated.replace(start+updated.split(start)[1].split(end)[0]+end,''),old,'Collection bytes changed outside link');
 fs.cpSync(baseline,out,{recursive:true,errorOnExist:true,force:false});
 for(const [p,content] of [[collection,updated],[guide,renderGuide(rows)],[style,css]]){const target=path.join(out,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,content);}
 const after=manifest(out),changed=verifyDelta(before,after);
 return {schema:'novapharm.connective.scoped-guide-candidate.v1',status:'PREPARED_NOT_AUTHORIZED_FOR_PUBLICATION',rows:rows.length,baselineDigest:hash(JSON.stringify(before)),candidateDigest:hash(JSON.stringify(after)),changed:changed.map(p=>after.find(x=>x.path===p))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 assert.equal(process.argv.length,4,'Usage: node scripts/prepare-connective-scoped-price-guide.mjs VERIFIED_BASELINE NEW_CANDIDATE');
 console.log(JSON.stringify(buildCandidate(process.argv[2],process.argv[3]),null,2));
}
