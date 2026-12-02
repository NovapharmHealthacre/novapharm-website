"use client";

import { useEffect, useRef, useState } from "react";
import directory from "../data/atlas-geographic-directory.json";
import { atlasMapsConfigured, loadMaps } from "./atlas-google-map";

export type GeoLevel = "global" | "national" | "facility";
type Point = { id: string; name: string; lat: number; lon: number };
type Camera = { center: { lat: number; lng: number; altitude: number }; range: number; tilt: number; heading: number };
type Map3D = HTMLElement & {
  flyCameraTo(options: { endCamera: Camera; durationMillis: number }): void | Promise<void>;
  flyCameraAround(options: { camera: Camera; durationMillis: number; repeatCount: number }): void | Promise<void>;
  stopCameraAnimation(): void | Promise<void>;
  center: Camera["center"]; range: number; tilt: number; heading: number; mode: string;
};
type Maps3D = { Map3DElement: new (options: Camera & { mode: string }) => Map3D; Marker3DInteractiveElement?: new (options: Record<string, unknown>) => HTMLElement; MarkerInteractiveElement?: new (options: Record<string, unknown>) => HTMLElement };
export const atlasCities = directory.cities;
export const atlasFacilities = directory.facilities;
const modules = [
  ["Institution overview", "Identity, address and ownership"],
  ["Medicine intelligence", "Prescribing and therapeutic demand"],
  ["Procurement intelligence", "Tenders and purchasing activity"],
  ["Clinical intelligence", "Registered trials and research activity"],
  ["Supply intelligence", "Documented supplier relationships"],
  ["Regulatory intelligence", "Registrations and inspections"],
  ["Commercial intelligence", "Evidence-backed opportunities"],
  ["Risk intelligence", "Documented operational risks"],
];

export function AtlasInstitution({ facility }: { facility: typeof atlasFacilities[number] | undefined }) {
  if (!facility) return <p>No institution is selected in the source-linked reference directory. Absence of a record is not evidence that no institution exists.</p>;
  return <article aria-label="Institution intelligence profile" style={{ display: "grid", gap: 10 }}>
    <h3>{facility.name}</h3>
    <p>{facility.type} · {facility.address}</p>
    <p>{facility.owner}</p>
    <a href={facility.source} target="_blank" rel="noreferrer">Official institution source</a>
    <p>Source-linked identity and address. Approximate reference coordinates; building boundaries and capabilities not verified.</p>
    {modules.map(([name, description], index) => <div key={name} style={{ borderTop: "1px solid #dedcd5", paddingTop: 8 }}><strong>{name}</strong><p>{description}</p><small>{index === 0 ? "Source-linked directory record" : "Evidence not available · source admission required"}</small></div>)}
    <h3>Connected objects</h3><p>{facility.name} → {facility.owner} → {facility.address}</p><p>Identity relationships only. No inferred supply, procurement or clinical links.</p>
  </article>;
}

