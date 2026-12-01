import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { DIRECT_CATEGORIES, EXPENSE_CATEGORIES, periodReport, periods } from "@/lib/delivery/finance";
import { PageHeader, Card } from "@/components/ui/misc";
import { BarChart } from "@/components/delivery/bar-chart";

export const metadata = { title: "Expenses" };
const $ = (n: number) => `$${n.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`;

export default async function ExpensesPage() {
  const ctx = await pageContext();
  const f = await financeData(ctx.workspace.id);
  const months = periods("month", 6).map((p) => ({ p, r: periodReport(f.invoices, f.payments, f.expenses, p.from, p.to) }));
  const year = periods("year", 1)[0]!;
  const y = periodReport(f.invoices, f.payments, f.expenses, year.from, year.to);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Analytics" title="Expenses" description="Operating expenses by category. Add or edit them on the Finances page." />
      <Card className="p-5">
        <BarChart title={`Expenses by category, ${year.label}`} series={[{ key: "amount", label: "Amount" }]} rows={EXPENSE_CATEGORIES.map((c) => ({ label: c.toLowerCase(), values: { amount: y.byCategory[c] } }))} />
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Category</th>{months.map(({ p }) => <th key={p.label} className="px-3 py-2 text-right">{p.label}</th>)}<th className="px-3 py-2 text-right">{year.label}</th></tr></thead>
            <tbody className="divide-y divide-border">
              {EXPENSE_CATEGORIES.map((c) => <tr key={c}><td className="px-5 py-2">{c.toLowerCase()}{DIRECT_CATEGORIES.includes(c) && <span className="ml-1 text-xs text-muted">(direct)</span>}</td>{months.map(({ p, r }) => <td key={p.label} className="px-3 py-2 text-right tabular-nums">{$(r.byCategory[c])}</td>)}<td className="px-3 py-2 text-right font-medium tabular-nums">{$(y.byCategory[c])}</td></tr>)}
              <tr className="font-semibold"><td className="px-5 py-2">Total</td>{months.map(({ p, r }) => <td key={p.label} className="px-3 py-2 text-right tabular-nums">{$(r.expenses)}</td>)}<td className="px-3 py-2 text-right tabular-nums">{$(y.expenses)}</td></tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
