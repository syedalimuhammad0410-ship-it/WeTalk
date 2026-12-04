import Link from "next/link";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { DIRECT_CATEGORIES, EXPENSE_CATEGORIES, periodReport, periods } from "@/lib/delivery/finance";
import { BarChart } from "@/components/delivery/bar-chart";
import { DPage, Kpi, Panel, Empty, money } from "@/components/delivery/ui";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ category?: string; months?: string; q?: string }> }) {
  const ctx = await pageContext();
  const sp = await searchParams;
  const n = [3, 6, 12].includes(Number(sp.months)) ? Number(sp.months) : 6;
  const cat = EXPENSE_CATEGORIES.find((c) => c === sp.category);
  const f = await financeData(ctx.workspace.id);
  const ps = periods("month", n);
  const from = ps[0]!.from;
  const months = ps.map((p) => ({ p, r: periodReport(f.invoices, f.payments, f.expenses, p.from, p.to) }));
  const range = periodReport(f.invoices, f.payments, f.expenses, from, ps[ps.length - 1]!.to);
  const records = f.rows.expenses.filter((e) => e.date >= from && (!cat || e.category === cat) && (!sp.q || `${e.vendor} ${e.notes ?? ""}`.toLowerCase().includes(sp.q.toLowerCase())));
  const last = months[months.length - 1]!.r.expenses, prev = months[months.length - 2]?.r.expenses ?? 0;
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ months: String(n), category: cat, q: sp.q, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <DPage title="Expenses" description="Every operating cost by category: payroll, fuel, maintenance, insurance, equipment, software and more. Record expenses on the Finances page."
      actions={<div className="flex rounded-lg border border-border bg-surface p-0.5 text-sm">{[3, 6, 12].map((k) => <Link key={k} href={qs({ months: String(k) })} className={`rounded-md px-3 py-1.5 ${n === k ? "bg-orange-600 font-semibold text-white" : "text-muted hover:text-fg"}`}>{k} mo</Link>)}</div>}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label={`Total (${n} mo)`} value={money(range.expenses)} />
        <Kpi label="This month" value={money(last)} hint={prev ? `${last >= prev ? "+" : ""}${(((last - prev) / prev) * 100).toFixed(0)}% vs last month` : "No prior month"} tone={prev && last > prev ? "bad" : "default"} />
        <Kpi label="Payroll" value={money(range.byCategory.PAYROLL)} />
        <Kpi label="Vehicle (fuel + maintenance + insurance)" value={money(range.byCategory.FUEL + range.byCategory.MAINTENANCE + range.byCategory.INSURANCE)} />
        <Kpi label="Direct share" value={range.expenses ? `${((DIRECT_CATEGORIES.reduce((s, c) => s + range.byCategory[c], 0) / range.expenses) * 100).toFixed(0)}%` : "—"} hint="Payroll, fuel, maintenance" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="By category"><BarChart title={`Last ${n} months`} height={220} series={[{ key: "amount", label: "Amount" }]} rows={EXPENSE_CATEGORIES.map((c) => ({ label: c.toLowerCase(), values: { amount: range.byCategory[c] } }))} /></Panel>
        <Panel title="Monthly comparison"><BarChart title="Total expenses per month" height={220} series={[{ key: "amount", label: "Expenses" }]} rows={months.map(({ p, r }) => ({ label: p.label, values: { amount: r.expenses } }))} /></Panel>
      </div>
      <Panel title="Category by month" flush>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Category</th>{months.map(({ p }) => <th key={p.label} className="px-3 py-2 text-right">{p.label}</th>)}<th className="px-5 py-2 text-right">Total</th></tr></thead>
          <tbody className="divide-y divide-border">{EXPENSE_CATEGORIES.map((c) => <tr key={c}><td className="px-5 py-2">{c.toLowerCase()}</td>{months.map(({ p, r }) => <td key={p.label} className="px-3 py-2 text-right tabular-nums">{money(r.byCategory[c])}</td>)}<td className="px-5 py-2 text-right font-medium tabular-nums">{money(range.byCategory[c])}</td></tr>)}</tbody>
        </table></div>
      </Panel>
      <Panel title={`Expense records (${records.length})`} flush action={<form className="flex gap-2"><input type="hidden" name="months" value={n} /><select name="category" defaultValue={cat ?? ""} aria-label="Category" className="h-8 rounded-md border border-border bg-surface px-2 text-xs"><option value="">All categories</option>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c.toLowerCase()}</option>)}</select><input name="q" defaultValue={sp.q} placeholder="Vendor or note" aria-label="Search expenses" className="h-8 w-40 rounded-md border border-border bg-surface px-2 text-xs" /><button className="h-8 rounded-md bg-zinc-900 px-3 text-xs font-medium text-white dark:bg-zinc-700">Filter</button></form>}>
        {records.length === 0 ? <Empty text="No expenses match." action={<Link className="text-sm font-medium text-orange-700 underline dark:text-orange-300" href="/delivery/analytics/finances">Record an expense</Link>} /> : <table className="w-full text-sm"><tbody className="divide-y divide-border">{records.map((e) => <tr key={e.id}><td className="px-5 py-2 text-muted">{e.date.toLocaleDateString("en-CA")}</td><td className="px-3 py-2">{e.category.toLowerCase()}</td><td className="px-3 py-2 text-muted">{e.vendor || "—"}</td><td className="max-w-[320px] truncate px-3 py-2 text-muted">{e.notes ?? ""}</td><td className="px-5 py-2 text-right tabular-nums">{money(e.amount)}</td></tr>)}</tbody></table>}
      </Panel>
    </DPage>
  );
}
