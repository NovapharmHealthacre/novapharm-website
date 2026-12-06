import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {buildOriginalDesignCandidate,renderOriginalServiceHandoffs} from "./build-original-v10-v13-candidate.mjs";

const expected=[
 "/products/","/products/nutraxin/bag/","/products/nutraxin/account/","/products/track/",
 "/account-application/","https://intelligence.novapharmhealthcare.com/",
 "https://portal.novapharmhealthcare.com/","/legal/privacy/","/legal/cookies/"
];

test("both original layouts preserve all canonical public service handoffs",()=>{
 const dir=mkdtempSync(join(tmpdir(),"nph-original-handoffs-"));
 try{
  const report=buildOriginalDesignCandidate(dir);
  assert.equal(report.releaseReady,false);
  for(const file of ["index.html","technology/index.html"]){
   const html=readFileSync(join(dir,"candidate",file),"utf8");
   const nav=html.match(/<nav data-original-services[\s\S]*?<\/nav>/)?.[0];
   assert.ok(nav,file);
   assert.deepEqual([...nav.matchAll(/<a href="([^"]+)"/g)].map(([,href])=>href),expected);
   assert.match(nav,/<a href="\/account-application\/">Open a business account<\/a>/);
   assert.match(nav,/<button type="button" data-cookie-settings>Cookie settings<\/button>/);
   assert.match(html,/<meta\b(?=[^>]*\bname="robots")(?=[^>]*\bcontent="noindex,nofollow")[^>]*>/);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

for(const file of ["index.html","technology/index.html"]){
 test(file+" fails closed if a governed destination is removed or moves",()=>{
  const original=readFileSync(new URL("../"+file,import.meta.url),"utf8");
  for(const href of expected){
   const removed=original.replaceAll('href="'+href+'"','data-href="'+href+'" href="https://example.invalid/not-approved"');
   assert.notEqual(removed,original,href);
   assert.throws(()=>renderOriginalServiceHandoffs(removed),{message:"Canonical public service handoff missing: "+href});
  }
 });
}
