/** Read-only planning metadata only; never infer source rights, coverage or live observations. */
import register from "../../docs/intelligence/global-data-masterplan-20261202.json" with { type: "json" };
export function globalResearchDirectory(query = "") {
  if(typeof query !== "string" || query.length > 100) throw new TypeError("Invalid search");
  const q=query.trim().toLowerCase();
  return register.markets.filter(m=>[m.iso2,m.iso3,m.name].some(v=>v.toLowerCase().includes(q)));
}
export function globalResearchRequirements(iso2) {
  const market=register.markets.find(m=>m.iso2===iso2);
  if(!market) throw new RangeError("Unknown market");
  return register.domains.map(d=>({marketCode:iso2,domainId:d.id,requiredFields:d.requiredFields,globalSourceIds:[...d.globalSourceIds],nationalSourceIds:d.assessNational?[...market.nationalSourceIds]:[],coverage:"unverified",rights:"not-reviewed",ingestion:"not-tested",platforms:{web:"not-verified",ios:"not-verified",android:"not-verified"},productionAccepted:false}));
}
export function globalResearchSummary() {
  return {markets:register.markets.length,sources:register.sources.length,domains:register.domains.length,requirements:register.markets.length*register.domains.length,nationalPublisherMarkets:register.markets.filter(m=>m.nationalSourceIds.length).length,productionAccepted:false};
}
