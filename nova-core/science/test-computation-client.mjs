import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { executeSynthetic } from './computation-client.mjs';

const fixtures = [
  ['pharmaceutical.reference', r => Math.abs(r.normalised_amount[2] - Math.exp(-1)) < 1e-6],
  ['cpu.matrix.reference', r => r.operations === 210 && r.gpu_executed === false],
  ['model.lifecycle.reference', r => r.evaluation_count === 4 && r.accuracy === 1 && r.persistent === false],
  ['transformer.reference', r => r.heads === 2 && r.output.length === 2],
  ['quantum.learning.reference', r => r.z_expectation[0] === 1 && r.z_expectation[2] === -1],
  ['quantum.chemistry.reference', r => r.gap === 2 && r.molecular_validation === false],
  ['quantum.benchmark.reference', r => r.classical_comparisons === 4 && r.speedup_claim === false],
  ['quantum.vqe.reference', r => r[1] === 1],
  ['quantum.resources.reference', r => r.controlled_phase === 6],
  ['biology.alignment.reference', r => r === 5],
];
for (const [op, check] of fixtures) test(op, () => {
  const r = executeSynthetic(op);
  assert.equal(r.production_accepted, false);
  assert.ok(check(r.result));
});
test('client denies unknown operations', () => assert.throws(() => executeSynthetic('hardware.run')));
const script = fileURLToPath(new URL('./computation_service.py', import.meta.url));
for (const [name, input] of [
  ['extra patient field', JSON.stringify({schema:1,operation:'pharmaceutical.reference',mode:'synthetic-reference',patient:'x'})],
  ['wrong mode', JSON.stringify({schema:1,operation:'cpu.matrix.reference',mode:'production'})],
  ['oversized input', ' '.repeat(4097)],
  ['malformed input', '{'],
]) test('service denies '+name, () => {
  const r = spawnSync('python3', ['-I', script], {input,encoding:'utf8',timeout:5000});
  assert.equal(r.status,2);
  assert.equal(r.stdout,'');
  assert.match(r.stderr,/invalid_request/);
});
