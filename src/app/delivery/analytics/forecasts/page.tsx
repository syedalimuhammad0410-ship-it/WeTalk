import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { periodReport, periods } from "@/lib/delivery/finance";
import { contractStatus, contractSummary } from "@/lib/delivery/contracts";
import { PageHeader, Card, Alert, Stat } from "@/components/ui/misc";
import { BarChart } from "@/components/delivery/bar-chart";

export const metadata = { title: "Forecasts" };
const $ = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;

/** Next 12 months: contract revenue from approved contracts' values and dates; costs from the last 3 months' average. */
export default async function ForecastsPage() {
  const ctx = await pageContext();
  const [f, contracts] = await Promise.all([financeData(ctx.workspace.id), db.deliveryContract.findMany({ where: { workspaceId: ctx.workspace.id } })]);
  const now = new Date();
  const past = periods("month", 4, now).slice(0, 3).map((p) => periodReport(f.invoices, f.payments, f.expenses, p.from, p.to));
  const avg = (fn: (r: (typeof past)[number]) => number) => past.reduce((s, r) => s + fn(r), 0) / Math.max(1, past.length);
  const payroll = avg((r) => r.byCategory.PAYROLL), vehicle = avg((r) => r.byCategory.FUEL + r.byCategory.MAINTENANCE + r.byCategory.INSURANCE), other = avg((r) => r.expenses) - payroll - vehicle;
  const live = contracts.filter((k) => ["ACTIVE", "UPCOMING"].includes(contractStatus(k, now)));
  const months = Array.from({ length: 12 }, (_, i) => {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i + 1, 1));
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    const active = live.filter((k) => k.startDate < to && (!k.endDate || k.endDate >= from));
    const revenue = active.reduce((s, k) => s + k.monthlyValue, 0);
    const costs = payroll + vehicle + other;
    return { label: from.toLocaleDateString("en-CA", { month: "short", year: "numeric", timeZone: "UTC" }), revenue, costs, profit: revenue - costs, drivers: active.reduce((s, k) => s + k.driversRequired, 0), vehicles: active.reduce((s, k) => s + k.vehiclesRequired, 0) };
  });
  let cum = 0;
  const proj = months.map((m) => { cum += m.profit; return { ...m, cash: cum }; });
  const sum = contractSummary(contracts, now);
  const noCosts = past.every((r) => r.expenses === 0);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Analytics" title="Forecasts" description="Estimates, not facts. Revenue comes from approved contracts' monthly values and dates; costs repeat your average of the last three months." />
      {noCosts && <Alert tone="warning" title="No expenses recorded in the last three months">Cost and profit forecasts show $0 costs until you record expenses on the Finances page — don&apos;t read the profit column as real yet.</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Expected payroll / month" value={$(payroll)} hint="3-month average (estimate)" />
        <Stat label="Expected vehicle costs / month" value={$(vehicle)} hint="Fuel + maintenance + insurance" />
        <Stat label="Other expenses / month" value={$(other)} />
        <Stat label="Contract revenue, next 12 months" value={$(months.reduce((s, m) => s + m.revenue, 0))} hint={`${sum.by.ACTIVE} active, ${sum.by.UPCOMING} upcoming`} />
      </div>
      <Card className="p-5"><BarChart title="Projected revenue vs costs (estimate, next 12 months)" height={220} series={[{ key: "revenue", label: "Projected revenue" }, { key: "costs", label: "Projected costs" }]} rows={proj.map((m) => ({ label: m.label, values: { revenue: m.revenue, costs: m.costs } }))} /></Card>
      <Card>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Month (estimate)</th><th className="px-3 py-2 text-right">Contract revenue</th><th className="px-3 py-2 text-right">Expected costs</th><th className="px-3 py-2 text-right">Expected operating profit</th><th className="px-3 py-2 text-right">Drivers needed</th><th className="px-3 py-2 text-right">Vehicles needed</th><th className="px-3 py-2 text-right">Cumulative cash flow</th></tr></thead>
          <tbody className="divide-y divide-border">
            {proj.map((m) => <tr key={m.label}><td className="px-5 py-2">{m.label}</td><td className="px-3 py-2 text-right tabular-nums">{$(m.revenue)}</td><td className="px-3 py-2 text-right tabular-nums">{$(m.costs)}</td><td className={`px-3 py-2 text-right tabular-nums ${m.profit < 0 ? "text-red-700 dark:text-red-300" : ""}`}>{$(m.profit)}</td><td className="px-3 py-2 text-right">{m.drivers}</td><td className="px-3 py-2 text-right">{m.vehicles}</td><td className={`px-3 py-2 text-right tabular-nums ${m.cash < 0 ? "text-red-700 dark:text-red-300" : ""}`}>{$(m.cash)}</td></tr>)}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
