import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const raw=read("apps/portal/data/unified-ai-research-register.ts");
const register=JSON.parse(raw.slice(raw.indexOf("= ")+2,raw.lastIndexOf(" as const")));
test("historical requirements are complete, distinct and non-operational",()=>{
 assert.equal(register.milestones.length,40);
 assert.equal(new Set(register.milestones.map(m=>m.id)).size,40);
 assert.equal(register.milestones.filter(m=>m.sourceStage==="Merged").length,15);
 assert.equal(register.scienceWorkflows.length,6);
 assert.equal(register.quantumModules.length,7);
 assert.equal(register.reasoningCapabilities.length,17);
 assert.equal(register.novaMlWorkspaces,5);
 assert.equal(register.targetMarkets,250);
 assert.equal(register.executionEnabled,false);
 assert.equal(register.agiDemonstrated,false);
 assert.equal(register.quantumHardwareVerified,false);
 assert.ok(register.milestones.every(m=>m.productionAccepted===false));
});
test("protected studio integrates the register and historical Signals catalogue",()=>{
 const ui=read("apps/portal/components/nova-ml-workspaces.tsx");
 assert.ok(ui.includes('kind === "nova-ml-studio" && <><UnifiedAiResearchRegister/><NovaSignalsResearch/></>'));
 assert.ok(read("apps/portal/components/unified-ai-research-register.tsx").includes("Production not accepted"));
 const sources=read("apps/portal/data/nova-signals-research.ts");
 assert.equal((sources.match(/\bid: "/g)||[]).length,15);
});
function privateResearchPaths(source) {
 const arms = [...source.matchAll(/^\s*([^\n]+)\)\s*\n\s*found_ml=true\s*\n\s*;;/gm)];
 return new Set(arms.flatMap(arm=>arm[1].trim().split("|")));
}
test("private routing recognizes terminal alternatives without accepting prefix matches or public arms",()=>{
 const paths=privateResearchPaths("  exact-one|exact-two)\n    found_ml=true\n    ;;\n  public-path)\n    found_public=true\n    ;;");
 assert.ok(paths.has("exact-one")); assert.ok(paths.has("exact-two"));
 assert.equal(paths.has("exact"),false); assert.equal(paths.has("public-path"),false);
});
test("new research paths are classified as private in both public publishers",()=>{
 for(const publisher of [".github/workflows/publish-aws-contact-production.yml",".github/workflows/dispatch-approved-aws-contact-release.yml"]){
 const source=read(publisher);
 for(const path of ["src/ai/intelligence-openai-signals.mjs","src/ai/intelligence-openai-signals-csv.mjs","src/ai/openai-signals-v3-table-registry.mjs","scripts/test-intelligence-openai-signals.mjs","scripts/test-intelligence-openai-signals-csv.mjs","scripts/data/review-openai-signals-csv.mjs","docs/intelligence/openai-signals-whisper-triton-integration-20261118.md","native/novapharm-intelligence-mobile/SignalsResearchScreen.tsx","scripts/test-unified-ai-research-register.mjs",".github/workflows/intelligence-unified-research-register.yml"]) assert.ok(privateResearchPaths(source).has(path),publisher+" missing private case alternative "+path);
 assert.ok(source.includes("private_only=true"));
 }
});
