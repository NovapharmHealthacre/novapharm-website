import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import assert from 'node:assert/strict';
const source = readFileSync('src/content/oncology-v3/approved-review.html','utf8');
const register = JSON.parse(readFileSync('src/content/oncology-v3/media-register.json','utf8'));
const decode=s=>s.replace(/&amp;/g,'&');
const candidates=[...new Set([...source.matchAll(/<img\\b[^>]*>/g)].flatMap(m=>[...m[0].matchAll(/\\b(?:src|data-fallback)="(https:\\/\\/[^"]+)"/g)].map(x=>decode(x[1]))))].sort();
assert.deepEqual(register.assets.map(x=>x.source).sort(),candidates,'Complete media register required');
assert.equal(new Set(register.assets.map(x=>x.source)).size,candidates.length);
const errors=[];
for(const asset of register.assets){
 if(asset.reviewStatus!=='independently-approved'||!asset.rightsEvidence||!/^assets\\/media\\/oncology\\/[a-zA-Z0-9._-]+\\.(jpg|jpeg|webp|avif|png)$/i.test(asset.localPath||'')||! /^[a-f0-9]{64}$/.test(asset.sha256||'')){errors.push(asset.source);continue;}
 try{const b=readFileSync(asset.localPath);if(createHash('sha256').update(b).digest('hex')!==asset.sha256)errors.push(asset.source);}catch{errors.push(asset.source);}
}
if(process.argv.includes('--verify')){console.log('V3 registered media: '+candidates.length+'; uncleared or invalid: '+errors.length);process.exitCode=errors.length?1:0;}
else {
 // Only a non-published, local candidate may be emitted. Never write oncology/index.html or a Pages artifact.
 const out=resolve('artifacts/oncology-v3/preview.html');
 const bySource=new Map(register.assets.map(a=>[a.source,a]));
 const preview=source.replace(/<img\\b[^>]*>/g,tag=>tag.replace(/\\b(src|data-fallback)="(https:\\/\\/[^"]+)"/g,(_,attr,url)=>{
 const a=bySource.get(decode(url));return a&&!errors.includes(a.source)?attr+'="../../'+a.localPath+'"':'data-unapproved-'+attr+'="'+url+'"';
 }));
 mkdirSync(dirname(out),{recursive:true});writeFileSync(out,preview);
 console.log('Local-only preview created; '+errors.length+' media entries remain blocked. Unapproved photographs are not fetched.');
}
