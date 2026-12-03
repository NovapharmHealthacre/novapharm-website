"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { intelligenceWorkspaceBySlug, intelligenceWorkspaceCatalogue, intelligenceWorkspaceGroups } from "../data/intelligence-workspaces";
import { isNovaMlWorkspaceSlug, novaMlWorkspaceCatalogue } from "../data/nova-ml-modules";
import type { MedicinesIntelligenceSubview } from "../data/routes";
import { gatewayJson, type PortalUser, professionalError } from "../lib/gateway";
import { formatIntelligenceOverviewMetric } from "../lib/intelligence-overview-metric.mjs";
import { observedTrendPoints } from "../lib/observed-chart-series";
import { AtlasV3Workspace } from "./atlas-v3-workspace";
import { ClinicalTrialsDiscovery } from "./clinical-trials-discovery";
import { CountrySourceCoverage } from "./country-source-coverage";
import { GovernedHealthcareMap } from "./governed-healthcare-map";
import styles from "./medicines-intelligence.module.css";
import { NovaMlWorkspace } from "./nova-ml-workspaces";
import { ObservedMedicineWorkspace } from "./observed-medicine-workspaces";
import { PharmaScopeBrand } from "./pharmascope-brand";
import { ProfessionalWorkspace } from "./professional-workspaces";
import { ScienceResearchWorkspace } from "./science-research-workspace";
import { SupplyResearchPreview } from "./supply-research-preview";
import { UsFdaEvidence } from "./us-fda-evidence";
import { UsFdaLabelDiscovery } from "./us-fda-label-discovery";

type Metric = Readonly<{ key: string; label: string; value: number; format?: string }>;
type Column = readonly [string, string, string?];
type DataSection = Readonly<{
  title: string;
  description?: string;
  columns: readonly Column[];
  rows: readonly Record<string, unknown>[];
  emptyState: string;
  source?: string;
}>;
type IntelligenceSnapshot = Readonly<{
  environment: string;
  dataState: string;
  dataFreshness: string;
  readOnly: boolean;
  metrics: readonly Metric[];
  sections: readonly DataSection[];
  notices: readonly string[];
}>;

type MedicineSearchResult = Readonly<{
  medicineId: string;
  canonicalName: string;
  presentationCode: string | null;
  productName: string | null;
  productCode: string | null;
  chemicalSubstance: string | null;
  chemicalSubstanceCode: string | null;
  identityStatus: "bnf_current_identity_only";
}>;

type SearchResponse = Readonly<{
  query: string;
  source: string;
  sourcePeriod: string | null;
  catalogueState: "current_repository_identities_present" | "no_current_repository_identities";
  demandFactsIncluded: false;
  results: readonly MedicineSearchResult[];
  pagination: Readonly<{ page: number; pageSize: number; totalRows: number; totalPages: number }>;
  dataFreshness: string | null;
}>;

type MedicineDetail = Readonly<{
  medicine: Readonly<{
    medicineId: string;
    canonicalName: string;
    medicineLevel: string;
    snomedCode: string | null;
    dmDStatus: string | null;
    supplierName: string | null;
    formulation: string | null;
    route: string | null;
    strength: string | null;
    unitOfMeasure: string | null;
    validFrom: string;
    validTo: string | null;
    sourceId: string;
    sourceLastSeenAt: string;
  }>;
  aliases: readonly Readonly<{ alias_type: string; alias_text: string }>[];
  codeHistory: readonly Readonly<{ code_system: string; code_value: string; code_level: string; valid_from: string; valid_to: string | null }>[];
  hierarchy: readonly Readonly<{ code: string; name: string; level: string; validFrom: string; validTo: string | null }>[];
  analyticalAvailability: Readonly<{ epd: boolean; pca: boolean; scmd: boolean; forecast: boolean }>;
  limitations: readonly string[];
  investigationPassport?: Readonly<{
    contract: "novapharm.intelligence.investigation-passport.v1";
    status: "investigation_only";
    decisionReady: false;
    snapshotFingerprintSha256: string;
    lenses: readonly Readonly<{ id: string; name: string; type: string; state: string; next: string; sourceRights: string; decisionUsable: boolean }>[];
    requiredBeforeDecision: readonly string[];
    limitations: readonly string[];
    researchPlan?: Readonly<{
      contract: "novapharm.intelligence.nova-investigation-plan.v1";
      status: "planning_only";
      executionAuthorized: false;
      decisionReady: false;
      steps: readonly Readonly<{
        id: string;
        type: "read_only_research_plan";
        toolBoundary: string;
        requiredProof: readonly string[];
        status: "not_authorised_to_execute";
        executionAuthorized: false;
        lenses: readonly Readonly<{ id: string; observedState: string }>[];
      }>[];
      hypotheses: readonly Readonly<{
        id: string;
        proposition: string;
        disconfirmingEvidence: string;
        epistemicStatus: "untested_hypothesis";
        evidenceAccepted: false;
      }>[];
    }>;
  }>;
}>;

type AnalyticsSummary = Readonly<{
  totalItems: number | null;
  totalQuantity: number | null;
  totalNic: number | null;
  totalActualCost: number | null;
  practiceCount: number | null;
  geographyCount: number | null;
  latestItemsPer1000: number | null;
  firstMonth: string | null;
  latestMonth: string | null;
  sourceCutoffAt: string | null;
}>;

type AnalyticsResponse = Readonly<{
  query: Readonly<{ dataset: "epd" | "pca"; metric: string; page: number; pageSize: number; sortBy: string; sortDirection: "asc" | "desc" }>;
  source: string;
  sourcePeriods: readonly string[];
  dataState: "accepted_facts" | "no_matching_facts" | "source_not_ingested";
  rows: readonly Record<string, unknown>[];
  series: readonly Record<string, unknown>[];
  summary?: AnalyticsSummary;
  breakdowns?: Readonly<{
    geographies: readonly Record<string, unknown>[];
    presentations: readonly Record<string, unknown>[];
    practices: readonly Record<string, unknown>[];
  }>;
  pagination: Readonly<{ page: number; pageSize: number; totalRows: number; totalPages: number }>;
  reconciliation: Readonly<{ applicable: boolean; tableTotal: number | null; seriesTotal: number | null; reconciles: boolean | null; seriesTruncated?: boolean }>;
  limitations: readonly string[];
  observedChange?: Readonly<{
    contract: "novapharm.intelligence.observed-medicine-change.v1";
    state: "observed_change_candidate_requires_review" | "insufficient_comparable_evidence";
    reason: string | null;
    decisionReady: false;
    methodology: string;
    limitations: readonly string[];
    observation: Readonly<{
      sourceId: string;
      dataset: string;
      metric: string;
      fromMonth: string;
      throughMonth: string;
      baselineValue: number;
      latestValue: number;
      absoluteChange: number;
      percentageChange: number | null;
      directionalLabel: string;
    }> | null;
  }>;
}>;

type NearbyResponse = Readonly<{
  query: Readonly<{ postcode: string; radiusKm: number; period: string | null; limit: number }>;
  origin: Readonly<{ postcode: string; latitude: number; longitude: number; sourceId: string }>;
  pharmacies: readonly Record<string, unknown>[];
  practices: readonly Record<string, unknown>[];
  resultCounts: Readonly<{ pharmacies: number; practices: number }>;
  truncated: boolean;
  source: string;
  limitations: readonly string[];
}>;

type AnalyticsFilters = Readonly<{
  dataset: "epd" | "pca";
  metric: string;
  sortBy: string;
  sortDirection: string;
  startMonth: string;
  endMonth: string;
  region: string;
  icb: string;
  practiceCode: string;
  postcode: string;
  supplier: string;
}>;

type MedicinesIntelligenceProps = Readonly<{
  loading: boolean;
  onLogout: () => Promise<void>;
  onRefresh: () => Promise<void>;
  parentStatus: string;
  snapshot: IntelligenceSnapshot;
  subview: MedicinesIntelligenceSubview | undefined;
  user: PortalUser;
}>;

const baseRoute = "/portal/executive-platform/medicines-intelligence/";
const novaMlBaseRoute = "/portal/executive-platform/nova-ml/";
// Show exactly the 22 canonical decision/research workspaces; legacy deep links remain authorised.
const navigationGroups = [
  ...intelligenceWorkspaceGroups.map((group) => ({
    label: group,
    items: intelligenceWorkspaceCatalogue.filter((workspace) => workspace.group === group).map((workspace) => [workspace.slug, workspace.title, `${baseRoute}${workspace.slug}/`] as const),
  })),
  { label: "Nova ML & interpretability", items: novaMlWorkspaceCatalogue.map((module) => [module.slug, module.title, `${novaMlBaseRoute}${module.slug}/`] as const) },
  { label: "Scientific research", items: [["science-lab", "Science research", `${baseRoute}science-lab/`] as const] },
];

