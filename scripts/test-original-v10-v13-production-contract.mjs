import assert from "node:assert/strict";
import test from "node:test";
import {releaseHtml,approvalBodies,evaluateIndependentApprovals} from "./lib/original-v10-v13-production-contract.mjs";

const sha="a".repeat(40),digest="b".repeat(64);
const pr={merged:true,merge_commit_sha:sha,base:{ref:"main"},user:{login:"owner"},merged_at:"2026-12-05T10:00:00Z"};
const [media,production]=approvalBodies(sha,digest);
const comment=(login,body,id)=>({id,user:{login,type:"User"},body,created_at:"2026-12-05T11:00:00Z",updated_at:"2026-12-05T11:00:00Z"});
const valid={pr,actor:"dispatcher",owner:"owner",sourceSha:sha,digest,permissions:{alice:"write",bob:"maintain",owner:"admin",dispatcher:"admin"},comments:[comment("alice",media,1),comment("bob",production,2)]};

test("two distinct authorized independent exact-artifact approvals",()=>{
 assert.deepEqual(evaluateIndependentApprovals(valid),[{login:"alice",commentId:1},{login:"bob",commentId:2}]);
});
test("no owner self-approval, dispatcher approval, duplicate reviewer, or unsigned release",()=>{
 for(const comments of [[],[comment("alice",media,1)], [comment("owner",media,1),comment("bob",production,2)], [comment("alice",media,1),comment("dispatcher",production,2)], [comment("alice",media,1),comment("alice",production,2)]])assert.throws(()=>evaluateIndependentApprovals({...valid,comments}));
});
test("reject changed artifacts, edited comments, unauthorized reviewers, unmerged PR, stale main",()=>{
 assert.throws(()=>evaluateIndependentApprovals({...valid,digest:"c".repeat(64)}));
 assert.throws(()=>evaluateIndependentApprovals({...valid,comments:[{...valid.comments[0],updated_at:"2026-12-05T12:00:00Z"},valid.comments[1]]}));
 assert.throws(()=>evaluateIndependentApprovals({...valid,permissions:{alice:"read",bob:"write"}}));
 assert.throws(()=>evaluateIndependentApprovals({...valid,pr:{...pr,merged:false}}));
 assert.throws(()=>evaluateIndependentApprovals({...valid,sourceSha:"d".repeat(40)}));
});
test("indexing conversion requires one explicit review marker and exact source SHA",()=>{
 const html='<meta name="novapharm-source-sha" content="'+sha+'"><meta name="robots" content="noindex, nofollow"><body data-original-design-review="homepage-v10"></body>';
 assert.match(releaseHtml(html,"homepage-v10",sha),/data-original-design-release="homepage-v10"/);
 assert.match(releaseHtml(html,"homepage-v10",sha),/index, follow, max-snippet/);
 assert.throws(()=>releaseHtml(html,"homepage-v10","c".repeat(40)));
 assert.throws(()=>releaseHtml(html+html,"homepage-v10",sha));
});

import {requiredAssetCoverage,reviewedAssetPaths} from "./verify-original-design-oncology-unchanged.mjs";
test("Oncology verification only admits explicitly reviewed fixed public asset paths",()=>{
 assert.deepEqual([...requiredAssetCoverage('<link href="/assets/css/novapharm.bundle.css?v=1"><img src="/assets/media/oncology/solid-tumours.jpg">')],["/assets/css/novapharm.bundle.css","/assets/media/oncology/solid-tumours.jpg"]);
 assert.throws(()=>requiredAssetCoverage('<img src="/assets/private/secret.json">'));
 assert.throws(()=>requiredAssetCoverage('<img src="/assets/../private.txt">'));
 assert.throws(()=>requiredAssetCoverage('<img src="https://example.org/image.jpg">'));
 assert.ok(Object.isFrozen(reviewedAssetPaths));
});

