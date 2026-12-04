import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DPage, Panel } from "@/components/delivery/ui";

export const metadata = { title: "Integrations" };

/** Integrations: what's connected, what's missing, usage, and how to configure. No secrets are shown. */
export default async function IntegrationsPage() {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const [creds, osm, conns, runs] = await Promise.all([
    db.integrationCredential.findMany({ where: { workspaceId: ws }, select: { provider: true, status: true } }),
    db.providerUsage.aggregate({ where: { workspaceId: ws, provider: "openstreetmap" }, _sum: { requests: true } }).catch(() => ({ _sum: { requests: null } })),
    db.claudeConnection.findMany({ where: { workspaceId: ws, revokedAt: null }, select: { lastSeenAt: true } }),
    db.deliveryProspectRun.aggregate({ where: { workspaceId: ws }, _sum: { discovered: true, completed: true } }),
  ]);
  const google = creds.find((c) => c.provider === "GOOGLE_PLACES");
  const rows: { name: string; status: "Connected" | "Missing" | "Error" | "Not used"; use: string; usage: string; setup: string }[] = [
    { name: "OpenStreetMap (Overpass + Nominatim)", status: "Connected", use: "Company discovery, addresses, building footprints, nearby roads, industrial zones", usage: `${osm._sum.requests ?? 0} discovery requests (WebScout) · ${runs._sum.discovered ?? 0} companies discovered by Delivery AI`, setup: "Free, no key. Public servers are rate-limited; Delivery AI rotates between three mirrors." },
    { name: "OpenFreeMap 3D maps", status: "Connected", use: "Interactive maps with 3D building models (approximate, from OSM)", usage: "Free tiles", setup: "No key needed." },
    { name: "Company websites", status: "Connected", use: "Description, phone, public email, shipping evidence, named managers, site photos", usage: `${runs._sum.completed ?? 0} companies researched`, setup: "Fetched politely (robots-aware), cached for 6 hours." },
    { name: "Google Places API", status: google ? (google.status === "CONNECTED" ? "Connected" : "Error") : "Missing", use: "Business details and photos", usage: "Paid per request", setup: "Add a working key in WebScout → Settings → Integrations, then ask Claude to enable it with a daily cap. Off by owner's choice (Dec 3 2026)." },
    { name: "Google Street View Static API", status: "Missing", use: "Street-level exterior photos", usage: "Paid per request", setup: "Uses the same Google key with the Street View Static API enabled. Shown as 'unavailable' until then." },
    { name: "Mapbox", status: "Not used", use: "Alternative maps / satellite imagery", usage: "—", setup: "Needs a Mapbox token (MAPBOX_TOKEN on the server). Not required: OpenFreeMap already provides 3D buildings." },
    { name: "Your Claude (task-ID bridge)", status: conns.length ? "Connected" : "Missing", use: "Deeper research, decision-makers via Chrome, sales prep, AI Assistant", usage: conns[0]?.lastSeenAt ? `Last seen ${conns[0].lastSeenAt.toLocaleString("en-CA")}` : "Not seen yet", setup: "WebScout → Claude → Connect Claude." },
  ];
  const tone = { Connected: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", Missing: "bg-zinc-500/10 text-zinc-600", Error: "bg-red-500/10 text-red-700 dark:text-red-300", "Not used": "bg-zinc-500/10 text-zinc-500" };
  return (
    <DPage title="Integrations" description="Data sources behind Delivery AI's prospecting. Keys live only in server environment variables or encrypted settings — never in the browser.">
      <Panel title="Data sources" flush>
        <table className="w-full text-sm"><thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Integration</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Used for</th><th className="px-3 py-2">Usage</th><th className="px-5 py-2">Configuration</th></tr></thead>
          <tbody className="divide-y divide-border">{rows.map((r) => <tr key={r.name} className="align-top"><td className="px-5 py-3 font-medium">{r.name}</td><td className="px-3 py-3"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone[r.status]}`}>{r.status}</span></td><td className="px-3 py-3 text-muted">{r.use}</td><td className="px-3 py-3 text-muted">{r.usage}</td><td className="px-5 py-3 text-muted">{r.setup}</td></tr>)}</tbody></table>
      </Panel>
    </DPage>
  );
}
