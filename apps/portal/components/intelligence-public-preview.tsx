"use client";

import Image from "next/image";
import { useState } from "react";
import styles from "./intelligence-sign-in.module.css";

/** Public illustrative views only: never request a private dataset or inference. */
export function IntelligencePublicPreview() {
  const [view, setView] = useState<"terminal" | "geography" | "nova">("terminal");
  const [scope, setScope] = useState<"world" | "uk">("world");
  const [follow, setFollow] = useState(false);
  return (
    <>
      <section id="platform" className={styles["previewSection"]}>
        <p className={styles["eyebrow"]}>02 / The workspace</p>
        <h2>One connected view.</h2>
        <p>Move from medicine identity to geography and evidence without losing the source behind each observation.</p>
        <fieldset className={styles["previewTabs"]}>
          <legend className={styles["srOnly"]}>Workspace preview</legend>
          <button type="button" aria-pressed={view === "terminal"} onClick={() => setView("terminal")}>Medicines Terminal</button>
          <button type="button" aria-pressed={view === "geography"} onClick={() => setView("geography")}>Geography</button>
          <button type="button" aria-pressed={view === "nova"} onClick={() => setView("nova")}>NOVA Research</button>
        </fieldset>
        <div key={view} className={styles["previewBody"]}>
          <p className={styles["previewLabel"]}>Interactive concept / No live data</p>
          {view === "terminal" ? (
            <div className={styles["previewGrid"]}>
              <div><h3>Apixaban</h3><p>Anticoagulant · Example presentation</p><dl><dt>Substance</dt><dd>Apixaban</dd><dt>Example presentation</dt><dd>5 mg tablet</dd><dt>Jurisdiction</dt><dd>United Kingdom</dd><dt>Verification</dt><dd>Pending</dd></dl></div>
              <div><h3>Evidence &amp; sources</h3><p>Source register — no accepted records represented.</p><dl><dt>NHSBSA</dt><dd>Acceptance required</dd><dt>ONS</dt><dd>Validation required</dd><dt>Regulatory evidence</dt><dd>Verification required</dd></dl></div>
            </div>
          ) : view === "geography" ? (
            <>
              <h3>Geographic intelligence</h3>
              <div className={styles["previewTabs"]}>
                <button type="button" aria-pressed={scope === "world"} onClick={() => setScope("world")}>Global</button>
                <button type="button" aria-pressed={scope === "uk"} onClick={() => setScope("uk")}>United Kingdom</button>
              </div>
              <div className={styles["previewGrid"]}>
                <div><Image unoptimized width={1480} height={760} src={scope === "world" ? "/assets/media/intelligence-v7/map-world.webp" : "/assets/media/intelligence-v7/map-uk.webp"} alt={scope === "world" ? "Historical satellite map of the world" : "Historical satellite map of the United Kingdom"} /><p>NASA Earth Observatory Blue Marble · Historical imagery</p></div>
                <div><h3>Illustrative trend</h3><svg viewBox="0 0 350 120" width="100%" role="img" aria-label="Synthetic trend illustration, not real medicine data"><path d="M24 25H324 M24 50H324 M24 75H324 M24 100H324" stroke="#42444b" fill="none"/><polyline points={scope === "world" ? "24,90 84,74 144,78 204,52 264,58 324,28" : "24,86 84,82 144,67 204,70 264,40 324,32"} fill="none" stroke="#8298ff" strokeWidth="2"/></svg><p>Synthetic demonstration indices only. No actual prescribing, demand or market observations.</p></div>
              </div>
            </>
          ) : (
            <div className={styles["previewGrid"]}>
              <div><h3>Ask. Follow the evidence.</h3><p>Example: What published evidence is available for Apixaban in the UK?</p><button type="button" className={styles["primaryAction"]} onClick={() => setFollow(true)}>Follow evidence pathway →</button></div>
              <div><h3>Evidence pathway</h3>{follow ? <><p>01 / Resolve medicine identity</p><p>02 / Locate published evidence</p><p>03 / Review source rights and limitations</p><p>Illustrative workflow. No AI response or evidence retrieval has been performed.</p></> : <p>Choose the example to see the intended research process.</p>}</div>
            </div>
          )}
          <p><a href="https://novapharmhealthcare.com/technology/#terminal">Explore the complete public Medicines Terminal demonstration</a></p>
        </div>
      </section>
      <section id="security" className={styles["previewSection"]}>
        <p className={styles["eyebrow"]}>03 / Trust by design</p>
        <h2>Built around trust.</h2>
        <div className={styles["trustGrid"]}><article><h3>Identity first.</h3><p>Managed authentication and separately verified workspace permissions.</p></article><article><h3>Evidence first.</h3><p>Source provenance, jurisdiction and limitations remain visible.</p></article><article><h3>Humans decide.</h3><p>Analytical tools support professional judgement, not clinical or commercial decisions.</p></article></div>
      </section>
    </>
  );
}
