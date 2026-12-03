"use client";

import { CreditCard, FlaskConical, Package, Pill, ShieldCheck, Stethoscope, TrendingUp, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import globalRegister from "../../../docs/intelligence/global-data-masterplan-20261202.json";
import catalog from "../data/atlas-v3-catalog.json";
import rawGeography from "../data/atlas-v3-geography.json";
import { atlasReferenceCamera, resolveAtlasLocalScope } from "../lib/atlas-local-scope";
import { AtlasInstitution, AtlasPhotorealisticMap, atlasCities, atlasFacilities, type GeoLevel } from "./atlas-geographic-intelligence";
import { AtlasGoogleMap } from "./atlas-google-map";
import { GlobalDataCoverage } from "./global-data-coverage";

type Ring = readonly (readonly [number, number])[];
type Shape = readonly [string, string, readonly (readonly Ring[])[]];
const geography = rawGeography as unknown as readonly Shape[];
const countries = catalog.countries;
const byId = new Map(countries.map((country) => [country.id, country]));
const sourceByCode = new Map(globalRegister.markets.map(market => {
  const nationalIds: readonly string[] = market.nationalSourceIds;
  return [market.iso2, {
    candidateSourceCount: nationalIds.length,
    candidateSources: globalRegister.sources.filter(source => nationalIds.includes(source.id)).map(source => ({ candidateKey: source.id, provider: source.publisher })),
  }] as const;
}));
const blue = "#2546D8";
const panel = { border: "1px solid #dedcd5", borderRadius: 16, padding: 18, minWidth: 0 } as const;
const caption = { color: "#565b66", fontSize: 12, letterSpacing: "0.04em" } as const;

const layerIcons = {
  choropleth: TrendingUp, bubble: Pill, diamond: Stethoscope, bar: CreditCard,
  network: Package, square: ShieldCheck, rings: FlaskConical, risk: TriangleAlert,
};

const layerGlyphs: Record<string, string> = {
  choropleth: "Selected market boundary", bubble: "Demand research marker", diamond: "Device research marker",
  bar: "Pricing research marker", network: "Supply research node", square: "Regulatory research marker",
  rings: "Clinical research marker", risk: "Risk research marker",
};

function drawScopeMarker(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  switch (kind) {
    case "diamond":
      ctx.moveTo(0, -10); ctx.lineTo(10, 0); ctx.lineTo(0, 10); ctx.lineTo(-10, 0); ctx.closePath(); break;
    case "bar":
      ctx.rect(-4, -10, 8, 20); break;
    case "square":
      ctx.rect(-8, -8, 16, 16); break;
    case "network":
      ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.moveTo(-12, 0); ctx.lineTo(12, 0);
      ctx.moveTo(0, -12); ctx.lineTo(0, 12); break;
    case "rings":
      ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.moveTo(6, 0); ctx.arc(0, 0, 6, 0, Math.PI * 2); break;
    case "risk":
      ctx.moveTo(0, -11); ctx.lineTo(10, 8); ctx.lineTo(-10, 8); ctx.closePath(); break;
    case "bubble":
      ctx.arc(0, 0, 10, 0, Math.PI * 2); break;
    default:
      ctx.arc(0, 0, 4, 0, Math.PI * 2); break;
  }
  ctx.stroke();
  ctx.restore();
}

function AtlasMap({ selected, compare, color, kind, onSelect }: {
  selected: string; compare: string | null; color: string; kind: string; onSelect: (id: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paths = useRef<{ id: string; path: Path2D }[]>([]);
  const [zoom, setZoom] = useState(1);
  const [night, setNight] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [expanded, setExpanded] = useState(false);
  const [overlay, setOverlay] = useState(true);
  const country = byId.get(selected);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.fillStyle = night ? "#142436" : "#e9f0f4";
      ctx.fillRect(0, 0, width, height);
      const scale = Math.min(width / 360, height / 180) * zoom;
      const centerLon = (zoom === 1 ? 0 : country?.lon ?? 0) + pan.x;
      const centerLat = (zoom === 1 ? 0 : country?.lat ?? 0) + pan.y;
      const project = (lon: number, lat: number): [number, number] =>
        [width / 2 + (lon - centerLon) * scale, height / 2 - (lat - centerLat) * scale];
      const nextPaths: { id: string; path: Path2D }[] = [];
      for (const [id, , polygons] of geography) {
        const path = new Path2D();
        for (const polygon of polygons) {
          for (const ring of polygon) {
            ring.forEach(([lon, lat], index) => {
              const [x, y] = project(lon, lat);
              if (index === 0) path.moveTo(x, y); else path.lineTo(x, y);
            });
            path.closePath();
          }
        }
        ctx.fillStyle = overlay && id === selected && kind === "choropleth" ? color : id === compare ? "#8297c0" : night ? "#354759" : "#d9dfd8";
        ctx.strokeStyle = id === selected ? color : night ? "#637586" : "#ffffff";
        ctx.lineWidth = id === selected ? 1.5 : 0.6;
        ctx.fill(path, "evenodd");
        ctx.stroke(path);
        if (byId.has(id)) nextPaths.push({ id, path });
      }
      if (country && overlay) {
        const [x, y] = project(country.lon, country.lat);
        drawScopeMarker(ctx, x, y, kind, color);
      }
      paths.current = nextPaths;
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [selected, compare, color, kind, country, zoom, night, pan, overlay]);
  return <div style={{ ...panel, padding: 0, overflow: "hidden" }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: 12, alignItems: "center" }}>
      <strong>Global geography</strong>
      <button type="button" onClick={() => setZoom((value) => Math.max(1, value / 1.5))} aria-label="Zoom out">−</button>
      <button type="button" onClick={() => setZoom((value) => Math.min(12, value * 1.5))} aria-label="Zoom in">+</button>
      <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>World</button>
      <button type="button" aria-label="Pan west" onClick={() => setPan((p) => ({ ...p, x: Math.max(-180, p.x - 20 / zoom) }))}>West</button>
      <button type="button" aria-label="Pan east" onClick={() => setPan((p) => ({ ...p, x: Math.min(180, p.x + 20 / zoom) }))}>East</button>
      <button type="button" aria-label="Pan north" onClick={() => setPan((p) => ({ ...p, y: Math.min(90, p.y + 10 / zoom) }))}>North</button>
      <button type="button" aria-label="Pan south" onClick={() => setPan((p) => ({ ...p, y: Math.max(-90, p.y - 10 / zoom) }))}>South</button>
      <button type="button" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Compact map" : "Expand map"}</button>
      <button type="button" aria-pressed={night} onClick={() => setNight(!night)}>Night geography</button>
      <button type="button" aria-pressed={overlay} onClick={() => setOverlay(!overlay)}>Intelligence overlay</button>
      <button type="button" onClick={() => { setZoom(4); setPan({ x: 0, y: 0 }); }}>Market detail</button>
    </div>
    <canvas ref={canvasRef} aria-label="Natural Earth country boundaries. Use country selector for keyboard access."
      style={{ display: "block", width: "100%", height: expanded ? "clamp(320px, 72vh, 850px)" : "clamp(240px, 42vw, 520px)" }}
      onClick={(event) => {
        const canvas = event.currentTarget;
        const context = canvas.getContext("2d");
        if (!context) return;
        const bounds = canvas.getBoundingClientRect();
        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);
        const match = paths.current.find(({ path }) =>
          context.isPointInPath(path, event.clientX - bounds.left, event.clientY - bounds.top, "evenodd"));
        context.restore();
        if (match) { setPan({ x: 0, y: 0 }); onSelect(match.id); }
      }} />
    <p style={{ ...caption, padding: "0 12px 10px" }}>Natural Earth · {layerGlyphs[kind]}. Equal-sized reference symbols identify research scope only, not observed values, supply flows or measured intensity. No patient or facility locations.</p>
  </div>;
}

