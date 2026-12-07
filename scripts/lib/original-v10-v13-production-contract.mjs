import assert from "node:assert/strict";
import {verifySoleOwner} from "./original-v10-v13-sole-owner-contract.mjs";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {evaluateBrandingOnlyRelease,gitBlobSha,REVIEWED_CONTACT_BLOBS} from "../verify-public-branding-only-release.mjs";

export const paths=["index.html","technology/index.html"];
const sha40=/^[a-f0-9]{40}$/,sha64=/^[a-f0-9]{64}$/;
const hash=b=>createHash("sha256").update(b).digest("hex");
const origin="https://novapharmhealthcare.com";
export function releaseHtml(html,id,sourceSha){
 assert.match(sourceSha,sha40);
 const review='data-original-design-review="'+id+'"',production='data-original-design-release="'+id+'"';
 assert.equal(html.split(review).length,2);
 const robots='<meta name="robots" content="noindex, nofollow">';
 assert.equal(html.split(robots).length,2);
 assert.ok(html.includes('<meta name="novapharm-source-sha" content="'+sourceSha+'">'));
 return html.replace(review,production).replace(robots,'<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">');
}
export function verifyOriginalHtml(html,id,sourceSha){
 assert.match(sourceSha,sha40);
 const home=id==="homepage-v10";
 assert.ok(home||id==="intelligence-v13");
 for(const fragment of [
 'data-original-design-release="'+id+'"',
 '<meta name="novapharm-source-sha" content="'+sourceSha+'">',
 '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">',
 '<link rel="canonical" href="'+origin+(home?"/":"/technology/")+'">',
 home?'class="hero10 photo"':'class="techhero"',
 'data-original-services','/assets/original-design/'+id+'.css?v=',
 'src="/assets/js/cookie-consent.js"',
 '/assets/js/rtl-localization.js?v=',
 'https://portal.novapharmhealthcare.com/',
 'https://intelligence.novapharmhealthcare.com/'
 ]) assert.ok(html.includes(fragment),"Original release missing: "+fragment);
 assert.equal((html.match(/<meta name="novapharm-source-sha"/g)||[]).length,1);
 assert.equal((html.match(/<meta\b[^>]*\bname=["']robots["']/gi)||[]).length,1);
 assert.doesNotMatch(html,/data-original-design-review=|nph-earth-hero|hero-sequence/);
 assert.doesNotMatch(html,/<img\b[^>]*\bsrc=["']https?:\/\//i);
 assert.doesNotMatch(html,/\s(?:on[a-z]+|style)\s*=/i);
 assert.ok(html.includes("form-action 'none'")&&html.includes("object-src 'none'"));
 const ga=html.includes('<meta name="novapharm-ga4-id" content="G-897L1VS8BX">');
 if(ga){
  assert.ok(html.includes('src="/assets/js/consent-analytics.js"'));
  assert.ok(html.includes("connect-src https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com"));
 }else assert.ok(html.includes("connect-src 'none'"));
 if(home){
  if(html.includes('data-original-shared-chrome="true"')){
   assert.ok(html.includes('class="site-header npd-header"')&&html.includes('class="site-footer npd-footer"'));
   assert.ok(html.includes('data-mega-trigger="distribution"')&&html.includes('data-cookie-settings'));
  }else assert.ok(html.includes('id="nav"')&&html.includes('href="#distribution"'));
  assert.ok(html.includes('href="/distribution/"')||html.includes('href="https://novapharmhealthcare.com/distribution/"'));
 }else{
  for(const v of ['data-original-plan-actions','https://buy.stripe.com/00waEQ1gQ1Lr2x87aIdby00','https://buy.stripe.com/6oUeV64t2bm16NobqYdby01','https://billing.stripe.com/p/login/00waEQ1gQ1Lr2x87aIdby00','Payment is not an automatic medicine-data entitlement','/technology/legacy/'])assert.ok(html.includes(v),"Missing governed handoff: "+v);
 }
}
function files(root,prefix){
 return readdirSync(join(root,prefix),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(x=>{
  const p=prefix+"/"+x.name;
  assert.ok(!x.isSymbolicLink(),"Symlinks prohibited in release evidence");
  return x.isDirectory()?files(root,p):[p];
 });
}
export function receipt(root,sourceSha){
 assert.match(sourceSha,sha40);
 const list=[...paths,...files(root,"assets/original-design"),"assets/js/cookie-consent.js","assets/js/consent-analytics.js","assets/js/rtl-localization.js","assets/css/rtl-localization.css"].sort();
 const records=list.map(path=>{const bytes=readFileSync(join(root,path));if(/\/(photos|embedded)\//.test(path))assert.ok(bytes.length<=800000);return {path,bytes:bytes.length,sha256:hash(bytes)};});
 for(const [i,path] of paths.entries())verifyOriginalHtml(readFileSync(join(root,path),"utf8"),i?"intelligence-v13":"homepage-v10",sourceSha);
 assert.equal(records.filter(x=>x.path.includes("/photos/")).length,13);
 const data={schema:"novapharm.original-design.exact-artifact.v1",sourceSha,scope:["/","/technology/"],records};
 return {...data,digest:hash(JSON.stringify(data))};
}
export function approvalBodies(sourceSha,digest){
 assert.match(sourceSha,sha40);assert.match(digest,sha64);
 const prefix="NOVAPHARM V10/V13 "+sourceSha+" "+digest;
 return [prefix+" MEDIA RIGHTS APPROVED: all 13 image placements; exact source identity, commercial reuse, releases, credits and derivatives verified.",prefix+" PRODUCTION APPROVED: exact artifact; both canonical routes; Chromium and WebKit; consent, SEO, commerce and authentication handoffs verified; no wider permissions."];
}
export function evaluateIndependentApprovals({pr,comments,permissions,actor,owner,sourceSha,digest}){
 assert.equal(pr.merged,true);assert.equal(pr.merge_commit_sha,sourceSha);assert.equal(pr.base?.ref,"main");
 const banned=new Set([actor,owner,pr.user?.login].filter(Boolean).map(x=>x.toLowerCase()));
 const bodies=approvalBodies(sourceSha,digest);
 const eligible=(comments||[]).filter(c=>c.user?.type==="User"&&/^[a-z\d][a-z\d-]{0,38}$/i.test(c.user.login)&&!banned.has(c.user.login.toLowerCase())&&["admin","maintain","write"].includes(permissions[c.user.login])&&c.created_at>=pr.merged_at&&c.updated_at===c.created_at);
 const media=eligible.filter(c=>c.body?.trim()===bodies[0]),production=eligible.filter(c=>c.body?.trim()===bodies[1]);
 const pair=media.flatMap(m=>production.filter(p=>p.user.login.toLowerCase()!==m.user.login.toLowerCase()).map(p=>[m,p]))[0];
 assert.ok(pair,"Two distinct authorized independent reviewers must approve the exact source and artifact after merge");
 return pair.map(c=>({login:c.user.login,commentId:c.id}));
}
function gh(path){return JSON.parse(execFileSync("gh",["api",path],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]}));}
export function verifyAuthority(sourceSha,digest){
 const env=process.env;
 assert.equal(env.GITHUB_REPOSITORY,"NovapharmHealthacre/novapharm-website");
 assert.equal(env.RELEASE_EVENT,"workflow_dispatch");assert.equal(env.BRANDING_ONLY,"true");assert.equal(env.ORIGINAL_DESIGN,"true");
 assert.equal(env.EXPECTED_SHA,sourceSha);assert.equal(env.ORIGINAL_DESIGN_DIGEST,digest);
 assert.match(env.ORIGINAL_DESIGN_APPROVAL_PR||"",/^[1-9]\d{0,7}$/);
 const config=JSON.parse(readFileSync("config/intelligence/owner-production-constraints.json","utf8"));
 const checkedOutSha=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
 const result=evaluateBrandingOnlyRelease({config,eventName:env.RELEASE_EVENT,brandingOnly:env.BRANDING_ONLY,expectedSha:sourceSha,checkedOutSha,contactApiOrigin:env.CONTACT_API_ORIGIN,sourceBlobs:Object.fromEntries(Object.keys(REVIEWED_CONTACT_BLOBS).map(p=>[p,gitBlobSha(readFileSync(p))]))});
 assert.equal(result.approved,true,result.issues.join("; "));
 const repo=env.GITHUB_REPOSITORY,number=env.ORIGINAL_DESIGN_APPROVAL_PR;
 assert.equal(gh("repos/"+repo+"/git/ref/heads/main").object.sha,sourceSha);
 const pr=gh("repos/"+repo+"/pulls/"+number);
 const comments=gh("repos/"+repo+"/issues/"+number+"/comments?per_page=100");
 assert.ok(Array.isArray(comments)&&comments.length<100,"Approval comment set incomplete");
 const soleOwner=env.ORIGINAL_DESIGN_SOLE_OWNER||"false";
 assert.ok(["false","true"].includes(soleOwner));
 if(soleOwner==="true"){
  const approval=verifySoleOwner({gh,pr,comments,repo,sourceSha,digest,actor:env.GITHUB_ACTOR,triggeringActor:env.GITHUB_TRIGGERING_ACTOR});
  console.log("Scoped sole-owner exact-artifact authorization verified:",JSON.stringify(approval));
  return;
 }
 const expected=approvalBodies(sourceSha,digest),permissions={};
 for(const c of comments.filter(c=>expected.includes(c.body?.trim())&&c.user?.type==="User"&&/^[a-z\d][a-z\d-]{0,38}$/i.test(c.user.login))) permissions[c.user.login]=gh("repos/"+repo+"/collaborators/"+c.user.login+"/permission").permission;
 const reviewers=evaluateIndependentApprovals({pr,comments,permissions,actor:env.GITHUB_ACTOR,owner:repo.split("/")[0],sourceSha,digest});
 console.log("Independent exact-artifact authorization verified:",JSON.stringify(reviewers));
}
export function convertReview(root,sha){
 for(const [i,path] of paths.entries()){
  const file=join(root,path);writeFileSync(file,releaseHtml(readFileSync(file,"utf8"),i?"intelligence-v13":"homepage-v10",sha));
 }
 return receipt(root,sha);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [mode,arg,sha]=process.argv.slice(2);
 if(mode==="--authorize")verifyAuthority(arg,sha);
 else if(mode==="--artifact"){
  const data=receipt(resolve(arg),sha);assert.equal(data.digest,process.env.ORIGINAL_DESIGN_DIGEST);console.log(JSON.stringify(data));
 }else if(mode==="--live"){
  assert.match(arg,sha40);assert.match(sha,sha64);
  const data=JSON.parse(process.env.ORIGINAL_DESIGN_RECEIPT||"null");
  assert.equal(data.sourceSha,arg);assert.equal(data.digest,sha);
  const {digest,...unsigned}=data;assert.equal(hash(JSON.stringify(unsigned)),digest);
  assert.deepEqual(data.scope,["/","/technology/"]);
  assert.equal(data.records.filter(x=>x.path.includes("/photos/")).length,13);
  for(const record of data.records){
   assert.ok(paths.includes(record.path)||/^assets\/original-design\/(?:[a-z0-9-]+\.(?:css|js)|photos\/[a-f0-9]{24}\.(?:jpg|png|webp|avif)|embedded\/[a-f0-9]{64}\.(?:jpg|png))$/.test(record.path)||["assets/js/cookie-consent.js","assets/js/consent-analytics.js","assets/js/rtl-localization.js","assets/css/rtl-localization.css"].includes(record.path));
   const route=record.path.endsWith("index.html")?record.path.slice(0,-10):record.path;
   const response=await fetch(origin+"/"+route+"?original-release="+arg,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
   assert.equal(response.status,200,route);
   const bytes=Buffer.from(await response.arrayBuffer());
   assert.equal(bytes.length,record.bytes,route);assert.equal(hash(bytes),record.sha256,route);
   if(paths.includes(record.path))verifyOriginalHtml(bytes.toString("utf8"),record.path==="index.html"?"homepage-v10":"intelligence-v13",arg);
  }
  console.log("Exact original-design canonical and delivery bytes verified live");
 }else throw Error("Explicit authority or artifact mode required");
}


 // Match only the complete quoted href attribute, never a URL substring.
export function rewriteOriginalEarthSourceLink(html){
 const exact=/(\s)href="https:\/\/visibleearth\.nasa\.gov\/collection\/1484\/blue-marble"/g;
 assert.ok([...html.matchAll(exact)].length>0,"Expected exact NASA map source href");
 return html.replace(exact,'$1href="https://svs.gsfc.nasa.gov/2915/"');
}

export function verifyCommerceHomepageReceipt(html,data,sourceSha,expectedDigest){
 assert.match(sourceSha,sha40);
 assert.match(expectedDigest,sha64);
 assert.equal(data?.schema,"novapharm.original-design.exact-artifact.v1");
 assert.equal(data.sourceSha,sourceSha);
 assert.deepEqual(data.scope,["/","/technology/"]);
 assert.equal(data.digest,expectedDigest);
 const {digest,...unsigned}=data;
 assert.equal(hash(JSON.stringify(unsigned)),digest,"Receipt digest mismatch");
 assert.ok(Array.isArray(data.records));
 const records=data.records.filter(x=>x.path==="index.html");
 assert.equal(records.length,1,"Expected exactly one homepage receipt record");
 const bytes=Buffer.from(html,"utf8");
 assert.equal(bytes.length,records[0].bytes,"Homepage length differs from approved artifact");
 assert.equal(hash(bytes),records[0].sha256,"Homepage bytes differ from approved artifact");
 verifyOriginalHtml(html,"homepage-v10",sourceSha);
 assert.equal((html.match(/<h1\b[^>]*>/gi)||[]).length,1,"Expected one homepage H1");
}

 // Scheduled read-only health probes are not publication authorization.
 // Validate the active canonical design and its source marker without
 // pretending an observed public marker is an independently approved receipt.
export function verifyCommerceHomepageLiveStructure(html){
 const matches=[...html.matchAll(/<meta name="novapharm-source-sha" content="([a-f0-9]{40})">/g)];
 assert.equal(matches.length,1,"Expected one live source marker");
 verifyOriginalHtml(html,"homepage-v10",matches[0][1]);
 assert.equal((html.match(/<h1\b[^>]*>/gi)||[]).length,1,"Expected one homepage H1");
}
