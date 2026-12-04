import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { contractStatus, STATUS_LABEL } from "@/lib/delivery/contracts";
import { invoiceState } from "@/lib/delivery/finance";
import { DPage, Kpi, Panel, Empty, money } from "@/components/delivery/ui";
import { ButtonLink } from "@/components/ui/button";
import { ClientForm } from "@/components/delivery/contracts-ui";

export const metadata = { title: "Client" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const { id } = await params;
  const c = await db.deliveryClient.findFirst({ where: { id, workspaceId: ws }, include: { contracts: { orderBy: { startDate: "desc" } } } });
  if (!c) notFound();
  const [invoices, jobs] = await Promise.all([
    db.deliveryInvoice.findMany({ where: { workspaceId: ws, clientId: id }, include: { payments: true }, orderBy: { issueDate: "desc" } }),
    db.deliveryJob.findMany({ where: { workspaceId: ws, clientId: id }, orderBy: { scheduledAt: "desc" }, take: 30 }),
  ]);
  const ids = [id, ...c.contracts.map((k) => k.id), ...invoices.map((i) => i.id), ...(c.leadId ? [c.leadId] : [])];
  const activity = await db.activityLog.findMany({ where: { workspaceId: ws, action: { startsWith: "delivery." }, OR: ids.map((x) => ({ details: { string_contains: x } })) }, orderBy: { createdAt: "desc" }, take: 15 }).catch(() => []);
  const states = invoices.map((i) => ({ i, s: invoiceState({ ...i, contractId: i.contractId }, i.payments.map((p) => ({ invoiceId: p.invoiceId, date: p.date, amount: p.amount }))) }));
  const active = c.contracts.filter((k) => contractStatus(k) === "ACTIVE");
  const contacts = c.contacts as { name: string | null; role: string; title: string | null; email: string | null; phone: string | null }[];
  return (
    <DPage title={c.name} description={[c.address, c.city, c.region].filter(Boolean).join(", ") || undefined} actions={<><ButtonLink href={`/delivery/operations/contracts/new?clientId=${c.id}`}><Plus className="h-4 w-4" /> New contract</ButtonLink><ButtonLink variant="secondary" href="/delivery/operations/clients">All clients</ButtonLink></>}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="Monthly revenue" value={money(active.reduce((s, k) => s + k.monthlyValue, 0))} hint={`${active.length} active contract(s)`} />
        <Kpi label="Invoiced to date" value={money(states.filter((x) => !["DRAFT", "VOID"].includes(x.s.status)).reduce((s, x) => s + x.i.amount, 0))} />
        <Kpi label="Outstanding" value={money(states.reduce((s, x) => s + x.s.outstanding, 0))} tone={states.some((x) => x.s.status === "OVERDUE") ? "bad" : "default"} hint={`${states.filter((x) => x.s.status === "OVERDUE").length} overdue`} />
        <Kpi label="Deliveries" value={jobs.filter((j) => j.status === "DELIVERED").length} hint="Completed" />
        <Kpi label="Account status" value={states.some((x) => x.s.status === "OVERDUE") ? "Overdue" : active.length ? "Active" : "Inactive"} />
      </div>
      {c.leadId && <p className="text-sm text-muted">Won from <Link className="text-orange-700 hover:underline dark:text-orange-300" href={`/delivery/leads/${c.leadId}`}>its Delivery lead</Link> — research, estimate and emails are there.</p>}
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={`Contracts (${c.contracts.length})`} flush>
          {c.contracts.length === 0 ? <Empty text="No contracts yet." /> : <ul className="divide-y divide-border">{c.contracts.map((k) => <li key={k.id} className="flex items-center gap-3 px-5 py-2.5 text-sm"><Link className="flex-1 font-medium hover:underline" href={`/delivery/operations/contracts/${k.id}`}>{k.title}</Link><span className="text-muted">{money(k.monthlyValue)}/mo</span><span className="text-xs">{STATUS_LABEL[contractStatus(k)]}</span></li>)}</ul>}
        </Panel>
        <Panel title="Invoices" flush action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/analytics/finances">Finances</Link>}>
          {states.length === 0 ? <Empty text="No invoices yet." /> : <table className="w-full text-sm"><tbody className="divide-y divide-border">{states.slice(0, 12).map(({ i, s }) => <tr key={i.id}><td className="px-5 py-2 font-medium">{i.number}</td><td className="px-3 py-2 text-muted">{i.issueDate.toLocaleDateString("en-CA")}</td><td className="px-3 py-2 text-right tabular-nums">{money(s.total)}</td><td className="px-3 py-2 text-right tabular-nums text-muted">{money(s.outstanding)} due</td><td className="px-5 py-2 text-xs">{s.status.toLowerCase()}</td></tr>)}</tbody></table>}
        </Panel>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Delivery history" flush className="xl:col-span-2" action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/tracking">Tracking</Link>}>
          {jobs.length === 0 ? <Empty text="No deliveries for this client yet." /> : <table className="w-full text-sm"><tbody className="divide-y divide-border">{jobs.map((j) => <tr key={j.id}><td className="px-5 py-2"><Link className="font-medium hover:underline" href={`/delivery/tracking?job=${j.id}`}>{j.reference}</Link></td><td className="px-3 py-2 text-muted">{j.scheduledAt.toLocaleDateString("en-CA")}</td><td className="max-w-[300px] truncate px-3 py-2 text-muted">{j.dropoffAddress}</td><td className="px-5 py-2 text-xs">{j.status.toLowerCase().replace("_", " ")}</td></tr>)}</tbody></table>}
        </Panel>
        <Panel title="Contacts" flush>
          {contacts.length === 0 && !c.phone && !c.email ? <Empty text="No contacts on file." /> : <ul className="divide-y divide-border text-sm">{(c.phone || c.email) && <li className="px-5 py-2">Main · {[c.phone, c.email].filter(Boolean).join(" · ")}</li>}{contacts.map((x, i) => <li key={i} className="px-5 py-2">{[x.name ?? "Contact", x.title, x.email, x.phone].filter(Boolean).join(" · ")}</li>)}</ul>}
        </Panel>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Activity history" flush>{activity.length === 0 ? <Empty text="No recorded activity yet." /> : <ul className="divide-y divide-border">{activity.map((a) => <li key={a.id} className="flex gap-3 px-5 py-2 text-sm"><span className="w-24 shrink-0 text-xs text-muted">{a.createdAt.toLocaleDateString("en-CA")}</span><span>{a.summary}</span></li>)}</ul>}</Panel>
        <Panel title="Details and internal notes"><ClientForm clientId={c.id} initial={{ name: c.name, website: c.website, address: c.address, city: c.city, region: c.region, postalCode: c.postalCode, phone: c.phone, email: c.email, notes: c.notes }} /></Panel>
      </div>
    </DPage>
  );
}
