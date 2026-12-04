import Link from "next/link";
import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { clientPerformance, periodReport, periods, type Granularity } from "@/lib/delivery/finance";
import { BarChart } from "@/components/delivery/bar-chart";
import { DPage, Kpi, Panel, Empty, money } from "@/components/delivery/ui";

export const metadata = { title: "Profit & Reports" };
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const raw = (await searchParams).g;
  const g: Granularity = raw === "quarter" || raw === "year" ? raw : "month";
  const [f, clients, contracts] = await Promise.all([financeData(ws), db.deliveryClient.findMany({ where: { workspaceId: ws }, select: { id: true, name: true } }), db.deliveryContract.findMany({ where: { workspaceId: ws }, select: { id: true, title: true } })]);
  const rows = periods(g, g === "month" ? 12 : g === "quarter" ? 8 : 3).map((p) => ({ p, r: periodReport(f.invoices, f.payments, f.expenses, p.from, p.to) }));
  const tot = rows.reduce((a, { r }) => ({ inv: a.inv + r.invoiced, gross: a.gross + r.grossProfit, net: a.net + r.netOperatingProfit }), { inv: 0, gross: 0, net: 0 });
  const cname = Object.fromEntries(clients.map((c) => [c.id, c.name]));
  const perf = clientPerformance(f.invoices, f.payments, f.expenses, f.contractClient);
  const contractProfit = contracts.map((k) => {
    const inv = f.invoices.filter((i) => i.contractId === k.id && i.issuedAt && !i.voidedAt).reduce((s, i) => s + i.amount, 0);
    const cost = f.expenses.filter((e) => e.contractId === k.id).reduce((s, e) => s + e.amount, 0);
    return { ...k, inv, cost, profit: inv - cost };
  }).filter((k) => k.inv || k.cost).sort((a, b) => b.profit - a.profit);
  return (
    <DPage title="Profit & Reports" description="Gross profit = invoiced − direct costs (payroll, fuel, maintenance). Net profit = invoiced − all operating expenses. Management reporting, not an accounting or tax system."
      actions={<><div className="flex rounded-lg border border-border bg-surface p-0.5 text-sm">{(["month", "quarter", "year"] as const).map((x) => <Link key={x} href={`?g=${x}`} className={`rounded-md px-3 py-1.5 ${g === x ? "bg-orange-600 font-semibold text-white" : "text-muted hover:text-fg"}`}>{x === "month" ? "Monthly" : x === "quarter" ? "Quarterly" : "Annual"}</Link>)}</div><a className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:bg-subtle" href={`/api/delivery/reports?g=${g}`}><Download className="h-4 w-4" /> Download CSV</a></>}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Revenue (range)" value={money(tot.inv)} />
        <Kpi label="Gross profit" value={money(tot.gross)} hint={`Gross margin ${pct(tot.gross, tot.inv)}`} tone={tot.gross < 0 ? "bad" : "default"} />
        <Kpi label="Net profit" value={money(tot.net)} hint={`Net margin ${pct(tot.net, tot.inv)}`} tone={tot.net < 0 ? "bad" : tot.net > 0 ? "good" : "default"} />
        <Kpi label="Expenses (range)" value={money(rows.reduce((s, x) => s + x.r.expenses, 0))} />
      </div>
      <Panel title="Revenue vs expenses">
        <BarChart title={g === "month" ? "By month" : g === "quarter" ? "By quarter" : "By year"} height={240} series={[{ key: "rev", label: "Revenue" }, { key: "exp", label: "Expenses" }]} rows={rows.map(({ p, r }) => ({ label: p.label, values: { rev: r.invoiced, exp: r.expenses } }))} />
      </Panel>
      <Panel title="Profit and loss" flush>
        <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Period</th><th className="px-3 py-2 text-right">Revenue</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Expenses</th><th className="px-3 py-2 text-right">Gross profit</th><th className="px-3 py-2 text-right">Gross margin</th><th className="px-3 py-2 text-right">Net profit</th><th className="px-3 py-2 text-right">Net margin</th><th className="px-5 py-2 text-right">Cash flow</th></tr></thead>
          <tbody className="divide-y divide-border">{[...rows].reverse().map(({ p, r }) => <tr key={p.label}><td className="px-5 py-2">{p.label}</td>{[r.invoiced, r.received, r.expenses, r.grossProfit].map((v, i) => <td key={i} className="px-3 py-2 text-right tabular-nums">{money(v)}</td>)}<td className="px-3 py-2 text-right text-muted">{pct(r.grossProfit, r.invoiced)}</td><td className={`px-3 py-2 text-right font-medium tabular-nums ${r.netOperatingProfit < 0 ? "text-red-700 dark:text-red-300" : ""}`}>{money(r.netOperatingProfit)}</td><td className="px-3 py-2 text-right text-muted">{pct(r.netOperatingProfit, r.invoiced)}</td><td className="px-5 py-2 text-right tabular-nums">{money(r.cashFlow)}</td></tr>)}</tbody>
        </table></div>
      </Panel>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Client profitability" description="Invoiced minus expenses you linked to the client's contracts" flush>
          {perf.length === 0 ? <Empty text="No invoiced clients yet." /> : <table className="w-full text-sm"><thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Client</th><th className="px-3 py-2 text-right">Revenue</th><th className="px-3 py-2 text-right">Costs</th><th className="px-3 py-2 text-right">Profit</th><th className="px-5 py-2 text-right">Margin</th></tr></thead><tbody className="divide-y divide-border">{perf.map((r) => <tr key={r.clientId}><td className="px-5 py-2"><Link className="hover:underline" href={`/delivery/operations/clients/${r.clientId}`}>{cname[r.clientId] ?? "—"}</Link></td><td className="px-3 py-2 text-right tabular-nums">{money(r.invoiced)}</td><td className="px-3 py-2 text-right tabular-nums">{money(r.attributedCosts)}</td><td className="px-3 py-2 text-right font-medium tabular-nums">{money(r.margin)}</td><td className="px-5 py-2 text-right text-muted">{pct(r.margin, r.invoiced)}</td></tr>)}</tbody></table>}
        </Panel>
        <Panel title="Contract profitability" description="Invoiced against expenses linked to each contract" flush>
          {contractProfit.length === 0 ? <Empty text="No invoices or costs linked to contracts yet." /> : <table className="w-full text-sm"><thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Contract</th><th className="px-3 py-2 text-right">Revenue</th><th className="px-3 py-2 text-right">Costs</th><th className="px-3 py-2 text-right">Profit</th><th className="px-5 py-2 text-right">Margin</th></tr></thead><tbody className="divide-y divide-border">{contractProfit.map((k) => <tr key={k.id}><td className="px-5 py-2"><Link className="hover:underline" href={`/delivery/operations/contracts/${k.id}`}>{k.title}</Link></td><td className="px-3 py-2 text-right tabular-nums">{money(k.inv)}</td><td className="px-3 py-2 text-right tabular-nums">{money(k.cost)}</td><td className="px-3 py-2 text-right font-medium tabular-nums">{money(k.profit)}</td><td className="px-5 py-2 text-right text-muted">{pct(k.profit, k.inv)}</td></tr>)}</tbody></table>}
        </Panel>
      </div>
    </DPage>
  );
}
