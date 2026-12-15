// NOVA Experience Intelligence MII v0.1: public workspace metadata only.
// This is not a clinical recommender, user tracking system or entitlement check.
// Canonical metadata is synchronised with apps/portal/data/intelligence-workspaces.ts.
const catalogue = Object.freeze([
  {
    "slug": "medicine-search",
    "title": "Search",
    "group": "Medicine research",
    "state": "existing-read-only",
    "summary": "Search the currently ingested medicine identity catalogue."
  },
  {
    "slug": "medicine-overview",
    "title": "Medicine Overview",
    "group": "Medicine research",
    "state": "existing-read-only",
    "summary": "A source-separated view of the selected medicine."
  },
  {
    "slug": "identity",
    "title": "Identity",
    "group": "Medicine research",
    "state": "existing-read-only",
    "summary": "Current BNF identity, aliases and effective-date history only."
  },
  {
    "slug": "evidence",
    "title": "Evidence",
    "group": "Medicine research",
    "state": "gated",
    "summary": "Published literature and trial evidence is not yet ingested into this authorised workspace."
  },
  {
    "slug": "observed-market",
    "title": "Observed Market",
    "group": "Medicine research",
    "state": "existing-read-only",
    "summary": "UK source-separated prescribing and cost observations where accepted facts exist."
  },
  {
    "slug": "geography",
    "title": "Geography",
    "group": "Medicine research",
    "state": "existing-read-only",
    "summary": "Source-backed UK postcode and organisation context where records are available."
  },
  {
    "slug": "market-structure",
    "title": "Market Structure",
    "group": "Market intelligence",
    "state": "gated",
    "summary": "Comparable market shares and segments are not available without complete denominator and channel coverage."
  },
  {
    "slug": "forecasts",
    "title": "Forecasting",
    "group": "Market intelligence",
    "state": "gated",
    "summary": "No operational forecasts are available from an identity-only catalogue."
  },
  {
    "slug": "signals",
    "title": "Signals",
    "group": "Market intelligence",
    "state": "gated",
    "summary": "No verified signal scoring or alerting model has been released."
  },
  {
    "slug": "medicine-tape",
    "title": "Medicine Tape",
    "group": "Market intelligence",
    "state": "gated",
    "summary": "A validated time-stamped observation feed is required before medicine tape can display market movement."
  },
  {
    "slug": "supply-intelligence",
    "title": "Supply Intelligence",
    "group": "Supply & regulation",
    "state": "gated",
    "summary": "No supplier or stock statement is inferred from an unverified inventory feed."
  },
  {
    "slug": "regulatory-intelligence",
    "title": "Regulatory Intelligence",
    "group": "Supply & regulation",
    "state": "gated",
    "summary": "Country regulator links are discovery routes, not yet reconciled global product approvals."
  },
  {
    "slug": "pricing-reimbursement",
    "title": "Pricing & Reimbursement",
    "group": "Supply & regulation",
    "state": "gated",
    "summary": "No cross-market prices or reimbursement claims without compatible licensed records."
  },
  {
    "slug": "tender-intelligence",
    "title": "Tender Intelligence",
    "group": "Supply & regulation",
    "state": "gated",
    "summary": "Public tender listings cannot be ranked without accepted award and eligibility evidence."
  },
  {
    "slug": "portfolio",
    "title": "Portfolio",
    "group": "Supply & regulation",
    "state": "gated",
    "summary": "Private product portfolios require tenant-isolated records and approved product rights."
  },
  {
    "slug": "biotech-intelligence",
    "title": "Biotech Intelligence",
    "group": "Strategy",
    "state": "gated",
    "summary": "Pipeline intelligence needs approved source datasets and entity reconciliation."
  },
  {
    "slug": "capital-intelligence",
    "title": "Capital Intelligence",
    "group": "Strategy",
    "state": "gated",
    "summary": "Funding, deal and valuation intelligence is not inferred from incomplete public events."
  },
  {
    "slug": "decision-workspace",
    "title": "Decision Workspace",
    "group": "Strategy",
    "state": "gated",
    "summary": "Recommendations cannot execute commercial, regulatory or clinical decisions autonomously."
  },
  {
    "slug": "watchlists",
    "title": "Watchlists",
    "group": "Decision tools",
    "state": "gated",
    "summary": "User-specific watchlists need persistent tenancy and role-scoped storage."
  },
  {
    "slug": "alerts",
    "title": "Alerts",
    "group": "Decision tools",
    "state": "gated",
    "summary": "Monitoring and delivery require verified signal source and consent."
  },
  {
    "slug": "reports",
    "title": "Reports",
    "group": "Decision tools",
    "state": "gated",
    "summary": "Governed reports require reproducible evidence manifests and approved export permissions."
  },
  {
    "slug": "private-commercial",
    "title": "Private Commercial",
    "group": "Decision tools",
    "state": "gated",
    "summary": "Commercial opportunities and records must remain tenant-isolated and non-public."
  }
].map(Object.freeze));
const groups = new Set(catalogue.map(x => x.group));
const slugs = new Set(catalogue.map(x => x.slug));
export const MII_VERSION = "workspace-directory-v0.1";
const tokens = value => new Set(value.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
const allowed = new Set(["query","topics","exclude","mode","limit"]);
function selection(value, valid) {
  if (!Array.isArray(value) || value.length > 22 || value.some(x => typeof x !== "string" || !valid.has(x))) {
    throw new TypeError("Invalid explicit workspace selection");
  }
  return new Set(value);
}
export function rankWorkspaceDirectory(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(k => !allowed.has(k))) throw new TypeError("Invalid directory request");
  const {query = "", topics = [], exclude = [], mode = "relevance", limit = 10} = input;
  if (typeof query !== "string" || query.length > 160 ||
      !["relevance","directory"].includes(mode) || !Number.isInteger(limit) || limit < 1 || limit > 22) {
    throw new TypeError("Invalid directory request");
  }
  const selected = selection(topics, groups), excluded = selection(exclude, slugs);
  const q = tokens(query);
  const candidates = catalogue.map((item,index) => {
    if (excluded.has(item.slug)) return null;
    const words = tokens(item.title + " " + item.group + " " + item.summary);
    const matched = [...q].filter(t => words.has(t)).length;
    const relevance = q.size ? matched / q.size : 0;
    const topic = selected.has(item.group);
    if ((q.size || selected.size) && !matched && !topic) return null;
    // Only public directory metadata is ranked. No clicks, dwell time, inferred traits,
    // medical records, product margins or clinical outcome scores are used.
    const score = mode === "directory" ? 0 : (q.size ? 60 * relevance : 0) + (topic ? 40 : 0);
    return {index, score, item, reasons: [
      ...(matched ? ["Matches explicit search terms"] : []),
      ...(topic ? ["Matches selected workspace group"] : []),
      ...(!matched && !topic ? ["Default directory order"] : [])
    ]};
  }).filter(Boolean);
  // Do not present gated workspaces as operational. Even existing-read-only is only a
  // catalogue state, not a real entitlement or guarantee of data availability.
  const ordered = candidates.sort((a,b) => b.score - a.score || a.index - b.index);
  return {
    version: MII_VERSION, mode, scope: "public-workspace-metadata",
    personalisationStored: false, liveEvidenceRanked: false,
    results: ordered.slice(0,limit).map(({item,score,reasons}) => ({
      ...item, score: Math.round(score * 100) / 100, reasons,
      availability: item.state === "gated" ? "gated-roadmap" : "requires-authorised-access-and-accepted-evidence",
      directoryHref: "/technology/#workspace-" + item.slug
    }))
  };
}
export const workspaceDirectoryMetadata = catalogue;
