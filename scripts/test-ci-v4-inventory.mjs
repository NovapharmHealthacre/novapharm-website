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

test("routing audit reports standalone and combined invocations, runtime and trigger differences without removing coverage", () => {
  const root = mkdtempSync(join(tmpdir(), "ci-routing-inventory-"));
  try {
    const dir = join(root, ".github", "workflows");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "a.yml"), [
      "on:", "  push:", "jobs:", "  test:", "    runs-on: ubuntu-latest",
      "    steps:", "      - with:", "          node-version: 22",
      "        run: node --test scripts/aws/contact-release-routing.test.mjs",
    ].join("\n"));
    writeFileSync(join(dir, "b.yml"), [
      "on:", "  workflow_dispatch:", "jobs:", "  test:", "    runs-on: ubuntu-24.04",
      "    steps:", "      - with:", "          node-version: 24",
      "        run: |", "          node --test scripts/other.mjs scripts/aws/contact-release-routing.test.mjs",
      "          # node --test scripts/aws/contact-release-routing.test.mjs",
    ].join("\n"));
    const result = inventory(root).routingEquivalenceAudit;
    assert.equal(result.occurrences.length, 2);
    assert.equal(result.occurrences[0].standalone, true);
    assert.equal(result.occurrences[0].declaresPush, true);
    assert.deepEqual(result.occurrences[0].nodeDeclarations, ["node-version: 22"]);
    assert.equal(result.occurrences[1].standalone, false);
    assert.equal(result.occurrences[1].declaresManual, true);
    assert.deepEqual(result.occurrences[1].nodeDeclarations, ["node-version: 24"]);
    assert.equal(result.removalApproved, false);
    assert.equal(result.testsSkipped, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
