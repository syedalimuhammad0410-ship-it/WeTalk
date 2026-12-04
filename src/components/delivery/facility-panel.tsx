"use client";
import { LiveMap } from "../map/live-map";

type F = { footprintM2?: number | null; buildingType?: string | null; buildingLevels?: string | null; roads?: string[]; industrialArea?: string | null; streetView?: string; note?: string };
/** Facility intelligence: real map + approximate 3D model (labelled), OSM footprint, roads, photos with their sources. */
export function FacilityPanel({ lead }: { lead: { id: string; name: string; lat: number | null; lng: number | null; city: string | null; address: string | null; website: string | null; phone: string | null; facility: Record<string, unknown>; photos: { url: string; kind: string; source?: string }[]; osmRef: string | null; researchStage: string; lastVerifiedAt: string | null } }) {
  const f = lead.facility as F;
  return (
    <section className="rounded-xl border border-border bg-surface">
      <header className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3.5">
        <h2 className="text-[14px] font-semibold">Facility intelligence</h2>
        <span className="text-xs text-muted">Research stage: {lead.researchStage.toLowerCase()}{lead.lastVerifiedAt ? ` · verified ${new Date(lead.lastVerifiedAt).toLocaleDateString("en-CA")}` : ""}</span>
      </header>
      <div className="grid gap-5 p-5 xl:grid-cols-[1.3fr_1fr]">
        <div>
          {lead.lat != null ? <LiveMap points={[{ id: lead.id, name: lead.name, lat: lead.lat, lng: lead.lng, city: lead.city, address: lead.address, website: lead.website, phone: lead.phone }]} height={340} /> : <div className="flex h-[340px] items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted">Location not known yet — no map.</div>}
          <p className="mt-1.5 text-[11px] text-muted">Map and 3D buildings: OpenStreetMap / OpenFreeMap. Use “3D view” on the pin — buildings are <b>approximate 3D models</b> from map data, not photographs.</p>
        </div>
        <div className="space-y-3 text-sm">
          <dl className="grid grid-cols-[150px_1fr] gap-y-1.5">
            <dt className="text-muted">Building footprint</dt><dd>{f.footprintM2 ? `~${f.footprintM2.toLocaleString("en-CA")} m² (OpenStreetMap outline)` : "Not mapped"}</dd>
            <dt className="text-muted">Building type</dt><dd>{f.buildingType ?? "Unknown"}{f.buildingLevels ? ` · ${f.buildingLevels} levels` : ""}</dd>
            <dt className="text-muted">Industrial area</dt><dd>{f.industrialArea ?? "Not in a mapped industrial zone"}</dd>
            <dt className="text-muted">Major roads nearby</dt><dd>{f.roads?.length ? f.roads.join(", ") : "None within 1.5 km on the map"}</dd>
            <dt className="text-muted">Street View</dt><dd className="text-muted">{f.streetView ?? "Unavailable (no Google key configured)"}</dd>
            <dt className="text-muted">Satellite imagery</dt><dd className="text-muted">Unavailable (no licensed imagery source configured)</dd>
            {lead.osmRef && <><dt className="text-muted">Map record</dt><dd><a className="text-orange-700 hover:underline dark:text-orange-300" href={`https://www.openstreetmap.org/${lead.osmRef}`} target="_blank" rel="noreferrer">OpenStreetMap {lead.osmRef}</a></dd></>}
          </dl>
          <div>
            <p className="mb-1.5 text-[12px] font-medium uppercase tracking-wide text-muted">Photos</p>
            {lead.photos.length === 0 ? <p className="text-muted">No real photos found. (Company website had none; Street View/Places photos need a Google key.)</p> : (
              <div className="flex flex-wrap gap-2">{lead.photos.map((p) => <figure key={p.url}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={p.url} alt={`${lead.name} — image from ${p.kind === "WEBSITE" ? "company website" : p.kind}`} className="h-28 w-40 rounded-lg border border-border object-cover" loading="lazy" /><figcaption className="text-[10px] text-muted">{p.kind === "WEBSITE" ? "From company website" : p.kind}</figcaption></figure>)}</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
