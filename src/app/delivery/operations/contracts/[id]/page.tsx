import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { contractStatus, STATUS_LABEL } from "@/lib/delivery/contracts";
import { CONTRACT_TONE } from "@/lib/delivery/contract-tone";
import { BASIS_LABEL, type Basis } from "@/lib/delivery/estimator";
import { PageHeader, Card, CardHeader, Badge } from "@/components/ui/misc";
import { ContractActions, ContractForm, Documents } from "@/components/delivery/contracts-ui";

export const metadata = { title: "Contract" };
const day = (d: Date) => d.toLocaleDateString("en-CA");

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await pageContext();
  const { id } = await params;
  const k = await db.deliveryContract.findFirst({ where: { id, workspaceId: ctx.workspace.id }, include: { client: true, documents: { select: { id: true, name: true, kind: true, size: true, createdAt: true }, orderBy: { createdAt: "desc" } } } });
  if (!k) notFound();
  const status = contractStatus(k);
  const monthsLeft = k.endDate ? Math.max(0, (k.endDate.getTime() - Math.max(Date.now(), k.startDate.getTime())) / (30.44 * 86400_000)) : 12;
  const horizon = Math.min(monthsLeft, 12);
  const locations = k.locations as { label: string; address: string }[];
  const contacts = k.client.contacts as { name: string | null; title: string | null; email: string | null; phone: string | null }[];
  const renewedFrom = k.renewedFromId ? await db.deliveryContract.findFirst({ where: { id: k.renewedFromId, workspaceId: ctx.workspace.id }, select: { id: true, title: true } }) : null;
  const rows: [string, React.ReactNode][] = [
    ["Client", <Link key="c" className="text-orange-700 hover:underline dark:text-orange-300" href={`/delivery/operations/clients/${k.clientId}`}>{k.client.name}</Link>],
    ["Monthly value", <span key="v">${k.monthlyValue.toLocaleString("en-CA")} <Badge tone="slate">{BASIS_LABEL[k.valueBasis as Basis] ?? k.valueBasis}</Badge></span>],
    ["Revenue forecast", status === "CANCELLED" || status === "EXPIRED" ? "—" : `About $${Math.round(k.monthlyValue * horizon).toLocaleString("en-CA")} over the next ${Math.round(horizon)} month(s) — estimate${k.endDate ? "" : " (open-ended; 12 months shown)"}`],
    ["Dates", `${day(k.startDate)} → ${k.endDate ? day(k.endDate) : "open-ended"}${k.renewalDate ? ` · renewal ${day(k.renewalDate)}` : ""} · reminders ${k.reminderDays} days ahead`],
    ["Approval", k.approvedAt ? `Approved ${day(k.approvedAt)}` : "Not approved — it can't become active until it is"],
    ["Payment terms", k.paymentTerms || "—"],
    ["Staffing required", `${k.driversRequired} driver(s), ${k.vehiclesRequired} vehicle(s). Assignments come with Employees and Vehicles (phase 8).`],
    ["Service requirements", k.serviceRequirements || "—"],
    ["Delivery locations", locations.length ? locations.map((l) => `${l.label}: ${l.address}`).join(" · ") : "—"],
    ["Client contacts", contacts.length ? contacts.map((x) => [x.name ?? "Contact", x.title, x.email, x.phone].filter(Boolean).join(", ")).join(" · ") : (k.client.phone ?? k.client.email ?? "—")],
  ];
  if (renewedFrom) rows.push(["Renews", <Link key="r" className="hover:underline" href={`/delivery/operations/contracts/${renewedFrom.id}`}>{renewedFrom.title}</Link>]);
  if (k.cancelledAt) rows.push(["Cancelled", `${day(k.cancelledAt)}${k.cancelReason ? ` — ${k.cancelReason}` : ""}`]);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/delivery/operations/contracts" className="hover:underline">Contracts</Link>}
        title={k.title}
        description={k.reference ? `Ref. ${k.reference}` : undefined}
        actions={<div className="flex items-center gap-3"><Badge tone={CONTRACT_TONE[status]}>{STATUS_LABEL[status]}</Badge><ContractActions id={k.id} status={status} approved={Boolean(k.approvedAt)} hasEnd={Boolean(k.endDate)} /></div>}
      />
      <Card>
        <dl className="divide-y divide-border text-sm">
          {rows.map(([a, b]) => <div key={a} className="grid grid-cols-[180px_1fr] gap-3 px-5 py-2"><dt className="text-muted">{a}</dt><dd>{b}</dd></div>)}
        </dl>
      </Card>
      <Card>
        <CardHeader title="Documents" />
        <div className="p-5"><Documents contractId={k.id} docs={JSON.parse(JSON.stringify(k.documents))} /></div>
      </Card>
      {status !== "CANCELLED" && (
        <div className="space-y-3">
          <h2 className="text-[15px] font-semibold">Edit contract</h2>
          <ContractForm
            contractId={k.id}
            clients={[{ id: k.clientId, name: k.client.name }]}
            initial={{ clientId: k.clientId, title: k.title, reference: k.reference, monthlyValue: k.monthlyValue, valueBasis: k.valueBasis, startDate: k.startDate.toISOString(), endDate: k.endDate?.toISOString() ?? null, renewalDate: k.renewalDate?.toISOString() ?? null, paymentTerms: k.paymentTerms, serviceRequirements: k.serviceRequirements, locations, driversRequired: k.driversRequired, vehiclesRequired: k.vehiclesRequired, reminderDays: k.reminderDays, notes: k.notes }}
          />
        </div>
      )}
    </div>
  );
}