import {evaluateSoleOwner,ownerApprovalBody,requiredWorkflows,ownerLogin,ownerId,validateRightsDossier} from "./lib/original-v10-v13-sole-owner-contract.mjs";
const dossierSha="c".repeat(64);
const expectedRecords=[{key:"fixture:photo",sha256:"d".repeat(64)}];
const docEvidence="Synthetic test only: a documentary reference and rationale.";
const dossier={schema:"novapharm.v10-v13.sole-owner-media-rights.v1",scope:["/","/technology/"],status:"owner-verified",records:[{...expectedRecords[0],approved:true,sourceIdentityEvidence:docEvidence,commercialLicenceEvidence:docEvidence,modelPropertyReleaseEvidence:docEvidence,creditAndDerivativeEvidence:docEvidence,placementAndProductUsageEvidence:docEvidence}]};
const exactRuns=requiredWorkflows.map((name,i)=>({name,head_sha:sha,head_branch:"main",event:"push",status:"completed",conclusion:"success",run_number:i+1,run_attempt:1,updated_at:"2026-12-05T10:30:00Z"}));
const ownerComment={...comment(ownerLogin,ownerApprovalBody(sha,digest,dossierSha),99),user:{login:ownerLogin,id:ownerId,type:"User"}};
const ownerCase={pr,comments:[ownerComment],repositoryOwner:{login:ownerLogin,id:ownerId,type:"User"},permission:"admin",actor:ownerLogin,triggeringActor:ownerLogin,sourceSha:sha,digest,dossierSha,dossier,expectedRecords,runs:exactRuns};
test("sole-owner explicit exact artifact, documented rights and successful exact-main CI",()=>{
 assert.equal(evaluateSoleOwner(ownerCase).commentId,99);
});
test("sole-owner rejects unauthenticated or changed authorization, stale, missing or failed CI",()=>{
 for(const patch of [
  {actor:"other"},{triggeringActor:"other"},{permission:"write"},{repositoryOwner:{...ownerCase.repositoryOwner,type:"Organization"}},
  {comments:[]},{comments:[{...ownerComment,user:{...ownerComment.user,id:1}}]},
  {comments:[{...ownerComment,updated_at:"2026-12-05T12:00:00Z"}]},
  {comments:[{...ownerComment,created_at:"2026-12-05T10:10:00Z",updated_at:"2026-12-05T10:10:00Z"}]},
  {comments:[ownerComment,ownerComment]},{digest:"e".repeat(64)},{dossierSha:"e".repeat(64)},
  {runs:exactRuns.slice(1)},{runs:exactRuns.map(x=>({...x,head_sha:"e".repeat(40)}))},
  {runs:[...exactRuns,{...exactRuns[0],run_number:999,conclusion:"failure"}]},
  {pr:{...pr,merged:false}},{pr:{...pr,base:{ref:"other"}}}
 ])assert.throws(()=>evaluateSoleOwner({...ownerCase,...patch}));
});
test("sole-owner requires every exact rights record; no pending dossier, placeholders, broader scope or changed hash",()=>{
 for(const invalid of [{...dossier,status:"pending"},{...dossier,scope:["/","/technology/","/oncology/"]},{...dossier,records:[]},{...dossier,records:[{...dossier.records[0],approved:false}]},{...dossier,records:[{...dossier.records[0],commercialLicenceEvidence:"pending"}]},{...dossier,records:[{...dossier.records[0],sha256:"f".repeat(64)}]}])assert.throws(()=>validateRightsDossier(invalid,expectedRecords));
});

