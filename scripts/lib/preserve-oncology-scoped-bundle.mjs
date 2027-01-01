import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,readdirSync,existsSync,lstatSync,realpathSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";

// Independently compared the public release 24d3ff5c and merged source bc7722b.
// The only changes to Oncology are one bundle fingerprint and the previously
// merged reading rules inside that bundle. Keep both exact stylesheets.
export const protectedBundle="assets/css/novapharm.bundle.css";
export const readingBundle="assets/css/novapharm-reading.bundle.css";
const liveCss="57a10fc93493c9ac78e99d930217a732bfbfa648f80ed3d6042dde6fcda97667";
const currentCss="8afec9067314794776bf3c57384fe4f24573d191d0bba1a1d2c38372c12171af";
const liveOncology="e66e9e05f831ef4c8175bbbf54de5191724b550eb3eb4d5169f07a921f52b574";
const currentOncology="ad5add9c0fb1578b52cac5a33df85569206ef86d893801be912b8c179de9b4b8";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const normal=html=>html.replace(/<meta name="novapharm-source-sha" content="[a-f0-9]{40}">/g,'<meta name="novapharm-source-sha" content="RELEASE">');
const href=(file,digest)=>'href="/'+file+'?v=20261111-forensic-design-v3&amp;sha256='+digest+'"';
function* pages(root){
 for(const entry of readdirSync(root,{withFileTypes:true})){
  const file=join(root,entry.name);
  assert.ok(!entry.isSymbolicLink(),"No symbolic links in the staged public artifact");
  if(entry.isDirectory())yield* pages(file);
  else if(entry.isFile()&&entry.name.endsWith(".html"))yield file;
 }
}
export function preserveOncologyScope(stage){
 const root=realpathSync(resolve(stage)),oldPath=join(root,protectedBundle),newPath=join(root,readingBundle),oncology=join(root,"oncology/index.html");
 let old=readFileSync(oldPath),html=readFileSync(oncology,"utf8");
 if(hash(old)===liveCss){
  assert.equal(hash(normal(html)),liveOncology,"Frozen Oncology page differs from the live approved bytes");
  if(existsSync(newPath)){
   assert.equal(hash(readFileSync(newPath)),currentCss,"The separate reading bundle changed");
   return readingBundle;
  }
  return protectedBundle;
 }
 assert.equal(hash(old),currentCss,"Unreviewed new shared CSS requires renewed scope verification");
 assert.equal(hash(normal(html)),currentOncology,"Unexpected additional Oncology HTML change");
 assert.ok(!existsSync(newPath),"Unexpected existing reading bundle");
 const full=old.toString("utf8");
 const startMarker="/* Source: novapharm-reading.css */",endMarker="/* Source: rtl-localization.css */";
 assert.equal(full.split(startMarker).length,2);
 const start=full.indexOf(startMarker),end=full.indexOf(endMarker,start+startMarker.length);
 assert.ok(end>start);
 const protectedBytes=Buffer.from(full.slice(0,start)+full.slice(end));
 assert.equal(hash(protectedBytes),liveCss,"Could not reconstruct the exact currently live bundle");
 assert.equal(html.split(href(protectedBundle,currentCss)).length,2);
 const frozen=html.replace(href(protectedBundle,currentCss),href(protectedBundle,liveCss));
 assert.equal(hash(normal(frozen)),liveOncology,"Oncology page must equal the live page except for its source stamp");
 const updates=[];
 for(const file of pages(root)){
  if(file===oncology)continue;
  const source=readFileSync(file,"utf8");
  const revised=source.replace(/href="\/assets\/css\/novapharm\.bundle\.css(?=[?"])/g,'href="/'+readingBundle);
  if(revised!==source)updates.push([file,revised]);
 }
 assert.ok(updates.length>=3,"Expected the generated public HTML pages to reference the shared reading bundle");
 // All invariants above precede writes. This only edits the disposable staged artifact.
 writeFileSync(newPath,old,{flag:"wx"});
 writeFileSync(oldPath,protectedBytes);
 writeFileSync(oncology,frozen);
 for(const [file,revised] of updates)writeFileSync(file,revised);
 assert.equal(hash(readFileSync(newPath)),currentCss);
 assert.equal(hash(readFileSync(oldPath)),liveCss);
 assert.equal(hash(normal(readFileSync(oncology,"utf8"))),liveOncology);
 console.log("Preserved exact Oncology and shared live stylesheet; "+updates.length+" other pages retain the complete approved reading stylesheet.");
 return readingBundle;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)preserveOncologyScope(process.argv[2]||"_site");
