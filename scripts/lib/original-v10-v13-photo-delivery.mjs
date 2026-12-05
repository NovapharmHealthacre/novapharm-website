import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {join,extname} from "node:path";
import sharp from "sharp";

const hash=b=>createHash("sha256").update(b).digest("hex");
export const deliveryCeiling=800_000;

// The original bytes are immutable review masters. Materialize only a bounded
// public-format derivative, not a new photograph or an independent rights grant.
export async function makeOriginalPhotoDelivery(bytes){
 const input=await sharp(bytes,{limitInputPixels:40_000_000}).metadata();
 assert.ok(["png","jpeg","webp","avif"].includes(input.format));
 assert.ok(input.width>0&&input.height>0&&!input.hasAlpha || input.width>0&&input.height>0);
 if(bytes.length<=deliveryCeiling)return {bytes,extension:input.format==="jpeg"?".jpg":"."+input.format,width:input.width,height:input.height,transformation:"byte-identical"};
 for(const quality of [100,97,95,92,90,87,84,80,75,70]){
  const candidate=await sharp(bytes,{limitInputPixels:40_000_000}).webp({quality,effort:6,smartSubsample:true}).toBuffer();
  if(candidate.length>deliveryCeiling)continue;
  const output=await sharp(candidate).metadata();
  assert.equal(output.width,input.width);assert.equal(output.height,input.height);
  return {bytes:candidate,extension:".webp",width:input.width,height:input.height,transformation:"webp quality "+quality};
 }
 throw Error("Cannot preserve photo dimensions inside approved delivery budget");
}

export async function materializeOriginalPhotoDelivery({root,output,report,ownerManifest,mediaAudit}){
 const owners=new Map(ownerManifest.records.map(x=>[x.url,x]));
 const audit=new Map(mediaAudit.remote.map(x=>[x.source,x]));
 const evidence=[];
 for(const [url,asset] of Object.entries(report.sourceMap)){
  const owner=owners.get(url),record=audit.get(url);
  assert.ok(record,"Unregistered original photograph");
  const input=owner?.path??record.localPath;
  assert.match(input,/^(?:src\/content\/original-v10-v13-owner-media\/[a-z-]+\.(?:jpg|png)|assets\/media\/products\/[a-zA-Z0-9/_-]+\.(?:png|jpg|webp))$/);
  const source=await readFile(join(root,input));
  assert.equal(hash(source),owner?.sha256??record.sha256);
  if(owner)assert.equal(source.length,owner.bytes);
  const delivery=await makeOriginalPhotoDelivery(source);
  if(owner){assert.equal(delivery.width,owner.width);assert.equal(delivery.height,owner.height);}
  const route=asset.path+delivery.extension;
  assert.match(route,/^\/assets\/original-design\/photos\/[a-f0-9]{24}\.(?:jpg|png|webp|avif)$/);
  await mkdir(join(output,"assets/original-design/photos"),{recursive:true});
  await writeFile(join(output,route.slice(1)),delivery.bytes,{flag:"wx"});
  evidence.push({url,originalRoute:asset.path,route,sourceSha256:hash(source),deliverySha256:hash(delivery.bytes),sourceBytes:source.length,deliveryBytes:delivery.bytes.length,width:delivery.width,height:delivery.height,transformation:delivery.transformation});
 }
 assert.equal(evidence.length,13);
 assert.equal(evidence.filter(x=>owners.has(x.url)).length,10);
 assert.ok(evidence.every(x=>x.deliveryBytes<=deliveryCeiling));
 return evidence;
}
