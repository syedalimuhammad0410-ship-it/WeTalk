import Link from "next/link";
import { Download } from "lucide-react";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { periodReport, periods, type Granularity } from "@/lib/delivery/finance";
import { PageHeader, Card } from "@/components/ui/misc";

export const metadata = { title: "Profit and reports" };
const $ = (n: number) => `$${n.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const ctx = await pageContext();
  const raw = (await searchParams).g;
  const g: Granularity = raw === "quarter" || raw === "year" ? raw : "month";
  const f = await financeData(ctx.workspace.id);
  const rows = periods(g, g === "month" ? 12 : g === "quarter" ? 8 : 3).map((p) => ({ p, r: periodReport(f.invoices, f.payments, f.expenses, p.from, p.to) })).reverse();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Analytics" title="Profit and reports" description="Gross profit = invoiced − direct costs (payroll, fuel, maintenance). Net operating profit = invoiced − all operating expenses. Cash flow = money received − expenses. Not an accounting or tax system." actions={<a className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:bg-subtle" href={`/api/delivery/reports?g=${g}`}><Download className="h-4 w-4" /> CSV</a>} />
      <div className="flex gap-2 text-sm">
        {(["month", "quarter", "year"] as const).map((x) => <Link key={x} href={`?g=${x}`} className={`rounded-full px-3 py-1 ${g === x ? "bg-orange-600 text-white" : "bg-subtle text-muted hover:text-fg"}`}>{x === "month" ? "Monthly" : x === "quarter" ? "Quarterly" : "Annual"}</Link>)}
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Period</th><th className="px-3 py-2 text-right">Invoiced</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Expenses</th><th className="px-3 py-2 text-right">Gross profit</th><th className="px-3 py-2 text-right">Net operating profit</th><th className="px-3 py-2 text-right">Cash flow</th></tr></thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ p, r }) => (
                <tr key={p.label}>
                  <td className="px-5 py-2">{p.label}</td>
                  {[r.invoiced, r.received, r.expenses, r.grossProfit, r.netOperatingProfit, r.cashFlow].map((v, i) => <td key={i} className={`px-3 py-2 text-right tabular-nums ${v < 0 ? "text-red-700 dark:text-red-300" : ""}`}>{$(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
