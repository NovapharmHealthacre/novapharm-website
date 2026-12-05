// Synthetic reference operations, not service, entitlement or release authority.
const div=(a,b)=>Math.trunc(a/b);
export function evaluateWorkspaceReference(slug,values,mode){
 if(mode!=="synthetic-offline"||!Array.isArray(values)||values.length!==3||Array.from(values).some(v=>!Number.isSafeInteger(v)||v<0||v>1000000))return null;
 const [a,b,c]=values;
 switch(slug){
  case "medicine-search": return (true) ? ((a == b ? 1 : 0) + (a == c ? 1 : 0)) : null;
  case "medicine-overview": return (true) ? ((a > 0 ? 1 : 0) + (b > 0 ? 1 : 0) + (c > 0 ? 1 : 0)) : null;
  case "identity": return (true) ? (a == b && c == 0 ? 1 : 0) : null;
  case "evidence": return (b + c <= a) ? (a - b - c) : null;
  case "observed-market": return (true) ? (a + b + c) : null;
  case "geography": return (true) ? ((a == b ? 1 : 0) + (a == c ? 1 : 0)) : null;
  case "market-structure": return (b > 0 && a <= b && c == 1) ? (div(a * 10000, b)) : null;
  case "forecasts": return (true) ? (b) : null;
  case "signals": return (c > 0) ? ((a >= b ? a - b : b - a) >= c ? 1 : 0) : null;
  case "medicine-tape": return (a < b && b < c) ? (c - a) : null;
  case "supply-intelligence": return (b + c <= a) ? (a - b - c) : null;
  case "regulatory-intelligence": return (a < b) ? (c >= a && c < b ? 1 : 0) : null;
  case "pricing-reimbursement": return (b > 0 && c == 1) ? (div(a, b)) : null;
  case "tender-intelligence": return (a > 0 && c <= 1) ? (b >= a && c == 1 ? 1 : 0) : null;
  case "portfolio": return (b + c <= a) ? (a - b - c) : null;
  case "biotech-intelligence": return (true) ? (a + b + c) : null;
  case "capital-intelligence": return (b + c <= a) ? (a - b - c) : null;
  case "decision-workspace": return (c == 1) ? (a - b) : null;
  case "watchlists": return (true) ? (a == b || a == c ? 1 : 0) : null;
  case "alerts": return (c <= 1) ? (a >= b && c == 1 ? 1 : 0) : null;
  case "reports": return (a > 0 && b <= a && c <= 1) ? (a == b && c == 1 ? 1 : 0) : null;
  case "private-commercial": return (a > 0 && b > 0 && c <= 1) ? (a == b && c == 1 ? 1 : 0) : null;
  default:return null;
 }
}

const canonicalSlugs = Object.freeze(["medicine-search","medicine-overview","identity","evidence","observed-market","geography","market-structure","forecasts","signals","medicine-tape","supply-intelligence","regulatory-intelligence","pricing-reimbursement","tender-intelligence","portfolio","biotech-intelligence","capital-intelligence","decision-workspace","watchlists","alerts","reports","private-commercial"]);
// One complete bounded synthetic snapshot; no live service or decision authority.
export function evaluateWorkspaceBatch(entries, mode) {
 if (mode !== "synthetic-offline" || !Array.isArray(entries) || entries.length !== canonicalSlugs.length) return null;
 const bySlug = new Map();
 for (const entry of entries) {
  if (!entry || typeof entry !== "object" || !canonicalSlugs.includes(entry.slug) || bySlug.has(entry.slug) ||
      !Array.isArray(entry.values) || entry.values.length !== 3) return null;
  bySlug.set(entry.slug, Array.from(entry.values));
 }
 const modules = canonicalSlugs.map(slug => {
  const value = evaluateWorkspaceReference(slug, bySlug.get(slug), mode);
  return Object.freeze({slug, value, status: value === null ? "rejected" : "evaluated"});
 });
 return Object.freeze({mode:"synthetic-offline", productionAccepted:false, decisionAuthority:false,
  evaluated:modules.filter(m=>m.status==="evaluated").length,
  rejected:modules.filter(m=>m.status==="rejected").length, modules:Object.freeze(modules)});
}
