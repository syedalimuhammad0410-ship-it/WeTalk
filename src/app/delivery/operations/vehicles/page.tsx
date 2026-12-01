import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { PageHeader } from "@/components/ui/misc";
import { ResourceTable } from "@/components/delivery/operations-ui";

export const metadata = { title: "Vehicles" };
const d = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : "");

export default async function VehiclesPage() {
  const ctx = await pageContext();
  const [rows, fuel] = await Promise.all([
    db.deliveryVehicle.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { code: "asc" }, include: { maintenance: { orderBy: { date: "desc" }, take: 1 } } }),
    db.deliveryExpense.aggregate({ where: { workspaceId: ctx.workspace.id, category: "FUEL" }, _sum: { amount: true } }),
  ]);
  const soon = Date.now() + 30 * 86400_000;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Operations" title="Vehicles" description={`Fleet status, insurance and maintenance. Fuel recorded so far: $${(fuel._sum.amount ?? 0).toLocaleString("en-CA")} (Finances → Expenses).`} />
      <ResourceTable
        kind="vehicle"
        rows={rows.map((v) => ({ id: v.id, code: v.code, registration: v.registration, type: v.type, capacity: v.capacity, status: v.status, insurer: v.insurer, insuranceExpiry: d(v.insuranceExpiry), nextMaintenanceAt: d(v.nextMaintenanceAt), notes: v.notes, lastService: v.maintenance[0] ? `${d(v.maintenance[0].date)} — ${v.maintenance[0].description}` : null, alert: [v.insuranceExpiry && v.insuranceExpiry.getTime() < soon ? "insurance expiring" : "", v.nextMaintenanceAt && v.nextMaintenanceAt.getTime() < soon ? "maintenance due" : ""].filter(Boolean).join(", ") || null }))}
        columns={[{ key: "code", label: "ID" }, { key: "registration", label: "Plate" }, { key: "type", label: "Type" }, { key: "capacity", label: "Capacity" }, { key: "status", label: "Status" }, { key: "insuranceExpiry", label: "Insurance expiry" }, { key: "nextMaintenanceAt", label: "Next maintenance" }, { key: "lastService", label: "Last service" }, { key: "alert", label: "Attention" }]}
        fields={[{ key: "code", label: "Vehicle ID" }, { key: "registration", label: "Registration / plate" }, { key: "type", label: "Type" }, { key: "capacity", label: "Capacity" }, { key: "status", label: "Status", options: ["ACTIVE", "OUT_OF_SERVICE"] }, { key: "insurer", label: "Insurer" }, { key: "insuranceExpiry", label: "Insurance expiry", type: "date" }, { key: "nextMaintenanceAt", label: "Next maintenance", type: "date" }, { key: "notes", label: "Notes" }]}
      />
    </div>
  );
}
