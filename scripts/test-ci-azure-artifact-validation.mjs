import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { assertSecretFree, scanAndHashFile, boundedRecords, requiresContentScan } from "./ci/azure-artifact-validation.mjs";

test("same-byte scan and digest match independent legacy reads", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "np-artifact-"));
  try {
    const inputs = [["a.js", Buffer.from("const approved = true;")], ["b.bin", Buffer.from([0,255,42])], ["large.json", Buffer.alloc(2*1024*1024+1, 32)], ["unicode.txt", Buffer.from("café")]];
    const files = [];
    for (const [name, bytes] of inputs) {
      const file = path.join(root, name);
      await fs.writeFile(file, bytes);
      files.push(file);
    }
    const expected = await Promise.all(files.map(async file => {
      const bytes = await fs.readFile(file);
      return {path:path.relative(root,file), bytes:bytes.length, sha256:createHash("sha256").update(bytes).digest("hex")};
    }));
    assert.deepEqual(await boundedRecords(files, file => scanAndHashFile(root,file)), expected);
    assert.equal(requiresContentScan("x.json", 2*1024*1024), true);
    assert.equal(requiresContentScan("x.json", 2*1024*1024+1), false);
    assert.equal(requiresContentScan("x.bin", 1), false);
    // Generate deliberately invalid test-only content in the temporary fixture;
    // never store a credential assignment in the repository source.
    const syntheticAssignment = ["PORTAL", "PASSWORD"].join("_") + " = " + JSON.stringify("fixture-only");
    const bad = path.join(root, "bad.js");
    await fs.writeFile(bad, syntheticAssignment);
    await assert.rejects(scanAndHashFile(root,bad), /Possible first-party secret assignment/);
    for (const fixture of ["gh" + "p_" + "A".repeat(24), "re" + "_" + "B".repeat(24), "-----BEGIN " + "PRIVATE KEY-----\n" + "A".repeat(85)]) {
      assert.throws(() => assertSecretFree(fixture,"node_modules/example.js"), /Possible secret/);
    }
    assert.doesNotThrow(() => assertSecretFree(syntheticAssignment,"node_modules/example.js"));
    await assert.rejects(scanAndHashFile(root,path.join(root,"missing")), /ENOENT/);
  } finally { await fs.rm(root,{recursive:true,force:true}); }
});

test("bounded file reading waits for in-flight failures and preserves ordering", async () => {
  let active=0, peak=0;
  const files=Array.from({length:64},(_,i)=>i);
  const read=async i=>{active++;peak=Math.max(peak,active);await new Promise(r=>setImmediate(r));active--;return {i};};
  assert.deepEqual(await boundedRecords(files,read,4),files.map(i=>({i})));
  assert.equal(peak,4);
  await assert.rejects(boundedRecords(files,async i=>{active++;try{await new Promise(r=>setImmediate(r));if(i===1)throw Error("fixture failure");return {i};}finally{active--;}},4),/fixture failure/);
  assert.equal(active,0);
});
