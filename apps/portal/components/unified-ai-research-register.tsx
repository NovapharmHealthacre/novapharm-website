"use client";
import { useState } from "react";
import { unifiedAiResearchRegister as register } from "../data/unified-ai-research-register";
import styles from "./nova-ml-workspaces.module.css";
export function UnifiedAiResearchRegister() {
  const [group,setGroup] = useState<string>("All");
  const groups = ["All", ...new Set(register.milestones.map(m => m.workstream))];
  const rows = register.milestones.filter(m => group === "All" || m.workstream === group);
  return <section className={styles.section} aria-labelledby="unified-ai-research-heading">
    <h2 id="unified-ai-research-heading">Unified scientific and AI research programme</h2>
    <p className={styles.helper}>40 historical requirements mapped to the existing Intelligence estate, not 40 additional independent releases. Snapshot 3 December 2026; source merge is not operational acceptance. No model, data ingestion or quantum hardware is enabled.</p>
    <p className={styles.helper}>Shared products: {register.products.join(" · ")}. Web, iOS and Android share the same approved evidence and governance architecture. 250-market scope is a reference target, not live coverage.</p>
    <label>Research workstream <select value={group} onChange={event => setGroup(event.currentTarget.value)}>{groups.map(g => <option key={g} value={g}>{g}</option>)}</select></label>
    <p role="status">{rows.length} of {register.milestones.length} requirements</p>
    <dl className={styles.contractGrid}>{rows.map(m => <div className={styles.contractItem} key={m.id}><dt>{m.id} · {m.title}</dt><dd>{m.workstream} · {m.sourceStage} · reference #{m.tracker} · Production not accepted</dd></div>)}</dl>
    <details><summary>Science, quantum and reasoning scope</summary><h3>Science</h3><ul>{register.scienceWorkflows.map(x => <li key={x}>{x}</li>)}</ul><h3>Quantum modules</h3><ul>{register.quantumModules.map(x => <li key={x}>{x}</li>)}</ul><h3>Quantum research technologies</h3><ul>{register.quantumTools.map(x => <li key={x}>{x}</li>)}</ul><h3>Reasoning capability roadmap</h3><ul>{register.reasoningCapabilities.map(x => <li key={x}>{x}</li>)}</ul><h3>Historical model candidates</h3><p>{register.modelCandidateNotice}</p><ul>{register.modelCandidates.map(x => <li key={x}>{x}</li>)}</ul></details>
    <details><summary>Shared release gates</summary><ul>{register.sharedGates.map(x => <li key={x}>{x}</li>)}</ul></details>
  </section>;
}
