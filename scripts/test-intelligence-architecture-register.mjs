import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const r=JSON.parse(read('docs/intelligence/unified-architecture-register-v1.json'));
test('exact architecture coverage and no implied acceptance',()=>{
 assert.equal(r.sections.length,19);assert.equal(r.milestones.length,120);assert.equal(new Set(r.milestones.map(m=>m.id)).size,120);assert.equal(new Set(r.milestones.map(m=>m.workstream)).size,12);assert.equal(r.productionAccepted,false);assert.ok(r.milestones.every(m=>m.productionAccepted===false&&['source-candidate','unreconciled'].includes(m.state)));
 const canonical=[...read('apps/portal/data/intelligence-workspaces.ts').matchAll(/slug: "([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(r.modules,canonical);
 const ml=[...read('apps/portal/data/nova-ml-modules.ts').matchAll(/slug: "([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(r.ml,ml);
 const atlas=JSON.parse(read('apps/portal/data/atlas-v3-catalog.json'));assert.equal(atlas.countries.length,r.atlas.geographies);assert.equal(atlas.therapies.length,r.atlas.therapies);assert.deepEqual(atlas.layers.map(l=>l.name),r.atlas.layers);
 const science=JSON.parse(read('docs/intelligence/science-research-capabilities-20261118.json'));assert.deepEqual(science.workflows.map(w=>w.id),r.science);assert.equal(new Set(r.consulting).size,28);assert.deepEqual(r.platforms,['web','ios','android']);
});

test('every milestone is assigned once to one of twelve parallel work packages',()=>{
 assert.equal(r.workPackages.length,12);assert.equal(new Set(r.workPackages.map(w=>w.issue)).size,12);
 for(const w of r.workPackages){assert.equal(w.productionAccepted,false);assert.equal(r.milestones.filter(m=>m.workPackage===w.issue&&m.workstream===w.workstream).length,10);assert.ok(w.checks.length>0);for(const check of w.checks){assert.match(check,/^scripts\/test-[a-z0-9-]+\.mjs$/);assert.ok(read(check).length>0);}}
 assert.ok(r.milestones.every(m=>r.workPackages.some(w=>w.issue===m.workPackage&&w.workstream===m.workstream)&&m.executionState==='work-package-open'));
});

test('the twelve matrix lanes correspond to registered source checks',()=>{
 const workflow=read('.github/workflows/intelligence-unified-architecture.yml');
 const actual=[...workflow.matchAll(/- id: (W\d{2})\s+tests: "([^"]+)"/g)].map(m=>[m[1],m[2].split(' ')]);
 assert.deepEqual(actual,r.workPackages.map(w=>[w.id.slice(4),w.checks]));
 assert.ok(workflow.includes('fail-fast: false'));
 assert.ok(workflow.includes('max-parallel: 12'));
 const dashboard=read('scripts/intelligence-architecture-dashboard.mjs');assert.ok(dashboard.includes('Number(pack.issue)'));
});
