"use client";
import { useId, useState } from "react";
import register from "../../../docs/intelligence/global-data-masterplan-20261202.json";

export function GlobalDataCoverage({ iso2 }: { iso2: string }) {
  const market=register.markets.find(m=>m.iso2===iso2);
  const [domain,setDomain]=useState("D01");
  const selectId=useId();
  const selected=register.domains.find(d=>d.id===domain);
  if(!market||!selected||register.productionAccepted!==false) return <p>Research register unavailable.</p>;
  const ids=new Set([...selected.globalSourceIds,...(selected.assessNational?market.nationalSourceIds:[])]);
  const candidates=register.sources.filter(s=>ids.has(s.id));
  return <article style={{border:"1px solid #dedcd5",borderRadius:16,padding:18,minWidth:0}}>
    <p>GLOBAL DATA REGISTER / {market.iso2}</p><h2>Evidence coverage · {market.name}</h2>
    <p>250 geographical markets · 160 candidate sources · 30 domains · 7,500 research requirements. No live coverage is inferred.</p>
    <label htmlFor={selectId}>Data domain</label><select id={selectId} value={domain} onChange={e=>setDomain(e.target.value)}>{register.domains.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>
    <p>{selected.requiredFields}</p><p>Rights: not reviewed · Ingestion: not tested · Platform acceptance: not verified.</p>
    <p>National publisher discovery: {market.nationalSourceIds.length?`${market.nationalSourceIds.length} candidates`:"Authority discovery required"}. Jurisdiction route: {market.discovery}; no inherited rights.</p>
    <ul>{candidates.map(s=><li key={s.id}>{s.publisher} · {s.scope} · {s.mode} · not admitted</li>)}</ul>
    <p>Candidate references do not establish availability, applicable national coverage, licence or customer access.</p>
  </article>;
}
