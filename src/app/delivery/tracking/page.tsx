import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DPage } from "@/components/delivery/ui";
import { Tracking } from "@/components/delivery/tracking";

export const metadata = { title: "Delivery Tracking" };

export default async function TrackingPage({ searchParams }: { searchParams: Promise<{ job?: string; status?: string; new?: string }> }) {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const sp = await searchParams;
  const [jobs, employees, vehicles, contracts] = await Promise.all([
    db.deliveryJob.findMany({ where: { workspaceId: ws, scheduledAt: { gte: new Date(Date.now() - 30 * 86400_000) } }, orderBy: { scheduledAt: "asc" }, take: 500 }),
    db.deliveryEmployee.findMany({ where: { workspaceId: ws }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.deliveryVehicle.findMany({ where: { workspaceId: ws }, orderBy: { code: "asc" }, select: { id: true, code: true } }),
    db.deliveryContract.findMany({ where: { workspaceId: ws, cancelledAt: null }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);
  return (
    <DPage title="Delivery Tracking" description="Every delivery job on the map: pickups, drop-offs, planned routes, drivers, statuses and estimated delivery times (last 30 days and upcoming).">
      <Tracking
        jobs={JSON.parse(JSON.stringify(jobs))}
        employees={employees}
        vehicles={vehicles.map((v) => ({ id: v.id, name: v.code }))}
        contracts={contracts.map((k) => ({ id: k.id, name: k.title }))}
        initialJob={sp.job}
        initialStatus={sp.status}
        openNew={sp.new === "1"}
      />
    </DPage>
  );
}
