import Link from "next/link";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { clientPerformance } from "@/lib/delivery/finance";
import { contractStatus } from "@/lib/delivery/contracts";
import { DPage, Kpi, Panel, Empty, money } from "@/components/delivery/ui";

export const metadata = { title: "Client Performance" };

export default async function ClientPerformancePage() {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const [f, clients, contracts, jobs] = await Promise.all([
    financeData(ws),
    db.deliveryClient.findMany({ where: { workspaceId: ws }, select: { id: true, name: true } }),
    db.deliveryContract.findMany({ where: { workspaceId: ws } }),
    db.deliveryJob.findMany({ where: { workspaceId: ws, status: "DELIVERED" }, select: { clientId: true, deliveredAt: true } }),
  ]);
  const perf = new Map(clientPerformance(f.invoices, f.payments, f.expenses, f.contractClient).map((r) => [r.clientId, r]));
  const now = Date.now(), d90 = now - 90 * 86400_000, d180 = now - 180 * 86400_000;
  const rev = (cid: string, from: number, to: number) => f.invoices.filter((i) => i.clientId === cid && i.issuedAt && !i.voidedAt && +i.issueDate >= from && +i.issueDate < to).reduce((s, i) => s + i.amount, 0);
  const rows = clients.map((c) => {
    const p = perf.get(c.id);
    const recent = rev(c.id, d90, now), before = rev(c.id, d180, d90);
    return {
      id: c.id, name: c.name, invoiced: p?.invoiced ?? 0, received: p?.received ?? 0, outstanding: p?.outstanding ?? 0, margin: p?.margin ?? 0, costs: p?.attributedCosts ?? 0,
      deliveries: jobs.filter((j) => j.clientId === c.id).length,
      contractValue: contracts.filter((k) => k.clientId === c.id && contractStatus(k) === "ACTIVE").reduce((s, k) => s + k.monthlyValue, 0),
      growth: before > 0 ? ((recent - before) / before) * 100 : null,
    };
  }).sort((a, b) => b.invoiced - a.invoiced);
  const top = rows[0];
  const maxRev = Math.max(1, ...rows.map((r) => r.invoiced));
  return (
    <DPage title="Client Performance" description="Compare clients on revenue, delivery volume, profitability, contract value, growth and balances. Profit counts only costs you linked to their contracts.">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Clients invoiced" value={rows.filter((r) => r.invoiced).length} hint={`of ${rows.length}`} />
        <Kpi label="Top client" value={top && top.invoiced ? top.name : "—"} hint={top && top.invoiced ? money(top.invoiced) : undefined} />
        <Kpi label="Deliveries completed" value={rows.reduce((s, r) => s + r.deliveries, 0)} />
        <Kpi label="Outstanding balances" value={money(rows.reduce((s, r) => s + r.outstanding, 0))} />
      </div>
      <Panel title="Performance comparison" description="Growth compares the last 90 days of invoicing with the 90 days before" flush>
        {rows.length === 0 ? <Empty text="No clients yet." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Client</th><th className="w-[22%] px-3 py-2">Revenue</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Deliveries</th><th className="px-3 py-2 text-right">Contract value / mo</th><th className="px-3 py-2 text-right">Profit</th><th className="px-3 py-2 text-right">Growth</th><th className="px-5 py-2 text-right">Outstanding</th></tr></thead>
            <tbody className="divide-y divide-border">{rows.map((r) => (
              <tr key={r.id} className="hover:bg-subtle/40">
                <td className="px-5 py-2.5"><Link className="font-medium hover:underline" href={`/delivery/operations/clients/${r.id}`}>{r.name}</Link></td>
                <td className="px-3 py-2.5"><div className="flex items-center gap-2"><div className="h-2 flex-1 rounded bg-subtle"><div className="h-2 rounded bg-orange-500" style={{ width: `${(r.invoiced / maxRev) * 100}%` }} /></div><span className="w-20 text-right tabular-nums">{money(r.invoiced)}</span></div></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(r.received)}</td>
                <td className="px-3 py-2.5 text-right">{r.deliveries}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(r.contractValue)}</td>
                <td className={`px-3 py-2.5 text-right tabular-nums ${r.margin < 0 ? "text-red-700 dark:text-red-300" : ""}`}>{money(r.margin)}</td>
                <td className={`px-3 py-2.5 text-right ${r.growth == null ? "text-muted" : r.growth >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>{r.growth == null ? "—" : `${r.growth >= 0 ? "+" : ""}${r.growth.toFixed(0)}%`}</td>
                <td className="px-5 py-2.5 text-right tabular-nums">{money(r.outstanding)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Panel>
    </DPage>
  );
}
