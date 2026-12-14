"use client";

import { useId } from "react";
import fixture from "../../../docs/intelligence/nova-pandora-synthetic-research-v1.json";
import { evaluateNovaResearchCases } from "../../../src/core/ai/nova-research-evaluation.mjs";
import { summarizeSyntheticInitiatives } from "../../../src/core/intelligence-synthetic-initiative-value.mjs";
import styles from "./professional-workspaces.module.css";

const percent = (value: number | null) => value === null ? "Not available" : new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 }).format(value);
const pounds = (minor: number | null) => minor === null ? "Not available" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(minor / 100);

export function NovaEvaluationResearchPanel() {
  const id = useId();
  if (fixture.schemaVersion !== 1 || !fixture.synthetic || fixture.productionAccepted) return <p>Research fixture unavailable.</p>;
  const a = evaluateNovaResearchCases({ cases: fixture.nova.cases, predictions: fixture.nova.predictionsA });
  const b = evaluateNovaResearchCases({ cases: fixture.nova.cases, predictions: fixture.nova.predictionsB });
  const rows = [
    ["Grounded decision accuracy", a.metrics.groundedDecisionAccuracy, b.metrics.groundedDecisionAccuracy],
    ["Insufficient-evidence abstention", a.metrics.insufficientEvidenceAbstentionRate, b.metrics.insufficientEvidenceAbstentionRate],
    ["Unsupported assertions", a.metrics.unsupportedAssertionRate, b.metrics.unsupportedAssertionRate],
    ["Citation precision", a.metrics.citationPrecision, b.metrics.citationPrecision]
  ] as const;
  return <section className={styles.feature} aria-labelledby={id} data-research-status="synthetic-only">
    <h3 id={id}>NOVA / Evaluation laboratory</h3>
    <p>Four invented reference cases and two predefined answer sets. These are not outputs from a connected model or evidence of comparative model performance.</p>
    <table><caption>Offline scorer comparison · same four reference cases</caption><thead><tr><th scope="col">Metric</th><th scope="col">Example A</th><th scope="col">Example B</th></tr></thead><tbody>
      {rows.map(([label, x, y]) => <tr key={label}><th scope="row">{label}</th><td>{percent(x)}</td><td>{percent(y)}</td></tr>)}
    </tbody></table>
    <p>Assertion denominators: {a.denominators.assertionCases} and {b.denominators.assertionCases}. No model promotion, clinical or commercial decision authority.</p>
  </section>;
}

export function PandoraValueResearchPanel() {
  const id = useId();
  if (fixture.schemaVersion !== 1 || !fixture.synthetic || fixture.productionAccepted) return <p>Research fixture unavailable.</p>;
  const result = summarizeSyntheticInitiatives({ synthetic: fixture.synthetic, productionAccepted: fixture.productionAccepted, ...fixture.pandora });
  return <section className={styles.feature} aria-labelledby={id} data-research-status="synthetic-only">
    <h3 id={id}>PANDORA / Value realisation research</h3>
    <p>Invented initiative examples only. No recorded benefits, approval, ledger mutation or external action.</p>
    <dl><dt>Illustrative total target</dt><dd>{pounds(result.totalTargetMinor)}</dd><dt>Target for reported examples</dt><dd>{pounds(result.reportedTargetMinor)}</dd><dt>Illustrative realised value</dt><dd>{pounds(result.illustrativeRealisedMinor)}</dd><dt>Reported-cohort target attainment</dt><dd>{percent(result.reportedCohortRatio)}</dd><dt>Reporting coverage</dt><dd>{result.reportedCount} of {result.initiativeCount}; {result.missingCount} missing</dd></dl>
    <p>Missing observations are not zero. The attainment ratio only covers examples with a reported value. Operational decision and audit gates remain unchanged.</p>
  </section>;
}
