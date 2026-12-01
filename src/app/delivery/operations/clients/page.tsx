import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { contractStatus } from "@/lib/delivery/contracts";
import { PageHeader, Card, EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  const ctx = await pageContext();
  const clients = await db.deliveryClient.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { name: "asc" }, include: { contracts: { select: { approvedAt: true, cancelledAt: true, startDate: true, endDate: true, monthlyValue: true } } } });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Operations" title="Clients" description="Companies that agreed to work with you, converted from Delivery Leads or added by hand." actions={<ButtonLink href="/delivery/operations/clients/new"><Plus className="h-4 w-4" /> Add client</ButtonLink>} />
      <Card>
        {clients.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No clients yet" description="Open a qualified lead and use “Convert to client” once they agree to work with you." />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-5 py-2">Client</th><th className="px-3 py-2">City</th><th className="px-3 py-2">Phone</th><th className="px-3 py-2">Active contracts</th><th className="px-3 py-2">Active monthly value</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {clients.map((c) => {
                const active = c.contracts.filter((k) => contractStatus(k) === "ACTIVE");
                return (
                  <tr key={c.id} className="hover:bg-subtle/60">
                    <td className="px-5 py-2.5"><Link className="font-medium hover:underline" href={`/delivery/operations/clients/${c.id}`}>{c.name}</Link></td>
                    <td className="px-3 py-2.5 text-muted">{c.city ?? "—"}</td>
                    <td className="px-3 py-2.5 text-muted">{c.phone ?? "—"}</td>
                    <td className="px-3 py-2.5">{active.length} of {c.contracts.length}</td>
                    <td className="px-3 py-2.5 tabular-nums">${active.reduce((s, k) => s + k.monthlyValue, 0).toLocaleString("en-CA")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
