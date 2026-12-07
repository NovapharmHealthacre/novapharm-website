import assert from "node:assert/strict";
import test from "node:test";
import { withinTwoBits, memoizeCanonicalUsage, createDirectorySourceLookup } from "./programme/image-inventory-acceleration.mjs";

function reference(left,right){let v=left^right,n=0;while(v){n+=Number(v&1n);v>>=1n;}return n<=2}

test("exact threshold equivalence for every pair of 8-bit hashes", () => {
  for (let i = 0; i < 256; i += 1)
    for (let j = 0; j < 256; j += 1)
      assert.equal(withinTwoBits(BigInt(i), BigInt(j)), reference(BigInt(i), BigInt(j)));
});

test("64-bit perceptual hashes preserve threshold and high-bit boundaries", () => {
  let state = 0x9e3779b97f4a7c15n;
  const mask = (1n << 64n) - 1n;
  function next() { state = (state * 6364136223846793005n + 1442695040888963407n) & mask; return state; }
  for (let i = 0; i < 2048; i += 1) {
    const x = next(), y = next(), bit = BigInt(i % 64);
    for (const z of [y, x, x ^ (1n << bit), x ^ (1n << bit) ^ (1n << ((bit + 1n) % 64n)), x ^ (1n << bit) ^ (1n << ((bit + 1n) % 64n)) ^ (1n << ((bit + 2n) % 64n))])
      assert.equal(withinTwoBits(x, z), reference(x, z));
  }
});

test("canonical lookup reuses only identical paths within one corpus; failures are not cached", () => {
  let calls = 0;
  const scan = (path) => { calls += 1; if (path === "bad") throw Error("scan failed"); return { path, referenceCount: path.length, usageFiles: ["fixture"] }; };
  const lookup = memoizeCanonicalUsage(scan);
  for (const path of ["A", "B", "A", "A", "B", "C"]) assert.deepEqual(lookup(path), { path, referenceCount: path.length, usageFiles: ["fixture"] });
  assert.equal(calls, 3);
  assert.throws(() => lookup("bad"), /scan failed/);
  assert.throws(() => lookup("bad"), /scan failed/);
  assert.equal(calls, 5);
  const second = memoizeCanonicalUsage(() => ({ referenceCount: 0 }));
  assert.deepEqual(second("A"), { referenceCount: 0 });
});

test("literal directory prefilter retains exact case-sensitive matches, overlap and source order", () => {
  const corpus = [
    { file: "one", content: "a/b/c.webp a/b/c.webp a/b/c.webp.extra" },
    { file: "two", content: "prefix/a/b/c.webp and a/b/other.webp" },
    { file: "three", content: "A/b/c.webp b/c.webp" },
    { file: "four", content: "x/y/z.svg bare.png a/[b]/c.webp" },
    { file: "five", content: "" }
  ];
  const lookup = createDirectorySourceLookup(corpus);
  for (const needle of ["a/b/c.webp", "a/b/other.webp", "A/b/c.webp", "b/c.webp", "x/y/z.svg", "bare.png", "a/[b]/c.webp", "missing/file.png", ""]) {
    const exact = sources => sources.filter(source => source.content.includes(needle));
    assert.deepEqual(exact(lookup(needle)), exact(corpus));
  }
  assert.equal(lookup("a/b/c.webp"), lookup("a/b/other.webp"));
});
