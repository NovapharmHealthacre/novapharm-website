"use client";

import { useState } from "react";
import { initialDraft, type MarketingDraft, marketingModules, reviewPackage, validateDraft } from "../lib/marketing-foundation";

export function MarketingWorkspace() {
  const [draft, setDraft] = useState<MarketingDraft>(initialDraft);
  const [review, setReview] = useState("");
  const errors = validateDraft(draft);
  function edit(field: "title" | "subject" | "body" | "scheduledUtc", value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setReview("");
  }
  return <main className="workspace-main">
    <div className="workspace-content">
      <nav aria-label="Marketing navigation"><a href="/admin/dashboard/">Back to administrator workspace</a></nav>
      <header className="module-heading">
        <div><p className="eyebrow">NOVAPHARM / MARKETING</p><h1>Make every connection count.</h1>
          <p>Prepare permission-based campaigns. Live sending is disabled pending AWS approval and operational acceptance.</p></div>
      </header>
      <p className="module-notice">Draft workspace only. No customer records are loaded, no campaign is saved or scheduled, and no email is sent. Do not enter personal data.</p>
      <section aria-labelledby="marketing-modules">
        <h2 id="marketing-modules">Marketing workspaces</h2>
        <div className="distribution-employee-grid">
          {marketingModules.map(([name, description], index) => <article className="distribution-employee-card" key={name}>
            <p className="eyebrow">{index === 0 || index === 1 || index === 11 ? "DRAFT TOOLS" : "INTEGRATION REQUIRED"}</p>
            <h3>{name}</h3><p>{description}</p>
          </article>)}
        </div>
      </section>
      <section aria-labelledby="campaign-editor">
        <h2 id="campaign-editor">Campaign Manager / Email Studio</h2>
        <form onSubmit={(event) => { event.preventDefault(); if (!errors.length) setReview(JSON.stringify(reviewPackage(draft), null, 2)); }}>
          <p><label htmlFor="marketing-title">Campaign title</label></p>
          <input id="marketing-title" value={draft.title} maxLength={120} required onChange={(event) => edit("title", event.currentTarget.value)} />
          <p><label htmlFor="marketing-subject">Subject line</label></p>
          <input id="marketing-subject" value={draft.subject} maxLength={150} required onChange={(event) => edit("subject", event.currentTarget.value)} />
          <p><label htmlFor="marketing-body">Email body (plain text)</label></p>
          <textarea id="marketing-body" value={draft.body} rows={7} maxLength={10000} required onChange={(event) => edit("body", event.currentTarget.value)} />
          <p><label htmlFor="marketing-schedule">Proposed schedule in UTC (optional)</label></p>
          <input id="marketing-schedule" value={draft.scheduledUtc} placeholder="2026-12-15T10:00:00Z" onChange={(event) => edit("scheduledUtc", event.currentTarget.value)} />
          <p>Audience rule: explicit website marketing opt-in only. No audience is currently connected.</p>
          {errors.length ? <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul> : null}
          <button type="submit" disabled={errors.length !== 0}>Prepare review package</button>
        </form>
      </section>
      <section aria-labelledby="marketing-preview">
        <h2 id="marketing-preview">Email preview</h2>
        <article className="distribution-employee-card">
          <p className="eyebrow">NOVAPHARM HEALTHCARE</p><h3>{draft.subject || "Subject preview"}</h3>
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{draft.body}</p>
          <p>NovaPharm Healthcare Ltd · United Kingdom</p>
          <p>You are receiving this message because you opted in to marketing communications.</p>
          <p>Unsubscribe / Manage preferences / Privacy policy — preview placeholders, not functional links.</p>
        </article>
      </section>
      <section aria-labelledby="marketing-review">
        <h2 id="marketing-review">Approval Centre</h2>
        <p>Review packages are not approval records. Copy the generated package for internal review. It is not persisted, and cannot be sent.</p>
        {review ? <><label htmlFor="marketing-package">Review package</label><textarea id="marketing-package" readOnly value={review} rows={16} /></> : null}
        <p role="status">{review ? "Draft package prepared. Live sending remains disabled." : "No review package prepared."}</p>
      </section>
    </div>
  </main>;
}
