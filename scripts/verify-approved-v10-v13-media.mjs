import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
const sha=b=>createHash("sha256").update(b).digest("hex");
const register=JSON.parse(read("src/content/approved-v10-v13-media-audit.json"));
const inventory=JSON.parse(read("audit/generated/image-inventory.json")).assets;
const brands=JSON.parse(read("config/brand-identities.json")).brands;
assert.equal(register.productionEligible,false,"Audit does not grant release approval");
assert.equal(register.independentApprovalRequired,true);
for(const row of register.local){
 const b=read(row.path), item=inventory.find(x=>x.path===row.path);
 assert.ok(item,row.path+" inventory record required");
 assert.equal(b.length,row.bytes,row.path);
 assert.equal(sha(b),row.sha256,row.path);
 assert.equal(sha(b),item.sha256,row.path+" inventory parity");
 assert.equal(row.byteParity,true);
}
for(const name of ["healthcare","distribution","intelligence"]){
 const brand=brands[name], path=brand.primaryVector.slice(1);
 const row=register.local.find(x=>x.path===path);
 assert.ok(row,"Official master missing "+name);
 assert.equal(row.sha256,brand.primaryVectorZipSha256,name+" owner-approved master parity");
}
const actualEmbedded=new Map(), actualRemote=new Map();
for(const id of ["homepage-v10","intelligence-v13"]){
 const source=read("src/content/"+id+"/approved-review.html.txt").toString("utf8");
 for(const m of source.matchAll(/<(?:img|image)\b[^>]*>/gi)){
  const tag=m[0],alt=tag.match(/\balt="([^"]+)"/)?.[1]??"Atlas satellite image";
  const embedded=tag.match(/data:image\/([^;,]+);base64,([A-Za-z0-9+/=]+)/);
  if(embedded){
   const b=Buffer.from(embedded[2],"base64"),key=sha(b),row=actualEmbedded.get(key)??{bytes:b.length,format:embedded[1],uses:[]};
   row.uses.push({design:id,alt});actualEmbedded.set(key,row);
  }
  const remote=tag.match(/\bsrc="(https:\/\/[^"]+)"/);
  if(remote){
   const key=remote[1].replaceAll("&amp;","&"),uses=actualRemote.get(key)??[];
   uses.push({design:id,alt});actualRemote.set(key,uses);
  }
 }
}
assert.equal(actualEmbedded.size,register.embedded.length);
assert.equal(actualRemote.size,register.remote.length);
for(const row of register.embedded){
 const actual=actualEmbedded.get(row.sha256);
 assert.ok(actual,row.sha256);
 assert.equal(actual.bytes,row.bytes);
 assert.equal(actual.format,row.format);
 assert.deepEqual(actual.uses,row.uses);
}
for(const row of register.remote){
 assert.deepEqual(actualRemote.get(row.source),row.uses);
 if(row.localPath)assert.equal(sha(read(row.localPath)),row.sha256);
 else assert.equal(row.sha256,null,"Unfetched media cannot claim byte parity");
}
console.log(JSON.stringify({verifiedRepositoryFiles:register.local.length,embeddedHashes:actualEmbedded.size,externalReferences:actualRemote.size,productionEligible:false}));
if(process.argv.includes("--verify-production"))throw Error("Independent rights, source-credit and route acceptance outstanding; no deployment authorization");