const emptyFilters: AnalyticsFilters = {
  dataset: "epd",
  metric: "items",
  sortBy: "month_key",
  sortDirection: "desc",
  startMonth: "",
  endMonth: "",
  region: "",
  icb: "",
  practiceCode: "",
  postcode: "",
  supplier: "",
};

const emptyAnalyticsSummary: AnalyticsSummary = {
  totalItems: null,
  totalQuantity: null,
  totalNic: null,
  totalActualCost: null,
  practiceCount: null,
  geographyCount: null,
  latestItemsPer1000: null,
  firstMonth: null,
  latestMonth: null,
  sourceCutoffAt: null,
};

const epdColumns = [
  ["month_key", "Month"], ["canonical_name", "Medicine"], ["practice_code", "Practice code"],
  ["practice_name", "Practice"], ["practice_postcode", "Practice postcode"], ["icb_name", "ICB"],
  ["region_name", "Region"], ["items", "Items", "number"], ["quantity", "Quantity", "number"],
  ["nic", "NIC", "number"], ["actual_cost", "Actual cost", "money"], ["registered_population", "Registered population", "number"],
  ["metric_value", "Selected metric", "number"],
] as const;

const pcaColumns = [
  ["month_key", "Month"], ["canonical_name", "Medicine"], ["geography_type", "Geography type"],
  ["geography_code", "Geography code"], ["geography_name", "Geography"], ["items", "Items", "number"],
  ["quantity", "Quantity", "number"], ["nic", "NIC", "number"], ["actual_cost", "Actual cost", "money"],
  ["metric_value", "Selected metric", "number"],
] as const;

function display(value: unknown, type = ""): string {
  if (value === null || value === undefined || value === "") return "Not recorded";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (type === "money") return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 2 }).format(value);
    return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
  }
  return String(value).replaceAll("_", " ");
}

function section(snapshot: IntelligenceSnapshot, title: string): DataSection | null {
  return snapshot.sections.find((entry) => entry.title === title) ?? null;
}

function sectionValue(data: DataSection | null, rowName: string): number {
  const row = data?.rows.find((entry) => String(entry["evidence_state"] ?? entry["capability"] ?? "") === rowName);
  return Number(row?.["records"] ?? 0);
}

function metricValue(snapshot: IntelligenceSnapshot, key: string): number {
  return Number(snapshot.metrics.find((metric) => metric.key === key)?.value ?? 0);
}

function sourceStateLabel(dataState: string): string {
  if (dataState === "synthetic") return "Synthetic validation data";
  if (dataState === "authoritative_non_production_validation") return "Authoritative non-production validation evidence";
  if (dataState === "governed_sources_not_loaded") return "No governed intelligence data loaded";
  return display(dataState);
}

function activeDataStateLabel(snapshotState: string, analytics: AnalyticsResponse | null): string {
  if (analytics?.dataState === "accepted_facts") return "Accepted analytical facts loaded";
  if (analytics?.dataState === "no_matching_facts") return "No accepted facts matched the active filters";
  if (analytics?.dataState === "source_not_ingested") return "Selected source not ingested";
  return sourceStateLabel(snapshotState);
}

function updatedLabel(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "Update time not recorded" : `Updated ${date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`;
}

function formSearchParams(filters: AnalyticsFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value.trim()) params.set(key, value.trim());
  return params;
}

function EvidenceTable({ compact = false, data, headingLevel = 2 }: Readonly<{ compact?: boolean; data: DataSection | null; headingLevel?: 2 | 3 }>) {
  if (!data) return <p className={`${styles.empty} intelligence-empty`}>The governed evidence view is not available.</p>;
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return <section className={`${styles.tablePanel} ${compact ? styles.compactTablePanel : ""} intelligence-table-section`}>
    <header className={styles.panelHeader}>
      <div><Heading>{data.title}</Heading>{data.description ? <p>{data.description}</p> : null}</div>
      <p>{data.source ?? "Governed source"}</p>
    </header>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users must be able to scroll wide evidence tables. */}
    <section className={`${styles.tableRegion} intelligence-table-region`} tabIndex={0} aria-label={`${data.title}, scrollable table`}>
      <table><thead><tr>{data.columns.map(([key, label, type]) => <th scope="col" key={key} data-numeric={type === "number" || type === "money"}>{label}</th>)}</tr></thead>
        <tbody>{data.rows.length ? data.rows.map((row) => <tr key={data.columns.map(([key]) => String(row[key] ?? "")).join("|")}>{data.columns.map(([key, label, type]) => <td key={key} data-label={label} data-numeric={type === "number" || type === "money"} data-state={type === "status" ? String(row[key] ?? "unknown") : undefined}>{display(row[key], type)}</td>)}</tr>) : <tr><td className={styles.emptyCell} colSpan={Math.max(data.columns.length, 1)}>{data.emptyState}</td></tr>}</tbody>
      </table>
    </section>
  </section>;
}

function UnavailableEvidence({ title, statement, requirements }: Readonly<{ title: string; statement: string; requirements: readonly string[] }>) {
  return <section className={`${styles.unavailable} intelligence-unavailable`} aria-labelledby={`unavailable-${title.toLowerCase().replaceAll(" ", "-")}`}>
    <p className={styles.stateLabel}>Not yet evidenced</p>
    <h1 id={`unavailable-${title.toLowerCase().replaceAll(" ", "-")}`}>{title}</h1>
    <p>{statement}</p>
    <h3>Required before this view can operate</h3>
    <ul>{requirements.map((requirement) => <li key={requirement}>{requirement}</li>)}</ul>
  </section>;
}

function MetricPanel({ label, value, context, kind = "number" }: Readonly<{ label: string; value: number | null; context: string; kind?: "number" | "money" | "decimal" }>) {
  let formatted = "Not available";
  if (value !== null) {
    if (kind === "money") formatted = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(value);
    else formatted = new Intl.NumberFormat("en-GB", { maximumFractionDigits: kind === "decimal" ? 1 : 0 }).format(value);
  }
  return <article className={styles.metricPanel} data-available={value !== null}>
    <span>{label}</span><strong>{formatted}</strong><small>{context}</small>
  </article>;
}

