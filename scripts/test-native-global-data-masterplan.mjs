import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
test("native bundled global planning register matches canonical bytes",()=>{
 const base=read("docs/intelligence/global-data-masterplan-20261202.json");
 assert.deepEqual(read("native/novapharm-intelligence-ios/App/GlobalDataMasterplan.json"),base);
 assert.deepEqual(read("native/novapharm-intelligence-android/app/src/main/assets/global-data-masterplan.json"),base);
 const f=JSON.parse(base);assert.equal(f.markets.length,250);assert.equal(f.sources.length,160);assert.equal(f.domains.length,30);
 assert.equal(f.productionAccepted,false);assert.ok(f.sources.every(s=>s.admission==="not-admitted"));
});
