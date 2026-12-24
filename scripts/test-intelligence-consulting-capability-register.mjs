import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const register = JSON.parse(readFileSync(new URL('../docs/intelligence/consulting-capability-register-20261202.json', import.meta.url), 'utf8'));
const canonical = readFileSync(new URL('../apps/portal/data/intelligence-workspaces.ts', import.meta.url), 'utf8');
const slugs = [...canonical.matchAll(/\bslug:\s*"([^"]+)"/g)].map(m => m[1]);
test('consulting reference register is complete and references canonical workspaces', () => {
 assert.equal(register.items.length, 28);
 assert.equal(new Set(register.items.map(x=>x.id)).size, 28);
 assert.equal(new Set(register.items.map(x=>x.source)).size, 28);
 assert.equal(slugs.length, 22);
 assert.deepEqual([...register.existingWorkspaceSlugs].sort(), [...slugs].sort());
 for (const item of register.items) {
  assert.equal(new URL(item.source).hostname, 'www.mckinsey.com');
  assert.ok(item.workspaceSlugs.length && item.workspaceSlugs.every(s=>slugs.includes(s)));
  assert.ok(item.adaptation && item.acceptance);
  assert.equal(item.stage, 'proposed');
  assert.equal(item.productionAccepted, false);
 }
 assert.equal(register.referenceAnchors.length, 2);
 assert.equal(register.sharedReleaseGates.length, 8);
});
