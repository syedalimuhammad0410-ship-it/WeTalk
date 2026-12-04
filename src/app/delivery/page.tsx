import Link from "next/link";
import { AlertTriangle, Briefcase, CircleDollarSign, FileSignature, Info, PackageCheck, Receipt, TrendingUp, Truck, Users, Wallet } from "lucide-react";
import { pageContext } from "@/lib/server/page";
import { commandCentre } from "@/lib/server/delivery/command-centre";
import { BarChart } from "@/components/delivery/bar-chart";
import { DPage, Kpi, Panel, Empty, money } from "@/components/delivery/ui";
import { RelTime } from "@/components/ui/time";

export const metadata = { title: { absolute: "Business Overview · Delivery AI" } };

/** Workspace › Business Overview: the courier business command centre. */
export default async function BusinessOverviewPage() {
  const ctx = await pageContext();
  const c = await commandCentre(ctx.workspace.id);
  const k = c.kpi;
  const ic = "h-4 w-4";
  return (
    <DPage title="Business Overview" description={`Your courier business right now. Monthly figures are for ${k.monthLabel}; everything comes from your own records.`}>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Total revenue" value={money(k.totalRevenue)} hint="All issued invoices, ex. tax" icon={<TrendingUp className={ic} />} href="/delivery/analytics/revenue" />
        <Kpi label="Monthly revenue" value={money(k.monthRevenue)} hint={k.monthLabel} icon={<CircleDollarSign className={ic} />} href="/delivery/analytics/revenue" />
        <Kpi label="Monthly expenses" value={money(k.monthExpenses)} hint={k.monthLabel} icon={<Receipt className={ic} />} href="/delivery/analytics/expenses" />
        <Kpi label="Net profit" value={money(k.netProfit)} hint="Invoiced − all expenses" icon={<Wallet className={ic} />} tone={k.netProfit < 0 ? "bad" : k.netProfit > 0 ? "good" : "default"} href="/delivery/analytics/reports" />
        <Kpi label="Active contracts" value={k.activeContracts} icon={<FileSignature className={ic} />} href="/delivery/operations/contracts?status=active" />
        <Kpi label="Active clients" value={k.activeClients} hint="With an active contract" icon={<Briefcase className={ic} />} href="/delivery/operations/clients" />
        <Kpi label="Total deliveries" value={k.totalDeliveries} icon={<Truck className={ic} />} href="/delivery/tracking" />
        <Kpi label="Completed deliveries" value={k.completedDeliveries} icon={<PackageCheck className={ic} />} href="/delivery/tracking?status=DELIVERED" />
        <Kpi label="Active employees" value={k.activeEmployees} hint={`${k.employees} on file`} icon={<Users className={ic} />} href="/delivery/operations/employees" />
        <Kpi label="Available vehicles" value={k.availableVehicles} hint={`of ${k.vehicles} · not on a shift or out of service`} icon={<Truck className={ic} />} href="/delivery/operations/vehicles" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Revenue vs expenses" description="Last 12 months · invoiced revenue (ex. tax) against recorded expenses" className="xl:col-span-2" action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/analytics/reports">Reports</Link>}>
          <BarChart title="Monthly" height={240} series={[{ key: "revenue", label: "Revenue" }, { key: "expenses", label: "Expenses" }]} rows={c.months.map((m) => ({ label: m.label, values: { revenue: m.revenue, expenses: m.expenses } }))} />
        </Panel>
        <Panel title="Important alerts" description="Things that need you" flush>
          {c.alerts.length === 0 ? <Empty text="Nothing needs attention right now." /> : (
            <ul className="divide-y divide-border">
              {c.alerts.map((a, i) => (
                <li key={i}><Link href={a.href} className="flex items-start gap-3 px-5 py-3 text-sm hover:bg-subtle/60">
                  {a.level === "info" ? <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" /> : <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${a.level === "critical" ? "text-red-600" : "text-amber-600"}`} />}
                  <span>{a.text}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <Panel title="Upcoming scheduled operations" description="Shifts and deliveries in the next 7 days" flush action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/operations/scheduling">Schedule</Link>}>
          {c.upcoming.length === 0 ? <Empty text="Nothing scheduled this week." action={<Link className="text-sm font-medium text-orange-700 underline dark:text-orange-300" href="/delivery/operations/scheduling">Schedule a shift</Link>} /> : (
            <ul className="divide-y divide-border">{c.upcoming.map((u, i) => (
              <li key={i}><Link href={u.href} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-subtle/60">
                <span className="w-28 shrink-0 text-xs tabular-nums text-muted">{u.at.toLocaleString("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>
                <span className={`rounded px-1.5 text-[10px] font-semibold uppercase ${u.kind === "Shift" ? "bg-orange-500/10 text-orange-700 dark:text-orange-300" : "bg-sky-500/10 text-sky-700 dark:text-sky-300"}`}>{u.kind}</span>
                <span className="truncate">{u.text}</span>
              </Link></li>
            ))}</ul>
          )}
        </Panel>
        <Panel title="Contract performance" description="Active contracts: monthly value vs invoiced and received to date" flush action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/operations/contracts">Contracts</Link>}>
          {c.contractPerf.length === 0 ? <Empty text="No active contracts yet." /> : (
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Contract</th><th className="px-3 py-2 text-right">Monthly</th><th className="px-3 py-2 text-right">Invoiced</th><th className="px-5 py-2 text-right">Received</th></tr></thead>
              <tbody className="divide-y divide-border">{c.contractPerf.map((p) => (
                <tr key={p.id}><td className="px-5 py-2"><Link className="font-medium hover:underline" href={`/delivery/operations/contracts/${p.id}`}>{p.title}</Link><p className="text-xs text-muted">{p.client}</p></td><td className="px-3 py-2 text-right tabular-nums">{money(p.monthlyValue)}</td><td className="px-3 py-2 text-right tabular-nums">{money(p.invoiced)}</td><td className="px-5 py-2 text-right tabular-nums">{money(p.received)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </Panel>
        <Panel title="Recent business activity" description="Every change, from the audit log" flush className="lg:col-span-2 2xl:col-span-1">
          {c.activity.length === 0 ? <Empty text="No activity yet." /> : (
            <ul className="divide-y divide-border">{c.activity.map((a) => (
              <li key={a.id} className="flex gap-3 px-5 py-2.5 text-sm"><span className="w-20 shrink-0 text-xs text-muted"><RelTime d={a.createdAt} /></span><span className="min-w-0">{a.summary}</span></li>
            ))}</ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Business performance over time" description="Monthly profit and loss (last 6 months)" flush>
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Month</th><th className="px-3 py-2 text-right">Revenue</th><th className="px-3 py-2 text-right">Expenses</th><th className="px-5 py-2 text-right">Net profit</th></tr></thead>
            <tbody className="divide-y divide-border">{c.months.slice(-6).reverse().map((m) => (
              <tr key={m.label}><td className="px-5 py-2">{m.label}</td><td className="px-3 py-2 text-right tabular-nums">{money(m.revenue)}</td><td className="px-3 py-2 text-right tabular-nums">{money(m.expenses)}</td><td className={`px-5 py-2 text-right font-medium tabular-nums ${m.profit < 0 ? "text-red-700 dark:text-red-300" : ""}`}>{money(m.profit)}</td></tr>
            ))}</tbody>
          </table>
        </Panel>
        <Panel title="Recent client activity" description="Latest invoices by client" flush action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/operations/clients">Clients</Link>}>
          {c.clientActivity.length === 0 ? <Empty text="No client invoices yet." /> : (
            <ul className="divide-y divide-border">{c.clientActivity.map((a, i) => (
              <li key={i}><Link href={`/delivery/operations/clients/${a.clientId}`} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-subtle/60"><span className="font-medium">{a.client}</span><span className="text-muted">{a.text}</span><span className="ml-auto text-xs text-muted">{a.at.toLocaleDateString("en-CA")}</span></Link></li>
            ))}</ul>
          )}
        </Panel>
      </div>
    </DPage>
  );
}
