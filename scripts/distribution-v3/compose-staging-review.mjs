import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync,statSync,mkdirSync,cpSync,rmSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve,relative} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function composeDistributionV3StagingReview(target,sha){
 target=resolve(target);assert.ok(target.startsWith(resolve(tmpdir())+'/'),'Only temporary review artifacts allowed');assert.match(sha,/^[a-f0-9]{40}$/);
 const files=(dir)=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):e.isFile()?[join(dir,e.name)]:[]);
 const snapshot=()=>new Map(files(target).map(p=>[relative(target,p),hash(readFileSync(p))]));
 const before=snapshot(),path='distribution/index.html';assert.ok(before.has(path));
 const scratch=mkdtempSync(join(tmpdir(),'npd-v33-compose-'));
 try{
  execFileSync(process.execPath,['scripts/distribution-v3/prepare.mjs',scratch,target],{stdio:'inherit'});
  const html=readFileSync(join(scratch,path),'utf8');assert.ok(html.includes('name="novapharm-source-sha" content="'+sha+'"'));assert.ok(html.includes('not authorised for publication'));assert.ok(html.includes('Regulated pharmaceutical wholesale supply has not commenced'));
  for(const t of ['data-distribution-v3="candidate"','/assets/distribution-v3/v3.css','/assets/distribution-v3/v3.js'])assert.ok(html.includes(t));
  assert.equal(existsSync(join(target,'assets/distribution-v3')),false,'Unexpected preexisting delivery assets');
  cpSync(join(scratch,'assets/distribution-v3'),join(target,'assets/distribution-v3'),{recursive:true,errorOnExist:true,force:false});
  cpSync(join(scratch,path),join(target,path));
  const after=snapshot();for(const [p,h] of before){if(p!==path)assert.equal(after.get(p),h,'Unrelated staged file changed: '+p)}
  const additions=[...after.keys()].filter(p=>!before.has(p)).sort();assert.deepEqual(additions,['assets/distribution-v3/natural-earth-landcover.jpg','assets/distribution-v3/v3.css','assets/distribution-v3/v3.js']);
  return {status:'REVIEW_ONLY_NOT_PUBLISHABLE',sourceSha:sha,baselineDistributionSha256:before.get(path),distributionSha256:after.get(path),assetSha256:Object.fromEntries(additions.map(p=>[p,after.get(p)])),unchangedExistingFiles:before.size-1,independentReview:'pending',productionAuthority:false};
 }finally{rmSync(scratch,{recursive:true,force:true})}
}
