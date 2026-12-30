import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,existsSync,realpathSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {receipt,verifyOriginalHtml} from "./lib/original-v10-v13-production-contract.mjs";
import {stripWithdrawnPublicLinks} from "./lib/nutraxin-public-withdrawal.mjs";
import {sourceWithdrawal,verifyWithdrawal} from "./lib/verify-nutraxin-withdrawal.mjs";
const PREVIOUS={"schema":"novapharm.original-design.exact-artifact.v1","sourceSha":"5aada1dd6a4f6cb49af96e84e11d260f3a19b21f","scope":["/","/technology/"],"records":[{"path":"assets/css/rtl-localization.css","bytes":10434,"sha256":"26775441f3ac5b511ed1af66984594c4f7a4fbbe6801a2d6d1f08f930b5dcc13"},{"path":"assets/js/consent-analytics.js","bytes":7830,"sha256":"1842151b789837953389754ccf5c902c8fb1c58d702c6d908d9a52973b47a19e"},{"path":"assets/js/cookie-consent.js","bytes":8826,"sha256":"0a286ab41448693bd4be24bcf1db3747d08294b0ef92ead9b32d27ba92383a58"},{"path":"assets/js/rtl-localization.js","bytes":5604,"sha256":"45d56684975e79cd71bdf867372e0c068c3b1d20f445d7b8109fbfa18c58d3c3"},{"path":"assets/original-design/embedded/03caab236c67d07d1d8fa63450c1fb2d816e25d45582a96ae546a003b3235267.png","bytes":164028,"sha256":"03caab236c67d07d1d8fa63450c1fb2d816e25d45582a96ae546a003b3235267"},{"path":"assets/original-design/embedded/52bda5ea628b4c2dc51817f0d322a2e00b6e9e8b8bd203fecb98260857943545.png","bytes":259453,"sha256":"52bda5ea628b4c2dc51817f0d322a2e00b6e9e8b8bd203fecb98260857943545"},{"path":"assets/original-design/embedded/53c2192f32c9a12263c81a3ea5ee7911971a4baf6b3839396d97f2e0b4fd2f55.png","bytes":155645,"sha256":"53c2192f32c9a12263c81a3ea5ee7911971a4baf6b3839396d97f2e0b4fd2f55"},{"path":"assets/original-design/embedded/a415b67639551ec279258bf95f98b1135899ecd67232e0d5894970ca6550a04d.jpg","bytes":185210,"sha256":"a415b67639551ec279258bf95f98b1135899ecd67232e0d5894970ca6550a04d"},{"path":"assets/original-design/homepage-v10-1.js","bytes":19283,"sha256":"292cdaf4806e2134f5828cfeea6f272610be29867d8758208da05a4c7f752a18"},{"path":"assets/original-design/homepage-v10-2.js","bytes":5751,"sha256":"69cc666e5e52d263b686fe2cd8fabf13488cb399de443158278852fa7305c60f"},{"path":"assets/original-design/homepage-v10-media.js","bytes":239,"sha256":"f8dae740ea8c7fdc9d12e5f046660295c9128ae3336eef774d83fd9fb3e28573"},{"path":"assets/original-design/homepage-v10.css","bytes":31106,"sha256":"8e82e9565cad846c2a3b911e82df98cb5fbf793781e3a0e38409174c956a3593"},{"path":"assets/original-design/intelligence-v13-1.js","bytes":15281,"sha256":"7896896e3d50ce9d7c439e1339386f1bd03c186d379f02538d8826e9394a2475"},{"path":"assets/original-design/intelligence-v13-2.js","bytes":5190,"sha256":"75db9b197c8b2325fc75407f6e1c12981399d57a84ef3d26c160485dd406179e"},{"path":"assets/original-design/intelligence-v13-3.js","bytes":34080,"sha256":"80a2507bc324aebee61ea3b60e3c1829752f491ffca1f568151c0745bea315e7"},{"path":"assets/original-design/intelligence-v13-4.js","bytes":28016,"sha256":"f759ecbfc706c98997179ea1588246c3d27d58926e6f7593db1c4c90d3c50851"},{"path":"assets/original-design/intelligence-v13-media.js","bytes":239,"sha256":"f8dae740ea8c7fdc9d12e5f046660295c9128ae3336eef774d83fd9fb3e28573"},{"path":"assets/original-design/intelligence-v13.css","bytes":63150,"sha256":"e9c4e70f1bfbeaa42f43513734748e218a71c0e830892a86df7cc73536877bfe"},{"path":"assets/original-design/photos/465988baf4ed8f1cd26f3fd2.png","bytes":347111,"sha256":"33bed6415c20d5216f2817bdefae2045a8b4f67948367b77fed8b290890762ff"},{"path":"assets/original-design/photos/5161bae79e1a25d726f50013.jpg","bytes":396281,"sha256":"df94eccf7fd90c1ee88ad09325158a92c6c1250828b27ae73425064f8da0d670"},{"path":"assets/original-design/photos/64d17484f8c294be011a286a.jpg","bytes":273474,"sha256":"f0478456bc253c1c9313faa36a011075327c253f94b56e26f2dc32df0aa4d614"},{"path":"assets/original-design/photos/86d4266f8ac3f3c677704078.jpg","bytes":246856,"sha256":"062089def60543f0544217884cc9376acc2ca9a96dad848b6d5a735a6409724d"},{"path":"assets/original-design/photos/94284454a91a2266d43f4012.webp","bytes":749948,"sha256":"c1fa6f4507d06c5ce3cafade99248b8e61fbf46a71943d04b7317f088f4ba8a2"},{"path":"assets/original-design/photos/98d8271ed3085d2799610ea8.jpg","bytes":401275,"sha256":"d7874b38e5c1ee464026b611f461c34620969d870ba21ce39d1096700078c453"},{"path":"assets/original-design/photos/a9495096a2a7a38aa245c720.jpg","bytes":209994,"sha256":"41ae80c86eb40a372e64043ed9858a837d5c53f15973faffd9c4122645b8afb9"},{"path":"assets/original-design/photos/aa1d8b20d8bdc5eeedeaa633.jpg","bytes":636622,"sha256":"6d9bf04597b7576bddd226a0a1592b123c7c1f0c92092418b40e6781e5c11f20"},{"path":"assets/original-design/photos/c206d534bebac4ecba016030.png","bytes":535898,"sha256":"ab92725a6ec98562e96d3ad0df8dafedb983328c6f298bd1435e5723df0878a5"},{"path":"assets/original-design/photos/c22f4cee890bd0155d19de0b.jpg","bytes":679205,"sha256":"0dcf568859c09aac8099654b911c9b2259d49f28b586f0049c396323d97823b4"},{"path":"assets/original-design/photos/d3af72c101f7924b88a7be68.webp","bytes":739574,"sha256":"ff60b332b32c2ec83d8c973d45a262a8643c5b936b56a84f71e7281c38da9178"},{"path":"assets/original-design/photos/e238ca87155942e8372c2902.jpg","bytes":209994,"sha256":"41ae80c86eb40a372e64043ed9858a837d5c53f15973faffd9c4122645b8afb9"},{"path":"assets/original-design/photos/e4a33d0ea630193dfc2b7392.png","bytes":354100,"sha256":"bb0d93ae1a0dd0f47a153ef58ede34fc970a30cfbe0cfd4bf0c6df07537b6b6f"},{"path":"assets/original-design/services.css","bytes":1840,"sha256":"404027af2268c89e99c09113806f3a873bea3c8b42e01e15c4c71ea14cd6a208"},{"path":"assets/original-design/shared-chrome.css","bytes":24881,"sha256":"350ba4ae60403c5b3646ccd1a938ce44aab29eae8a41718c309801f6de07173b"},{"path":"assets/original-design/shared-chrome.js","bytes":11043,"sha256":"45e9b945eeedd41b2da4fb51a3b5a1eaaab9c4d7ddae43e5482f949168300d18"},{"path":"index.html","bytes":238726,"sha256":"63384d12f6981d23b1d978c46597188535c7638c9f7028aa0c69560b509b828e"},{"path":"technology/index.html","bytes":144400,"sha256":"981dca4b405c84c585684c0034fdd040f9e149cc7bca1588c1bc233802438ba2"}],"digest":"1ed6c0e2e33c548f228b1a9989b944abdd288265413e2707f1fd46da3db972e5"};
const WITHDRAWAL_MERGE="39e5ca4ba2f4be002bce18fa6f0e4c9e82be6a6a";
const repo="NovapharmHealthacre/novapharm-website",owner="NovapharmHealthacre",ownerId=251874889;
const allowed=[".github/workflows/publish-aws-contact-production.yml","scripts/lib/nutraxin-public-withdrawal.mjs","scripts/preserve-withdrawal-original-design.mjs",".github/workflows/nutraxin-withdrawal-original-design.yml"];
const sha=/^[a-f0-9]{40}$/;
const hash=b=>createHash("sha256").update(b).digest("hex");
const gh=path=>JSON.parse(execFileSync("gh",["api",path],{encoding:"utf8",timeout:20000,maxBuffer:8*1024*1024}));
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",timeout:20000}).trim();
function authorize(){
 assert.equal(process.env.RELEASE_EVENT,"push");assert.equal(process.env.GITHUB_REF,"refs/heads/main");
 const head=git("rev-parse","HEAD");assert.match(head,sha);
 assert.equal(gh("repos/"+repo+"/git/ref/heads/main").object.sha,head);
 const parents=git("show","-s","--format=%P",head).split(" ");
 assert.equal(parents.length,2);assert.equal(parents[0],WITHDRAWAL_MERGE);
 const changed=git("diff","--name-only",parents[0],head).split("\n").sort();
 assert.deepEqual(changed,[...allowed].sort(),"Only exact canonical carry-forward repair files permitted");
 const prior=gh("repos/"+repo+"/pulls/1672");
 assert(prior.merged&&prior.merge_commit_sha===WITHDRAWAL_MERGE&&prior.merged_by?.login===owner&&prior.merged_by?.id===ownerId);
 const associated=gh("repos/"+repo+"/commits/"+head+"/pulls").filter(p=>p.merge_commit_sha===head&&p.base?.ref==="main");
 assert.equal(associated.length,1);
 const pr=gh("repos/"+repo+"/pulls/"+associated[0].number);
 assert(pr.merged&&pr.head.sha===parents[1]&&pr.head.ref==="fix/nutraxin-withdrawal-canonical-carry-forward"&&pr.head.repo.full_name===repo);
 for(const user of [pr.user,pr.merged_by])assert(user?.login===owner&&user?.id===ownerId);
 const result=gh("repos/"+repo+"/actions/runs?head_sha="+pr.head.sha+"&event=pull_request&per_page=100");
 assert.equal(result.total_count,result.workflow_runs.length);
 const latest=new Map();
 for(const r of result.workflow_runs.sort((a,b)=>a.id-b.id))latest.set(r.name,r);
 for(const name of ["NovaPharm unified cross-estate CI gate","Nutraxin canonical carry-forward verification","CodeQL"])assert(latest.has(name),"Missing CI: "+name);
 for(const r of latest.values())assert(r.status==="completed"&&r.conclusion==="success","Unaccepted exact-head CI: "+r.name);
 const policy=JSON.parse(readFileSync("config/intelligence/owner-production-constraints.json","utf8"));
 assert.equal(policy.productionSignoff,"not_granted");assert(Object.values(policy.productionPermissions).every(v=>v===false));
 sourceWithdrawal(process.cwd());
 console.log("Owner-merged carry-forward authorized; previous approved design bytes pinned, no broader permissions.");
}
const protectedPages=new Map([["index.html","homepage-v10"],["technology/index.html","intelligence-v13"]]);
function amendPage(html,path,newSha){
 const id=protectedPages.get(path);
 verifyOriginalHtml(html,id,PREVIOUS.sourceSha);
 const from='<meta name="novapharm-source-sha" content="'+PREVIOUS.sourceSha+'">';
 const to='<meta name="novapharm-source-sha" content="'+newSha+'">';
 assert.equal(html.split(from).length,2);
 const updated=stripWithdrawnPublicLinks(html).replace(from,to);
 verifyOriginalHtml(updated,id,newSha);
 assert.doesNotMatch(updated,/>[^<]*Nutraxin[^<]*</i,"Visible withdrawn brand remains in protected page");
 assert.doesNotMatch(updated,/\/assets\/media\/products\/nutraxin\//i);
 return updated;
}
// A historical CI probe may reconstruct the exact approved bytes from the pinned source.
// The live production overlay retains its live-only retrieval and authorization.
async function previousBytes(archive=null){
 const {digest,...unsigned}=PREVIOUS;assert.equal(hash(JSON.stringify(unsigned)),digest);
 assert.equal(PREVIOUS.records.length,36);
 const bytes=new Map();
 for(let i=0;i<PREVIOUS.records.length;i+=4)await Promise.all(PREVIOUS.records.slice(i,i+4).map(async record=>{
  const route=record.path.endsWith("index.html")?record.path.slice(0,-10):record.path;
  let b;
  if(archive){
   const file=resolve(archive,record.path);
   assert.equal(realpathSync(file),file,"Unexpected archive redirection: "+record.path);
   b=readFileSync(file);
  }else{
   const url=new URL("https://novapharmhealthcare.com/"+route+"?canonical-carry-forward=5aada1dd");
   const response=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
   assert.equal(response.status,200,route);
   b=Buffer.from(await response.arrayBuffer());
  }
  assert.equal(b.length,record.bytes,record.path);assert.equal(hash(b),record.sha256,record.path);
  bytes.set(record.path,b);
 }));
 return bytes;
}
const [mode,root,sourceSha]=process.argv.slice(2);
if(mode==="--authorize")authorize();
else if(mode==="--probe"||mode==="--overlay"){
 // Only the nonpublishing probe can read a local reconstruction.
 const archive=mode==="--probe"&&root?realpathSync(root):null;
 const bytes=await previousBytes(archive);
 const current=mode==="--probe"?"a".repeat(40):sourceSha;
 assert.match(current,sha);
 for(const path of protectedPages.keys())amendPage(bytes.get(path).toString("utf8"),path,current);
 if(mode==="--overlay"){
  authorize();assert.equal(current,git("rev-parse","HEAD"));assert.equal(resolve(root),resolve("_site"));
  for(const [path,b] of bytes){
   const target=join(root,path);
   if(protectedPages.has(path)){writeFileSync(target,amendPage(b.toString("utf8"),path,current));continue;}
   if(path.startsWith("assets/original-design/")){
    mkdirSync(dirname(target),{recursive:true});writeFileSync(target,b,{flag:"wx"});continue;
   }
   assert(existsSync(target)&&hash(readFileSync(target))===hash(b),"Shared protected asset differs from approved original: "+path);
  }
  const data=receipt(root,current);
  for(const record of data.records.filter(r=>!protectedPages.has(r.path))){
   const old=PREVIOUS.records.find(r=>r.path===record.path);assert.deepEqual(record,old);
  }
  assert.equal(data.records.length,PREVIOUS.records.length);
  await verifyWithdrawal(process.cwd(),{artifact:root});
  assert(process.env.GITHUB_OUTPUT);
  writeFileSync(process.env.GITHUB_OUTPUT,"receipt="+JSON.stringify(data)+"\ndigest="+data.digest+"\n",{flag:"a"});
  console.log("Approved original design carried forward; exact new receipt:",data.digest);
 }else console.log("Verified all 36 previous approved records, and both brand-only page transformations.");
}else throw Error("Explicit carry-forward mode required");
