import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { staffingShortages } from "@/lib/delivery/scheduling";
import { contractStatus } from "@/lib/delivery/contracts";
import { PageHeader, Card, CardHeader, Alert } from "@/components/ui/misc";
import { RemoveShift, ShiftForm } from "@/components/delivery/operations-ui";

export const metadata = { title: "Scheduling" };

export default async function SchedulingPage() {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const from = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const to = new Date(from.getTime() + 14 * 86400_000);
  const [contracts, employees, vehicles, shifts] = await Promise.all([
    db.deliveryContract.findMany({ where: { workspaceId: ws, cancelledAt: null }, orderBy: { startDate: "asc" } }),
    db.deliveryEmployee.findMany({ where: { workspaceId: ws }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true, status: true } }),
    db.deliveryVehicle.findMany({ where: { workspaceId: ws }, orderBy: { code: "asc" }, select: { id: true, code: true, status: true } }),
    db.deliveryShift.findMany({ where: { workspaceId: ws, start: { lt: to }, end: { gt: from } }, orderBy: { start: "asc" } }),
  ]);
  const live = contracts.filter((k) => ["ACTIVE", "UPCOMING"].includes(contractStatus(k)));
  const shortages = staffingShortages(live.map((k) => ({ id: k.id, title: k.title, driversRequired: k.driversRequired, vehiclesRequired: k.vehiclesRequired, start: k.startDate, end: k.endDate })), shifts, from, 14);
  const name = Object.fromEntries([...employees.map((e) => [e.id, e.name]), ...vehicles.map((v) => [v.id, v.code]), ...contracts.map((k) => [k.id, k.title])]);
  const days = Array.from({ length: 14 }, (_, i) => new Date(from.getTime() + i * 86400_000));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Operations" title="Scheduling" description="Next 14 days. Nothing is assigned into a conflict without your explicit confirmation." />
      <ShiftForm contracts={contracts.filter((k) => contractStatus(k) !== "EXPIRED").map((k) => ({ id: k.id, name: k.title }))} employees={employees.filter((e) => e.status === "ACTIVE").map((e) => ({ id: e.id, name: `${e.code} · ${e.name}` }))} vehicles={vehicles.map((v) => ({ id: v.id, name: `${v.code}${v.status !== "ACTIVE" ? " (out of service)" : ""}` }))} />
      {shortages.length > 0 && (
        <Alert tone="warning" title={`${shortages.length} staffing shortage(s) in the next 14 days`}>
          <ul className="mt-1 space-y-0.5">{shortages.slice(0, 12).map((s, i) => <li key={i}>{s.date} · {s.title}: {s.drivers}/{s.driversRequired} drivers, {s.vehicles}/{s.vehiclesRequired} vehicles</li>)}{shortages.length > 12 && <li>…and {shortages.length - 12} more</li>}</ul>
        </Alert>
      )}
      <Card>
        <CardHeader title="Schedule" description="Upcoming contract start dates are marked." />
        <div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-7">
          {days.map((d) => {
            const key = d.toISOString().slice(0, 10);
            const today = shifts.filter((s) => s.start.toISOString().slice(0, 10) === key);
            const starts = contracts.filter((k) => k.startDate.toISOString().slice(0, 10) === key);
            return (
              <div key={key} className="min-h-[120px] bg-surface p-2.5 text-xs">
                <p className="mb-1.5 font-semibold text-fg">{d.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}</p>
                {starts.map((k) => <p key={k.id} className="mb-1 rounded bg-orange-500/15 px-1.5 py-0.5 font-medium text-orange-800 dark:text-orange-200">Starts: {k.title}</p>)}
                {today.map((s) => (
                  <div key={s.id} className={`mb-1 rounded border px-1.5 py-1 ${(s.overrides as string[]).length ? "border-amber-500/50 bg-amber-500/10" : "border-border bg-subtle"}`}>
                    <div className="flex items-start gap-1"><span className="flex-1 font-medium">{name[s.contractId]}</span><RemoveShift id={s.id} /></div>
                    <p className="text-muted">{s.start.toISOString().slice(11, 16)}–{s.end.toISOString().slice(11, 16)} UTC</p>
                    <p>{[s.employeeId && name[s.employeeId], s.vehicleId && name[s.vehicleId]].filter(Boolean).join(" · ")}</p>
                    {(s.overrides as string[]).length > 0 && <p className="text-amber-700 dark:text-amber-300">conflict accepted</p>}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
