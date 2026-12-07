// Actual Wasm execution with no imports; fixed synthetic input only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
const module = await WebAssembly.compile(readFileSync(process.argv[2]));
assert.deepEqual(WebAssembly.Module.imports(module), []);
const {exports:e}=await WebAssembly.instantiate(module);
const max=(1n<<64n)-1n;
const cases=[[[],0,0n],[[[2n,150n],[3n,20n]],0,360n],[[[1n,max]],0,max],[[[2n,max]],2,0n],[[[1n,max],[1n,1n]],2,0n]];
const result=()=>BigInt.asUintN(64,e.nova_result());
for(const [rows,status,expected] of cases){
  assert.equal(e.nova_reset(),0);
  rows.forEach(([q,p],i)=>assert.equal(e.nova_set_line(i,q,p),0));
  assert.equal(e.nova_spend(rows.length),status);assert.equal(result(),expected);
}
assert.equal(e.nova_reset(),0);
assert.equal(e.nova_spend(1),1);assert.equal(result(),0n);
assert.equal(e.nova_set_line(1000,1n,1n),1);
assert.equal(e.nova_set_line(-1,1n,1n),1);
assert.equal(e.nova_spend(1001),1);assert.equal(result(),0n);
assert.equal(e.nova_reset(),0);
for(let i=0;i<1000;i++)assert.equal(e.nova_set_line(i,BigInt(i+1),2n),0);
function batch(){for(let i=0;i<100;i++){assert.equal(e.nova_spend(1000),0);assert.equal(result(),1001000n);}}
batch();const times=[];
for(let i=0;i<31;i++){const t=performance.now();batch();times.push(Math.round((performance.now()-t)*1e6));}
times.sort((a,b)=>a-b);
console.log(JSON.stringify({backend:'cpp_wasm_node',fixed_checks:9,workload:'synthetic_spend_v1',rows:1000,repeats:100,samples:31,expected:1001000,median_ns:times[15],p95_ns:times[29],productionAccepted:false}));
