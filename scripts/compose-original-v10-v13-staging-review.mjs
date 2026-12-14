import assert from "node:assert/strict";
import {presentResearch} from "./lib/public-stories.mjs";
import {createHash} from "node:crypto";
import {readFile,writeFile,mkdtemp,cp,rm,readdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {buildOriginalDesignCandidate} from "./build-original-v10-v13-candidate.mjs";
import {materializeOriginalPhotoDelivery} from "./lib/original-v10-v13-photo-delivery.mjs";
import {officialPublicBrandPalette,normaliseOfficialPublicBrandMetadata,assertOfficialPublicBrandMetadata} from "./normalise-official-public-brand-metadata.mjs";

const digest=b=>createHash("sha256").update(b).digest("hex");
const paths=["index.html","technology/index.html"];
const readJson=async p=>JSON.parse(await readFile(p,"utf8"));
const shaTag=/<meta name="novapharm-source-sha" content="([0-9a-f]{40})">/g;

// A review-only composition of the existing full public artifact, never an
// alternate deployment entry point. Keep the existing publisher untouched until
// independent rights, runtime and exact-artifact acceptance are recorded.
export async function composeOriginalDesignStagingReview(output,sourceSha){
 const root=process.cwd();
 output=resolve(output);
 assert.ok(output.startsWith(resolve(tmpdir())+"/"),"Staging review must remain in a temporary directory");
 assert.match(sourceSha,/^[0-9a-f]{40}$/);
 const temp=await mkdtemp(join(tmpdir(),"original-v10-v13-compose-"));
 try{
  const ownerManifest=await readJson(join(root,"src/content/original-v10-v13-owner-media.json"));
  const mediaAudit=await readJson(join(root,"src/content/approved-v10-v13-media-audit.json"));
  assert.equal(ownerManifest.reviewOnly,true);
  assert.equal(ownerManifest.independentRightsApproved,false);
  const report=buildOriginalDesignCandidate(temp);
  const delivery=await materializeOriginalPhotoDelivery({root,output:temp,report,ownerManifest,mediaAudit});
  const mediaPath=join(output,"assets/original-design");
  // The copy itself creates the destination; retain exclusive no-overwrite behavior.
  await cp(join(temp,"assets/original-design"),mediaPath,{recursive:true,force:false,errorOnExist:true});
  const localeHash=digest(await readFile(join(output,"assets/js/rtl-localization.js"))).slice(0,16);
  const localeCssHash=digest(await readFile(join(output,"assets/css/rtl-localization.css"))).slice(0,16);
  const palette=officialPublicBrandPalette(root),pages=[];
  for(const [i,file] of paths.entries()){
   const prior=await readFile(join(output,file),"utf8");
   const markers=[...prior.matchAll(shaTag)];
   assert.equal(markers.length,1);assert.equal(markers[0][1],sourceSha);
   const original=await readFile(join(temp,"candidate",file),"utf8");
   let html=i===0?presentResearch(original):original;
   for(const d of delivery)html=html.replaceAll('src="'+d.originalRoute+'"','src="'+d.route+'"');
   assert.doesNotMatch(html,/src="\/assets\/original-design\/photos\/[a-f0-9]{24}"/);
   assert.doesNotMatch(html,/<img\b[^>]*\bsrc="https?:\/\//i);
   const oldHead=prior.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];assert.ok(oldHead);
   const canonical=oldHead.match(/<link\b[^>]*rel="canonical"[^>]*>/i)?.[0];assert.ok(canonical);
   html=html.replace(/<link\b[^>]*rel="canonical"[^>]*>/gi,"").replace(/<meta\b[^>]*\bname=["\'](?:robots|novapharm-source-sha)["\'][^>]*>/gi,"");
   html=html.replace("</head>",canonical+'<meta name="robots" content="noindex, nofollow"><meta name="novapharm-source-sha" content="'+sourceSha+'"><link rel="stylesheet" href="/assets/css/rtl-localization.css?v='+localeCssHash+'"><script src="/assets/js/rtl-localization.js?v='+localeHash+'"></script></head>');
   html=html.replace(/<body\b([^>]*)>/i,(_,attrs)=>'<body'+attrs+' data-original-design-review="'+report.reports[i].id+'">');
   html=html.replace(/<main\b[^>]*>/i,tag=>{if(!/\blang=/.test(tag))tag=tag.slice(0,-1)+' lang="en-GB">';if(!tag.includes("data-np-untranslated"))tag=tag.slice(0,-1)+" data-np-untranslated>";return tag;});
   for(const name of await readdir(mediaPath)){
    if(!/\.(?:js|css)$/.test(name))continue;
    const version=digest(await readFile(join(mediaPath,name))).slice(0,16);
    html=html.replaceAll('"/assets/original-design/'+name+'"','"/assets/original-design/'+name+'?v='+version+'"');
   }
   html=normaliseOfficialPublicBrandMetadata(html,palette);
   assertOfficialPublicBrandMetadata(html,palette);
   assert.ok(html.includes(i===0?'class="hero10 photo"':'class="techhero"'));
   assert.ok(!html.includes(i===0?"nph-earth-hero":"hero-sequence"));
   assert.ok(html.includes('name="robots" content="noindex, nofollow"'));
   assert.equal([...html.matchAll(shaTag)].length,1);
   await writeFile(join(output,file),html);
   pages.push({path:file,sha256:digest(html),sourceSha,originalSourceSha256:report.reports[i].sourceSha256,sections:report.reports[i].sections});
  }
  return {schema:"original-v10-v13-staged-review-v1",sourceSha,pages,delivery,independentRightsApproved:false,releaseReady:false,publication:"not-authorized"};
 }finally{await rm(temp,{recursive:true,force:true});}
}
