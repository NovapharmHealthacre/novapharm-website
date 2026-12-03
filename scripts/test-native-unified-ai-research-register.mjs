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
test("all exact research paths preserve private publication routing",()=>{
 for(const publisher of [".github/workflows/publish-aws-contact-production.yml",".github/workflows/dispatch-approved-aws-contact-release.yml"]){
  const source=read(publisher);
  for(const path of ["native/novapharm-intelligence-ios/App/UnifiedAiResearchRegister.json","native/novapharm-intelligence-android/app/src/main/assets/unified-ai-research-register.json","native/novapharm-intelligence-ios/App/UnifiedResearchView.swift","native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaUnifiedResearchScreen.kt","native/novapharm-intelligence-ios/App/NovaRootView.swift","native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaResearchActivity.kt","native/novapharm-intelligence-ios/Package.swift","native/novapharm-intelligence-ios/UITests/NovaPharmNativeUITests.swift","scripts/test-native-unified-ai-research-register.mjs",".github/workflows/intelligence-native-unified-research-register.yml"]) assert.ok(source.includes(path+"|"),publisher+" missing "+path);
  assert.ok(source.includes("private_only=true"));
 }
});
