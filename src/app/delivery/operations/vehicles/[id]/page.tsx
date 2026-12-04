import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DPage, Kpi, Panel, Empty, Pill, STATUS_TONE, money } from "@/components/delivery/ui";
import { Documents } from "@/components/delivery/contracts-ui";
import { MaintenanceForm } from "@/components/delivery/profile-actions";

export const metadata = { title: "Vehicle" };
const day = (d: Date | null) => (d ? d.toLocaleDateString("en-CA") : "—");

export default async function VehicleProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const { id } = await params;
  const v = await db.deliveryVehicle.findFirst({ where: { id, workspaceId: ws }, include: { maintenance: { orderBy: { date: "desc" } } } });
  if (!v) notFound();
  const now = new Date();
  const yearAgo = new Date(now.getTime() - 365 * 86400_000);
  const [drivers, expenses, shifts, jobs, docs, away, contracts, employees] = await Promise.all([
    db.deliveryEmployee.findMany({ where: { workspaceId: ws, defaultVehicleId: id }, select: { id: true, name: true, code: true } }),
    db.deliveryExpense.findMany({ where: { workspaceId: ws, vehicleId: id, date: { gte: yearAgo } }, orderBy: { date: "desc" } }),
    db.deliveryShift.findMany({ where: { workspaceId: ws, vehicleId: id, end: { gte: new Date(now.getTime() - 30 * 86400_000) } }, orderBy: { start: "asc" }, take: 40 }),
    db.deliveryJob.findMany({ where: { workspaceId: ws, vehicleId: id }, orderBy: { scheduledAt: "desc" }, take: 20 }),
    db.deliveryDocument.findMany({ where: { workspaceId: ws, vehicleId: id }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, kind: true, size: true, createdAt: true } }),
    db.deliveryAvailability.findMany({ where: { workspaceId: ws, ownerId: id, end: { gte: now } }, orderBy: { start: "asc" } }),
    db.deliveryContract.findMany({ where: { workspaceId: ws }, select: { id: true, title: true } }),
    db.deliveryEmployee.findMany({ where: { workspaceId: ws }, select: { id: true, name: true } }),
  ]);
  const cname = Object.fromEntries(contracts.map((k) => [k.id, k.title]));
  const ename = Object.fromEntries(employees.map((e) => [e.id, e.name]));
  const maintCost = v.maintenance.filter((m) => m.date >= yearAgo).reduce((t, m) => t + m.cost, 0);
  const otherCost = expenses.filter((x) => x.category !== "MAINTENANCE").reduce((t, x) => t + x.amount, 0);
  const onShift = shifts.find((s) => s.start <= now && s.end > now);
  const availability = v.status !== "ACTIVE" ? "Out of service" : away.some((a) => a.start <= now) ? "Unavailable" : onShift ? "On a shift now" : "Available";
  return (
    <DPage
      title={`${v.code}${v.registration ? ` · ${v.registration}` : ""}`}
      description={<span className="flex flex-wrap items-center gap-2">{v.type}{v.capacity ? ` · ${v.capacity}` : ""} <Pill className={STATUS_TONE[v.status]}>{v.status.toLowerCase().replace(/_/g, " ")}</Pill><Pill>{availability}</Pill></span>}
      actions={<Link href="/delivery/operations/vehicles" className="rounded-lg border border-border bg-surface px-3 py-2 text-sm hover:bg-subtle">All vehicles</Link>}
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="Operating costs (12 months)" value={money(maintCost + otherCost)} hint="Maintenance + linked expenses" />
        <Kpi label="Maintenance (12 months)" value={money(maintCost)} hint={`${v.maintenance.length} record(s)`} />
        <Kpi label="Insurance expiry" value={day(v.insuranceExpiry)} hint={v.insurer ?? "Insurer not set"} tone={v.insuranceExpiry && v.insuranceExpiry < new Date(now.getTime() + 30 * 86400_000) ? "bad" : "default"} />
        <Kpi label="Next maintenance" value={day(v.nextMaintenanceAt)} tone={v.nextMaintenanceAt && v.nextMaintenanceAt < new Date(now.getTime() + 30 * 86400_000) ? "bad" : "default"} />
        <Kpi label="Deliveries" value={jobs.filter((j) => j.status === "DELIVERED").length} hint="Completed with this vehicle" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Assigned drivers" flush action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/operations/employees">Assign from a driver&apos;s profile</Link>}>
          {drivers.length === 0 ? <Empty text="No driver has this as their usual vehicle." /> : <ul className="divide-y divide-border">{drivers.map((d) => <li key={d.id}><Link href={`/delivery/operations/employees/${d.id}`} className="block px-5 py-2.5 text-sm hover:bg-subtle/60"><span className="font-medium">{d.name}</span> <span className="text-xs text-muted">{d.code}</span></Link></li>)}</ul>}
        </Panel>
        <Panel title="Schedule" description="Shifts in the last 30 days and upcoming" flush className="xl:col-span-2" action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/operations/scheduling">Scheduling</Link>}>
          {shifts.length === 0 ? <Empty text="No shifts." /> : <ul className="divide-y divide-border">{shifts.map((s) => <li key={s.id} className="flex gap-3 px-5 py-2 text-sm"><span className="w-44 shrink-0 text-muted">{s.start.toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span><span className="flex-1">{cname[s.contractId] ?? "Contract"}</span><span className="text-muted">{s.employeeId ? ename[s.employeeId] : "No driver"}</span></li>)}</ul>}
        </Panel>
      </div>
      <Panel title="Maintenance records" flush>
        <div className="border-b border-border p-5"><MaintenanceForm vehicleId={v.id} /></div>
        {v.maintenance.length === 0 ? <Empty text="No maintenance recorded yet." /> : (
          <table className="w-full text-sm"><thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Date</th><th className="px-3 py-2">Work done</th><th className="px-5 py-2 text-right">Cost</th></tr></thead>
            <tbody className="divide-y divide-border">{v.maintenance.map((m) => <tr key={m.id}><td className="px-5 py-2 text-muted">{day(m.date)}</td><td className="px-3 py-2">{m.description}</td><td className="px-5 py-2 text-right tabular-nums">{money(m.cost)}</td></tr>)}</tbody></table>
        )}
      </Panel>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Insurance and details">
          <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-sm">
            <dt className="text-muted">Insurer</dt><dd>{v.insurer ?? "—"}</dd>
            <dt className="text-muted">Insurance expiry</dt><dd>{day(v.insuranceExpiry)}</dd>
            <dt className="text-muted">Registration</dt><dd>{v.registration ?? "—"}</dd>
            <dt className="text-muted">Capacity</dt><dd>{v.capacity || "—"}</dd>
            <dt className="text-muted">Notes</dt><dd>{v.notes ?? "—"}</dd>
          </dl>
          <p className="mt-3 text-xs text-muted">Edit these on the <Link className="underline" href="/delivery/operations/vehicles">Vehicles</Link> page. Link fuel or other expenses to this vehicle in Finances to include them in its operating costs.</p>
        </Panel>
        <Panel title="Documents" description="Registration, insurance slips, inspection reports…"><Documents vehicleId={v.id} docs={JSON.parse(JSON.stringify(docs))} /></Panel>
      </div>
    </DPage>
  );
}
