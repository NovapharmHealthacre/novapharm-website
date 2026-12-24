// Local server-side adapter only; no HTTP route, authentication or deployment authority.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./computation_service.py', import.meta.url));
const operations = new Set([
  'pharmaceutical.reference', 'cpu.matrix.reference', 'model.lifecycle.reference',
  'transformer.reference', 'quantum.learning.reference', 'quantum.chemistry.reference',
  'quantum.benchmark.reference', 'quantum.vqe.reference', 'quantum.resources.reference',
  'biology.alignment.reference',
]);

export function executeSynthetic(operation) {
  if (typeof operation !== 'string' || !operations.has(operation)) throw new Error('unsupported operation');
  const request = {schema: 1, operation, mode: 'synthetic-reference'};
  const child = spawnSync('python3', ['-I', script], {
    input: JSON.stringify(request), encoding: 'utf8', timeout: 5000, maxBuffer: 65536,
    env: {PATH: process.env.PATH || '/usr/bin:/bin', PYTHONUTF8: '1'},
  });
  if (child.error || child.status !== 0) throw new Error('local computation failed');
  const response = JSON.parse(child.stdout);
  if (response.schema !== 1 || response.operation !== operation || response.mode !== request.mode || response.production_accepted !== false || !Object.hasOwn(response, 'result')) throw new Error('invalid computation response');
  return response;
}
