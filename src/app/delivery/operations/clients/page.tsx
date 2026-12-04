import Link from "next/link";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { contractStatus } from "@/lib/delivery/contracts";
import { invoiceState } from "@/lib/delivery/finance";
import { financeData } from "@/lib/server/delivery/finance";
import { DPage, Kpi, Empty, money } from "@/components/delivery/ui";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Clients" };

/** Operations › Clients: client directory with revenue, balances and status. */
export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const sp = await searchParams;
  const [clients, f, jobs] = await Promise.all([
    db.deliveryClient.findMany({ where: { workspaceId: ws }, orderBy: { name: "asc" }, include: { contracts: { select: { approvedAt: true, cancelledAt: true, startDate: true, endDate: true, monthlyValue: true } } } }),
    financeData(ws),
    db.deliveryJob.groupBy({ by: ["clientId"], where: { workspaceId: ws, status: "DELIVERED" }, _count: true }),
  ]);
  const delivered = Object.fromEntries(jobs.map((j) => [j.clientId ?? "", j._count]));
  const rows = clients.map((c) => {
    const active = c.contracts.filter((k) => contractStatus(k) === "ACTIVE");
    const states = f.invoices.filter((i) => i.clientId === c.id).map((i) => invoiceState(i, f.payments));
    const outstanding = states.reduce((s, x) => s + x.outstanding, 0);
    const overdue = states.some((x) => x.status === "OVERDUE");
    const status = overdue ? "Overdue balance" : active.length ? "Active" : c.contracts.some((k) => contractStatus(k) === "UPCOMING") ? "Upcoming" : "No active contract";
    return { ...c, activeCount: active.length, monthly: active.reduce((s, k) => s + k.monthlyValue, 0), outstanding, status, deliveries: delivered[c.id] ?? 0 };
  }).filter((c) => (!sp.q || `${c.name} ${c.city ?? ""} ${c.email ?? ""}`.toLowerCase().includes(sp.q.toLowerCase())) && (!sp.status || c.status === sp.status));
  const tone: Record<string, string> = { Active: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", Upcoming: "bg-sky-500/10 text-sky-700 dark:text-sky-300", "Overdue balance": "bg-red-500/10 text-red-700 dark:text-red-300", "No active contract": "bg-zinc-500/10 text-zinc-600" };
  return (
    <DPage title="Clients" description="Every client, their contracts, revenue, balances and delivery history. Open a client for the full profile." actions={<ButtonLink href="/delivery/operations/clients/new"><Plus className="h-4 w-4" /> Add client</ButtonLink>}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Clients" value={clients.length} />
        <Kpi label="With active contracts" value={rows.filter((r) => r.activeCount).length} />
        <Kpi label="Monthly contract revenue" value={money(rows.reduce((s, r) => s + r.monthly, 0))} />
        <Kpi label="Outstanding invoices" value={money(rows.reduce((s, r) => s + r.outstanding, 0))} tone={rows.some((r) => r.status === "Overdue balance") ? "bad" : "default"} />
      </div>
      <form className="flex flex-wrap gap-2 rounded-xl border border-border bg-surface p-2">
        <input name="q" defaultValue={sp.q} placeholder="Search clients" aria-label="Search clients" className="h-9 w-64 rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-orange-500" />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Account status" className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"><option value="">All statuses</option>{Object.keys(tone).map((s) => <option key={s}>{s}</option>)}</select>
        <button className="h-9 rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white dark:bg-zinc-700">Filter</button>
      </form>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        {rows.length === 0 ? <Empty text={clients.length ? "No clients match." : "No clients yet — win a lead in Delivery Leads or add one."} /> : (
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b border-border bg-subtle/50 text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2.5">Client</th><th className="px-3 py-2.5">Contact</th><th className="px-3 py-2.5">Address</th><th className="px-3 py-2.5 text-right">Active contracts</th><th className="px-3 py-2.5 text-right">Monthly revenue</th><th className="px-3 py-2.5 text-right">Deliveries</th><th className="px-3 py-2.5 text-right">Outstanding</th><th className="px-5 py-2.5">Status</th></tr></thead>
            <tbody className="divide-y divide-border">{rows.map((c) => (
              <tr key={c.id} className="hover:bg-subtle/40">
                <td className="px-5 py-2.5"><Link className="font-medium hover:underline" href={`/delivery/operations/clients/${c.id}`}>{c.name}</Link></td>
                <td className="px-3 py-2.5 text-muted">{[c.phone, c.email].filter(Boolean).join(" · ") || "—"}</td>
                <td className="max-w-[240px] truncate px-3 py-2.5 text-muted">{[c.address, c.city].filter(Boolean).join(", ") || "—"}</td>
                <td className="px-3 py-2.5 text-right">{c.activeCount}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(c.monthly)}</td>
                <td className="px-3 py-2.5 text-right">{c.deliveries}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(c.outstanding)}</td>
                <td className="px-5 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone[c.status]}`}>{c.status}</span></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </DPage>
  );
}
