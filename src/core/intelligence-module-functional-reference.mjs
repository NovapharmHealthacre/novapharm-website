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
