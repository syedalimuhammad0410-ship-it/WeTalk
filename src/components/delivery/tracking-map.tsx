"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as MlMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export type MapJob = { id: string; reference: string; status: string; pickup: [number, number] | null; dropoff: [number, number] | null; last: [number, number] | null; lastAt: string | null };
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const ACTIVE = ["ASSIGNED", "READY", "PICKED_UP", "IN_TRANSIT"];

/** Delivery map: pickups (dark), drop-offs (orange), planned route lines, and last MANUAL location updates (blue). */
export function TrackingMap({ jobs, selectedId, onSelect, height = 520 }: { jobs: MapJob[]; selectedId?: string | null; onSelect?: (id: string) => void; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    import("maplibre-gl").then((ml) => {
      if (cancelled || !box.current) return;
      const m = new ml.Map({ container: box.current, style: STYLE, center: [-79.64, 43.59], zoom: 9, attributionControl: { compact: true } });
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      m.on("load", () => { map.current = m; setReady(true); });
      m.on("error", () => setFailed(true));
    }).catch(() => setFailed(true));
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    import("maplibre-gl").then((ml) => {
      markers.current.forEach((x) => x.remove());
      markers.current = [];
      const features = jobs.filter((j) => j.pickup && j.dropoff).map((j) => ({ type: "Feature" as const, properties: { id: j.id, active: ACTIVE.includes(j.status) ? 1 : 0, sel: j.id === selectedId ? 1 : 0 }, geometry: { type: "LineString" as const, coordinates: [j.pickup!, j.last ?? j.pickup!, j.dropoff!] } }));
      const data = { type: "FeatureCollection" as const, features };
      const src = m.getSource("routes") as { setData?: (d: unknown) => void } | undefined;
      if (src?.setData) src.setData(data);
      else {
        m.addSource("routes", { type: "geojson", data });
        m.addLayer({ id: "routes", type: "line", source: "routes", paint: { "line-color": ["case", ["==", ["get", "sel"], 1], "#ea580c", ["==", ["get", "active"], 1], "#fb923c", "#a1a1aa"], "line-width": ["case", ["==", ["get", "sel"], 1], 5, 3], "line-dasharray": [2, 1.2] } });
      }
      const pin = (pos: [number, number], color: string, title: string, id: string, ring = false) => {
        const el = document.createElement("button");
        el.type = "button";
        el.title = title;
        el.setAttribute("aria-label", title);
        el.style.cssText = `width:${ring ? 18 : 14}px;height:${ring ? 18 : 14}px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgb(0 0 0/.35)${ring ? ",0 0 0 6px rgb(37 99 235/.25)" : ""};cursor:pointer`;
        el.onclick = () => onSelect?.(id);
        markers.current.push(new ml.Marker({ element: el }).setLngLat(pos).addTo(m));
      };
      const bounds = new ml.LngLatBounds();
      for (const j of jobs) {
        if (j.pickup) { pin(j.pickup, "#18181b", `${j.reference}: pickup`, j.id); bounds.extend(j.pickup); }
        if (j.dropoff) { pin(j.dropoff, "#ea580c", `${j.reference}: drop-off`, j.id); bounds.extend(j.dropoff); }
        if (j.last) { pin(j.last, "#2563eb", `${j.reference}: last manual update ${j.lastAt ? new Date(j.lastAt).toLocaleString("en-CA") : ""}`, j.id, true); bounds.extend(j.last); }
      }
      if (!bounds.isEmpty()) m.fitBounds(bounds, { padding: 60, maxZoom: 13, duration: 400 });
    });
  }, [jobs, ready, selectedId, onSelect]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-border" style={{ height }}>
      <div ref={box} className="h-full w-full" />
      {failed && <div className="absolute inset-0 flex items-center justify-center bg-surface text-sm text-muted">The map couldn&apos;t load. The job list still works.</div>}
      <div className="absolute bottom-2 left-2 flex flex-wrap gap-3 rounded-lg bg-surface/90 px-3 py-1.5 text-[11px] shadow">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-zinc-900" />Pickup</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-orange-600" />Drop-off</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-blue-600" />Last manual update</span>
        <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-orange-400" />Planned route</span>
      </div>
    </div>
  );
}
