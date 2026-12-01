import Link from "next/link";
import { pageContext } from "@/lib/server/page";
import { overview } from "@/lib/server/delivery/analytics";
import { PageHeader, Stat, Card, CardHeader } from "@/components/ui/misc";

export const metadata = { title: "Business overview" };
const $ = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;

export default async function OverviewPage() {
  const ctx = await pageContext();
  const o = await overview(ctx.workspace.id);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Analytics" title="Business overview" description="Every number comes from your Delivery AI records. Nothing here is sample data." />
      <Card>
        <CardHeader title="Sales pipeline" />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Total leads" value={o.leads} href="/delivery/leads" />
          <Stat label="Qualified leads" value={o.qualified} />
          <Stat label="Leads contacted" value={o.contacted} hint="First email sent" />
          <Stat label="Interested prospects" value={o.interested} hint="Replied to your email" />
          <Stat label="Active clients" value={o.activeClients} hint={`${o.clients} client(s) in total`} href="/delivery/operations/clients" />
        </div>
      </Card>
      <Card>
        <CardHeader title="Contracts and money" description={`Money figures are for ${o.monthLabel}.`} />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Active contracts" value={o.contracts.by.ACTIVE} href="/delivery/operations/contracts?status=active" />
          <Stat label="Upcoming contracts" value={o.contracts.by.UPCOMING} href="/delivery/operations/contracts?status=upcoming" />
          <Stat label="Monthly recurring revenue" value={$(o.contracts.mrr)} hint="Active contracts" />
          <Stat label="Revenue received" value={$(o.month.received)} hint={`Invoiced ${$(o.month.invoiced)}`} href="/delivery/analytics/revenue" />
          <Stat label="Outstanding invoices" value={$(o.outstanding)} hint={`${o.overdue} overdue`} href="/delivery/analytics/finances" />
          <Stat label="Operating expenses" value={$(o.month.expenses)} href="/delivery/analytics/expenses" />
          <Stat label="Estimated operating profit" value={$(o.month.netOperatingProfit)} hint="Invoiced − all expenses (estimate)" href="/delivery/analytics/reports" />
          <Stat label="Operational alerts" value={o.alerts} hint="Unread Delivery reminders" />
        </div>
      </Card>
      <Card>
        <CardHeader title="People, vehicles and jobs" />
        <p className="px-5 py-4 text-sm text-muted">Employee count and availability, vehicle count and availability, and active delivery jobs appear once Employees and Vehicles (phase 8) and Tracking (phase 10) are built. Staffing needed by contracts right now: {o.contracts.drivers} driver(s), {o.contracts.vehicles} vehicle(s) — see <Link className="underline" href="/delivery/operations/contracts">Contracts</Link>.</p>
      </Card>
    </div>
  );
}
