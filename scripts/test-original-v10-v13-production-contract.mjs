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
