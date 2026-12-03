import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("native resources are byte-identical and match canonical web research register",()=>{
 const source=read("apps/portal/data/unified-ai-research-register.ts");
 const register=JSON.parse(source.slice(source.indexOf("= ")+2,source.lastIndexOf(" as const")));
 const ios=read("native/novapharm-intelligence-ios/App/UnifiedAiResearchRegister.json"), android=read("native/novapharm-intelligence-android/app/src/main/assets/unified-ai-research-register.json");
 assert.equal(ios,android);
 assert.deepEqual(JSON.parse(ios),register);
 assert.equal(register.milestones.length,40);
 for(const key of ["executionEnabled","productionCertified","agiDemonstrated","quantumHardwareVerified"]) assert.equal(register[key],false);
 assert.ok(register.milestones.every(row=>row.productionAccepted===false));
});
test("both native hosts expose a read-only register and preserve navigation",()=>{
 assert.ok(read("native/novapharm-intelligence-ios/App/NovaRootView.swift").includes("UnifiedResearchView()"));
 assert.ok(read("native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaResearchActivity.kt").includes("NovaUnifiedResearchScreen.create"));
 assert.ok(read("native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaResearchActivity.kt").includes("atlasOpen || researchRegisterOpen"));
 for(const path of ["native/novapharm-intelligence-ios/App/UnifiedResearchView.swift","native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaUnifiedResearchScreen.kt"]){
  const source=read(path);
  assert.ok(source.includes("Production not accepted"));
  assert.ok(source.includes("quantumHardwareVerified"));
  assert.doesNotMatch(source,/URLSession|HttpURLConnection|https?:|openURL|startActivity/);
 }
});
function privateResearchPaths(source) {
 const lines=source.split(/\r?\n/).map(line=>line.trim());
 return new Set(lines.flatMap((line,index)=>
  line.endsWith(")") && lines[index+1]==="found_ml=true" && lines[index+2]===";;"
   ? line.slice(0,-1).split("|") : []));
}
test("private routing matches exact first and terminal paths, not aliases or other arms",()=>{
 const terminal=".github/workflows/intelligence-native-unified-research-register.yml";
 const fixture=["first.mjs|"+terminal+")"," found_ml=true"," ;;",terminal+".bak)"," found_ml=false"," ;;"].join("\n");
 assert.deepEqual([...privateResearchPaths(fixture)],["first.mjs",terminal]);
 assert.equal(privateResearchPaths(fixture.replace("|"+terminal+")",")")).has(terminal),false);
 assert.equal(privateResearchPaths(fixture.replace("found_ml=true","found_ml=false")).has(terminal),false);
});
test("all exact research paths preserve private publication routing",()=>{
 for(const publisher of [".github/workflows/publish-aws-contact-production.yml",".github/workflows/dispatch-approved-aws-contact-release.yml"]){
  const source=read(publisher);
  const paths=privateResearchPaths(source);
  for(const path of ["native/novapharm-intelligence-ios/App/UnifiedAiResearchRegister.json","native/novapharm-intelligence-android/app/src/main/assets/unified-ai-research-register.json","native/novapharm-intelligence-ios/App/UnifiedResearchView.swift","native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaUnifiedResearchScreen.kt","native/novapharm-intelligence-ios/App/NovaRootView.swift","native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaResearchActivity.kt","native/novapharm-intelligence-ios/Package.swift","native/novapharm-intelligence-ios/UITests/NovaPharmNativeUITests.swift","scripts/test-native-unified-ai-research-register.mjs",".github/workflows/intelligence-native-unified-research-register.yml"]) assert.ok(paths.has(path),publisher+" missing "+path);
  assert.ok(source.includes("private_only=true"));
  assert.ok(source.includes('[ "$found_ml" = true ] && [ "$private_only" = true ]'));
 }
});
