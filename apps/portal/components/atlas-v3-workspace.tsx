"use client";

import { CreditCard, FlaskConical, Package, Pill, ShieldCheck, Stethoscope, TrendingUp, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import sourceDirectory from "../../../docs/intelligence/country-101-client-catalog-20261118.json";
import catalog from "../data/atlas-v3-catalog.json";
import rawGeography from "../data/atlas-v3-geography.json";
import { AtlasGoogleMap } from "./atlas-google-map";

type Ring = readonly (readonly [number, number])[];
type Shape = readonly [string, string, readonly (readonly Ring[])[]];
const geography = rawGeography as unknown as readonly Shape[];
const countries = catalog.countries;
const byId = new Map(countries.map((country) => [country.id, country]));
const sourceByCode = new Map(sourceDirectory.countries.map((country) => [country.iso2, country]));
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
        ctx.fillStyle = id === selected && kind === "choropleth" ? color : id === compare ? "#8297c0" : night ? "#354759" : "#d9dfd8";
        ctx.strokeStyle = id === selected ? color : night ? "#637586" : "#ffffff";
        ctx.lineWidth = id === selected ? 1.5 : 0.6;
        ctx.fill(path, "evenodd");
        ctx.stroke(path);
        if (byId.has(id)) nextPaths.push({ id, path });
      }
      if (country) {
        const [x, y] = project(country.lon, country.lat);
        drawScopeMarker(ctx, x, y, kind, color);
      }
      paths.current = nextPaths;
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [selected, compare, color, kind, country, zoom, night, pan]);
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
  const [comparison, setComparison] = useState("IND");
  const [workingNotes, setWorkingNotes] = useState<Record<string, { hypothesis: string; action: string; reviewed: string[] }>>({});
  const scopeKey = JSON.stringify([selected, therapy, layerIndex, mode, mode === "Compare" ? comparison : null]);
  const notes = workingNotes[scopeKey] ?? { hypothesis: "", action: "", reviewed: [] };
  function updateNotes(patch: Partial<typeof notes>) {
    setWorkingNotes((previous) => ({ ...previous, [scopeKey]: { ...(previous[scopeKey] ?? { hypothesis: "", action: "", reviewed: [] }), ...patch } }));
  }
  const country = byId.get(selected);
  const layer = catalog.layers[layerIndex] ?? catalog.layers[0];
  const candidate = country ? sourceByCode.get(country.iso2) : undefined;
  const other = byId.get(comparison);
  const matches = useMemo(() => countries.filter((item) =>
    [item.name, item.id, item.iso2, item.aliases].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [query]);
  const therapies = catalog.therapies.filter((item) => item.toLocaleLowerCase().includes(therapyQuery.trim().toLocaleLowerCase()));
  if (!country || !layer) return null;
  function exportBrief() {
    const brief = { product: "NovaPharm Atlas", status: "Research scope only; no verified market metric or recommendation",
      market: country?.name, comparison: mode === "Compare" ? other?.name : null, therapy, layer: layer?.name,
      evidenceRequired: layer?.drivers, selfReviewedDrivers: notes.reviewed, hypothesis: notes.hypothesis, nextAction: notes.action };
    const url = URL.createObjectURL(new Blob([JSON.stringify(brief, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "nova-atlas-research-brief.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section aria-label="NovaPharm Atlas" style={{ color: "#0b0b0e", background: "#fff", padding: "clamp(12px, 2vw, 24px)", display: "grid", gap: 16 }}>
    <header style={{ borderBottom: "1px solid #dedcd5", paddingBottom: 16 }}>
      <p style={{ ...caption, color: blue }}>ATLAS / GLOBAL HEALTHCARE INTELLIGENCE</p>
      <h1 style={{ fontSize: "clamp(28px, 4vw, 48px)", letterSpacing: "-0.04em", marginBlock: 8 }}>Intelligence, in perspective.</h1>
      <p>Understand the landscape. Investigate the evidence. Decide what comes next.</p>
      <p role="note" style={caption}>Research workspace candidate · no live global analytical scores. Existing governed evidence remains separate below.</p>
    </header>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: 12 }}>
      <label style={{ display: "grid", gap: 6 }}>Search country or territory ({countries.length})
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Country, ISO code or alias" />
        <select aria-label="Select market" value={selected} onChange={(event) => setSelected(event.target.value)}>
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
    <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend style={{ ...caption, marginBottom: 8 }}>Intelligence layers</legend>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {catalog.layers.map((item, index) => {
        const LayerIcon = layerIcons[item.kind as keyof typeof layerIcons] ?? TrendingUp;
        const active = layerIndex === index;
        return <button type="button" key={item.name} aria-pressed={active}
          style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, border: active ? "1px solid #0b0b0e" : "1px solid #dedcd5", borderRadius: 10, padding: "10px 13px", background: active ? "#0b0b0e" : "#fff", color: active ? "#fff" : "#0b0b0e", textAlign: "left", fontWeight: active ? 600 : 400 }}
          onClick={() => setLayerIndex(index)}><LayerIcon aria-hidden="true" size={18} strokeWidth={1.6} />{item.name}</button>;
      })}
      </div>
    </fieldset>
    <AtlasGoogleMap market={country} color={layer.color} kind={layer.kind} />
    <AtlasMap selected={selected} compare={mode === "Compare" ? comparison : null} color={layer.color} kind={layer.kind} onSelect={setSelected} />
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(250px, 100%), 1fr))", gap: 12 }}>
      <article style={panel}>
        <p style={caption}>{layer.name.toUpperCase()} / {country.region}</p>
        <h2>{country.name}</h2>
        <p>{therapy}</p>
        <p>{layer.heading}</p>
        <p>{layer.question}</p>
        <hr />
        <p style={caption}>{layer.metric}</p>
        <strong style={{ fontSize: 26 }}>Not available</strong>
        <p>Accepted comparable observations required. No score, ranking or forecast is inferred.</p>
        {mode === "Compare" && <p>Comparison: {other?.name} · comparative evidence not admitted.</p>}
        {mode === "Foresight" && <p>Scenario model gated pending accepted time series and backtests.</p>}
      </article>
      <article style={panel}>
        <p style={{ ...caption, borderTop: "4px solid #d52b2f", paddingTop: 10 }}>ATLAS RESEARCH DESK</p>
        <h2>Evidence, before insight.</h2>
        <p>{candidate ? `${candidate.candidateSourceCount} registered publisher candidate(s)` : "National source discovery required"}. Candidate metadata is not licensed pharmaceutical data.</p>
        {candidate?.candidateSources.map((source) => <p key={source.candidateKey}>{source.provider} · rights review required</p>)}
        <h3>What drives the outcome?</h3>
        {layer.drivers.map((driver) => <div key={driver} style={{ paddingBlock: 8, borderBottom: "1px solid #dedcd5" }}>{driver} <span style={caption}>· evidence required</span></div>)}
        <p style={caption}>Analytical charts appear only when compatible admitted observations exist.</p>
      </article>
      <article style={panel}>
        <p style={{ ...caption, color: blue }}>PROJECT PANDORA / DECISION WORKSPACE</p>
        <h2>From insight to conviction.</h2>
        <p>{country.name} · {therapy} · {layer.name}</p>
        <label style={{ display: "grid", gap: 6 }}>Working hypothesis<textarea value={notes.hypothesis} onChange={(event) => updateNotes({ hypothesis: event.target.value })} maxLength={2000} rows={3} /></label>
        <fieldset style={{ border: 0, margin: "12px 0", padding: 0 }}>
          <legend>Evidence review checklist</legend>
          <p style={caption}>{notes.reviewed.length} of {layer.drivers.length} topics self-reviewed. This is not evidence admission or independent verification.</p>
          {layer.drivers.map((driver) => <label key={driver} style={{ display: "flex", alignItems: "center", gap: 8, paddingBlock: 6 }}><input type="checkbox" checked={notes.reviewed.includes(driver)} onChange={(event) => updateNotes({ reviewed: event.target.checked ? [...notes.reviewed, driver] : notes.reviewed.filter((item) => item !== driver) })} />{driver}</label>)}
        </fieldset>
        <label style={{ display: "grid", gap: 6 }}>Next action<textarea value={notes.action} onChange={(event) => updateNotes({ action: event.target.value })} maxLength={2000} rows={3} /></label>
        <p style={caption}>Notes are scoped to the chosen market, therapy, layer and analysis mode; held in memory only. Export only non-sensitive research notes.</p>
        <button type="button" onClick={exportBrief}>Export research brief</button>
      </article>
    </div>
  </section>;
}