function TrendChart({ metric, rows, source }: Readonly<{ metric: string; rows: readonly Record<string, unknown>[]; source: string }>) {
  const displayValue = (value: number) => metric === "nic" || metric === "actual_cost"
    ? new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 2 }).format(value)
    : new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
  const titleId = useId();
  const descriptionId = useId();
  const points = observedTrendPoints(rows);
  if (!points.length) return <div className={styles.designedEmpty}><strong>No accepted trend is available</strong><p>Complete a governed non-sample source ingest, then run a medicine query.</p></div>;
  if (points.length === 1) return <div className={styles.designedEmpty}><strong>One accepted period is available</strong><p>{points[0]?.label}: {displayValue(points[0]?.value ?? 0)} {display(metric).toLocaleLowerCase("en-GB")}. A trend requires at least two accepted periods.</p><p>Source: {source}. Forecasts are not inferred from one observed period.</p></div>;
  const width = 640;
  const height = 220;
  const inset = 24;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 1);
  const polyline = points.map((point, index) => {
    const x = inset + (index / Math.max(points.length - 1, 1)) * (width - inset * 2);
    const y = height - inset - ((point.value - min) / range) * (height - inset * 2);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ");
  return <figure className={styles.trendFigure}>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${titleId} ${descriptionId}`}>
      <title id={titleId}>Accepted monthly {display(metric)} trend</title>
      <desc id={descriptionId}>The series runs from {points[0]?.label} to {points.at(-1)?.label}, based only on accepted governed facts. Exact values are available in the adjacent table.</desc>
      <line x1={inset} x2={width - inset} y1={height - inset} y2={height - inset} className={styles.chartAxis} />
      <line x1={inset} x2={width - inset} y1={height / 2} y2={height / 2} className={styles.chartGrid} />
      <polyline points={polyline} className={styles.chartLine} />
    </svg>
    <figcaption><span>{points[0]?.label} to {points.at(-1)?.label}</span><span>Observed {display(metric)} range: {displayValue(min)} to {displayValue(max)}</span><span>Source: {source}</span></figcaption>
    <details className={styles.advancedFilters}>
      <summary>View {points.length} accepted monthly values in a table</summary>
      <div className={styles.tableRegion}>
        <table aria-label={`Accepted monthly ${display(metric)} data from ${source}`}>
          <thead><tr><th scope="col">Reporting month</th><th scope="col">{display(metric)}</th></tr></thead>
          <tbody>{points.map((point) => <tr key={point.label}><th scope="row">{point.label}</th><td>{displayValue(point.value)}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </figure>;
}

function MedicineIdentity({ detail, headingLevel = 1 }: Readonly<{ detail: MedicineDetail; headingLevel?: 1 | 2 }>) {
  const medicine = detail.medicine;
  const identityCodes = detail.codeHistory.slice(0, 4);
  const hierarchy = detail.hierarchy.slice(0, 5);
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return <header className={styles.medicineIdentity}>
    <p className={styles.breadcrumb}>Medicine search / Current BNF identity</p>
    <div className={styles.identityTitle}><div><Heading>{medicine.canonicalName}</Heading><p>{medicine.formulation || medicine.route || "Presentation-level identity from the current governed BNF source."}</p></div><span>Identity verified in repository</span></div>
    <dl className={styles.identityCodes}>
      <div><dt>Identity level</dt><dd>{display(medicine.medicineLevel)}</dd></div>
      <div><dt>SNOMED CT</dt><dd>{display(medicine.snomedCode)}</dd></div>
      <div><dt>dm+d mapping</dt><dd>{display(medicine.dmDStatus)}</dd></div>
      <div><dt>Valid from</dt><dd>{display(medicine.validFrom)}</dd></div>
      {identityCodes.map((code) => <div key={`${code.code_system}-${code.code_value}`}><dt>{display(code.code_system)}</dt><dd>{code.code_value}</dd></div>)}
    </dl>
    {hierarchy.length ? <section className={styles.identityHierarchy} aria-labelledby="medicine-hierarchy-title">
      <h3 id="medicine-hierarchy-title">Current BNF hierarchy</h3>
      <ol>{hierarchy.map((node) => <li key={`${node.level}-${node.code}`}><span>{display(node.level)}</span><strong>{node.name}</strong><code>{node.code}</code></li>)}</ol>
    </section> : null}
  </header>;
}

function GovernedEvidenceExtensions() {
  return <details className={styles.evidenceExtensions}>
    <summary>Regulatory, patent and SPC evidence</summary>
    <div>
      <section>
        <span>Regulatory documents</span>
        <strong>Authority not connected</strong>
        <p>No SmPC, PIL, assessment report or regulatory document is displayed until its issuing authority, version and effective date are governed.</p>
      </section>
      <section>
        <span>Patent and SPC intelligence</span>
        <strong>Legal interpretation not activated</strong>
        <p>No patent status, expiry date, freedom-to-operate conclusion or market-entry recommendation is inferred from an identity record.</p>
      </section>
    </div>
  </details>;
}

function AnalyticsDashboard({ analytics, detail }: Readonly<{ analytics: AnalyticsResponse | null; detail: MedicineDetail | null }>) {
  const summary = analytics?.summary ?? emptyAnalyticsSummary;
  const breakdowns = analytics?.breakdowns ?? { geographies: [], presentations: [], practices: [] };
  const period = summary.firstMonth && summary.latestMonth ? `${summary.firstMonth} to ${summary.latestMonth}` : "Run a governed query";
  const metricName = analytics?.query.metric ?? "items";
  const geographySection: DataSection = {
    title: "Top geographies",
    columns: [["name", "Geography"], ["items", "Items", "number"], ["selected_metric", "Selected metric", "number"]],
    rows: breakdowns.geographies,
    emptyState: "No accepted geographic breakdown is available for the active filters.",
    source: analytics?.source ?? "Governed geography aggregation",
  };
  const presentationSection: DataSection = {
    title: "Top presentations",
    columns: [["canonical_name", "Presentation"], ["items", "Items", "number"], ["selected_metric", "Selected metric", "number"]],
    rows: breakdowns.presentations,
    emptyState: "No accepted presentation breakdown is available for the active filters.",
    source: analytics?.source ?? "Governed medicine identity layer",
  };
  const practiceSection: DataSection = {
    title: "Top practices",
    columns: [["practice_name", "Practice"], ["practice_code", "ODS code"], ["icb_name", "ICB"], ["items", "Items", "number"], ["selected_metric", "Selected metric", "number"]],
    rows: breakdowns.practices,
    emptyState: "No accepted practice breakdown is available for the active filters.",
    source: analytics?.source ?? "English Prescribing Dataset",
  };
  const rawSection: DataSection | null = analytics ? {
    title: "Accepted analytical rows",
    description: `${analytics.pagination.totalRows.toLocaleString("en-GB")} rows matched. Page ${analytics.pagination.page.toLocaleString("en-GB")} of ${Math.max(analytics.pagination.totalPages, 1).toLocaleString("en-GB")}. Server-sorted by ${analytics.query.sortBy.replaceAll("_", " ")} (${analytics.query.sortDirection}).`,
    columns: analytics.query.dataset === "epd" ? epdColumns : pcaColumns,
    rows: analytics.rows,
    emptyState: analytics.dataState === "source_not_ingested" ? "This source has not completed a governed non-sample ingest." : "No accepted facts matched every active filter.",
    source: analytics.source,
  } : null;
  return <>
    <section className={styles.metricGrid} aria-label="Medicine intelligence metrics">
      <MetricPanel label="Total items" value={summary.totalItems} context={period} />
      <MetricPanel label="Actual cost" value={summary.totalActualCost} context={period} kind="money" />
      <MetricPanel label="Number of practices" value={summary.practiceCount} context={analytics?.query.dataset === "epd" ? "Matched practices" : "Not applicable to PCA"} />
      <MetricPanel label="Items / 1,000 patients" value={summary.latestItemsPer1000} context={summary.latestMonth ? `Latest accepted month ${summary.latestMonth}` : "Registered-population denominator required"} kind="decimal" />
    </section>
    {analytics?.observedChange ? <section className={styles.analysisPanel} aria-labelledby="medicine-observed-change-title">
      <header className={styles.analysisHeader}><h3 id="medicine-observed-change-title">What changed in the observed record?</h3><span>Source-backed, not a forecast</span></header>
      {analytics.observedChange.observation ? <>
        <p><strong>{analytics.observedChange.observation.directionalLabel}</strong> from {analytics.observedChange.observation.fromMonth} to {analytics.observedChange.observation.throughMonth} in the selected {display(analytics.observedChange.observation.metric)} series.</p>
        <dl className={styles.identityCodes}>
          <div><dt>First month</dt><dd>{display(analytics.observedChange.observation.baselineValue, "number")}</dd></div>
          <div><dt>Last month</dt><dd>{display(analytics.observedChange.observation.latestValue, "number")}</dd></div>
          <div><dt>Absolute difference</dt><dd>{display(analytics.observedChange.observation.absoluteChange, "number")}</dd></div>
          <div><dt>Change relative to first</dt><dd>{analytics.observedChange.observation.percentageChange === null ? "Undefined: zero baseline" : `${display(analytics.observedChange.observation.percentageChange, "number")}%`}</dd></div>
        </dl>
        <p className={styles.sourceLine}>{analytics.observedChange.observation.sourceId}. Three consecutive periods, selected query filters. Review comparability, revisions and data rights before using this finding.</p>
      </> : <div className={styles.designedEmpty}><strong>Not enough comparable observations</strong><p>{display(analytics.observedChange.reason)}. No signal has been inferred.</p></div>}
      <p className={styles.sourceLine}>No causal conclusion, shortage, obtainable sales, forecast or commercial recommendation is asserted.</p>
    </section> : null}
    <section className={styles.analysisGrid}>
      <section className={styles.analysisPanel}>
        <header className={styles.analysisHeader}><h3>Prescribing trend</h3><span>{display(metricName)}</span></header>
        <TrendChart metric={metricName} rows={analytics?.series ?? []} source={analytics?.source ?? "Source not ingested"} />
        <p className={styles.sourceLine}>{analytics?.source ?? "English Prescribing Dataset source not ingested"}</p>
      </section>
      <section className={styles.analysisPanel}>
        <header className={styles.analysisHeader}><h3>Forecast</h3><span>Evidence gated</span></header>
        <div className={styles.designedEmpty}><strong>Authoritative history required</strong><p>Forecast unavailable until sufficient authoritative history, leakage-safe training, backtesting and uncertainty intervals have been accepted.</p></div>
      </section>
      <section className={styles.analysisPanel}>
        <header className={styles.analysisHeader}><h3>Geographic spread</h3><span>{summary.geographyCount === null ? "Not loaded" : `${summary.geographyCount} geographies`}</span></header>
        {breakdowns.geographies.length ? <div className={styles.geographyRanks}>{breakdowns.geographies.slice(0, 6).map((row, index) => <div key={String(row["code"] ?? row["name"] ?? index)}><span>{index + 1}</span><strong>{display(row["name"])}</strong><b>{display(row["selected_metric"])}</b></div>)}</div> : <div className={styles.designedEmpty}><strong>Interactive map not yet activated</strong><p>Period-aware polygons and accepted aggregations must be available through the protected API. No map image or inferred geography is substituted.</p></div>}
      </section>
    </section>
    <section className={styles.breakdownGrid}>
      <EvidenceTable compact data={geographySection} headingLevel={3} />
      <EvidenceTable compact data={presentationSection} headingLevel={3} />
      <EvidenceTable compact data={practiceSection} headingLevel={3} />
    </section>
    <section className={styles.opportunityPanel}>
      <header className={styles.analysisHeader}><h3>High opportunity pharmacies near high prescribing areas</h3><span>Not scored</span></header>
      <div className={styles.designedEmpty}><strong>No medicine-to-pharmacy ranking is displayed</strong><p>Accepted demand, distance, transparent score components, customer evidence and commercial approval are all required. Nearby prescribing would be labelled local prescribing demand, never items dispensed.</p></div>
    </section>
    <GovernedEvidenceExtensions />
    {rawSection ? <EvidenceTable data={rawSection} /> : null}
    {analytics ? <section className={styles.interpretation}><h3>Interpretation boundary</h3><ul>{analytics.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul></section> : null}
    {!detail ? <p className={styles.srOnly}>No medicine is selected.</p> : null}
  </>;
}

function NearbyOrganisations() {
  const postcodeId = useId();
  const [response, setResponse] = useState<NearbyResponse | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus("Locating governed organisation records from postcode-centroid evidence.");
    try {
      const params = new URLSearchParams();
      for (const [key, value] of new FormData(event.currentTarget).entries()) {
        const text = String(value).trim();
        if (text) params.set(key, text);
      }
      const next = await gatewayJson<NearbyResponse>(`enterprise/medicines/nearby?${params.toString()}`);
      setResponse(next);
      setStatus(`${next.resultCounts.pharmacies.toLocaleString("en-GB")} pharmacies and ${next.resultCounts.practices.toLocaleString("en-GB")} practices fall within the selected radius.`);
    } catch (error) {
      setResponse(null);
      setStatus(professionalError(error));
    } finally {
      setBusy(false);
    }
  }

  const pharmacyRows = response?.pharmacies.map((row) => ({ ...row, verified_business_email: Number(row["verified_business_email"]) === 1 ? "Verified in source evidence" : "Not verified" })) ?? [];
  const pharmacySection: DataSection | null = response ? {
    title: "Nearby pharmacies", description: `Within ${response.query.radiusKm} km of ${response.origin.postcode}.`,
    columns: [["trading_name", "Pharmacy"], ["postcode_normalised", "Postcode"], ["country", "Nation"], ["distance_km", "Distance km", "number"], ["verified_business_email", "Business-email evidence"]],
    rows: pharmacyRows, emptyState: "No governed pharmacy record falls within this radius.", source: response.source,
  } : null;
  const practiceSection: DataSection | null = response ? {
    title: "Nearby practices", description: `Within ${response.query.radiusKm} km of ${response.origin.postcode}.`,
    columns: [["practice_name", "Practice"], ["practice_code", "Practice code"], ["distance_km", "Distance km", "number"], ["population_period", "Population period"], ["registered_population", "Registered population", "number"]],
    rows: response.practices, emptyState: "No governed practice record falls within this radius.", source: response.source,
  } : null;

  return <section className={`${styles.routeWorkspace} intelligence-query`} aria-labelledby="nearby-organisations-title">
    <header><p className={styles.stateLabel}>Period-aware postcode geography</p><h1 id="nearby-organisations-title">Nearby healthcare organisations</h1><p>Locate governed pharmacy and practice records by straight-line distance between postcode centroids. This does not establish dispensing behaviour, patient residence or travel time.</p></header>
    <form onSubmit={submit} className={styles.nearbyForm}><div className={styles.fieldGrid}>
      <label htmlFor={postcodeId}>UK postcode<input id={postcodeId} name="postcode" type="text" maxLength={12} autoComplete="postal-code" required /></label>
      <label>Radius<select name="radiusKm" defaultValue="5"><option value="1">1 km</option><option value="3">3 km</option><option value="5">5 km</option><option value="10">10 km</option></select></label>
      <label>Historical month<input name="period" type="month" /></label>
    </div><button type="submit" disabled={busy}>{busy ? "Locating" : "Find organisations"}</button></form>
    <p className={`${styles.liveStatus} medicine-search-status`} role="status" aria-live="polite">{status}</p>
    {response?.truncated ? <p className={styles.advisory}>The response reached its governed result limit. Narrow the radius before drawing conclusions.</p> : null}
    {response ? <GovernedHealthcareMap origin={response.origin} pharmacies={response.pharmacies} practices={response.practices} radiusKm={response.query.radiusKm} /> : null}
    {pharmacySection ? <EvidenceTable data={pharmacySection} /> : null}
    {practiceSection ? <EvidenceTable data={practiceSection} /> : null}
    {response ? <section className={styles.interpretation}><h3>Interpretation boundary</h3><ul>{response.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul></section> : null}
  </section>;
}

function FilterRail({ analytics, busy, detail, filters, onChange, onReset, onRun }: Readonly<{
  analytics: AnalyticsResponse | null;
  busy: boolean;
  detail: MedicineDetail | null;
  filters: AnalyticsFilters;
  onChange: (key: keyof AnalyticsFilters, value: string) => void;
  onReset: () => void;
  onRun: () => void;
}>) {
  return <section className={`${styles.filterSection} intelligence-query`} aria-labelledby="medicine-analytics-title">
    <header><div><h2 id="medicine-analytics-title">Examine accepted facts</h2><p>Every metric, table and chart consumes this active filter state.</p></div><button type="button" onClick={onReset} disabled={busy}>Clear</button></header>
    <fieldset disabled={busy || !detail}><legend className={styles.srOnly}>Core medicine intelligence filters</legend>
      <label>Dataset<select name="dataset" value={filters.dataset} onChange={(event) => onChange("dataset", event.currentTarget.value)}><option value="epd">English prescribing</option><option value="pca">Community dispensing</option></select></label>
      <label>Measure<select name="metric" value={filters.metric} onChange={(event) => onChange("metric", event.currentTarget.value)}><option value="items">Items</option><option value="quantity">Quantity</option><option value="nic">Net ingredient cost</option><option value="actual_cost">Actual cost</option>{filters.dataset === "epd" ? <option value="items_per_1000">Items per 1,000 patients</option> : null}</select></label>
      <div className={styles.dateFields}>
        <label>Table order<select name="sortBy" value={filters.sortBy} onChange={(event) => onChange("sortBy", event.currentTarget.value)}><option value="month_key">Month</option><option value="canonical_name">Medicine name</option><option value="metric_value">Selected metric</option><option value="items">Items</option><option value="quantity">Quantity</option><option value="nic">Net ingredient cost</option><option value="actual_cost">Actual cost</option></select></label>
        <label>Sort direction<select name="sortDirection" value={filters.sortDirection} onChange={(event) => onChange("sortDirection", event.currentTarget.value)}><option value="desc">High to low / newest first</option><option value="asc">Low to high / oldest first</option></select></label>
      </div>
      <div className={styles.dateFields}><label>Start month<input name="startMonth" type="month" value={filters.startMonth} onChange={(event) => onChange("startMonth", event.currentTarget.value)} /></label><label>End month<input name="endMonth" type="month" value={filters.endMonth} onChange={(event) => onChange("endMonth", event.currentTarget.value)} /></label></div>
      <details className={`${styles.advancedFilters} intelligence-filter-disclosure`}><summary>Filters</summary><div>
        <label>Region<input name="region" type="text" maxLength={160} autoComplete="off" value={filters.region} onChange={(event) => onChange("region", event.currentTarget.value)} /></label>
        <label>ICB<input name="icb" type="text" maxLength={160} autoComplete="off" value={filters.icb} onChange={(event) => onChange("icb", event.currentTarget.value)} /></label>
        <label>Practice code<input name="practiceCode" type="text" maxLength={32} autoCapitalize="characters" disabled={filters.dataset === "pca"} value={filters.practiceCode} onChange={(event) => onChange("practiceCode", event.currentTarget.value)} /></label>
        <label>Practice postcode<input name="postcode" type="text" maxLength={12} autoComplete="postal-code" disabled={filters.dataset === "pca"} value={filters.postcode} onChange={(event) => onChange("postcode", event.currentTarget.value)} /></label>
        <label>Supplier<input name="supplier" type="text" maxLength={240} autoComplete="organization" value={filters.supplier} onChange={(event) => onChange("supplier", event.currentTarget.value)} /></label>
      </div></details>
    </fieldset>
    <div className="intelligence-query-actions"><button className={styles.applyButton} type="button" disabled={busy || !detail} onClick={onRun}>{busy ? "Loading accepted facts" : "Run governed query"}</button><button type="button" disabled={busy} onClick={onReset}>Reset filters</button></div>
    {!detail ? <p className={styles.filterHint}>Select a medicine identity before running analytics.</p> : null}
    {analytics ? <dl className={styles.queryLedger}><div><dt>Data state</dt><dd>{display(analytics.dataState)}</dd></div><div><dt>Matched rows</dt><dd>{display(analytics.pagination.totalRows)}</dd></div><div><dt>Reconciled</dt><dd>{analytics.reconciliation.applicable ? display(analytics.reconciliation.reconciles) : "Not applicable"}</dd></div></dl> : null}
  </section>;
}

function ContextRail({ analytics, busy, detail, filters, onChange, onReset, onRun, snapshot }: Readonly<{
  analytics: AnalyticsResponse | null;
  busy: boolean;
  detail: MedicineDetail | null;
  filters: AnalyticsFilters;
  onChange: (key: keyof AnalyticsFilters, value: string) => void;
  onReset: () => void;
  onRun: () => void;
  snapshot: IntelligenceSnapshot;
}>) {
  const contact = section(snapshot, "Pharmacy contact evidence");
  const sources = section(snapshot, "Data sources and quality");
  const totalPharmacies = metricValue(snapshot, "pharmacies");
  const verified = sectionValue(contact, "Verified public non-NHS business email");
  const actioned = sectionValue(contact, "Research actioned, no new evidence");
  const customers = sectionValue(contact, "Linked customer");
  const prospects = sectionValue(contact, "Linked prospect");
  const marketingEligible = sectionValue(contact, "Marketing eligible");
  return <>
    <FilterRail analytics={analytics} busy={busy} detail={detail} filters={filters} onChange={onChange} onReset={onReset} onRun={onRun} />
    <section className={styles.railSection}><header><h2>Pharmacy contact evidence</h2><span>Not opportunity scoring</span></header><dl className={styles.railMetrics}>
      <div><dt>Total pharmacy records</dt><dd>{totalPharmacies.toLocaleString("en-GB")}</dd></div>
      <div><dt>Verified public business email</dt><dd>{verified.toLocaleString("en-GB")}</dd></div>
      <div><dt>Research actioned, no new evidence</dt><dd>{actioned.toLocaleString("en-GB")}</dd></div>
      <div><dt>Linked customers</dt><dd>{customers.toLocaleString("en-GB")}</dd></div>
      <div><dt>Linked prospects</dt><dd>{prospects.toLocaleString("en-GB")}</dd></div>
      <div><dt>Marketing eligible</dt><dd>{marketingEligible.toLocaleString("en-GB")}</dd></div>
    </dl><p>Verified contact evidence is not automatic marketing permission. Blank values remain blank until new evidence is approved.</p></section>
    <section className={styles.railSection}><header><h2>Top growth ICBs</h2><span>Not computed</span></header><div className={styles.designedEmpty}><strong>No accepted growth ranking</strong><p>National longitudinal prescribing facts have not completed the required governed backfill.</p></div></section>
    <section className={styles.railSection}><header><h2>Data & methodology</h2><span>Source truth</span></header>{sources?.rows.length ? <dl className={styles.methodology}>{sources.rows.slice(0, 5).map((row) => <div key={String(row["dataset_name"])}><dt>{display(row["dataset_name"])}</dt><dd>{display(row["status"])}</dd></div>)}</dl> : <p>No governed source-health rows are available.</p>}<p>Validation samples can never contribute to accepted analytics, maps, forecasts or commercial scores.</p></section>
    <section className={styles.railSection}><header><h2>AI analyst</h2><span>Governed query boundary</span></header><p>Contextual questions will resolve entities, execute deterministic queries and explain validated outputs. Numerical answers are unavailable until the relevant source and model evidence exists.</p></section>
  </>;
}

function MedicineInvestigationPassport({ passport }: Readonly<{ passport: NonNullable<MedicineDetail["investigationPassport"]> }>) {
  return <section className={styles.tablePanel} aria-labelledby="medicine-investigation-passport-title">
    <header className={styles.panelHeader}>
      <div><h2 id="medicine-investigation-passport-title">Medicine Investigation Passport</h2><p>One identity. Twelve evidence lenses. A transparent path from known facts to accountable decisions.</p></div>
      <p>Investigation only</p>
    </header>
    <p className={styles.empty}>Source licences, jurisdictional equivalence, model validity and decision permission must be verified before use. This view makes no medical or commercial recommendation.</p>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users must be able to scroll wide evidence tables. */}
    <section className={styles.tableRegion} tabIndex={0} aria-label="Investigation passport evidence coverage, scrollable table">
      <table>
        <thead><tr><th scope="col">Perspective</th><th scope="col">Evidence type</th><th scope="col">Current state</th><th scope="col">Required next verification</th></tr></thead>
        <tbody>{passport.lenses.map(lens => <tr key={lens.id}>
          <th scope="row">{lens.name}</th><td>{display(lens.type)}</td><td>{display(lens.state)}</td><td>{lens.next}</td>
        </tr>)}</tbody>
      </table>
    </section>
    {passport.researchPlan?.status === "planning_only" && passport.researchPlan.executionAuthorized === false && passport.researchPlan.decisionReady === false ? (
      <details>
        <summary>Scientific research plan: seven stages and testable hypotheses</summary>
        <p className={styles.empty}>A proposed research sequence, not an autonomous AI run or approved market conclusion. Every step remains blocked until separate server-side authorisation and evidence checks.</p>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard navigation is required for the scrollable research stages table. */}
        <section className={styles.tableRegion} tabIndex={0} aria-label="NOVA proposed research stages, scrollable table">
          <table>
            <thead><tr><th scope="col">Investigation stage</th><th scope="col">Required verification</th><th scope="col">Execution</th></tr></thead>
            <tbody>{passport.researchPlan.steps.map(step => <tr key={step.id}>
              <th scope="row">{display(step.id)}</th>
              <td>{step.requiredProof.join("; ")}</td>
              <td>Not authorised</td>
            </tr>)}</tbody>
          </table>
        </section>
        <h3>Research hypotheses to test, not established findings</h3>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard navigation is required for the scrollable research hypotheses table. */}
        <section className={styles.tableRegion} tabIndex={0} aria-label="NOVA falsifiable research hypotheses, scrollable table">
          <table>
            <thead><tr><th scope="col">Hypothesis</th><th scope="col">Proposition</th><th scope="col">What could disprove it</th></tr></thead>
            <tbody>{passport.researchPlan.hypotheses.map(hypothesis => <tr key={hypothesis.id}>
              <th scope="row">{hypothesis.id}</th><td>{hypothesis.proposition}</td><td>{hypothesis.disconfirmingEvidence}</td>
            </tr>)}</tbody>
          </table>
        </section>
      </details>
    ) : null}
    <p className={styles.empty}>Decision blocked pending rights, reconciled source data and authorised human review. Fingerprint tracks this snapshot only; it is not publisher attestation.</p>
  </section>;
}

function PlatformOverview({ analytics, detail, headingLevel = 1, snapshot }: Readonly<{ analytics: AnalyticsResponse | null; detail: MedicineDetail | null; headingLevel?: 1 | 2; snapshot: IntelligenceSnapshot }>) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return <>
    {detail ? <MedicineIdentity detail={detail} headingLevel={headingLevel} /> : <header className={styles.emptySubject}><p className={styles.breadcrumb}>Medicines Intelligence / Governed workspace</p><Heading>Search a medicine</Heading><p>Explore medicine identity, observed markets and source-backed evidence in one governed workspace. Every claim remains attributable; unreported metrics are marked unavailable, not zero.</p><dl><div><dt>Medicine identities</dt><dd>{formatIntelligenceOverviewMetric(snapshot, "medicines")}</dd></div><div><dt>Pharmacy records</dt><dd>{formatIntelligenceOverviewMetric(snapshot, "pharmacies")}</dd></div><div><dt>Population-linked practices</dt><dd>{formatIntelligenceOverviewMetric(snapshot, "population-linked-practices")}</dd></div></dl></header>}
    {detail?.investigationPassport ? <MedicineInvestigationPassport passport={detail.investigationPassport} /> : null}
    <AnalyticsDashboard analytics={analytics} detail={detail} />
  </>;
}

export function MedicinesIntelligence({ loading, onLogout, onRefresh, parentStatus, snapshot, subview, user }: MedicinesIntelligenceProps) {
  const current = subview ?? "overview";
  const isNovaMlView = isNovaMlWorkspaceSlug(current);
  // Preserve bookmarked legacy tools without adding them to the 22 canonical workspace menu.
  const legacyTitles: Readonly<Record<string, string>> = {
    prescribers: "Prescribing",
    pharmacies: "All pharmacies",
    opportunities: "Pharmacy opportunity",
    campaigns: "Governed campaigns",
    "data-sources": "Data sources",
  };
  const legacyTitle = legacyTitles[current];
  const visibleNavigationGroups = legacyTitle
    ? [...navigationGroups, { label: "Additional governed tools", items: [[current, legacyTitle, `${baseRoute}${current}/`] as const] }]
    : navigationGroups;
  const searchId = useId();
  const searchFieldRef = useRef<HTMLInputElement>(null);
  const searchResultsId = useId();
  const searchHelpId = useId();
  const issuedSearchRef = useRef("");
  const [searchText, setSearchText] = useState("");
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const filterToggleRef = useRef<HTMLButtonElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);
  const filterCloseRef = useRef<HTMLButtonElement>(null);
  // A superseded deep-link restoration must never reintroduce an earlier medicine.
  const selectionGenerationRef = useRef(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Close controls mount only when a user opens a drawer; the stable ref
  // callback moves keyboard focus during that same React commit. The effect
  // below also retries after paint when CSS visibility is transitioning.
  const focusNavigationClose = useCallback((node: HTMLButtonElement | null) => {
    menuCloseRef.current = node;
    node?.focus({ preventScroll: true });
  }, []);
  const focusFiltersClose = useCallback((node: HTMLButtonElement | null) => {
    filterCloseRef.current = node;
    node?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!menuOpen && !filtersOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (filtersOpen) { setFiltersOpen(false); filterToggleRef.current?.focus(); }
        else if (menuOpen) { setMenuOpen(false); menuToggleRef.current?.focus(); }
        return;
      }
      if (event.key !== "Tab") return;
      // Mobile drawers cover the page with a scrim: keyboard navigation must
      // remain inside the open drawer until dismissed or explicitly closed.
      const activePanel = document.getElementById(
        filtersOpen ? "medicines-context-panel" : "medicines-navigation-panel"
      );
      if (!activePanel || !window.matchMedia("(max-width: 1080px)").matches) return;
      const focusable = Array.from(activePanel.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
      )).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !activePanel.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !activePanel.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    // CSS visibility transitions can leave the opening drawer non-focusable
    // until the next paint. Move focus after layout, never into a hidden pane.
    // Wait for the responsive drawer to become actually focusable. React's
    // ref callback may run while the closed panel still has visibility:hidden;
    // a single animation frame is not sufficient across browser engines.
    let focusFrame = 0;
    let attempts = 0;
    const focusVisibleClose = () => {
      const target = filtersOpen ? filterCloseRef.current : menuCloseRef.current;
      if (!target) return;
      if (window.getComputedStyle(target).visibility === "visible" && target.getClientRects().length > 0) {
        target.focus({ preventScroll: true });
        if (document.activeElement === target) return;
      }
      if (++attempts < 20) focusFrame = window.requestAnimationFrame(focusVisibleClose);
    };
    focusFrame = window.requestAnimationFrame(focusVisibleClose);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen, filtersOpen]);
  const [searchResponse, setSearchResponse] = useState<SearchResponse | null>(null);
  const [detail, setDetail] = useState<MedicineDetail | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [filters, setFilters] = useState<AnalyticsFilters>(emptyFilters);
  const [searchStatus, setSearchStatus] = useState("");
  const [analyticsStatus, setAnalyticsStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isNovaMlView) return;
    function handleSearchShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchFieldRef.current?.focus();
      }
      if (event.key === "Escape" && document.activeElement === searchFieldRef.current) {
        event.preventDefault();
        selectionGenerationRef.current += 1;
        issuedSearchRef.current = "";
        setSearchText("");
        setSearchResponse(null);
        setSearchStatus("Search cleared.");
        setBusy(false);
      }
    }
    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, [isNovaMlView]);

  // Restore an authorised medicine selection on workspace deep links. The server
  // validates both the session and the exact medicine identifier on each request.
  useEffect(() => {
    if (isNovaMlView) return;
    const medicineId = new URLSearchParams(window.location.search).get("medicineId");
    if (!medicineId || !/^medicine-[a-f0-9]{32}$/u.test(medicineId)) return;
    let active = true;
    const generation = selectionGenerationRef.current;
    const restore = async () => {
      setBusy(true);
      try {
        const next = await gatewayJson<MedicineDetail>(`enterprise/medicines/${encodeURIComponent(medicineId)}`);
        if (!active || generation !== selectionGenerationRef.current) return;
        setDetail(next);
        const params = formSearchParams(emptyFilters);
        params.set("medicineId", medicineId);
        params.set("page", "1");
        params.set("pageSize", "50");
        const observed = await gatewayJson<AnalyticsResponse>(`enterprise/medicines/analytics?${params.toString()}`);
        if (active && generation === selectionGenerationRef.current) {
          setAnalytics(observed);
          setAnalyticsStatus(observed.dataState === "accepted_facts" ? "Accepted observed history loaded for this identity." : "No accepted observed history available for this identity.");
        }
      } catch (error) {
        if (active && generation === selectionGenerationRef.current) setSearchStatus(professionalError(error));
      } finally {
        if (active && generation === selectionGenerationRef.current) setBusy(false);
      }
    };
    void restore();
    return () => { active = false; };
  }, [isNovaMlView]);

  function changeFilter(key: keyof AnalyticsFilters, value: string) {
    setFilters((currentFilters) => {
      const next = { ...currentFilters, [key]: value };
      if (key === "dataset" && value === "pca" && next.metric === "items_per_1000") next.metric = "items";
      return next;
    });
  }

  function resetFilters() {
    setFilters(emptyFilters);
    setAnalytics(null);
    setAnalyticsStatus("Filters reset. Select the evidence you need.");
  }

  // Typed queries are debounced against the existing authorised endpoint.
  // One current-identity request owns the results; older responses cannot reappear.
  const runMedicineSearch = useCallback(async (query: string) => {
    if (query.length < 2) {
      setSearchStatus("Enter at least two characters.");
      return;
    }
    if (issuedSearchRef.current === query) return;
    issuedSearchRef.current = query;
    selectionGenerationRef.current += 1;
    const generation = selectionGenerationRef.current;
    setDetail(null);
    setAnalytics(null);
    setAnalyticsStatus("Previous medicine context cleared for the new search.");
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete("medicineId");
    window.history.replaceState(null, "", `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
    setBusy(true);
    setSearchStatus("Searching current authorised medicine identities.");
    setSearchResponse(null);
    try {
      const next = await gatewayJson<SearchResponse>(`enterprise/medicines/search?q=${encodeURIComponent(query)}&limit=30&page=1`);
      if (generation !== selectionGenerationRef.current) return;
      setSearchResponse(next);
      setSearchStatus(next.pagination.totalRows
        ? `${next.pagination.totalRows} matching current identities. Page ${next.pagination.page} of ${next.pagination.totalPages}.`
        : next.catalogueState === "no_current_repository_identities"
          ? "No current medicine identities are loaded into this search environment. Source approval and ingestion are required before live results."
          : "No current BNF identity matched that search.");
    } catch (error) {
      if (generation === selectionGenerationRef.current) setSearchStatus(professionalError(error));
    } finally {
      if (generation === selectionGenerationRef.current) setBusy(false);
    }
  }, []);

  function changeMedicineSearch(value: string) {
    // Invalidate any in-flight response immediately, not after the debounce.
    selectionGenerationRef.current += 1;
    issuedSearchRef.current = "";
    setSearchText(value);
    setSearchResponse(null);
    setSearchStatus(value.trim().length >= 2 ? "Refining medicine matches…" : value ? "Enter at least two characters." : "");
    setBusy(false);
  }

  useEffect(() => {
    if (isNovaMlView) return;
    const query = searchText.trim();
    if (query.length < 2) return;
    const timer = window.setTimeout(() => { void runMedicineSearch(query); }, 400);
    return () => window.clearTimeout(timer);
  }, [searchText, runMedicineSearch, isNovaMlView]);

  function searchMedicine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    issuedSearchRef.current = "";
    void runMedicineSearch(searchText.trim());
  }

  function clearMedicineSearch() {
    changeMedicineSearch("");
    setSearchStatus("Search cleared.");
    searchFieldRef.current?.focus();
  }

  async function searchMedicinePage(page: number) {
    const current = searchResponse;
    if (!current || page < 1 || page > current.pagination.totalPages || page === current.pagination.page) return;
    selectionGenerationRef.current += 1;
    const generation = selectionGenerationRef.current;
    setBusy(true);
    setSearchStatus(`Loading medicine identities, page ${page}.`);
    try {
      const next = await gatewayJson<SearchResponse>(`enterprise/medicines/search?q=${encodeURIComponent(current.query)}&limit=${current.pagination.pageSize}&page=${page}`);
      if (generation !== selectionGenerationRef.current) return;
      setSearchResponse(next);
      setSearchStatus(`Showing page ${next.pagination.page} of ${next.pagination.totalPages}, ${next.pagination.totalRows} current identities.`);
    } catch (error) {
      if (generation === selectionGenerationRef.current) setSearchStatus(professionalError(error));
    } finally {
      if (generation === selectionGenerationRef.current) setBusy(false);
    }
  }

  async function selectMedicine(medicineId: string) {
    selectionGenerationRef.current += 1;
    const generation = selectionGenerationRef.current;
    // Selection changes ownership immediately. Never display the previous
    // medicine's evidence or leave its identifier in the URL during loading.
    setDetail(null);
    setAnalytics(null);
    setAnalyticsStatus("Previous medicine evidence cleared for the new selection.");
    const pendingUrl = new URL(window.location.href);
    pendingUrl.searchParams.delete("medicineId");
    window.history.replaceState(null, "", `${pendingUrl.pathname}${pendingUrl.search}${pendingUrl.hash}`);
    setBusy(true);
    setSearchStatus("Loading the selected identity and BNF hierarchy.");
    try {
      const next = await gatewayJson<MedicineDetail>(`enterprise/medicines/${encodeURIComponent(medicineId)}`);
      if (generation !== selectionGenerationRef.current) return;
      setDetail(next);
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("medicineId", next.medicine.medicineId);
      window.history.replaceState(null, "", `${nextUrl.pathname}${nextUrl.search}`);
      setAnalytics(null);
      setSearchResponse(null);
      setSearchStatus("Medicine identity loaded. Checking accepted observed history without inventing missing data.");
      const params = formSearchParams(filters);
      params.set("medicineId", next.medicine.medicineId);
      params.set("page", "1");
      params.set("pageSize", "50");
      setAnalyticsStatus("Checking accepted, non-sample source observations for this medicine.");
      try {
        const observed = await gatewayJson<AnalyticsResponse>(`enterprise/medicines/analytics?${params.toString()}`);
        if (generation !== selectionGenerationRef.current) return;
        setAnalytics(observed);
        setAnalyticsStatus(observed.dataState === "accepted_facts"
          ? "Accepted observations loaded. Review source provenance, comparison and limitations."
          : "No accepted observed history available for this medicine under the selected filters.");
      } catch (error) {
        if (generation === selectionGenerationRef.current) {
          setAnalytics(null);
          setAnalyticsStatus(professionalError(error));
        }
      }
    } catch (error) {
      if (generation === selectionGenerationRef.current) {
        setDetail(null);
        setSearchStatus(professionalError(error));
      }
    } finally {
      if (generation === selectionGenerationRef.current) setBusy(false);
    }
  }

  async function runAnalytics() {
    if (!detail) {
      setAnalyticsStatus("Select a medicine identity before running analytics.");
      return;
    }
    const generation = selectionGenerationRef.current;
    const params = formSearchParams(filters);
    params.set("medicineId", detail.medicine.medicineId);
    params.set("page", "1");
    params.set("pageSize", "50");
    setBusy(true);
    setAnalyticsStatus("Loading accepted non-sample facts from the governed analytical boundary.");
    try {
      const next = await gatewayJson<AnalyticsResponse>(`enterprise/medicines/analytics?${params.toString()}`);
      if (generation !== selectionGenerationRef.current) return;
      setAnalytics(next);
      setAnalyticsStatus(next.dataState === "accepted_facts" ? `${next.pagination.totalRows.toLocaleString("en-GB")} accepted analytical rows matched this query.` : next.dataState === "source_not_ingested" ? "The selected national source has not completed a governed non-sample ingest." : "No accepted facts matched every selected filter.");
      setFiltersOpen(false);
    } catch (error) {
      if (generation === selectionGenerationRef.current) {
        setAnalytics(null);
        setAnalyticsStatus(professionalError(error));
      }
    } finally {
      if (generation === selectionGenerationRef.current) setBusy(false);
    }
  }

    let central: ReactNode;
  if (current === "overview" || current === "medicine-search" || current === "medicine-overview" || current === "identity") central = <PlatformOverview analytics={analytics} detail={detail} snapshot={snapshot} />;
  else if (current === "geography") central = <><AtlasV3Workspace /><NearbyOrganisations /><EvidenceTable data={section(snapshot, "Practice population context")} /><EvidenceTable data={section(snapshot, "Pharmacy geography")} /></>;
  else if (current === "pharmacies") central = <section className={styles.routeWorkspace}><header><p className={styles.stateLabel}>Governed master</p><h1>All pharmacies</h1><p>Identity, geography and contact-evidence facts remain separate from medicine dispensing and marketing eligibility.</p></header><EvidenceTable data={section(snapshot, "Pharmacy geography")} /><EvidenceTable data={section(snapshot, "Pharmacy contact evidence")} /></section>;
  else if (current === "data-sources") central = <section className={styles.routeWorkspace}><header><p className={styles.stateLabel}>Source truth</p><h1>Source registry</h1><p>Discovered, schema-validated, sample-validated, ingested and production-operational remain distinct states.</p></header><CountrySourceCoverage /><EvidenceTable data={section(snapshot, "Data sources and quality")} /></section>;
  else if (current === "prescribers") central = <section className={styles.routeWorkspace}><header><p className={styles.stateLabel}>Source-separated analysis</p><h1>Prescriber intelligence</h1><p>Select a governed medicine identity through the global search, then query accepted EPD facts. An empty result remains empty.</p></header><PlatformOverview analytics={analytics} detail={detail} headingLevel={2} snapshot={snapshot} /></section>;
  else if (current === "observed-market") central = <section className={styles.routeWorkspace}><ProfessionalWorkspace kind="observed-market" detail={detail} analytics={analytics} /><PlatformOverview analytics={analytics} detail={detail} headingLevel={2} snapshot={snapshot} /></section>;
  else if (current === "forecasts") central = <UnavailableEvidence title="Forecasts" statement="No forecast is displayed because an identity catalogue is not a demand history and cannot support a truthful forecast by itself." requirements={["Leakage-safe historical fact series", "Recorded training and feature cutoffs", "Backtests against accepted baselines", "Uncertainty intervals and owner acceptance"]} />;
  else if (current === "opportunities") central = <UnavailableEvidence title="Commercial opportunities" statement="No pharmacy or medicine is ranked without measured demand, distance, uncertainty and approved commercial evidence." requirements={["Accepted demand facts", "Governed medicine-to-pharmacy eligibility rules", "Versioned transparent score components", "Commercial and Regulatory approval"]} />;
  else if (current === "evidence") central = <ClinicalTrialsDiscovery />;
  else if (current === "science-lab") central = <ScienceResearchWorkspace />;
  else if (current === "biotech-intelligence") central = <ClinicalTrialsDiscovery context="biotech" />;
  else if (current === "signals") central = <ProfessionalWorkspace kind="signals" detail={detail} analytics={analytics} />;
  else if (current === "medicine-tape" || current === "market-structure" || current === "pricing-reimbursement") {
    central = <ObservedMedicineWorkspace kind={current} detail={detail} analytics={analytics} />;
  }
  else if (current === "regulatory-intelligence") central = <><ProfessionalWorkspace kind="regulatory-intelligence" detail={detail} analytics={analytics} /><UsFdaLabelDiscovery /><UsFdaEvidence /></>;
  else if (current === "tender-intelligence" || current === "portfolio" || current === "alerts" || current === "reports" || current === "decision-workspace") {
    central = <ProfessionalWorkspace kind={current} detail={detail} analytics={analytics} />;
  }
  else if (isNovaMlWorkspaceSlug(current)) central = <NovaMlWorkspace key={current} kind={current} />;
  else if (current === "supply-intelligence") {
    const workspace = intelligenceWorkspaceBySlug.get(current);
    central = <><UnavailableEvidence title={workspace?.title ?? "Supply Intelligence"} statement={workspace?.summary ?? "Operational supply evidence is gated."} requirements={workspace?.requirements ?? ["Approved source evidence"]} /><SupplyResearchPreview /></>;
  }
  else if (current === "campaigns") central = <UnavailableEvidence title="Campaigns" statement="No outreach campaign is active. Imported business contacts are marketing-ineligible by default and are not exposed in this view." requirements={["Lawful-purpose and channel review", "Contact evidence and suppression controls", "Human-approved content and target snapshot", "Audited delivery integration"]} />;
  else {
    const workspace = intelligenceWorkspaceBySlug.get(current);
    central = <UnavailableEvidence
      title={workspace?.title ?? "Workspace unavailable"}
      statement={workspace?.summary ?? "This workspace has not been authorised for release."}
      requirements={workspace?.requirements ?? ["Authorised scope and approved data source"]}
    />;
  }

  return <main className={`${styles.shell} medicines-intelligence`}>
    <aside id="medicines-navigation-panel" className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ""}`} aria-label="Medicines Intelligence navigation">
      <div className={styles.brand}><PharmaScopeBrand home={baseRoute} tone="reverse" /><p><strong>Medicines Intelligence</strong><span>by NovaPharm Healthcare</span></p>{menuOpen ? <button ref={focusNavigationClose} type="button" onClick={() => { setMenuOpen(false); menuToggleRef.current?.focus(); }}>Close navigation</button> : null}</div>
      <nav className={`intelligence-local-nav ${styles.navigation}`} aria-label="Medicines Intelligence views">{visibleNavigationGroups.map((group) => <section key={group.label}><h2>{group.label}</h2><ul>{group.items.map(([key, label, href]) => <li key={key}><a href={detail && !isNovaMlWorkspaceSlug(key) && key !== "science-lab" ? `${href}?medicineId=${encodeURIComponent(detail.medicine.medicineId)}` : href} aria-current={current === key ? "page" : undefined}>{label}</a></li>)}</ul></section>)}</nav>
      <div className={styles.sidebarFoot}><p>{user.displayName}</p><span>{display(user.accessType)}</span><small>Protected, server-authorised, no public caching</small></div>
    </aside>
    {menuOpen ? <button className={styles.scrim} type="button" aria-label="Close navigation" onClick={() => { setMenuOpen(false); menuToggleRef.current?.focus(); }} /> : null}
    <section className={styles.product}>
      <header className={`${styles.topbar} medicine-search-workspace`}>
        <button ref={menuToggleRef} className={styles.mobileMenu} type="button" aria-expanded={menuOpen} aria-controls="medicines-navigation-panel" onClick={() => setMenuOpen(true)}>Navigation</button>
        {isNovaMlView ? <p className={styles.novaMlToolbarTitle}>Nova ML <span>Model governance and Apple companion</span></p> : <search className={styles.search}><form onSubmit={searchMedicine}><label className={styles.srOnly} htmlFor={searchId}>Medicine name, brand or code</label><input ref={searchFieldRef} id={searchId} aria-keyshortcuts="Meta+K Control+K" aria-describedby={searchHelpId} aria-controls={searchResponse ? searchResultsId : undefined} title="Search medicines (⌘K / Ctrl+K)" name="medicine" type="search" minLength={2} maxLength={120} autoComplete="off" enterKeyHint="search" spellCheck={false} value={searchText} onChange={(event) => changeMedicineSearch(event.currentTarget.value)} placeholder="Search current medicines, brands or BNF codes" required />{searchText ? <button type="button" onClick={clearMedicineSearch} aria-label="Clear medicine search">Clear</button> : null}<button type="submit" disabled={busy}>Search</button></form><p id={searchHelpId} className={styles.srOnly}>Search only the current authorised medicine identity register. Matches refine as you type after two characters. No search history is saved or displayed.</p>
          {searchResponse ? <section id={searchResultsId} className={`${styles.searchResults} medicine-search-results`} aria-label="Current authorised medicine search results"><header><h2>Current identity matches</h2><p>{searchResponse.source}{searchResponse.sourcePeriod ? `, ${searchResponse.sourcePeriod}` : ""}</p></header>{searchResponse.results.length ? <ul>{searchResponse.results.map((result) => <li key={result.medicineId}><button type="button" onClick={() => void selectMedicine(result.medicineId)} disabled={busy}><strong>{result.canonicalName}</strong><span>{result.presentationCode || "BNF presentation code not recorded"}{result.chemicalSubstance ? ` | ${result.chemicalSubstance}` : ""}</span></button></li>)}</ul> : <p>{searchResponse.catalogueState === "no_current_repository_identities" ? "This search environment has no current medicine identities loaded. Results remain unavailable until source approval and ingestion." : "No current BNF identity matched. Try a generic, brand, product or BNF code."}</p>}{searchResponse.pagination.totalPages > 1 ? <nav aria-label="Medicine search result pages"><button type="button" disabled={busy || searchResponse.pagination.page === 1} onClick={() => void searchMedicinePage(searchResponse.pagination.page - 1)}>Previous</button><span>Page {searchResponse.pagination.page} of {searchResponse.pagination.totalPages} · {searchResponse.pagination.totalRows} identities</span><button type="button" disabled={busy || searchResponse.pagination.page >= searchResponse.pagination.totalPages} onClick={() => void searchMedicinePage(searchResponse.pagination.page + 1)}>Next</button></nav> : null}</section> : null}
        </search>}
        <div className={styles.topActions}>{!isNovaMlView ? <><span>Latest accepted period</span><button ref={filterToggleRef} type="button" aria-expanded={filtersOpen} aria-controls="medicines-context-panel" onClick={() => setFiltersOpen(true)}>Filters</button><button className="icon-command" type="button" onClick={() => void onRefresh()} disabled={loading}>Refresh</button></> : null}<button type="button" aria-label="Sign out" onClick={() => void onLogout()}>Sign out</button></div>
      </header>
      <div className={styles.liveRegion}><p className="workflow-status" aria-live="polite">{parentStatus}</p>{!isNovaMlView ? <><p className="medicine-search-status" role="status" aria-live="polite">{searchStatus}</p><p role="status" aria-live="polite">{analyticsStatus}</p></> : null}</div>
      {!isNovaMlView ? <div className={`data-context ${styles.dataContext}`}><span>{activeDataStateLabel(snapshot.dataState, analytics)}</span><span>{updatedLabel(snapshot.dataFreshness)}</span><span>Read only</span></div> : null}
      <div className={isNovaMlView ? styles.novaMlCanvas : styles.workspaceGrid}>
        <section className={styles.central}>{central}{!isNovaMlView ? <section className={`${styles.boundary} intelligence-boundary`}><h2>Evidence boundary</h2><ul>{snapshot.notices.map((notice) => <li key={notice}>{notice}</li>)}</ul></section> : null}</section>
        {!isNovaMlView ? <aside id="medicines-context-panel" className={`${styles.rightRail} ${filtersOpen ? styles.rightRailOpen : ""}`} aria-label="Contextual intelligence"><div className={styles.railMobileHeader}><h2>Filters and context</h2>{filtersOpen ? <button ref={focusFiltersClose} type="button" onClick={() => { setFiltersOpen(false); filterToggleRef.current?.focus(); }}>Close filters</button> : null}</div><ContextRail analytics={analytics} busy={busy} detail={detail} filters={filters} onChange={changeFilter} onReset={resetFilters} onRun={() => void runAnalytics()} snapshot={snapshot} /></aside> : null}
      </div>
      {!isNovaMlView && filtersOpen ? <button className={styles.railScrim} type="button" aria-label="Close filters" onClick={() => { setFiltersOpen(false); filterToggleRef.current?.focus(); }} /> : null}
    </section>
  </main>;
}
