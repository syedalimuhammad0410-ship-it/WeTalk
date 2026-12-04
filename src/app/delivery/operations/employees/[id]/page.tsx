import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagesSquare, Phone } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DPage, Kpi, Panel, Empty, Pill, STATUS_TONE } from "@/components/delivery/ui";
import { Documents } from "@/components/delivery/contracts-ui";
import { AssignVehicle } from "@/components/delivery/profile-actions";

export const metadata = { title: "Employee" };
const day = (d: Date | null) => (d ? d.toLocaleDateString("en-CA") : "—");

export default async function EmployeeProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const { id } = await params;
  const e = await db.deliveryEmployee.findFirst({ where: { id, workspaceId: ws } });
  if (!e) notFound();
  const now = new Date();
  const [vehicles, shifts, jobs, tasks, docs, msgs, away, contracts] = await Promise.all([
    db.deliveryVehicle.findMany({ where: { workspaceId: ws }, orderBy: { code: "asc" }, select: { id: true, code: true } }),
    db.deliveryShift.findMany({ where: { workspaceId: ws, employeeId: id, start: { gte: new Date(now.getTime() - 60 * 86400_000) } }, orderBy: { start: "desc" }, take: 60 }),
    db.deliveryJob.findMany({ where: { workspaceId: ws, employeeId: id }, orderBy: { scheduledAt: "desc" }, take: 50 }),
    db.deliveryTask.findMany({ where: { workspaceId: ws, assigneeId: id }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.deliveryDocument.findMany({ where: { workspaceId: ws, employeeId: id }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, kind: true, size: true, createdAt: true } }),
    db.deliveryMessage.findMany({ where: { workspaceId: ws, employeeId: id }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.deliveryAvailability.findMany({ where: { workspaceId: ws, ownerId: id, end: { gte: now } }, orderBy: { start: "asc" } }),
    db.deliveryContract.findMany({ where: { workspaceId: ws }, select: { id: true, title: true } }),
  ]);
  const cname = Object.fromEntries(contracts.map((k) => [k.id, k.title]));
  const vname = Object.fromEntries(vehicles.map((v) => [v.id, v.code]));
  const delivered = jobs.filter((j) => j.status === "DELIVERED");
  const onTime = delivered.filter((j) => j.etaAt && j.deliveredAt && j.deliveredAt <= j.etaAt).length;
  const withEta = delivered.filter((j) => j.etaAt).length;
  const hours = shifts.filter((s) => s.end <= now).reduce((t, s) => t + (s.end.getTime() - s.start.getTime()) / 3600_000, 0);
  const upcoming = shifts.filter((s) => s.start > now).reverse();
  const past = shifts.filter((s) => s.start <= now);
  const record = { id: e.id, code: e.code, name: e.name, phone: e.phone, email: e.email, position: e.position, status: e.status, startDate: e.startDate?.toISOString() ?? null, payRate: e.payRate, payType: e.payType, licenceClass: e.licenceClass, licenceExpiry: e.licenceExpiry?.toISOString() ?? null, insuranceVerifiedAt: e.insuranceVerifiedAt?.toISOString() ?? null, qualifications: e.qualifications, notes: e.notes, defaultVehicleId: e.defaultVehicleId };
  return (
    <DPage
      title={e.name}
      description={<span className="flex flex-wrap items-center gap-2">{e.code} · {e.position} <Pill className={STATUS_TONE[e.status]}>{e.status.toLowerCase()}</Pill>{away.length > 0 && <Pill className="bg-amber-500/10 text-amber-700">unavailable {day(away[0]!.start)}–{day(away[0]!.end)}</Pill>}</span>}
      actions={<>{e.phone && <a href={`tel:${e.phone}`} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:bg-subtle"><Phone className="h-4 w-4" /> Call</a>}<Link href={`/delivery/operations/communications?employee=${e.id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-500"><MessagesSquare className="h-4 w-4" /> Message</Link><Link href="/delivery/operations/employees" className="rounded-lg border border-border bg-surface px-3 py-2 text-sm hover:bg-subtle">All employees</Link></>}
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="Deliveries completed" value={delivered.length} />
        <Kpi label="On-time rate" value={withEta ? `${Math.round((onTime / withEta) * 100)}%` : "—"} hint={withEta ? `${onTime} of ${withEta} with an ETA` : "No deliveries with an ETA yet"} />
        <Kpi label="Failed deliveries" value={jobs.filter((j) => j.status === "FAILED").length} />
        <Kpi label="Hours worked (60 days)" value={Math.round(hours)} hint="From completed shifts" />
        <Kpi label="Open tasks" value={tasks.filter((t) => ["OPEN", "IN_PROGRESS"].includes(t.status)).length} />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Profile" className="xl:col-span-1">
          <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm">
            <dt className="text-muted">Phone</dt><dd>{e.phone ?? "—"}</dd>
            <dt className="text-muted">Email</dt><dd>{e.email ?? "—"}</dd>
            <dt className="text-muted">Start date</dt><dd>{day(e.startDate)}</dd>
            <dt className="text-muted">Pay</dt><dd>{e.payRate != null ? `$${e.payRate} ${e.payType.toLowerCase().replace("_", " ")}` : "—"}</dd>
            <dt className="text-muted">Licence</dt><dd>{e.licenceClass ?? "—"}{e.licenceExpiry ? ` · expires ${day(e.licenceExpiry)}` : ""}</dd>
            <dt className="text-muted">Insurance check</dt><dd>{e.insuranceVerifiedAt ? `Verified ${day(e.insuranceVerifiedAt)}` : "Not verified"}</dd>
            <dt className="text-muted">Qualifications</dt><dd>{e.qualifications || "—"}</dd>
            <dt className="text-muted">Notes</dt><dd>{e.notes ?? "—"}</dd>
          </dl>
          <div className="mt-4"><AssignVehicle employee={record} vehicles={vehicles.map((v) => ({ id: v.id, name: v.code }))} /></div>
          <p className="mt-3 text-xs text-muted">Edit details and pay on the <Link className="underline" href="/delivery/operations/employees">Employees</Link> page (pay changes need confirmation).</p>
        </Panel>
        <Panel title="Upcoming shifts" flush className="xl:col-span-1" action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/operations/scheduling">Schedule</Link>}>
          {upcoming.length === 0 ? <Empty text="No upcoming shifts." /> : <ul className="divide-y divide-border">{upcoming.map((s) => <li key={s.id} className="px-5 py-2.5 text-sm"><p className="font-medium">{cname[s.contractId] ?? "Contract"}</p><p className="text-xs text-muted">{s.start.toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} – {s.end.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}{s.vehicleId ? ` · ${vname[s.vehicleId]}` : ""}</p></li>)}</ul>}
        </Panel>
        <Panel title="Recent messages" flush action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href={`/delivery/operations/communications?employee=${e.id}`}>Open conversation</Link>}>
          {msgs.length === 0 ? <Empty text="No messages yet." /> : <ul className="divide-y divide-border">{msgs.map((m) => <li key={m.id} className="px-5 py-2.5 text-sm"><p className="truncate">{m.direction === "IN" ? "↙" : "↗"} {m.body}</p><p className="text-xs text-muted">{m.createdAt.toLocaleString("en-CA")} · {m.status.toLowerCase().replace("_", " ")}</p></li>)}</ul>}
        </Panel>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Assigned deliveries" flush action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/tracking">Tracking</Link>}>
          {jobs.length === 0 ? <Empty text="No delivery jobs assigned." /> : (
            <table className="w-full text-sm"><thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Job</th><th className="px-3 py-2">Scheduled</th><th className="px-3 py-2">Drop-off</th><th className="px-5 py-2">Status</th></tr></thead>
              <tbody className="divide-y divide-border">{jobs.slice(0, 15).map((j) => <tr key={j.id}><td className="px-5 py-2"><Link className="font-medium hover:underline" href={`/delivery/tracking?job=${j.id}`}>{j.reference}</Link></td><td className="px-3 py-2 text-muted">{j.scheduledAt.toLocaleDateString("en-CA")}</td><td className="max-w-[220px] truncate px-3 py-2 text-muted">{j.dropoffAddress}</td><td className="px-5 py-2">{j.status.toLowerCase().replace("_", " ")}</td></tr>)}</tbody></table>
          )}
        </Panel>
        <Panel title="Work history" description="Shifts in the last 60 days" flush>
          {past.length === 0 ? <Empty text="No completed shifts yet." /> : <ul className="divide-y divide-border">{past.slice(0, 15).map((s) => <li key={s.id} className="flex gap-3 px-5 py-2 text-sm"><span className="w-28 shrink-0 text-muted">{s.start.toLocaleDateString("en-CA")}</span><span className="flex-1">{cname[s.contractId] ?? "Contract"}</span><span className="tabular-nums text-muted">{((s.end.getTime() - s.start.getTime()) / 3600_000).toFixed(1)} h</span></li>)}</ul>}
        </Panel>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Tasks" flush action={<Link className="text-orange-700 hover:underline dark:text-orange-300" href="/delivery/operations/tasks">All tasks</Link>}>
          {tasks.length === 0 ? <Empty text="No tasks assigned." /> : <ul className="divide-y divide-border">{tasks.map((t) => <li key={t.id} className="flex items-center gap-3 px-5 py-2 text-sm"><Link href={`/delivery/operations/tasks?task=${t.id}`} className="flex-1 hover:underline">{t.title}</Link><span className="text-xs text-muted">{t.status.toLowerCase().replace("_", " ")}</span></li>)}</ul>}
        </Panel>
        <Panel title="Documents" description="Licence, certifications, contracts of employment…"><Documents employeeId={e.id} docs={JSON.parse(JSON.stringify(docs))} /></Panel>
      </div>
    </DPage>
  );
}
