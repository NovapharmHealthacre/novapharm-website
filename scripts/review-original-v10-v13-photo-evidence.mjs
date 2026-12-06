import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve,basename} from "node:path";
import sharp from "sharp";
const digest=b=>createHash("sha256").update(b).digest("hex");
const read=async p=>JSON.parse(await readFile(p,"utf8"));
const dossier=await read("docs/original-v10-v13-sole-owner-rights.json");
const manifest=await read("src/content/original-v10-v13-owner-media.json");
const pending=dossier.records.filter(x=>!x.approved);
const output=resolve(process.argv[2]||join(tmpdir(),"novapharm-v10-v13-media-evidence-"+Date.now()));
assert.ok(output!==resolve(".")&&!output.startsWith(resolve(".")+"/"),"Keep evidence outside repository");
await mkdir(output,{recursive:true});
const hosts=new Set(["images.unsplash.com","upload.wikimedia.org","assets.science.nasa.gov"]);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function preview(bytes,path){
 await sharp(bytes,{limitInputPixels:40000000}).rotate().resize(760,480,{fit:"inside",withoutEnlargement:true}).flatten({background:"#ffffff"}).jpeg({quality:87}).toFile(path);
}
async function normalizedPixels(bytes){
 return sharp(bytes,{limitInputPixels:40000000}).rotate().flatten({background:"#ffffff"}).resize(32,32,{fit:"fill"}).removeAlpha().raw().toBuffer();
}
const results=[];
for(const [i,item] of pending.entries()){
 const prefix=String(i+1).padStart(2,"0");
 const result={key:item.key,sha256:item.sha256,sourceReference:item.sourceReference,review:item.remainingReview,publisherReview:item.publisherReview??null,localPreview:null,publisherPreview:null,identity:"unverified",approved:false};
 try{
  if(item.key.startsWith("embedded:")){
   const paths=["src/content/homepage-v10/approved-review.html.txt","src/content/intelligence-v13/approved-review.html.txt"];
   let match=null;
   for(const path of paths){
    const html=await readFile(path,"utf8");
    for(const m of html.matchAll(/data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/g)){
     const b=Buffer.from(m[1],"base64");if(digest(b)===item.sha256){match=b;break;}
    }
    if(match)break;
   }
   assert.ok(match,"Exact embedded JPEG not found");
   result.localPreview=prefix+"-local.jpg";
   await preview(match,join(output,result.localPreview));
   result.identity="embedded bytes match registered digest; original publisher identity unverified";
  }else{
   const url=item.key.slice("remote:".length);
   const source=new URL(url);
   assert.equal(source.protocol,"https:");assert.ok(hosts.has(source.hostname));
   const rec=manifest.records.find(x=>x.url===url);
   assert.ok(rec,"Missing owner media record");
   assert.match(rec.path,/^src\/content\/original-v10-v13-owner-media\/[a-z-]+\.(jpg|png)$/);
   const local=await readFile(rec.path);
   assert.equal(digest(local),item.sha256);assert.equal(digest(local),rec.sha256);
   result.localPreview=prefix+"-local.jpg";
   await preview(local,join(output,result.localPreview));
   const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(25000),headers:{"User-Agent":"NovaPharm-media-review/1.0 (manual provenance review)"}});
   assert.equal(res.status,200);
   assert.match(res.headers.get("content-type")||"",/^image\//);
   const reader=res.body.getReader();const chunks=[];let total=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;assert.ok(total<=20000000,"Publisher response too large");chunks.push(Buffer.from(value));}}
   finally{await reader.cancel().catch(()=>{});}
   const remote=Buffer.concat(chunks);
   result.publisherSha256=digest(remote);
   result.publisherPreview=prefix+"-publisher.jpg";
   await preview(remote,join(output,result.publisherPreview));
   const [a,b]=await Promise.all([normalizedPixels(local),normalizedPixels(remote)]);
   assert.equal(a.length,b.length);
   let sum=0;for(let j=0;j<a.length;j++)sum+=Math.abs(a[j]-b[j]);
   result.normalizedMeanAbsoluteDifference=Number((sum/a.length).toFixed(3));
   result.identity=digest(local)===digest(remote)?"exact SHA-256 match":"different bytes; side-by-side visual confirmation needed";
  }
 }catch(e){result.error=String(e.message);}
 results.push(result);console.log(prefix,result.identity,result.error||"");
}
await writeFile(join(output,"evidence.json"),JSON.stringify({schema:"novapharm.v10-v13.local-media-evidence.v1",generatedAt:new Date().toISOString(),results},null,2)+"\n");
const sections=results.map((x,i)=>`<section><h2>${i+1}. ${esc(x.key)}</h2><p>${esc(x.identity)} · ${esc(x.error||"")}</p><p>${esc(x.publisherReview)}</p><p>${esc(x.review)}</p><div>${x.localPreview?`<figure><img src="${esc(x.localPreview)}"><figcaption>Registered local rendition</figcaption></figure>`:""}${x.publisherPreview?`<figure><img src="${esc(x.publisherPreview)}"><figcaption>Publisher rendition</figcaption></figure>`:""}</div><p>${esc(x.sourceReference)}</p></section>`).join("");
await writeFile(join(output,"review.html"),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>NovaPharm local rights review</title><style>body{font:16px system-ui;max-width:1100px;margin:40px auto;padding:20px}section{border-top:1px solid #ccc;padding:20px 0;overflow-wrap:anywhere}section div{display:flex;gap:20px;flex-wrap:wrap}figure{margin:0;max-width:48%}img{max-width:100%;height:auto}figcaption{font-size:14px}</style><h1>V10/V13 source comparison</h1><p>Not an approval. A matching image does not prove all third-party usage rights. Confirm exact licence, credits, depicted subjects and context before clearance.</p>${sections}</html>`);
console.log("Evidence report:",join(output,"review.html"));
console.log("No dossier approvals or repository files changed by this tool.");