export function AtlasPhotorealisticMap({ focus, points, level, onPoint, enabled }: { focus: Point; points: Point[]; level: GeoLevel; onPoint: (id: string) => void; enabled: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map3D | null>(null);
  const lib = useRef<Maps3D | null>(null);
  const markers = useRef<HTMLElement[]>([]);
  const [status, setStatus] = useState("idle");
  const [satellite, setSatellite] = useState(false);
  const [overlay, setOverlay] = useState(true);
  const camera: Camera = { center: { lat: focus.lat, lng: focus.lon, altitude: 0 }, range: level === "global" ? 14000000 : level === "national" ? 750000 : 1400, tilt: level === "facility" ? 55 : 0, heading: 0 };
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: number | undefined;
    const fail = () => { if (!cancelled) { setStatus("failed"); if (timer !== undefined) window.clearTimeout(timer); } };
    window.addEventListener("nova-atlas-map-auth-failure", fail);
    void loadMaps().then(async (maps) => {
      if (cancelled || !container.current || !maps.importLibrary) { if (!cancelled) fail(); return; }
      const library = await maps.importLibrary("maps3d") as Maps3D;
      if (cancelled || !container.current) return;
      if (!library.Map3DElement || !(library.Marker3DInteractiveElement || library.MarkerInteractiveElement)) { fail(); return; }
      lib.current = library;
      const instance = new library.Map3DElement({ ...cameraRef.current, mode: "HYBRID" });
      instance.style.width = "100%";
      instance.style.height = "100%";
      instance.addEventListener("gmp-error", fail);
      instance.addEventListener("gmp-click", () => { void Promise.resolve(instance.stopCameraAnimation()).catch(() => undefined); });
      map.current = instance;
      container.current.replaceChildren(instance);
      setStatus("ready");
    }).catch(fail);
    timer = window.setTimeout(() => { if (!map.current) fail(); }, 30000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("nova-atlas-map-auth-failure", fail);
      if (map.current) { void Promise.resolve(map.current.stopCameraAnimation()).catch(() => undefined); map.current.remove(); }
      map.current = null; lib.current = null; markers.current = [];
    };
  }, [enabled]);
  useEffect(() => {
    const instance = map.current;
    if (status !== "ready" || !instance) return;
    const target: Camera = { center: { lat: focus.lat, lng: focus.lon, altitude: 0 }, range: level === "global" ? 14000000 : level === "national" ? 750000 : 1400, tilt: level === "facility" ? 55 : 0, heading: 0 };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let superseded = false;
    void Promise.resolve().then(() => instance.stopCameraAnimation()).then(() => {
      if (superseded || map.current !== instance) return;
      if (reduced) { instance.center = target.center; instance.range = target.range; instance.tilt = target.tilt; instance.heading = target.heading; return; }
      return instance.flyCameraTo({ endCamera: target, durationMillis: 1800 });
    }).catch(() => { if (!superseded && map.current === instance) setStatus("failed"); });
    return () => { superseded = true; };
  }, [status, focus.lat, focus.lon, level]);
  useEffect(() => {
    if (status !== "ready" || !map.current || !lib.current) return;
    const Marker = lib.current.Marker3DInteractiveElement ?? lib.current.MarkerInteractiveElement;
    if (!Marker) return;
    for (const marker of markers.current) marker.remove();
    markers.current = [];
    if (!overlay) return;
    for (const point of points) {
      const marker = new Marker({ position: { lat: point.lat, lng: point.lon, altitude: 0 }, label: point.name, altitudeMode: "CLAMP_TO_GROUND" });
      marker.addEventListener("gmp-click", (event) => { event.stopPropagation(); onPoint(point.id); });
      map.current.append(marker); markers.current.push(marker);
    }
    return () => { for (const marker of markers.current) marker.remove(); markers.current = []; };
  }, [status, points, onPoint, overlay]);
  useEffect(() => { if (map.current && status === "ready") map.current.mode = satellite ? "SATELLITE" : "HYBRID"; }, [status, satellite]);
  if (!atlasMapsConfigured) return <p>3D Maps is not configured for this build. Choose the independent reference map.</p>;
  if (!enabled) return null;
  return <section aria-label="Photorealistic geographic exploration" style={{ display: "grid", gap: 8 }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      <button type="button" aria-pressed={satellite} disabled={status !== "ready"} onClick={() => setSatellite(!satellite)}>Satellite imagery</button>
      <button type="button" aria-pressed={overlay} disabled={status !== "ready"} onClick={() => setOverlay(!overlay)}>Reference markers</button>
      <button type="button" disabled={status !== "ready" || level !== "facility"} onClick={() => {
        const instance = map.current;
        if (instance && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) void Promise.resolve().then(() => instance.flyCameraAround({ camera: cameraRef.current, durationMillis: 12000, repeatCount: 1 })).catch(() => setStatus("failed"));
      }}>Orbit institution</button>
      <button type="button" disabled={status !== "ready"} onClick={() => { void Promise.resolve(map.current?.stopCameraAnimation()).catch(() => undefined); }}>Stop motion</button>
    </div>
    <div ref={container} style={{ minHeight: 360, height: "clamp(360px, 55vw, 700px)", background: "#e9edf0" }} />
    <p role="status">{status === "failed" ? "3D map unavailable. Switch to Reference map or Google Maps 2D." : status === "ready" ? "3D map initialized · building coverage varies by location; terrain may appear without building meshes." : "Loading 3D map…"}</p>
    <p>Google imagery and attribution remain separate from NovaPharm data. Markers indicate public approximate reference coordinates, not analytical intensity. No device location or patient information.</p>
  </section>;
}
