import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decodeModuleEvidenceStatus} from "../apps/portal/lib/module-evidence-wire.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const cases=JSON.parse(read("apps/portal/lib/module-evidence-wire-fixtures.json"));
test("all 45 wire cases and all 22 module identities",()=>{
 const slugs=[...read("apps/portal/data/intelligence-workspaces.ts").matchAll(/\{ slug: "([^"]+)"/g)].map(m=>m[1]);
 assert.equal(cases.length,45);assert.deepEqual(cases.slice(0,22).map(c=>c.expected),slugs);
 for(const c of cases)assert.equal(Boolean(decodeModuleEvidenceStatus(c.data,c.expected)),c.valid,c.label);
});
test("Swift and Kotlin tests use the exact shared fixture payloads",()=>{
 const swift=read("native/novapharm-intelligence-ios/CoreTests/ModuleEvidenceStatusTests.swift");
 const kotlin=read("native/novapharm-intelligence-android/app/src/test/java/com/novapharm/intelligence/research/ModuleEvidenceStatusTest.kt");
 for(const c of cases){
  assert.ok(swift.includes('Data(#"'+JSON.stringify(c.data)+'"#.utf8),expectedModule:"'+c.expected+'") != nil,'+c.valid));
  assert.ok(kotlin.includes('ModuleEvidenceStatus.decode("""'+JSON.stringify(c.data)+'""","'+c.expected+'")!=null'));
 }
 const ui=read("apps/portal/components/module-functional-reference.tsx");
 assert.ok(ui.includes("decodeModuleEvidenceStatus(data,slug)"));
});
