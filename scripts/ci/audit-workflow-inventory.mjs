import { createHash } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Read-only inventory. Exact lexical matches are candidates, not proof of
// semantic equivalence: working directories, environments and fixtures differ.
export function inventory(root) {
  const dir = join(root, ".github", "workflows");
  const files = readdirSync(dir, { withFileTypes: true })
    .filter(f => f.isFile() && /\.ya?ml$/.test(f.name))
    .map(f => f.name).sort();
  const commands = new Map();
  const routingOccurrences = [];
  const workflows = files.map(file => {
    const body = readFileSync(join(dir, file), "utf8");
    for (const match of body.matchAll(/^\s*run:\s*(node --test [^\r\n]+|npm run [^\r\n]+)\s*$/gm)) {
      const command = match[1].trim();
      const group = commands.get(command) ?? new Set();
      group.add(file); commands.set(command, group);
    }
    // Capture the routing suite even in YAML block scalars and combined
    // invocations. Runtime/trigger declarations are lexical observations,
    // not an effective job execution environment or equivalence decision.
    const lines = body.split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (/^\s*#/.test(line) || !/\bnode\s+--test\b.*\bscripts\/aws\/contact-release-routing\.test\.mjs(?=\s|$)/.test(line)) continue;
      const command = line.trim().replace(/^run:\s*/, "");
      routingOccurrences.push({
        file, line: index + 1, command,
        standalone: command === "node --test scripts/aws/contact-release-routing.test.mjs",
        declaresPR: /^\s{2}pull_request:/m.test(body),
        declaresPush: /^\s{2}push:/m.test(body),
        declaresManual: /^\s{2}workflow_dispatch:/m.test(body),
        nodeDeclarations: lines.filter(value => /^\s*node-version:/.test(value)).map(value => value.trim()),
        runnerDeclarations: lines.filter(value => /^\s*runs-on:/.test(value)).map(value => value.trim()),
        publisherReference: /publish-aws-contact-production\.yml/.test(body),
        removalApproved: false,
      });
    }
    return {
      file,
      sha256: createHash("sha256").update(body).digest("hex"),
      declaresPR: /^\s{2}pull_request:/m.test(body),
      declaresPush: /^\s{2}push:/m.test(body),
      declaresManual: /^\s{2}workflow_dispatch:/m.test(body),
      declaresSchedule: /^\s{2}schedule:/m.test(body),
      hasConcurrency: /^concurrency:/m.test(body),
      literalCancelTrue: /^\s+cancel-in-progress:\s*true\s*$/m.test(body),
      mentionsPublisher: /publish-aws-contact-production\.yml/.test(body),
    };
  });
  return {
    mode: "advisory-only", workflowCount: workflows.length, workflows,
    candidateRepeatedCommands: [...commands].filter(([, set]) => set.size > 1)
      .map(([command, set]) => ({ command, files: [...set].sort() }))
      .sort((a,b) => b.files.length - a.files.length || a.command.localeCompare(b.command)),
    routingEquivalenceAudit: { mode: "shadow-only", occurrences: routingOccurrences, removalApproved: false, testsSkipped: 0 },
    limitations: [
      "Lexical inventory is not a YAML dependency parser or an effective ruleset inventory.",
      "Repeated commands are not necessarily equivalent; do not remove tests based on these matches.",
      "No workflow or approval is skipped, disabled or changed by this diagnostic."
    ]
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const report = inventory(root);
  const dest = join(root, "artifacts", "ci-performance");
  mkdirSync(dest, { recursive: true });
  writeFileSync(join(dest, "workflow-inventory.json"), JSON.stringify(report, null, 2) + "\n");
  console.log("Read-only CI inventory: " + report.workflowCount + " workflow files; " +
    report.candidateRepeatedCommands.length + " repeated command candidates; zero skips.");
}
