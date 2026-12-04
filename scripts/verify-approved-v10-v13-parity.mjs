import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const manifest=JSON.parse(readFileSync(new URL('../src/content/approved-v10-v13.json',import.meta.url),'utf8'));
const args=process.argv.slice(2);
const root=args.find(x=>!x.startsWith('--'));
const live=args.includes('--live');
assert(!(root&&live),'Choose a staged directory or --live, not both');
const normalized=s=>s.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const headings=(html,tag)=>Array.from(html.matchAll(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)<\\/'+tag+'>','gi')),m=>normalized(m[1]));
const results=[];
for(const ref of manifest.references){
 const bytes=readFileSync(new URL('../'+ref.source,import.meta.url));
 assert.equal(bytes.length,ref.bytes,ref.id+' original source size');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),ref.sha256,ref.id+' original source digest');
 const source=bytes.toString('utf8');
 assert.deepEqual(headings(source,'h1'),[ref.h1]);
 assert.deepEqual(headings(source,'h2'),ref.headings);
 let candidate;
 if(live){
  const url=new URL(ref.route,'https://novapharmhealthcare.com');url.searchParams.set('design-parity',Date.now().toString());
  const res=await fetch(url,{headers:{'cache-control':'no-cache'},redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.equal(res.status,200,ref.route+' live status');candidate=await res.text();
 }else if(root){
  candidate=readFileSync(resolve(root,ref.route.slice(1),'index.html'),'utf8');
 }
 const result={id:ref.id,referenceVerified:true,sha256:ref.sha256};
 if(candidate!==undefined){
  const h1=headings(candidate,'h1'), h2=headings(candidate,'h2');
  const missing=ref.headings.filter(h=>!h2.includes(h));
  Object.assign(result,{route:ref.route,expectedH1:ref.h1,actualH1:h1,missingApprovedHeadings:missing,headingParity:h1.length===1&&h1[0]===ref.h1&&missing.length===0,visualAndInteractionParity:'not tested'});
 }
 results.push(result);
}
console.log(JSON.stringify({referenceOnly:!root&&!live,results},null,2));
if((root||live)&&results.some(x=>!x.headingParity))process.exitCode=1;
