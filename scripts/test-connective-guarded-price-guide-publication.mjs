import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReview,validateLiveRecords} from './connective-guarded-price-guide-publication.mjs';
const repo='NovapharmHealthacre/novapharm-website',sourceSha='a'.repeat(40),approvedDigest='b'.repeat(64);
function fixture(){
 return {sourceSha,approvedDigest,
  run:{repository:{full_name:repo},head_repository:{full_name:repo},workflow_id:445647804,path:'.github/workflows/connective-verified-pages-baseline.yml',head_sha:sourceSha,head_branch:'main',event:'push',status:'completed',conclusion:'success'},
  artifact:{name:'connective-baseline-review',expired:false},
  receipt:{schema:'novapharm.connective.verified-baseline-candidate.v1',status:'PREPARED_NOT_AUTHORIZED_FOR_PUBLICATION',sourceSha,baseSha:sourceSha,overlay:{rows:297,candidateDigest:approvedDigest,changed:['assets/css/connective-price-guide-scoped.css','products/health-and-wellbeing/index.html','products/health-and-wellbeing/price-guide/index.html'].map(path=>({path}))}},
  browser:{sourceSha,candidateDigest:approvedDigest,collectionLink:true,productionAuthorization:false,checks:[['chromium',1440],['chromium',390],['webkit',1440],['webkit',390]].map(([engine,width])=>({engine,width,rows:297,pass:true}))}};
}
test('exact protected main preparation and four browser configurations qualify for review',()=>{const f=fixture();assert.equal(validateReview(f),f.receipt);});
test('foreign repository, wrong branch, stale SHA, workflow identity and PR evidence cannot authorize',()=>{
 for(const patch of [{head_repository:{full_name:'other/repo'}},{head_branch:'other'},{head_sha:'c'.repeat(40)},{workflow_id:0},{event:'pull_request'},{conclusion:'failure'}]){const f=fixture();Object.assign(f.run,patch);assert.throws(()=>validateReview(f));}
});
test('wrong digest, expired evidence, unrelated change, payment scope or incomplete browser acceptance cannot authorize',()=>{
 for(const mutate of [f=>f.approvedDigest='c'.repeat(64),f=>f.artifact.expired=true,f=>f.receipt.overlay.changed.push({path:'index.html'}),f=>f.receipt.overlay.rows=298,f=>f.browser.productionAuthorization=true,f=>f.browser.checks.pop(),f=>f.browser.checks[0].pass=false]){const f=fixture();mutate(f);assert.throws(()=>validateReview(f));}
});

test('live verification accepts only the exact fixed public route set for each stage',()=>{
 const paths=['index.html','technology/index.html','oncology/index.html','contact/index.html','account-application/index.html','products/index.html','products/health-and-wellbeing/index.html','products/marketplace/index.html','products/nutraxin/bag/index.html','portal/index.html','legal/privacy/index.html','shopping/nutraxin-uk.tsv','assets/js/nutraxin-retail-store.js'];
 const records=paths.map(path=>({path,bytes:123,sha256:'d'.repeat(64)}));
 assert.equal(validateLiveRecords(records,'baseline').size,13);
 const published=[...records,...['products/health-and-wellbeing/price-guide/index.html','assets/css/connective-price-guide-scoped.css'].map(path=>({path,bytes:123,sha256:'e'.repeat(64)}))];
 assert.equal(validateLiveRecords(published,'published').size,15);
 assert.throws(()=>validateLiveRecords(published,'baseline'));
 assert.throws(()=>validateLiveRecords(records,'published'));
 assert.throws(()=>validateLiveRecords(records,'other'));
 for(const invalid of ['https://example.com/private','../secret.txt','index.html?secret=1','internal/customer-data.json','index.html']) {
  assert.throws(()=>validateLiveRecords([...records.slice(0,-1),{...records[12],path:invalid}],'baseline'));
 }
 assert.throws(()=>validateLiveRecords([{...records[0],sha256:'bad'},...records.slice(1)],'baseline'));
 assert.throws(()=>validateLiveRecords([{...records[0],bytes:-1},...records.slice(1)],'baseline'));
});
