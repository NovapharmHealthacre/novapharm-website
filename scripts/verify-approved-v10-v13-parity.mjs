import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const manifest=JSON.parse(readFileSync(new URL('../src/content/approved-v10-v13.json',import.meta.url),'utf8'));
const args=process.argv.slice(2);
const root=args.find(x=>!x.startsWith('--'));
const live=args.includes('--live');
assert(!(root&&live),'Choose a staged directory or --live, not both');
// Decode only the explicitly supported entities in a single pass.
const entities=Object.freeze({'&amp;':'&','&#39;':"'",'&apos;':"'",'&nbsp;':' '});
const normalized=s=>s.replace(/<[^>]+>/g,' ').replace(/&(?:amp|#39|apos|nbsp);/g,entity=>entities[entity]).replace(/\s+/g,' ').trim();
// Ignore ordinary HTML comments in the static source check. Browser acceptance remains separate.
const headings=(html,tag)=>Array.from(html.replace(/<!--[\s\S]*?(?:-->|$)/g,'').matchAll(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)<\\/'+tag+'>','gi')),m=>normalized(m[1]));
// Integrated pages may add headings, but the approved headings must appear
// exactly once and in the original order.
const assessHeadingParity=(ref,h1,h2)=>{
 const approved=new Set(ref.headings);
 const observed=h2.filter(h=>approved.has(h));
 const counts=new Map();
 for(const title of observed)counts.set(title,(counts.get(title)??0)+1);
 const missingApprovedHeadings=ref.headings.filter(h=>!counts.has(h));
 const duplicateApprovedHeadings=ref.headings.filter(h=>(counts.get(h)??0)>1);
 const approvedHeadingOrderMatches=observed.length===ref.headings.length&&observed.every((h,i)=>h===ref.headings[i]);
 return {missingApprovedHeadings,duplicateApprovedHeadings,approvedHeadingOrderMatches,headingParity:h1.length===1&&h1[0]===ref.h1&&approvedHeadingOrderMatches};
};
if(args.includes('--self-test')){
 const ref={h1:'Main',headings:['A','B','C']};
 const test=(h1,h2)=>assessHeadingParity(ref,h1,h2);
 const main=['Main'];
 assert.equal(test(main,['A','B','C']).headingParity,true);
 assert.equal(test(main,['Added','A','B','Another','C']).headingParity,true);
 assert.equal(test(main,['B','A','C']).headingParity,false);
 assert.deepEqual(test(main,['A','B','B','C']).duplicateApprovedHeadings,['B']);
 assert.equal(test(main,['A','B','B','C']).headingParity,false);
 assert.deepEqual(test(main,['A','C']).missingApprovedHeadings,['B']);
 assert.equal(test(main,['A','C']).headingParity,false);
 assert.equal(test(['Wrong'],['A','B','C']).headingParity,false);
 assert.equal(test(['Main','Main'],['A','B','C']).headingParity,false);
 assert.equal(normalized('A &amp; B &apos;C&#39;'),'A & B \'C\'');
 assert.equal(normalized('&amp;apos; &amp;#39; &amp;nbsp;'),'&apos; &#39; &nbsp;');
 const commentFixture='<main><h1>Main</h1><!-- <h2>A</h2> --><h2>B</h2><h2>C</h2></main>';
 assert.deepEqual(headings(commentFixture,'h2'),['B','C']);
 assert.equal(test(headings(commentFixture,'h1'),headings(commentFixture,'h2')).headingParity,false);
 assert.deepEqual(headings('<h1>Main</h1><!-- <h1>Ghost</h1> -->','h1'),['Main']);
 assert.deepEqual(headings('<h2>A<!-- note -->B</h2>','h2'),['AB']);
 assert.deepEqual(headings('<h2>A</h2><!-- <h2>B</h2>','h2'),['A']);
 assert.deepEqual(headings('<main><h1>Main</h1><h2>A &amp; B</h2><h2>C</h2></main>','h2'),['A & B','C']);
 console.log('Seventeen approved heading-parity, normalization and comment regression assertions passed.');
 process.exit(0);
}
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
  // Only hard-coded public destinations are permitted; manifest routes are
  // selectors, never outbound network destinations.
  let url;
  switch(ref.route){
   case '/': url=new URL('https://novapharmhealthcare.com/');break;
   case '/technology/': url=new URL('https://novapharmhealthcare.com/technology/');break;
   default: throw Error('Unexpected public parity route');
  }
  url.searchParams.set('design-parity',Date.now().toString());
  const res=await fetch(url,{headers:{'cache-control':'no-cache'},redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.equal(res.status,200,ref.route+' live status');candidate=await res.text();
 }else if(root){
  candidate=readFileSync(resolve(root,ref.route.slice(1),'index.html'),'utf8');
 }
 const result={id:ref.id,referenceVerified:true,sha256:ref.sha256};
 if(candidate!==undefined){
  const h1=headings(candidate,'h1'), h2=headings(candidate,'h2');
  Object.assign(result,{route:ref.route,expectedH1:ref.h1,actualH1:h1,...assessHeadingParity(ref,h1,h2),visualAndInteractionParity:'not tested'});
 }
 results.push(result);
}
console.log(JSON.stringify({referenceOnly:!root&&!live,results},null,2));
if((root||live)&&results.some(x=>!x.headingParity))process.exitCode=1;
