import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { PageHeader, Card, CardHeader, Badge, ScoreRing } from "@/components/ui/misc";
import type { ScoreLine } from "@/lib/delivery/scoring";
import { EstimateInputs } from "@/lib/delivery/estimator";
import { costsFor, outreachHistory, sendableAddresses } from "@/lib/server/delivery/sales";
import { SalesPanel } from "@/components/delivery/sales-panel";
import { FacilityPanel } from "@/components/delivery/facility-panel";
import { ConvertLead } from "@/components/delivery/contracts-ui";

export const metadata = { title: "Prospect" };

const KIND: Record<string, { label: string; tone: "emerald" | "sky" | "amber" | "violet" }> = {
  VERIFIED: { label: "Verified", tone: "emerald" },
  CUSTOMER_PROVIDED: { label: "Customer-provided", tone: "sky" },
  ASSUMPTION: { label: "Assumption", tone: "amber" },
  AI_ESTIMATE: { label: "AI estimate", tone: "violet" },
};
const tri = (v: string) => (v === "YES" ? "Yes" : v === "NO" ? "No" : "Unknown");
const Src = ({ url }: { url?: string | null }) => (url ? <a href={url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-xs text-orange-700 hover:underline dark:text-orange-300">source <ExternalLink className="h-3 w-3" /></a> : null);

export default async function DeliveryLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await pageContext();
  const { id } = await params;
  const l = await db.deliveryLead.findFirst({ where: { id, workspaceId: ctx.workspace.id }, include: { contacts: true, facts: { orderBy: { createdAt: "asc" } }, client: { select: { id: true } } } });
  if (!l) notFound();
  const [costs, est, materials, addresses, history, activeTask] = await Promise.all([
    costsFor(ctx.workspace.id),
    db.deliveryEstimate.findUnique({ where: { leadId: l.id } }),
    db.deliverySalesMaterial.findMany({ where: { leadId: l.id } }),
    sendableAddresses(ctx.workspace.id, l.id),
    outreachHistory(ctx.workspace.id, l.id),
    db.claudeTask.findFirst({ where: { workspaceId: ctx.workspace.id, type: "DELIVERY_SALES", status: { in: ["QUEUED", "RUNNING", "PAUSED"] }, parameters: { path: ["leadIds"], array_contains: [l.id] } }, select: { id: true, status: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const parsedInputs = est ? EstimateInputs.safeParse(est.inputs) : null;
  const lines = l.scoreBreakdown as unknown as ScoreLine[];
  const warehouses = l.warehouses as { address: string; sourceUrl: string }[];
  const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
  const rows: [string, React.ReactNode][] = [
    ["Website", l.website ? <a href={l.website.startsWith("http") ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer noopener" className="text-orange-700 hover:underline dark:text-orange-300">{l.website}</a> : "Unknown"],
    ["Main address", [l.address, l.city, l.region, l.postalCode].filter(Boolean).join(", ") || "Unknown"],
    ["Industry", `${l.industry}${l.subcategory ? ` · ${l.subcategory}` : ""}`],
    ["Products distributed", l.products ?? "Unknown"],
    ["Ships products", tri(l.shipsProducts)],
    ["Serves target region", tri(l.servesRegion)],
    ["Customers", l.customerType === "UNKNOWN" ? "Unknown" : l.customerType === "BOTH" ? "Businesses and consumers" : l.customerType],
    ["Recurring delivery evidence", l.recurringEvidence ?? "None found"],
    ["Own delivery fleet", tri(l.ownFleet)],
    ["Uses third-party couriers", tri(l.thirdPartyCouriers)],
    ["Public delivery info", l.deliveryInfo ?? "None found"],
    ["Locations", l.locationsCount ?? "Unknown"],
    ["Phone", l.phone ? <a href={`tel:${l.phone}`} className="hover:underline">{l.phone}</a> : "Unknown"],
    ["Business email", l.email ? <span>{l.email} <Src url={l.emailSourceUrl} /></span> : "None published"],
    ["Contact page", l.contactPageUrl ? <Src url={l.contactPageUrl} /> : "Unknown"],
    ["Cargo suitability", <span key="s">{l.suitability.toLowerCase()}{l.suitabilityNotes ? ` — ${l.suitabilityNotes}` : ""}</span>],
  ];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/delivery/leads" className="hover:underline">Delivery Leads</Link>} title={l.name} description={`${l.city}${l.region ? `, ${l.region}` : ""} · added ${l.createdAt.toLocaleDateString("en-CA")}${l.taskId ? " by Claude" : ""}`} actions={<div className="flex items-center gap-2"><Badge tone={l.status === "QUALIFIED" ? "orange" : "slate"}>{l.status.toLowerCase()}</Badge>{l.client ? <Link className="text-sm text-orange-700 hover:underline dark:text-orange-300" href={`/delivery/operations/clients/${l.client.id}`}>Open client</Link> : <ConvertLead leadId={l.id} />}</div>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Research" description="Unknown means it couldn't be verified from public sources — nothing is guessed." />
            <dl className="divide-y divide-border text-sm">
              {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[200px_1fr] gap-3 px-5 py-2"><dt className="text-muted">{k}</dt><dd className="text-fg">{v}</dd></div>)}
            </dl>
          </Card>
          <Card>
            <CardHeader title="Contacts" description="Public contacts only; emails confirmed on the cited page." />
            {l.contacts.length === 0 ? <p className="px-5 py-4 text-sm text-muted">No named contacts found publicly.</p> : (
              <ul className="divide-y divide-border text-sm">
                {l.contacts.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5">
                    <span className="font-medium">{c.name ?? "General contact"}</span>
                    <Badge tone="slate">{c.role.toLowerCase().replace("_", " ")}</Badge>
                    {c.title && <span className="text-muted">{c.title}</span>}
                    {c.email && <span>{c.email}{c.emailVerified ? " ✓" : ""}</span>}
                    {c.phone && <a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a>}
                    {c.profileUrl && <Src url={c.profileUrl} />}
                    <span className="ml-auto"><Src url={c.sourceUrl} /></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Research records" description="Each finding with how it is known." />
            {l.facts.length === 0 ? <p className="px-5 py-4 text-sm text-muted">No research records.</p> : (
              <ul className="divide-y divide-border text-sm">
                {l.facts.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-start gap-2 px-5 py-2.5">
                    <Badge tone={KIND[f.kind]?.tone ?? "slate"}>{KIND[f.kind]?.label ?? f.kind}</Badge>
                    <span className="text-muted">{f.field.replace(/_/g, " ")}:</span>
                    <span className="min-w-0 flex-1">{f.value}{f.onPage ? <span className="ml-1 text-xs text-emerald-700 dark:text-emerald-300">(found on page)</span> : null}</span>
                    <Src url={f.sourceUrl} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {warehouses.length > 0 && (
            <Card>
              <CardHeader title="Warehouses / distribution locations" />
              <ul className="divide-y divide-border text-sm">{warehouses.map((w, i) => <li key={i} className="flex gap-2 px-5 py-2">{w.address} <span className="ml-auto"><Src url={w.sourceUrl} /></span></li>)}</ul>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex items-center gap-4">
              <ScoreRing value={l.score} label="Score" />
              <div className="text-sm"><p className="font-semibold">Qualification score</p><p className="text-muted">Research confidence: {l.confidence?.toLowerCase() ?? "—"}</p></div>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm">
              {lines.map((s) => (
                <li key={s.key}>
                  <div className="flex justify-between"><span>{s.label}</span><span className="tabular-nums font-medium">{s.points}/{s.max}</span></div>
                  <div className="mt-1 h-1.5 rounded bg-subtle"><div className="h-1.5 rounded bg-orange-600" style={{ width: `${(s.points / s.max) * 100}%` }} /></div>
                  {s.reason && <p className="mt-1 text-xs text-muted">{s.reason}</p>}
                  {s.note && <p className="text-xs text-amber-700 dark:text-amber-300">Adjusted: {s.note}</p>}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5 text-sm">
            <p className="font-semibold">Missing information</p>
            {list(l.missingInfo).length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">{list(l.missingInfo).map((m, i) => <li key={i}>{m}</li>)}</ul> : <p className="mt-1 text-muted">None listed.</p>}
            <p className="mt-4 font-semibold">Qualification questions</p>
            {list(l.questions).length ? <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">{list(l.questions).map((m, i) => <li key={i}>{m}</li>)}</ol> : <p className="mt-1 text-muted">None listed.</p>}
            <p className="mt-4 font-semibold">Sources</p>
            <ul className="mt-2 space-y-1">{list(l.sources).map((u) => <li key={u} className="truncate"><a href={u} target="_blank" rel="noreferrer noopener" className="text-orange-700 hover:underline dark:text-orange-300">{u}</a></li>)}</ul>
          </Card>
        </div>
      </div>
      <FacilityPanel lead={{ id: l.id, name: l.name, lat: l.lat, lng: l.lng, city: l.city, address: l.address, website: l.website, phone: l.phone, facility: l.facility as Record<string, unknown>, photos: l.photos as { url: string; kind: string; source?: string }[], osmRef: l.osmRef, researchStage: l.researchStage, lastVerifiedAt: l.lastVerifiedAt?.toISOString() ?? null }} />
      <SalesPanel
        leadId={l.id}
        leadName={l.name}
        costs={costs}
        estimateRow={est && parsedInputs?.success ? { inputs: parsedInputs.data, notes: est.notes, updatedBy: est.updatedBy } : null}
        materials={JSON.parse(JSON.stringify(materials))}
        addresses={addresses}
        history={JSON.parse(JSON.stringify(history))}
        activeTask={activeTask}
      />
    </div>
  );
}
