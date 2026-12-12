// Exact withdrawal only. Do not change general customer-production authority.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
export const BASE="5dea8831b23d3e575c632f170cad6bace258f3df";
export const ALLOWED=Object.freeze([".github/workflows/esco-withdrawal-candidate.yml",".github/workflows/nutraxin-withdrawal-original-design.yml",".github/workflows/publish-aws-contact-production.yml","apps/esco-checkout/index.py","apps/esco-checkout/test_checkout.py","apps/esco-checkout/test_order_requests.py","assets/data/esco-checkout-config.json","audit/generated/image-inventory.json","config/retail/esco-withdrawal-20261210.json","infra/aws/esco-products-checkout-production.json","scripts/authorize-esco-withdrawal-release.mjs","scripts/fetch-reviewed-esco-base.sh","scripts/lib/verify-nutraxin-withdrawal.mjs","scripts/stage-esco-commercial-withdrawal.mjs","scripts/test-esco-catalogue.mjs","scripts/test-esco-withdrawal-release.mjs","scripts/verify-esco-withdrawal-live.mjs","scripts/verify-sitewide-published-design.mjs"]);
export const REQUIRED=Object.freeze(["ESCO withdrawal candidate verification","AWS live hardening contract","Managed staging preflight","ESCO protected Stripe checkout contracts","Premium visual refinement validation","ESCO 373-SKU price and checkout readiness preparation","Supply chain","Medicines accepted-facts sorting contract","NovaPharm unified cross-estate CI gate","Azure infrastructure validation","Routine browser and backend acceptance","CodeQL","Production readiness","Nutraxin canonical carry-forward verification"]);
const owner="NovapharmHealthacre",ownerId=251874889,repo=owner+"/novapharm-website";
const validSha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
export function authorize({event,branch,head,currentMain,parents,paths,pr,prior,runs,policy,config,manifest}){
 assert.equal(event,"push");assert.equal(branch,"refs/heads/main");assert(validSha(head));assert.equal(head,currentMain);
 assert.equal(parents.length,2);assert.equal(parents[0],BASE);
 assert.deepEqual([...paths].sort(),[...ALLOWED].sort(),"Exact reviewed withdrawal scope required");
 assert.equal(pr.number,1674);assert.equal(pr.merged,true);assert.equal(pr.merge_commit_sha,head);
 assert.equal(pr.base.ref,"main");assert.equal(pr.head.ref,"withdraw/esco-anand-commercial-20261210");assert.equal(pr.head.repo.full_name,repo);
 assert.equal(pr.head.sha,parents[1]);assert(validSha(pr.head.sha));
 for(const user of [pr.user,pr.merged_by]){assert.equal(user?.login,owner);assert.equal(user?.id,ownerId);}
 assert.equal(prior.number,1673);assert.equal(prior.merged,true);assert.equal(prior.merge_commit_sha,BASE);
 assert.equal(policy.productionSignoff,"not_granted");assert(Object.values(policy.productionPermissions).every(v=>v===false));
 assert.equal(manifest.schema,"novapharm.esco-commercial-withdrawal.v1");assert.equal(manifest.catalogueReferences,373);assert.equal(manifest.previousVerifiedPublication,BASE);
 assert.equal(manifest.allowNewOrders,false);assert.equal(manifest.allowNewCheckout,false);assert.equal(manifest.preserveHistoricalOrders,true);assert.equal(manifest.preserveConnective,true);assert.equal(manifest.preserveCanonicalDesigns,true);
 assert.equal(config.enabled,false);assert.equal(config.portfolio_withdrawn,true);
 const latest=new Map();for(const r of runs.filter(x=>x.head_sha===pr.head.sha&&x.event==="pull_request").sort((a,b)=>a.id-b.id))latest.set(r.name,r);
 for(const name of REQUIRED)assert(latest.has(name),"Required exact-head CI missing: "+name);
 for(const r of latest.values())assert(r.status==="completed"&&r.conclusion==="success","Exact-head workflow not accepted: "+r.name);
 return true;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const gh=path=>JSON.parse(execFileSync("gh",["api",path],{encoding:"utf8",timeout:20000,maxBuffer:8*1024*1024}));
 const git=(...args)=>execFileSync("git",args,{encoding:"utf8",timeout:20000}).trim();
 const json=path=>JSON.parse(readFileSync(path,"utf8"));
 try{
  const head=git("rev-parse","HEAD"),parents=git("show","-s","--format=%P",head).split(" ");
  const pr=gh("repos/"+repo+"/pulls/1674");
  const list=gh("repos/"+repo+"/actions/runs?head_sha="+pr.head.sha+"&event=pull_request&per_page=100");
  assert.equal(list.total_count,list.workflow_runs.length);assert(list.total_count<100);
  authorize({event:process.env.RELEASE_EVENT,branch:process.env.GITHUB_REF,head,currentMain:gh("repos/"+repo+"/git/ref/heads/main").object.sha,parents,paths:git("diff","--name-only","HEAD^1","HEAD").split("\n"),pr,prior:gh("repos/"+repo+"/pulls/1673"),runs:list.workflow_runs,policy:json("config/intelligence/owner-production-constraints.json"),config:json("assets/data/esco-checkout-config.json"),manifest:json("config/retail/esco-withdrawal-20261210.json")});
  const src=readFileSync("apps/esco-checkout/index.py","utf8");
  assert(src.includes('return fail(422, "portfolio_withdrawn")')&&src.includes('"payment_collection_active": False, "portfolio_withdrawn": True'));
  assert.equal(json("infra/aws/esco-products-checkout-production.json").Resources.CheckoutLambda.Properties.Code.ZipFile,src);
  console.log("Exact owner-merged ESCO withdrawal authorized; wider production permissions unchanged.");
 }catch(e){console.error("ESCO withdrawal held: "+e.message);process.exitCode=1;}
}
