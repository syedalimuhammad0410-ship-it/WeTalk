import Link from "next/link";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { ContractForm } from "@/components/delivery/contracts-ui";
import { EstimateInputs, estimate } from "@/lib/delivery/estimator";
import { costsFor } from "@/lib/server/delivery/sales";

export const metadata = { title: "New contract" };

export default async function NewContractPage({ searchParams }: { searchParams: Promise<{ clientId?: string }> }) {
  const ctx = await pageContext();
  const { clientId } = await searchParams;
  const clients = await db.deliveryClient.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { name: "asc" }, select: { id: true, name: true, leadId: true } });
  if (!clients.length) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Contracts" title="New contract" />
        <EmptyState title="Add a client first" description="Convert a Delivery lead into a client on the lead's page, or add one by hand." action={<Link className="text-orange-700 underline" href="/delivery/operations/clients/new">Add a client</Link>} />
      </div>
    );
  }
  const client = clients.find((c) => c.id === clientId) ?? clients[0]!;
  // Prefill from the lead's opportunity estimate when it's complete; labelled as an estimate.
  let value = 0;
  let hint: string | undefined;
  const est = client.leadId ? await db.deliveryEstimate.findUnique({ where: { leadId: client.leadId } }) : null;
  const parsed = est ? EstimateInputs.safeParse(est.inputs) : null;
  if (parsed?.success) {
    const r = estimate(parsed.data, await costsFor(ctx.workspace.id));
    const price = r.lines.find((l) => l.key === "monthlyPrice");
    if (r.complete && price) {
      value = price.low;
      hint = `Prefilled from the opportunity estimate ($${price.low}–$${price.high}). Replace it with the agreed price.`;
    }
  }
  const start = new Date(Date.now() + 14 * 86400_000).toISOString();
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader eyebrow={<Link href="/delivery/operations/contracts" className="hover:underline">Contracts</Link>} title="New contract" description="Created as “awaiting approval”. It becomes active only after you approve it and its start date arrives." />
      <ContractForm clients={clients} valueHint={hint} initial={{ clientId: client.id, title: "Delivery services", reference: null, monthlyValue: value, valueBasis: value ? "AI_ESTIMATE" : "CUSTOMER_PROVIDED", startDate: start, endDate: null, renewalDate: null, paymentTerms: "", serviceRequirements: "", locations: [], driversRequired: 0, vehiclesRequired: 0, reminderDays: 30, notes: null }} />
    </div>
  );
}
