import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluateWorkspaceReference} from '../src/core/intelligence-module-functional-reference.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const fixture=JSON.parse(read('docs/intelligence/module-functional-reference-v1.json'));
test('all 22 canonical module operations agree with golden fixtures',()=>{
 const slugs=[...read('apps/portal/data/intelligence-workspaces.ts').matchAll(/\{ slug: "([^"]+)"/g)].map(x=>x[1]);
 assert.deepEqual(fixture.modules.map(m=>m.slug),slugs);assert.equal(slugs.length,22);
 assert.equal(fixture.productionAccepted,false);assert.equal(fixture.decisionAuthority,false);
 for(const row of fixture.cases)assert.equal(evaluateWorkspaceReference(row.slug,row.values,fixture.mode),row.expected,row.slug);
 for(const slug of slugs){assert.equal(evaluateWorkspaceReference(slug,[1,2,3],'live'),null);assert.equal(evaluateWorkspaceReference(slug,[-1,2,3],fixture.mode),null);}
 assert.equal(evaluateWorkspaceReference('unknown',[1,2,3],fixture.mode),null);
});
test('native test cases remain exact copies of reviewed golden values',()=>{
 const swift=read('native/novapharm-intelligence-ios/CoreTests/WorkspaceFunctionalReferenceTests.swift'), kotlin=read('native/novapharm-intelligence-android/app/src/test/java/com/novapharm/intelligence/research/WorkspaceFunctionalReferenceTest.kt');
 for(const row of fixture.cases){
  assert.ok(swift.includes('XCTAssertEqual(WorkspaceFunctionalReference.evaluate("'+row.slug+'",['+row.values.join(',')+'],mode:"synthetic-offline"),'+(row.expected===null?'nil':row.expected)+')'));
  assert.ok(kotlin.includes('assertEquals('+(row.expected===null?'null':row.expected+'L')+',WorkspaceFunctionalReference.evaluate("'+row.slug+'",listOf('+row.values.map(v=>v+'L').join(',')+'),"synthetic-offline"))'));
 }
});

test('sparse arrays and invalid numeric input are denied',()=>{for(const slug of fixture.modules.map(x=>x.slug)){assert.equal(evaluateWorkspaceReference(slug,Array(3),'synthetic-offline'),null);assert.equal(evaluateWorkspaceReference(slug,[1,undefined,3],'synthetic-offline'),null);assert.equal(evaluateWorkspaceReference(slug,[1,Infinity,3],'synthetic-offline'),null);}});

test('preview surfaces contain all reviewed example identities and invoke the bounded reference',()=>{
 const web=read('apps/portal/components/module-functional-reference.tsx'), ios=read('native/novapharm-intelligence-ios/App/WorkspaceFunctionalReferenceView.swift'),android=read('native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/WorkspaceFunctionalReferenceScreen.kt');
 const samples=fixture.modules.map(m=>({slug:m.slug,inputs:m.inputs,values:fixture.cases.find(c=>c.slug===m.slug&&c.expected!==null).values}));
 assert.ok(web.includes(JSON.stringify(samples)));
 for(const sample of samples){assert.ok(ios.includes(JSON.stringify(sample.slug)+': .init(fields:['+sample.inputs.map(JSON.stringify).join(',')+'],values:['+sample.values.join(',')+'])'));assert.ok(android.includes('Example('+JSON.stringify(sample.slug)+',listOf('+sample.inputs.map(JSON.stringify).join(',')+'),listOf('+sample.values.map(v=>v+'L').join(',')+'))'));}
 assert.ok(web.includes('evaluateWorkspaceReference(slug,[...sample.values],"synthetic-offline")'));assert.ok(ios.includes('WorkspaceFunctionalReference.evaluate(slug,sample.values,mode:"synthetic-offline")'));assert.ok(android.includes('WorkspaceFunctionalReference.evaluate(sample.slug,sample.values,"synthetic-offline")'));
 assert.ok(read('apps/portal/components/medicines-intelligence.tsx').includes('intelligenceWorkspaceBySlug.has(current) ? <ModuleFunctionalReference'));
 assert.ok(read('native/novapharm-intelligence-ios/App/NovaRootView.swift').includes('if module.area == .intelligence { WorkspaceFunctionalReferenceView(slug:module.slug) }'));
 assert.ok(read('native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaResearchActivity.kt').includes('WorkspaceFunctionalReferenceScreen.create'));
});


test('web workspace results remain bound to the module that produced them',()=>{
 const web=read('apps/portal/components/module-functional-reference.tsx');
 assert.ok(web.includes('const ran = run?.slug === slug;'));
 assert.ok(web.includes('const result = run?.slug === slug ? run.result : null;'));
 assert.ok(web.includes('setRun({slug,result:evaluateWorkspaceReference('));
});
test('all 22 reference modules can execute together without leaking state',async()=>{
 const samples=fixture.modules.map(m=>fixture.cases.find(c=>c.slug===m.slug&&c.expected!==null));
 assert.equal(samples.length,22);
 const results=await Promise.all(samples.map(async c=>evaluateWorkspaceReference(c.slug,[...c.values],fixture.mode)));
 assert.deepEqual(results,samples.map(c=>c.expected));
 for(const c of [...samples].reverse()) assert.equal(evaluateWorkspaceReference(c.slug,c.values,'live'),null);
 const repeated=await Promise.all([...samples].reverse().map(async c=>evaluateWorkspaceReference(c.slug,[...c.values],fixture.mode)));
 assert.deepEqual(repeated,[...results].reverse());
});
