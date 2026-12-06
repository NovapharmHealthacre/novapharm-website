import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { inventory } from "./ci/audit-workflow-inventory.mjs";

test("inventory reports repeated commands as advisory and includes all YAML files", () => {
  const root = mkdtempSync(join(tmpdir(), "ci-inventory-"));
  try {
    const dir = join(root, ".github", "workflows");
    mkdirSync(dir, { recursive: true });
    const source = "on:\n  pull_request:\njobs:\n  test:\n    steps:\n      - name: test\n        run: node --test sample.mjs\n";
    writeFileSync(join(dir, "a.yml"), source);
    writeFileSync(join(dir, "b.yaml"), source);
    writeFileSync(join(dir, "README.md"), "not workflow");
    const result = inventory(root);
    assert.equal(result.mode, "advisory-only");
    assert.equal(result.workflowCount, 2);
    assert.equal(result.candidateRepeatedCommands.length, 1);
    assert.deepEqual(result.candidateRepeatedCommands[0].files, ["a.yml", "b.yaml"]);
    assert.equal(result.workflows[0].sha256, result.workflows[1].sha256);
    assert.equal(readFileSync(join(dir, "a.yml"), "utf8"), source);
  } finally { rmSync(root, {recursive:true, force:true}); }
});

test("five research suites only supersede PR runs; keep source and manual evidence", () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  for (const name of ["intelligence-country-101-scope-audit.yml",
    "intelligence-uk-nhsbsa-epd-snomed-resource-probe.yml",
    "intelligence-global-secondary-source-contracts.yml",
    "intelligence-sparse-circuit-assurance.yml",
    "intelligence-global-mobile-contracts.yml"]) {
    const source = readFileSync(join(root, ".github", "workflows", name), "utf8");
    assert.match(source, /^  group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.event_name == 'pull_request' && github\.event\.pull_request\.number \|\| github\.run_id \}\}$/m);
    assert.match(source, /^  cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}$/m);
    assert.match(source, /publish-aws-contact-production\.yml/);
    assert.match(source, /node --test scripts\/aws\/contact-release-routing\.test\.mjs|node --test .*scripts\/aws\/contact-release-routing\.test\.mjs/);
  }
  const mobile = readFileSync(join(root, ".github", "workflows", "intelligence-global-mobile-contracts.yml"), "utf8");
  assert.match(mobile, /cache-dependency-path: native\/novapharm-intelligence-mobile\/package-lock\.json/);
  assert.match(mobile, /npm ci --ignore-scripts --no-audit --no-fund --prefer-offline/);
  assert.match(mobile, /npm audit --omit=dev --audit-level=high --no-fund/);
});
