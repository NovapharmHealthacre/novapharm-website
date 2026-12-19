import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkSyntaxFiles, syntaxWorkerCount } from "./check-syntax.mjs";

test("bounded syntax worker settings fail closed", () => {
  assert.equal(syntaxWorkerCount("1"), 1);
  assert.equal(syntaxWorkerCount("2"), 2);
  assert.throws(() => syntaxWorkerCount("3"), /Syntax workers/);
});

test("parallel syntax checking preserves serial parser coverage and deterministic failure order", async () => {
  const root = mkdtempSync(join(tmpdir(), "novapharm-syntax-"));
  try {
    const files = Object.entries({
      "valid.mjs": "export const value = 1;",
      "invalid.mjs": "export const = ;",
      "valid.ts": "export class Example { constructor(public value: number) {} }",
      "invalid.ts": "export const invalid: = 1;",
      "never-execute.mjs": "throw new Error('must only parse');",
    }).map(([name, contents]) => {
      const file = join(root, name);
      writeFileSync(file, contents);
      return file;
    });
    files.push(join(root, "missing.mjs"));
    const serial = await checkSyntaxFiles(files, 1);
    const parallel = await checkSyntaxFiles(files, 2);
    assert.equal(serial.checked, files.length);
    assert.equal(parallel.checked, files.length);
    assert.deepEqual(serial.failures.map(item => item.file), [files[1], files[3], files[5]]);
    assert.deepEqual(parallel.failures.map(item => item.file), serial.failures.map(item => item.file));
    await assert.rejects(checkSyntaxFiles(files, 3), /Unsafe syntax/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
