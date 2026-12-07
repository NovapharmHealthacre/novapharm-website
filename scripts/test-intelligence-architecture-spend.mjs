import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const rows=readFileSync(new URL('../nova-core/fixtures/spend-v1.tsv',import.meta.url),'utf8').trimEnd().split('\n').slice(1);
const max=(1n<<64n)-1n;
test('independent exact-integer reference agrees with shared spend vectors',()=>{
 for(const row of rows){
  const [id,q,p,c,expected]=row.split('\t');
  const total=BigInt(q)*BigInt(p);
  const actual=!/^[A-Z]{3}$/.test(c)?'INVALID':total>max?'OVERFLOW':String(total);
  assert.equal(actual,expected,id);
 }
});
