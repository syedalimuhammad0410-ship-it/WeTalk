import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { periodReport, periods } from "@/lib/delivery/finance";
import { PageHeader, Card } from "@/components/ui/misc";
import { BarChart } from "@/components/delivery/bar-chart";

export const metadata = { title: "Revenue" };
const $ = (n: number) => `$${n.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`;

export default async function RevenuePage() {
  const ctx = await pageContext();
  const f = await financeData(ctx.workspace.id);
  const rows = periods("month", 12).map((p) => ({ p, r: periodReport(f.invoices, f.payments, f.expenses, p.from, p.to) }));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Analytics" title="Revenue" description="Invoiced (issued invoices, before tax, by issue date) versus received (payments, by the date the money arrived)." />
      <Card className="p-5">
        <BarChart title="Invoiced vs received, last 12 months" series={[{ key: "invoiced", label: "Invoiced" }, { key: "received", label: "Received" }]} rows={rows.map(({ p, r }) => ({ label: p.label, values: { invoiced: r.invoiced, received: r.received } }))} />
      </Card>
      <Card>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Month</th><th className="px-3 py-2 text-right">Invoiced</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Difference</th></tr></thead>
          <tbody className="divide-y divide-border">
            {[...rows].reverse().map(({ p, r }) => <tr key={p.label}><td className="px-5 py-2">{p.label}</td><td className="px-3 py-2 text-right tabular-nums">{$(r.invoiced)}</td><td className="px-3 py-2 text-right tabular-nums">{$(r.received)}</td><td className="px-3 py-2 text-right tabular-nums text-muted">{$(r.invoiced - r.received)}</td></tr>)}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