import {rewriteOriginalEarthSourceLink} from "./lib/original-v10-v13-production-contract.mjs";
test("NASA source rewrite requires exact complete href and rejects deceptive host or path",()=>{
 const original='<a href="https://visibleearth.nasa.gov/collection/1484/blue-marble">Source</a>';
 assert.equal(rewriteOriginalEarthSourceLink(original),'<a href="https://svs.gsfc.nasa.gov/2915/">Source</a>');
 for(const value of ["https://example.com/https://visibleearth.nasa.gov/collection/1484/blue-marble","https://visibleearth.nasa.gov.example.com/collection/1484/blue-marble","https://visibleearth.nasa.gov/collection/1484/blue-marble/extra","https://visibleearth.nasa.gov/collection/1484/blue-marble?next=example"]){
  assert.throws(()=>rewriteOriginalEarthSourceLink('<a href="'+value+'">Source</a>'));
 }
 assert.throws(()=>rewriteOriginalEarthSourceLink('<a data-href="https://visibleearth.nasa.gov/collection/1484/blue-marble">Source</a>'));
});

import {createHash} from "node:crypto";
import {verifyCommerceHomepageReceipt,verifyCommerceHomepageLiveStructure} from "./lib/original-v10-v13-production-contract.mjs";
test("commerce homepage accepts only the exact authorized original V10 receipt in original mode",()=>{
 const html=[
  '<body data-original-design-release="homepage-v10">',
  '<meta name="novapharm-source-sha" content="'+sha+'">',
  '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">',
  '<link rel="canonical" href="https://novapharmhealthcare.com/">',
  '<section class="hero10 photo"><h1>Medicine.<br>Beyond borders.</h1></section>',
  '<div data-original-services></div>',
  '<link href="/assets/original-design/homepage-v10.css?v=1">',
  '<script src="/assets/js/cookie-consent.js"></script>',
  '<script src="/assets/js/rtl-localization.js?v=1"></script>',
  '<a href="https://portal.novapharmhealthcare.com/">Portal</a>',
  '<a href="https://intelligence.novapharmhealthcare.com/">Intelligence</a>',
  '<meta content="form-action \'none\'; object-src \'none\'; connect-src \'none\'">',
  '<nav id="nav"><a href="#distribution">Distribution</a><a href="/distribution/">Distribution</a></nav>',
  '</body>'
 ].join("");
 const hash=x=>createHash("sha256").update(x).digest("hex");
 const makeReceipt=(body,patch={})=>{
  const unsigned={schema:"novapharm.original-design.exact-artifact.v1",sourceSha:sha,scope:["/","/technology/"],records:[{path:"index.html",bytes:Buffer.byteLength(body),sha256:hash(body)}],...patch};
  return {...unsigned,digest:hash(JSON.stringify(unsigned))};
 };
 const receipt=makeReceipt(html);
 assert.doesNotThrow(()=>verifyCommerceHomepageReceipt(html,receipt,sha,receipt.digest));
 assert.doesNotThrow(()=>verifyCommerceHomepageLiveStructure(html));
 assert.throws(()=>verifyCommerceHomepageLiveStructure(html.replace("homepage-v10","legacy")));
 assert.throws(()=>verifyCommerceHomepageLiveStructure(html.replace(sha,"invalid")));
 assert.throws(()=>verifyCommerceHomepageLiveStructure(html+"<h1>Duplicate</h1>"));
 assert.throws(()=>verifyCommerceHomepageReceipt(html+" ",receipt,sha,receipt.digest));
 assert.throws(()=>verifyCommerceHomepageReceipt(html,receipt,sha,"e".repeat(64)));
 assert.throws(()=>verifyCommerceHomepageReceipt(html,null,sha,receipt.digest));
 assert.throws(()=>verifyCommerceHomepageReceipt(html,receipt,"e".repeat(40),receipt.digest));
 for(const bad of [html.replace("homepage-v10","legacy"),html+"<h1>Duplicate</h1>"]){
  const r=makeReceipt(bad);
  assert.throws(()=>verifyCommerceHomepageReceipt(bad,r,sha,r.digest));
 }
 const duplicate=makeReceipt(html,{records:[receipt.records[0],receipt.records[0]]});
 assert.throws(()=>verifyCommerceHomepageReceipt(html,duplicate,sha,duplicate.digest));
});
