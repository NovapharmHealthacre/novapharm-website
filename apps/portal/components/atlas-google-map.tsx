"use client";

import { useEffect, useRef, useState } from "react";

type Coordinate = { lat: number; lng: number };
type Market = { name: string; lat: number; lon: number };
type MapHandle = { setCenter: (center: Coordinate) => void; setZoom: (zoom: number) => void; setMapTypeId: (type: string) => void };
type CircleHandle = { setMap: (map: MapHandle | null) => void };
type MapsLibrary = {
  importLibrary?: (name: string) => Promise<unknown>;
  Map: new (element: HTMLElement, options: Record<string, unknown>) => MapHandle;
  Circle: new (options: Record<string, unknown>) => CircleHandle;
};
type MapsWindow = Window & { google?: { maps?: MapsLibrary }; novaAtlasMapsReady?: () => void; gm_authFailure?: () => void };
export const atlasMapsConfigured = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const allowedHost = "intelligence.novapharmhealthcare.com";
let pending: Promise<MapsLibrary> | undefined;

export function loadMaps(): Promise<MapsLibrary> {
  const browser = window as MapsWindow;
  if (!key || window.location.protocol !== "https:" || window.location.hostname !== allowedHost) return Promise.reject(new Error("Maps is not configured for this origin."));
  if (pending) return pending;
  if (browser.google?.maps?.Map) return Promise.resolve(browser.google.maps);
  pending = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce;
    if (!nonce) { reject(new Error("Map script requires a page nonce.")); return; }
    const timeout = window.setTimeout(() => reject(new Error("Map load timed out.")), 20000);
    browser.gm_authFailure = () => {
      window.clearTimeout(timeout);
      window.dispatchEvent(new Event("nova-atlas-map-auth-failure"));
      reject(new Error("Map authorization failed."));
    };
    browser.novaAtlasMapsReady = () => {
      window.clearTimeout(timeout);
      if (browser.google?.maps?.Map) resolve(browser.google.maps);
      else reject(new Error("Map library unavailable."));
    };
    const params = new URLSearchParams({ key, v: "quarterly", loading: "async", callback: "novaAtlasMapsReady", auth_referrer_policy: "origin" });
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.nonce = nonce;
    script.onerror = () => { window.clearTimeout(timeout); reject(new Error("Map script unavailable.")); };
    document.head.appendChild(script);
  });
  return pending;
}

export function AtlasGoogleMap({ market, color, kind }: { market: Market; color: string; kind: string }) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<MapHandle | null>(null);
  const maps = useRef<MapsLibrary | null>(null);
  const overlays = useRef<CircleHandle[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [satellite, setSatellite] = useState(true);
  const [overlay, setOverlay] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const fail = () => { if (!cancelled) setStatus("failed"); };
    window.addEventListener("nova-atlas-map-auth-failure", fail);
    void loadMaps().then((library) => {
      if (cancelled || !element.current) return;
      maps.current = library;
      map.current = new library.Map(element.current, {
        center: { lat: 20, lng: 0 }, zoom: 2, mapTypeId: "hybrid",
        streetViewControl: false, mapTypeControl: false, fullscreenControl: true,
        clickableIcons: false, gestureHandling: "cooperative",
        keyboardShortcuts: true, renderingType: "RASTER",
      });
      setStatus("ready");
    }).catch(fail);
    return () => {
      cancelled = true;
      window.removeEventListener("nova-atlas-map-auth-failure", fail);
      overlays.current.forEach((overlay) => { overlay.setMap(null); });
      overlays.current = [];
      map.current = null;
      maps.current = null;
    };
  }, [enabled]);
  useEffect(() => {
    if (status !== "ready" || !map.current || !maps.current) return;
    const position = { lat: market.lat, lng: market.lon };
    map.current.setCenter(position);
    overlays.current.forEach((overlay) => { overlay.setMap(null); });
    overlays.current = [];
    if (!overlay) return;
    // A fixed-radius reference ring, never a measured value or a facility coordinate.
    const options = { map: map.current, center: position, radius: 45000, strokeColor: color, strokeOpacity: 1, strokeWeight: 2, fillOpacity: 0, clickable: false };
    overlays.current = [new maps.current.Circle(options)];
    if (kind === "rings") overlays.current.push(new maps.current.Circle({ ...options, radius: 22500 }));
  }, [status, market, color, kind, overlay]);
  useEffect(() => { if (status === "ready") map.current?.setMapTypeId(satellite ? "hybrid" : "roadmap"); }, [status, satellite]);
  if (!key) return <p>Google Maps is not configured in this build. Select Reference map to continue.</p>;
  return <section aria-label="Google Maps geographic reference" style={{ border: "1px solid #dedcd5", borderRadius: 16, padding: 12, display: "grid", gap: 8 }}>
    <div style={{ display: "grid", gap: 4, paddingBlock: 6 }}>
      <strong style={{ fontSize: 20, letterSpacing: "-0.025em" }}>{market.name}</strong>
      <span style={{ fontSize: 12 }}>Google Maps · {satellite ? "Satellite and roads" : "Road map"} · Reference geography</span>
    </div>
    <p>Optional interactive basemap. Opening it makes a billable map load and shares ordinary browser connection information and public reference coordinates with Google. No device location, patient information or research notes are sent.</p>
    {!enabled && <button type="button" onClick={() => { setStatus("loading"); setEnabled(true); }}>Open interactive Google map</button>}
    {enabled && status !== "failed" && <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" disabled={status !== "ready"} onClick={() => { map.current?.setCenter({ lat: 20, lng: 0 }); map.current?.setZoom(2); }}>World</button>
        <button type="button" disabled={status !== "ready"} onClick={() => { map.current?.setCenter({ lat: market.lat, lng: market.lon }); map.current?.setZoom(6); }}>Selected market</button>
        <button type="button" disabled={status !== "ready"} onClick={() => { map.current?.setCenter({ lat: market.lat, lng: market.lon }); map.current?.setZoom(15); }}>Local reference</button>
        <button type="button" disabled={status !== "ready"} aria-pressed={satellite} onClick={() => setSatellite(!satellite)}>Satellite</button>
        <button type="button" disabled={status !== "ready"} aria-pressed={overlay} onClick={() => setOverlay(!overlay)}>Intelligence overlay</button>
      </div>
      <div ref={element} style={{ width: "100%", height: "clamp(280px, 48vw, 560px)" }} />
    </>}
    <p role="status">{status === "failed" ? "Google Maps unavailable. Select Reference map to continue." : status === "loading" ? "Loading Google Maps…" : status === "ready" ? `${market.name} · ${overlay ? "Reference ring, not analytical intensity." : "Reference ring hidden."}` : "Google map has not been loaded."}</p>
  </section>;
}
