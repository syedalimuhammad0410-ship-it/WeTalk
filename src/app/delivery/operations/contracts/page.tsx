import Link from "next/link";
import { FileSignature, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { contractStatus, contractSummary, STATUS_LABEL, type ContractStatus } from "@/lib/delivery/contracts";
import { CONTRACT_TONE } from "@/lib/delivery/contract-tone";
import { PageHeader, Card, Stat, Badge, EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Contracts" };
const $ = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;

export default async function ContractsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await pageContext();
  const filter = (await searchParams).status?.toUpperCase() ?? "";
  const all = await db.deliveryContract.findMany({ where: { workspaceId: ctx.workspace.id }, include: { client: { select: { name: true } } }, orderBy: { startDate: "asc" } });
  const sum = contractSummary(all);
  const rows = all.map((k) => ({ ...k, status: contractStatus(k) })).filter((k) => !filter || k.status === filter);
  const tabs: (ContractStatus | "")[] = ["", "ACTIVE", "UPCOMING", "DRAFT", "EXPIRED", "CANCELLED"];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Operations" title="Contracts" description="A contract is active only once approved and its start date has arrived. All figures come from your contract records." actions={<ButtonLink href="/delivery/operations/contracts/new"><Plus className="h-4 w-4" /> New contract</ButtonLink>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Monthly recurring value" value={$(sum.mrr)} hint={`${sum.by.ACTIVE} active contract(s)`} />
        <Stat label="Upcoming monthly value" value={$(sum.upcomingMrr)} hint={`${sum.by.UPCOMING} upcoming`} />
        <Stat label="Next 12 months (forecast)" value={$(sum.forecast12)} hint="Estimate from approved contracts' values and dates" />
        <Stat label="Staffing needed" value={`${sum.drivers} drivers · ${sum.vehicles} vehicles`} hint="Active + upcoming contracts" />
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        {tabs.map((t) => (
          <Link key={t || "all"} href={t ? `?status=${t.toLowerCase()}` : "?"} className={`rounded-full px-3 py-1 ${filter === t ? "bg-orange-600 text-white" : "bg-subtle text-muted hover:text-fg"}`}>
            {t ? STATUS_LABEL[t] : "All"} ({t ? sum.by[t] : sum.total})
          </Link>
        ))}
      </div>
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<FileSignature className="h-6 w-6" />} title="No contracts here" description="Convert a qualified lead into a client, then create its contract." action={<ButtonLink href="/delivery/operations/contracts/new">New contract</ButtonLink>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-5 py-2">Contract</th><th className="px-3 py-2">Client</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Monthly</th><th className="px-3 py-2">Start</th><th className="px-3 py-2">End</th><th className="px-3 py-2">Renewal</th><th className="px-3 py-2">Payment</th><th className="px-3 py-2">Staff</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((k) => (
                  <tr key={k.id} className="hover:bg-subtle/60">
                    <td className="px-5 py-2.5"><Link className="font-medium hover:underline" href={`/delivery/operations/contracts/${k.id}`}>{k.title}</Link></td>
                    <td className="px-3 py-2.5 text-muted">{k.client.name}</td>
                    <td className="px-3 py-2.5"><Badge tone={CONTRACT_TONE[k.status]}>{STATUS_LABEL[k.status]}</Badge></td>
                    <td className="px-3 py-2.5 tabular-nums">{$(k.monthlyValue)}</td>
                    <td className="px-3 py-2.5 text-muted">{k.startDate.toLocaleDateString("en-CA")}</td>
                    <td className="px-3 py-2.5 text-muted">{k.endDate?.toLocaleDateString("en-CA") ?? "—"}</td>
                    <td className="px-3 py-2.5 text-muted">{k.renewalDate?.toLocaleDateString("en-CA") ?? "—"}</td>
                    <td className="px-3 py-2.5 text-muted">{k.paymentTerms || "—"}</td>
                    <td className="px-3 py-2.5 text-muted">{k.driversRequired} drivers · {k.vehiclesRequired} vehicles</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-xs text-muted">Drivers and vehicles are assigned in Employees, Vehicles and Scheduling (build phase 8).</p>
    </div>
  );
}
