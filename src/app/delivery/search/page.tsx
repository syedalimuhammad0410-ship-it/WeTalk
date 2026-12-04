import Link from "next/link";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DPage, Panel, Empty } from "@/components/delivery/ui";

export const metadata = { title: "Search" };

/** Global search across every Delivery AI record type. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await pageContext();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const ws = ctx.workspace.id;
  const ci = (v: string) => ({ contains: v, mode: "insensitive" as const });
  const [leads, clients, contracts, employees, vehicles, jobs, documents, tasks] = q ? await Promise.all([
    db.deliveryLead.findMany({ where: { workspaceId: ws, OR: [{ name: ci(q) }, { city: ci(q) }, { contactPerson: ci(q) }, { email: ci(q) }] }, take: 10, select: { id: true, name: true, city: true, status: true } }),
    db.deliveryClient.findMany({ where: { workspaceId: ws, OR: [{ name: ci(q) }, { city: ci(q) }, { email: ci(q) }] }, take: 10, select: { id: true, name: true, city: true } }),
    db.deliveryContract.findMany({ where: { workspaceId: ws, OR: [{ title: ci(q) }, { reference: ci(q) }] }, take: 10, select: { id: true, title: true, reference: true } }),
    db.deliveryEmployee.findMany({ where: { workspaceId: ws, OR: [{ name: ci(q) }, { code: ci(q) }, { phone: ci(q) }] }, take: 10, select: { id: true, name: true, code: true } }),
    db.deliveryVehicle.findMany({ where: { workspaceId: ws, OR: [{ code: ci(q) }, { registration: ci(q) }] }, take: 10, select: { id: true, code: true, registration: true } }),
    db.deliveryJob.findMany({ where: { workspaceId: ws, OR: [{ reference: ci(q) }, { pickupAddress: ci(q) }, { dropoffAddress: ci(q) }] }, take: 10, select: { id: true, reference: true, dropoffAddress: true } }),
    db.deliveryDocument.findMany({ where: { workspaceId: ws, name: ci(q) }, take: 10, select: { id: true, name: true } }),
    db.deliveryTask.findMany({ where: { workspaceId: ws, title: ci(q) }, take: 10, select: { id: true, title: true, status: true } }),
  ]) : [[], [], [], [], [], [], [], []];
  const groups: { title: string; rows: { href: string; label: string; sub?: string | null }[] }[] = [
    { title: "Leads", rows: leads.map((r) => ({ href: `/delivery/leads/${r.id}`, label: r.name, sub: [r.city, r.status.toLowerCase()].filter(Boolean).join(" · ") })) },
    { title: "Clients", rows: clients.map((r) => ({ href: `/delivery/operations/clients/${r.id}`, label: r.name, sub: r.city })) },
    { title: "Contracts", rows: contracts.map((r) => ({ href: `/delivery/operations/contracts/${r.id}`, label: r.title, sub: r.reference })) },
    { title: "Employees", rows: employees.map((r) => ({ href: `/delivery/operations/employees/${r.id}`, label: r.name, sub: r.code })) },
    { title: "Vehicles", rows: vehicles.map((r) => ({ href: `/delivery/operations/vehicles/${r.id}`, label: r.code, sub: r.registration })) },
    { title: "Delivery jobs", rows: jobs.map((r) => ({ href: `/delivery/tracking?job=${r.id}`, label: r.reference, sub: r.dropoffAddress })) },
    { title: "Documents", rows: documents.map((r) => ({ href: `/api/delivery/documents/${r.id}`, label: r.name })) },
    { title: "Operational tasks", rows: tasks.map((r) => ({ href: `/delivery/operations/tasks?task=${r.id}`, label: r.title, sub: r.status.toLowerCase().replace("_", " ") })) },
  ].filter((g) => g.rows.length);
  return (
    <DPage title={q ? `Search: “${q}”` : "Search"} description="Leads, clients, contracts, employees, vehicles, delivery jobs, documents and tasks.">
      {!q ? <Panel title="Search Delivery AI"><Empty text="Type in the search box at the top of the page." /></Panel> : groups.length === 0 ? <Panel title="No results"><Empty text={`Nothing matches “${q}”.`} /></Panel> : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <Panel key={g.title} title={`${g.title} (${g.rows.length})`} flush>
              <ul className="divide-y divide-border">{g.rows.map((r) => <li key={r.href}><Link href={r.href} className="block px-5 py-2.5 text-sm hover:bg-subtle/60"><span className="font-medium">{r.label}</span>{r.sub && <span className="ml-2 text-xs text-muted">{r.sub}</span>}</Link></li>)}</ul>
            </Panel>
          ))}
        </div>
      )}
    </DPage>
  );
}
