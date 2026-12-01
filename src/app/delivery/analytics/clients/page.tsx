import Link from "next/link";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { clientPerformance } from "@/lib/delivery/finance";
import { PageHeader, Card, EmptyState } from "@/components/ui/misc";

export const metadata = { title: "Client financial performance" };
const $ = (n: number) => `$${n.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`;

export default async function ClientPerformancePage() {
  const ctx = await pageContext();
  const [f, clients] = await Promise.all([financeData(ctx.workspace.id), db.deliveryClient.findMany({ where: { workspaceId: ctx.workspace.id }, select: { id: true, name: true } })]);
  const names = Object.fromEntries(clients.map((c) => [c.id, c.name]));
  const rows = clientPerformance(f.invoices, f.payments, f.expenses, f.contractClient);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Analytics" title="Client financial performance" description="Per client: invoiced (ex. tax), received, outstanding, overdue, and expenses you linked to their contracts. Margin only counts costs you attributed to a contract." />
      <Card>
        {rows.length === 0 ? <EmptyState title="No invoices yet" description="Issue invoices on the Finances page to see per-client numbers." /> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Client</th><th className="px-3 py-2 text-right">Invoiced</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Outstanding</th><th className="px-3 py-2 text-right">Overdue</th><th className="px-3 py-2 text-right">Attributed costs</th><th className="px-3 py-2 text-right">Margin</th></tr></thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.clientId}>
                  <td className="px-5 py-2"><Link className="font-medium hover:underline" href={`/delivery/operations/clients/${r.clientId}`}>{names[r.clientId] ?? "—"}</Link></td>
                  {[r.invoiced, r.received, r.outstanding, r.overdue, r.attributedCosts, r.margin].map((v, i) => <td key={i} className="px-3 py-2 text-right tabular-nums">{$(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
