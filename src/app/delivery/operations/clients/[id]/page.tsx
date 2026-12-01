import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { contractStatus, STATUS_LABEL } from "@/lib/delivery/contracts";
import { CONTRACT_TONE } from "@/lib/delivery/contract-tone";
import { PageHeader, Card, CardHeader, Badge } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { ClientForm } from "@/components/delivery/contracts-ui";

export const metadata = { title: "Client" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await pageContext();
  const { id } = await params;
  const c = await db.deliveryClient.findFirst({ where: { id, workspaceId: ctx.workspace.id }, include: { contracts: { orderBy: { startDate: "desc" } } } });
  if (!c) notFound();
  const contacts = c.contacts as { name: string | null; role: string; title: string | null; email: string | null; phone: string | null }[];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/delivery/operations/clients" className="hover:underline">Clients</Link>} title={c.name} description={[c.city, c.region].filter(Boolean).join(", ") || undefined} actions={<ButtonLink href={`/delivery/operations/contracts/new?clientId=${c.id}`}><Plus className="h-4 w-4" /> New contract</ButtonLink>} />
      {c.leadId && <p className="text-sm text-muted">Converted from <Link className="text-orange-700 hover:underline dark:text-orange-300" href={`/delivery/leads/${c.leadId}`}>its Delivery lead</Link> (research, estimate and emails are there).</p>}
      <Card>
        <CardHeader title={`Contracts (${c.contracts.length})`} />
        {c.contracts.length === 0 ? <p className="px-5 py-4 text-sm text-muted">No contracts yet.</p> : (
          <ul className="divide-y divide-border text-sm">
            {c.contracts.map((k) => {
              const s = contractStatus(k);
              return (
                <li key={k.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                  <Link className="flex-1 font-medium hover:underline" href={`/delivery/operations/contracts/${k.id}`}>{k.title}</Link>
                  <span className="text-muted">${k.monthlyValue.toLocaleString("en-CA")}/month · {k.startDate.toLocaleDateString("en-CA")} → {k.endDate?.toLocaleDateString("en-CA") ?? "open"}</span>
                  <Badge tone={CONTRACT_TONE[s]}>{STATUS_LABEL[s]}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Contacts" />
        {contacts.length === 0 ? <p className="px-5 py-4 text-sm text-muted">No named contacts.</p> : (
          <ul className="divide-y divide-border text-sm">
            {contacts.map((x, i) => <li key={i} className="px-5 py-2">{[x.name ?? "Contact", x.role.toLowerCase().replace("_", " "), x.title, x.email, x.phone].filter(Boolean).join(" · ")}</li>)}
          </ul>
        )}
      </Card>
      <h2 className="text-[15px] font-semibold">Details</h2>
      <ClientForm clientId={c.id} initial={{ name: c.name, website: c.website, address: c.address, city: c.city, region: c.region, postalCode: c.postalCode, phone: c.phone, email: c.email, notes: c.notes }} />
    </div>
  );
}
