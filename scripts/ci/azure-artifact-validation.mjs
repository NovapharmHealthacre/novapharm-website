import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const secretPatterns = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----\s+[A-Za-z0-9+/=\r\n]{80,}/,
    /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
    /\bre_[A-Za-z0-9_-]{20,}\b/,
  ];
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

export function assertSecretFree(content, relative) {
  assert.ok(secretPatterns.every((pattern) => !pattern.test(content)), `Possible secret in ${relative}`);
  if (!relative.startsWith("node_modules/")) {
    assert.doesNotMatch(
      content,
      /\b(?:PORTAL_PASSWORD|BOOTSTRAP_ADMIN_PASSWORD|SESSION_SECRET|PORTAL_GATEWAY_SECRET)\s*=\s*["'][^"']{6,}["']/,
      `Possible first-party secret assignment in ${relative}`,
    );
  }
}

export function requiresContentScan(file, bytes) {
  return /[.](?:css|html|js|json|mjs|mts|ts|txt|xml)$/i.test(file) && bytes <= 2 * 1024 * 1024;
}

// Each file is read exactly once, with the same bytes inspected and hashed.
// The scan eligibility and original assertions are unchanged.
export async function scanAndHashFile(directory, file) {
  const relative = path.relative(directory, file);
  const content = await fs.readFile(file);
  if (requiresContentScan(file, content.length)) assertSecretFree(content.toString("utf8"), relative);
  return { path: relative, bytes: content.length, sha256: sha256(content) };
}

// Bound simultaneously held file buffers; preserve original output order and
// await every in-flight operation even on error before failing the artifact.
export async function boundedRecords(files, read, limit = 16) {
  assert.ok(Number.isInteger(limit) && limit >= 1 && limit <= 16);
  const records = new Array(files.length);
  let next = 0;
  let stopped = false;
  const errors = [];
  async function worker() {
    while (!stopped && next < files.length) {
      const index = next++;
      try { records[index] = await read(files[index]); }
      catch (error) { errors.push(error); stopped = true; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, files.length) }, worker));
  if (errors.length) throw new AggregateError(errors, errors.map(String).join("; "));
  assert.equal(next, files.length, "Incomplete artifact file scan");
  assert.ok(records.every(Boolean), "Missing artifact file record");
  return records;
}
