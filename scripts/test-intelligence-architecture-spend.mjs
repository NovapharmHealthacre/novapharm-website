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

// Canonical decimal-string wire contract: no coercion, signs, leading zeros or fractions.
export function parseCanonicalU64(input) {
 if(typeof input!=='string'||!/^(?:0|[1-9][0-9]*)$/.test(input)||/[\r\n]/.test(input)) return 'INVALID';
 if(input.length>20) return 'OVERFLOW';
 const value=BigInt(input);
 return value>max?'OVERFLOW':String(value);
}
test('canonical u64 wire vectors and type confusion fail closed',()=>{
 const wireRows=readFileSync(new URL('../nova-core/fixtures/canonical-u64-v1.tsv',import.meta.url),'utf8').trimEnd().split('\n').slice(1);
 for(const row of wireRows){const [id,input,expected]=row.split('\t');assert.equal(parseCanonicalU64(input),expected,id);}
 for(const invalid of [1,1n,null,{},[],true,'1\n','1\r','1\t','1\0'])assert.equal(parseCanonicalU64(invalid),'INVALID');
});
