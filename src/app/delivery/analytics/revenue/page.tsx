import Link from "next/link";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { periodReport, periods } from "@/lib/delivery/finance";
import { contractSummary } from "@/lib/delivery/contracts";
import { BarChart } from "@/components/delivery/bar-chart";
import { DPage, Kpi, Panel, Empty, money } from "@/components/delivery/ui";

export const metadata = { title: "Revenue" };
const RANGES = { "3": 3, "6": 6, "12": 12, "24": 24 } as const;

export default async function RevenuePage({ searchParams }: { searchParams: Promise<{ months?: string }> }) {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const n = RANGES[(await searchParams).months as keyof typeof RANGES] ?? 12;
  const [f, clients, contracts, delivered] = await Promise.all([
    financeData(ws),
    db.deliveryClient.findMany({ where: { workspaceId: ws }, select: { id: true, name: true } }),
    db.deliveryContract.findMany({ where: { workspaceId: ws } }),
    db.deliveryJob.findMany({ where: { workspaceId: ws, status: "DELIVERED" }, select: { deliveredAt: true } }),
  ]);
  const ps = periods("month", n);
  const from = ps[0]!.from, to = ps[ps.length - 1]!.to;
  const rows = ps.map((p) => ({ p, r: periodReport(f.invoices, f.payments, f.expenses, p.from, p.to) }));
  const issued = f.invoices.filter((i) => i.issuedAt && !i.voidedAt && i.issueDate >= from && i.issueDate < to);
  const total = issued.reduce((s, i) => s + i.amount, 0);
  const deliveries = delivered.filter((d) => d.deliveredAt && d.deliveredAt >= from && d.deliveredAt < to).length;
  const half = Math.floor(rows.length / 2);
  const prev = rows.slice(0, half).reduce((s, x) => s + x.r.invoiced, 0), cur = rows.slice(half).reduce((s, x) => s + x.r.invoiced, 0);
  const growth = prev > 0 ? ((cur - prev) / prev) * 100 : null;
  const sum = contractSummary(contracts);
  const by = (key: (i: (typeof issued)[number]) => string | null | undefined) => { const m = new Map<string, number>(); for (const i of issued) { const k = key(i) ?? "none"; m.set(k, (m.get(k) ?? 0) + i.amount); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const cname = Object.fromEntries(clients.map((c) => [c.id, c.name]));
  const kname = Object.fromEntries(contracts.map((k) => [k.id, k.title]));
  return (
    <DPage title="Revenue" description="Invoiced revenue (issued invoices, ex. tax, by issue date) and money received (by payment date)." actions={<div className="flex rounded-lg border border-border bg-surface p-0.5 text-sm">{Object.keys(RANGES).map((k) => <Link key={k} href={`?months=${k}`} className={`rounded-md px-3 py-1.5 ${String(n) === k ? "bg-orange-600 font-semibold text-white" : "text-muted hover:text-fg"}`}>{k} mo</Link>)}</div>}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label={`Revenue (${n} mo)`} value={money(total)} />
        <Kpi label="Received" value={money(rows.reduce((s, x) => s + x.r.received, 0))} />
        <Kpi label="Recurring (MRR)" value={money(sum.mrr)} hint={`+ ${money(sum.upcomingMrr)} upcoming`} />
        <Kpi label="Revenue per delivery" value={deliveries ? money(total / deliveries) : "—"} hint={`${deliveries} completed deliveries`} />
        <Kpi label="Growth" value={growth == null ? "—" : `${growth >= 0 ? "+" : ""}${growth.toFixed(0)}%`} hint="Second half vs first half of range" tone={growth == null ? "default" : growth >= 0 ? "good" : "bad"} />
      </div>
      <Panel title="Revenue by month" description="Invoiced vs received">
        <BarChart title="Monthly" height={260} series={[{ key: "invoiced", label: "Invoiced" }, { key: "received", label: "Received" }]} rows={rows.map(({ p, r }) => ({ label: p.label, values: { invoiced: r.invoiced, received: r.received } }))} />
      </Panel>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Revenue by client" flush>{by((i) => i.clientId).length === 0 ? <Empty text="No issued invoices in this range." /> : <table className="w-full text-sm"><tbody className="divide-y divide-border">{by((i) => i.clientId).map(([k, v]) => <tr key={k}><td className="px-5 py-2"><Link className="hover:underline" href={`/delivery/operations/clients/${k}`}>{cname[k] ?? "—"}</Link></td><td className="w-1/2 px-3 py-2"><div className="h-2 rounded bg-orange-500/80" style={{ width: `${(v / (total || 1)) * 100}%` }} /></td><td className="px-5 py-2 text-right tabular-nums">{money(v)}</td></tr>)}</tbody></table>}</Panel>
        <Panel title="Revenue by contract" flush>{by((i) => i.contractId).length === 0 ? <Empty text="No issued invoices in this range." /> : <table className="w-full text-sm"><tbody className="divide-y divide-border">{by((i) => i.contractId).map(([k, v]) => <tr key={k}><td className="px-5 py-2">{k === "none" ? <span className="text-muted">Not linked to a contract</span> : <Link className="hover:underline" href={`/delivery/operations/contracts/${k}`}>{kname[k] ?? "—"}</Link>}</td><td className="w-1/2 px-3 py-2"><div className="h-2 rounded bg-sky-600/80" style={{ width: `${(v / (total || 1)) * 100}%` }} /></td><td className="px-5 py-2 text-right tabular-nums">{money(v)}</td></tr>)}</tbody></table>}</Panel>
      </div>
      <Panel title="Monthly detail" flush>
        <table className="w-full text-sm"><thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Month</th><th className="px-3 py-2 text-right">Invoiced</th><th className="px-3 py-2 text-right">Received</th><th className="px-5 py-2 text-right">Not yet received</th></tr></thead>
          <tbody className="divide-y divide-border">{[...rows].reverse().map(({ p, r }) => <tr key={p.label}><td className="px-5 py-2">{p.label}</td><td className="px-3 py-2 text-right tabular-nums">{money(r.invoiced)}</td><td className="px-3 py-2 text-right tabular-nums">{money(r.received)}</td><td className="px-5 py-2 text-right tabular-nums text-muted">{money(Math.max(0, r.invoiced - r.received))}</td></tr>)}</tbody></table>
      </Panel>
    </DPage>
  );
}