export function AtlasV3Workspace() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("GBR");
  const [therapyQuery, setTherapyQuery] = useState("");
  const [therapy, setTherapy] = useState(catalog.therapies[0] ?? "");
  const [layerIndex, setLayerIndex] = useState(0);
  const [mode, setMode] = useState("Explore");
  const [basemap, setBasemap] = useState("reference");
  const [geoLevel, setGeoLevel] = useState<GeoLevel>("global");
  const [regionID, setRegionID] = useState("");
  const [cityID, setCityID] = useState("");
  const [facilityID, setFacilityID] = useState("");
  const [facilityType, setFacilityType] = useState("All");
  const [threeDApproved, setThreeDApproved] = useState(false);
  const [objective, setObjective] = useState("Evaluate market opportunity");
  const decisionRef = useRef<HTMLElement>(null);
  const evidenceRef = useRef<HTMLElement>(null);
  const [comparison, setComparison] = useState("IND");
  const [workingNotes, setWorkingNotes] = useState<Record<string, { hypothesis: string; action: string; reviewed: string[] }>>({});
  const country = byId.get(selected);
  const layer = catalog.layers[layerIndex] ?? catalog.layers[0];
  const candidate = country ? sourceByCode.get(country.iso2) : undefined;
  const other = byId.get(comparison);
  const matches = useMemo(() => countries.filter((item) =>
    [item.name, item.id, item.iso2, item.aliases].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [query]);
  const therapies = catalog.therapies.filter((item) => item.toLocaleLowerCase().includes(therapyQuery.trim().toLocaleLowerCase()));
  const local = resolveAtlasLocalScope(atlasCities, atlasFacilities, { country: selected, region: regionID, city: cityID, facility: facilityID, facilityType });
  const { regions, region, cities, city, facilities, facility } = local;
  function chooseCountry(id: string) {
    setSelected(id); setRegionID(""); setCityID(""); setFacilityID(""); setFacilityType("All");
  }
  function chooseRegion(value: string) {
    setRegionID(value); setCityID(""); setFacilityID("");
  }
  function chooseCity(id: string) {
    setCityID(id); setFacilityID("");
  }
  const scopeKey = JSON.stringify([selected, therapy, layerIndex, mode, mode === "Compare" ? comparison : null, objective, geoLevel, geoLevel !== "global" ? region || null : null, geoLevel !== "global" ? city?.id ?? null : null, geoLevel === "facility" ? facility?.id ?? null : null]);
  const notes = workingNotes[scopeKey] ?? { hypothesis: "", action: "", reviewed: [] };
  function updateNotes(patch: Partial<typeof notes>) {
    setWorkingNotes((previous) => ({ ...previous, [scopeKey]: { ...(previous[scopeKey] ?? { hypothesis: "", action: "", reviewed: [] }), ...patch } }));
  }
  if (!country || !layer) return null;
  // Capture the validated country for the deferred export callback.
  const exportCountry = country;
  const camera = atlasReferenceCamera(geoLevel, country, city, facility);
  const focus = camera.point;
  const geoPoints = geoLevel === "global" ? [country] : geoLevel === "national" ? cities : facilities;
  function chooseGeoPoint(id: string) {
    if (geoLevel === "national" && cities.some(item => item.id === id)) chooseCity(id);
    else if (geoLevel === "facility" && facilities.some(item => item.id === id)) setFacilityID(id);
    else if (geoLevel === "global" && byId.has(id)) chooseCountry(id);
  }
  function exportBrief() {
    const brief = { product: "NovaPharm Atlas", status: "Research scope only; no verified market metric or recommendation",
      market: exportCountry.name, comparison: mode === "Compare" ? other?.name : null, therapy, layer: layer?.name,
      objective, evidenceRequired: layer?.drivers, geography: { level: geoLevel, effectiveMapLevel: camera.effectiveLevel, marketId: exportCountry.id, region: geoLevel !== "global" ? region || null : null, cityId: geoLevel !== "global" ? city?.id ?? null : null, city: geoLevel !== "global" ? city?.name ?? null : null, facilityId: geoLevel === "facility" ? facility?.id ?? null : null, facility: geoLevel === "facility" ? facility?.name ?? null : null, analyticalCoverage: "unverified" }, selfReviewedDrivers: notes.reviewed, hypothesis: notes.hypothesis, nextAction: notes.action };
    const url = URL.createObjectURL(new Blob([JSON.stringify(brief, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "nova-atlas-research-brief.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="atlas-v4" aria-label="NovaPharm Atlas" style={{ color: "#0b0b0e", background: "#f8f7f3", padding: "clamp(12px, 2vw, 24px)", display: "grid", gap: 16 }}>
    <style>{` .atlas-v4 button { cursor:pointer; min-height:44px; border:1px solid #dedcd5; border-radius:8px; padding:8px 12px; background:#fff; color:#0b0b0e; } .atlas-v4 button[aria-pressed=true] { background:#0b0b0e; color:#fff; } .atlas-v4 input:not([type=checkbox]), .atlas-v4 select, .atlas-v4 textarea { color:#0b0b0e; background:#fff; border:1px solid #dedcd5; border-radius:8px; min-height:44px; padding:10px; max-width:100%; width:100%; } .atlas-v4 button:focus-visible,.atlas-v4 input:focus-visible,.atlas-v4 select:focus-visible,.atlas-v4 textarea:focus-visible { outline:3px solid #2546d8; outline-offset:2px; } .atlas-v4-mapdesk { display:grid; grid-template-columns:minmax(180px, 0.8fr) minmax(0, 3fr) minmax(200px, 1fr); background:#fff; border:1px solid #dedcd5; border-radius:14px; overflow:hidden; align-items:start; } .atlas-v4-layers { display:grid; gap:6px; padding:12px; min-width:0; } .atlas-v4-layers button { width:100%; } .atlas-v4-mapbody { min-width:0; padding:10px; border-inline:1px solid #dedcd5; } .atlas-v4-summary { padding:16px; min-width:0; overflow-wrap:anywhere; } @media(max-width:1100px) { .atlas-v4-mapdesk { grid-template-columns:minmax(170px, 0.8fr) minmax(0, 3fr); } .atlas-v4-summary { grid-column:1/-1; border-top:1px solid #dedcd5; } } @media(max-width:650px) { .atlas-v4-mapdesk { grid-template-columns:minmax(0,1fr); } .atlas-v4-layers { display:flex; flex-wrap:wrap; } .atlas-v4-layers button { width:auto; max-width:100%; } .atlas-v4-mapbody { border-inline:0; } } `}</style>
    <header style={{ borderBottom: "1px solid #dedcd5", paddingBottom: 16 }}>
      <p style={{ ...caption, color: blue }}>ATLAS / GLOBAL HEALTHCARE INTELLIGENCE</p>
      <h1 style={{ fontSize: "clamp(28px, 4vw, 48px)", letterSpacing: "-0.04em", marginBlock: 8 }}>Intelligence, at every scale.</h1>
      <p>From global market signals to local geography. Investigate the evidence, then make the decision.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><button type="button" onClick={() => evidenceRef.current?.scrollIntoView({ block: "start" })}>Inspect evidence</button><button type="button" onClick={() => decisionRef.current?.scrollIntoView({ block: "start" })}>Build decision brief</button></div>
      <p role="note" style={caption}>MAPS EDITION · Evidence-only workspace · No synthetic market scores. Existing governed evidence remains separate below.</p>
    </header>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: 12 }}>
      <label style={{ display: "grid", gap: 6 }}>Search country or territory ({countries.length})
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Country, ISO code or alias" />
        <select aria-label="Select market" value={selected} onChange={(event) => chooseCountry(event.target.value)}>
          {!matches.some((item) => item.id === selected) && <option value={selected}>{country.name} (selected)</option>}
          {matches.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.iso2}</option>)}
        </select>
      </label>
      <label style={{ display: "grid", gap: 6 }}>Search therapeutic areas ({catalog.therapies.length})
        <input type="search" value={therapyQuery} onChange={(event) => setTherapyQuery(event.target.value)} placeholder="Therapy, ATC or device" />
        <select aria-label="Therapeutic area" value={therapy} onChange={(event) => setTherapy(event.target.value)}>
          {!therapies.includes(therapy) && <option value={therapy}>{therapy}</option>}
          {therapies.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label style={{ display: "grid", gap: 6 }}>Analysis mode
        <select value={mode} onChange={(event) => setMode(event.target.value)}>{["Explore", "Compare", "Foresight"].map((item) => <option key={item}>{item}</option>)}</select>
        {mode === "Compare" && <select aria-label="Comparison market" value={comparison} onChange={(event) => setComparison(event.target.value)}>
          {countries.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
      </label>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(170px, 100%), 1fr))", gap: 8 }}>{([{ id: "global", title: "01 / Global intelligence", sub: "Understand the world." }, { id: "national", title: "02 / National & regional", sub: "Understand the market." }, { id: "facility", title: "03 / Facility intelligence", sub: "Understand the institution." }] as const).map((item) => <button type="button" key={item.id} aria-pressed={geoLevel === item.id} onClick={() => setGeoLevel(item.id)} style={{ textAlign: "left", minHeight: 64 }}><strong>{item.title}</strong><small style={{ display: "block" }}>{item.sub}</small></button>)}</div>
    <div className="atlas-v4-mapdesk">
    <fieldset className="atlas-v4-layers" style={{ border: 0, margin: 0, minWidth: 0 }}>
      <legend style={{ ...caption, marginBottom: 8 }}>Intelligence layers</legend>
      <div className="atlas-v4-layers">
      {catalog.layers.map((item, index) => {
        const LayerIcon = layerIcons[item.kind as keyof typeof layerIcons] ?? TrendingUp;
        const active = layerIndex === index;
        return <button type="button" key={item.name} aria-pressed={active}
          style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, border: active ? "1px solid #0b0b0e" : "1px solid #dedcd5", borderRadius: 10, padding: "10px 13px", background: active ? "#0b0b0e" : "#fff", color: active ? "#fff" : "#0b0b0e", textAlign: "left", fontWeight: active ? 600 : 400 }}
          onClick={() => setLayerIndex(index)}><LayerIcon aria-hidden="true" size={18} strokeWidth={1.6} /><span>{item.name}<small style={{ display: "block", fontWeight: 400 }}>{item.subtitle}</small></span></button>;
      })}
      </div>
    </fieldset>
    <div className="atlas-v4-mapbody">
      <p style={caption}>World / {country.name}{geoLevel !== "global" && region ? ` / ${region}` : ""}{geoLevel !== "global" && city ? ` / ${city.name}` : ""}{geoLevel === "facility" && facility ? ` / ${facility.name}` : ""}</p>
      <p style={caption}>{layer.name} · {therapy}</p>
      {geoLevel !== "global" && <>
        <label style={{ display: "grid", gap: 6 }}>Region ({regions.length} represented in reference directory)
          <select value={region} onChange={(event) => chooseRegion(event.target.value)}>
            <option value="">All represented regions</option>
            {regions.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label style={{ display: "grid", gap: 6 }}>City ({cities.length} reference records)
          <select value={city?.id ?? ""} onChange={(event) => chooseCity(event.target.value)}>
            <option value="">Select a reference city</option>
            {cities.map(item => <option key={item.id} value={item.id}>{item.name} · {item.region}</option>)}
          </select>
        </label>
        <p role="status" style={caption}>{cities.length ? "Reference cities only; not a complete administrative geography." : "No reference cities in this scope; coverage unknown."}</p>
      </>}
      {geoLevel === "facility" && <>
        <label style={{ display: "grid", gap: 6 }}>Institution type
          <select value={facilityType} onChange={(event) => { setFacilityType(event.target.value); setFacilityID(""); }}>
            {["All", "Hospital", "Research", "Pharmacy", "Manufacturer", "Logistics"].map(item => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label style={{ display: "grid", gap: 6 }}>Institution ({facilities.length} source-linked reference records)
          <select disabled={!city} value={facility?.id ?? ""} onChange={(event) => setFacilityID(event.target.value)}>
            <option value="">Select an institution</option>
            {facilities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <p role="status" style={caption}>{!city ? "Select a city to inspect its reference institutions." : !facilities.length ? "No matching directory records; institution coverage unknown." : !facility ? "Select a record before focusing on the institution." : "Source-linked identity only; analytical observations not admitted."}</p>
      </>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}><button type="button" aria-pressed={basemap === "reference"} onClick={() => setBasemap("reference")}>Reference map</button><button type="button" aria-pressed={basemap === "google"} onClick={() => setBasemap("google")}>Google Maps 2D</button><button type="button" aria-pressed={basemap === "3d"} onClick={() => setBasemap("3d")}>Photorealistic 3D</button></div>
      {basemap === "3d" && <>{!threeDApproved ? <div style={panel}><h3>Explore the world in 3D</h3><p>3D map loads may incur Google Maps charges. Building imagery varies by location. Open only when needed.</p><button type="button" onClick={() => setThreeDApproved(true)}>Load 3D map</button></div> : <AtlasPhotorealisticMap focus={focus} points={geoPoints} level={camera.effectiveLevel} onPoint={chooseGeoPoint} enabled={true} />}</>}
      <div hidden={basemap !== "google"}><AtlasGoogleMap market={focus} color={layer.color} kind={layer.kind} scope={camera.effectiveLevel} zoom={camera.zoom} /></div>
      <div hidden={basemap !== "reference"}><AtlasMap selected={selected} compare={mode === "Compare" ? comparison : null} color={layer.color} kind={layer.kind} onSelect={chooseCountry} /></div>
      <p style={caption}>250 markets · 51 therapeutic filters · 8 layers · No location permission requested</p>
    </div>
      <article className="atlas-v4-summary">
        <p style={caption}>{layer.name.toUpperCase()} / {country.region}</p>
        <h2>{geoLevel === "facility" ? facility?.name ?? city?.name ?? country.name : geoLevel === "national" ? city?.name ?? country.name : country.name}</h2>
        {geoLevel === "facility" && <AtlasInstitution facility={facility} />}
        {geoLevel !== "global" && <p style={caption}>Reference directory · {local.countryCities.length} cities in this market · {regions.length} represented regions · {city ? local.cityFacilities.length + " institution records in selected city" : "No city selected"}. Counts describe the directory, not real-world coverage.</p>}
        {geoLevel !== "global" && <p>Regional and institution-specific analytical data is not admitted. Directory records are source-linked examples, not comprehensive coverage.</p>}
        <p>{therapy}</p>
        <p>{layer.heading}</p>
        <p>{layer.question}</p>
        <hr />
        <p style={caption}>{layer.metric}</p>
        <strong style={{ fontSize: 26 }}>Not available</strong>
        <p>Accepted comparable observations required. No score, ranking or forecast is inferred.</p>
        {mode === "Compare" && <p>Comparison: {other?.name} · comparative evidence not admitted.</p>}
        {mode === "Foresight" && <p>Scenario model gated pending accepted time series and backtests.</p>}
        <button type="button" onClick={() => evidenceRef.current?.scrollIntoView({ block: "start" })}>Inspect evidence &amp; assumptions</button>
      </article>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: 12 }}>
      <article ref={evidenceRef} style={{ ...panel, background: "#fff" }}>
        <p style={{ ...caption, borderTop: "4px solid #d52b2f", paddingTop: 10 }}>ATLAS RESEARCH DESK</p>
        <h2>Evidence, before insight.</h2>
        <p>{candidate ? `${candidate.candidateSourceCount} registered publisher candidate(s)` : "National source discovery required"}. Candidate metadata is not licensed pharmaceutical data.</p>
        {candidate?.candidateSources.map((source) => <p key={source.candidateKey}>{source.provider} · rights review required</p>)}
        <h3>What drives the outcome?</h3>
        {layer.drivers.map((driver) => <div key={driver} style={{ paddingBlock: 8, borderBottom: "1px solid #dedcd5" }}>{driver} <span style={caption}>· evidence required</span></div>)}
        <h3>Evidence review coverage</h3>
        <div style={{ display: "grid", gap: 8 }}>{[{ label: "Self-reviewed topics", count: notes.reviewed.length }, { label: "Topics requiring evidence", count: layer.drivers.length }].map((item) => <div key={item.label}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{item.label}</span><strong>{item.count}</strong></div><div style={{ height: 8, background: "#ebe9e2", borderRadius: 4 }}><div style={{ height: 8, width: `${item.count / Math.max(1, layer.drivers.length) * 100}%`, background: "#2546d8", borderRadius: 4 }} /></div></div>)}</div>
        <p style={caption}>Review counts describe workflow progress only, not verified data coverage. Analytical charts appear only when compatible admitted observations exist.</p>
        <h3>Evidence &amp; lineage</h3><p>Country → regulator → authorisation → medicine → manufacturer → procurement → supply risk.</p><p style={caption}>Proposed relationships; not an ingested knowledge graph.</p>
      </article>
      <article ref={decisionRef} style={{ ...panel, background: "#fff" }}>
        <p style={{ ...caption, color: blue }}>PROJECT PANDORA / DECISION WORKSPACE</p>
        <h2>From insight to conviction.</h2>
        <p>{country.name} · {therapy} · {layer.name}</p>
        <h3>01 / Frame</h3><label style={{ display: "grid", gap: 6 }}>Decision objective<select value={objective} onChange={(event) => setObjective(event.target.value)}>{["Evaluate market opportunity", "Enter a new market", "Launch a medicine or device", "Find an alternative supplier", "Evaluate pricing and access", "Assess a regulatory pathway", "Investigate a clinical opportunity", "Mitigate a supply risk"].map((item) => <option key={item}>{item}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>Working hypothesis<textarea value={notes.hypothesis} onChange={(event) => updateNotes({ hypothesis: event.target.value })} maxLength={2000} rows={3} /></label>
        <fieldset style={{ border: 0, margin: "12px 0", padding: 0 }}>
          <legend>02 / Investigate · Evidence review checklist</legend>
          <p style={caption}>{notes.reviewed.length} of {layer.drivers.length} topics self-reviewed. This is not evidence admission or independent verification.</p>
          {layer.drivers.map((driver) => <label key={driver} style={{ display: "flex", alignItems: "center", gap: 8, paddingBlock: 6 }}><input type="checkbox" checked={notes.reviewed.includes(driver)} onChange={(event) => updateNotes({ reviewed: event.target.checked ? [...notes.reviewed, driver] : notes.reviewed.filter((item) => item !== driver) })} />{driver}</label>)}
        </fieldset>
        <h3>03 / Decide</h3><p>Decision readiness: evidence not admitted.</p><label style={{ display: "grid", gap: 6 }}>Next action<textarea value={notes.action} onChange={(event) => updateNotes({ action: event.target.value })} maxLength={2000} rows={3} /></label>
        <p style={caption}>Notes are scoped to the chosen market, therapy, layer and analysis mode; held in memory only. Export only non-sensitive research notes.</p>
        <button type="button" onClick={exportBrief}>Export research brief</button>
      </article>
    </div>
    <article style={{ ...panel, background: "#fff" }}><p style={caption}>MARKET UNIVERSE / COMPARATIVE INTELLIGENCE</p><h2>Market in context.</h2><p>Selected and comparison markets · click a market to investigate it. Comparable pharmaceutical observations are not yet available.</p><div style={{ overflowX: "auto" }}><table style={{ width: "100%", textAlign: "left", borderCollapse: "collapse" }}><thead><tr>{["Market", "Region", "Publisher candidates", "Analytical evidence"].map((item) => <th key={item} scope="col" style={{ padding: 8, borderBottom: "1px solid #dedcd5" }}>{item}</th>)}</tr></thead><tbody>{(mode === "Compare" && other && other.id !== country.id ? [country, other] : [country]).map((item) => <tr key={item.id}><td><button type="button" onClick={() => chooseCountry(item.id)}>{item.name}</button></td><td>{item.region}</td><td>{sourceByCode.get(item.iso2)?.candidateSourceCount ?? "Discovery required"}</td><td>Not available</td></tr>)}</tbody></table></div></article>
    <GlobalDataCoverage iso2={country.iso2} />
  </section>;
}
