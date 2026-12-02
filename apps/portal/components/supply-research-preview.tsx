"use client";
import { useId, useState } from "react";
import fixture from "../../../docs/intelligence/consulting-research-fixtures-v1.json";
import { researchBenchmark, researchSpend } from "../../../src/core/intelligence-research-analytics.mjs";
import { calculateResearchBatchCost } from "../../../src/core/intelligence-research-batch-cost.mjs";
import styles from "./medicines-intelligence.module.css";

const pounds=(minor:number)=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(minor/100);
/** Synthetic-only demonstration in the existing protected workspace. No network, persistence, data entry or operational authority. */
export function SupplyResearchPreview(){
 const id=useId();const [units,setUnits]=useState(10000);
 const cost=calculateResearchBatchCost({...fixture.batchCost.input,acceptedUnits:units});
 const spend=researchSpend(fixture.spend.input);const benchmark=researchBenchmark(fixture.benchmark.input);
 return <section className={styles.routeWorkspace} aria-labelledby={id} data-research-status="synthetic-only">
 <header><p className={styles.stateLabel}>Offline research · Synthetic example</p><h2 id={id}>Cost, spend and productivity</h2><p>Illustrative calculations only. No real supplier, price, production or benchmark data. Operational Supply Intelligence remains gated.</p></header>
 <div><h3>Batch cost</h3><label htmlFor={id+"-units"}>Illustrative accepted units: {units.toLocaleString("en-GB")}</label><input id={id+"-units"} type="range" min={5000} max={15000} step={500} value={units} onChange={event=>setUnits(Number(event.currentTarget.value))}/><dl><dt>Total batch cost</dt><dd>{pounds(cost.totalMinor)}</dd><dt>Rounded cost per accepted unit</dt><dd aria-live="polite">{pounds(cost.unitCostMinorRounded)}</dd></dl></div>
 <div><h3>Spend concentration</h3><p>Top three illustrative suppliers: {spend.topThreeShareBasisPoints===null?"Unavailable":(spend.topThreeShareBasisPoints/100).toFixed(2)+"%"}</p><table><caption>Synthetic category spending</caption><thead><tr><th scope="col">Category</th><th scope="col">Spend</th></tr></thead><tbody>{spend.categories.map(row=><tr key={row.id}><th scope="row">{row.id}</th><td>{pounds(row.amountMinor)}</td></tr>)}</tbody></table></div>
 <div><h3>Comparable productivity</h3><p>{benchmark.status==="suppressed"?"Insufficient comparable observations":`Illustrative median: ${benchmark.median} accepted units per hour; cohort size ${benchmark.sampleSize}.`}</p><p>Small cohorts are suppressed; no individual performance ranking or recommendation.</p></div>
 </section>;
}
