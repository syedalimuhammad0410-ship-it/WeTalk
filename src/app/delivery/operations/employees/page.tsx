import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { PageHeader } from "@/components/ui/misc";
import { ResourceTable } from "@/components/delivery/operations-ui";

export const metadata = { title: "Employees" };
const d = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : "");

export default async function EmployeesPage() {
  const ctx = await pageContext();
  const [rows, shifts] = await Promise.all([
    db.deliveryEmployee.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { code: "asc" } }),
    db.deliveryShift.groupBy({ by: ["employeeId"], where: { workspaceId: ctx.workspace.id, end: { gt: new Date() } }, _count: true }),
  ]);
  const upcoming = Object.fromEntries(shifts.map((s) => [s.employeeId ?? "", s._count]));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Operations" title="Employees" description="Profiles, pay, licences and availability. Pay changes are confirmed as payroll changes; every change is logged." />
      <ResourceTable
        kind="employee"
        rows={rows.map((e) => ({ id: e.id, code: e.code, name: e.name, phone: e.phone, email: e.email, position: e.position, status: e.status, startDate: d(e.startDate), payRate: e.payRate, payType: e.payType, licenceClass: e.licenceClass, licenceExpiry: d(e.licenceExpiry), insuranceVerifiedAt: d(e.insuranceVerifiedAt), qualifications: e.qualifications, notes: e.notes, pay: e.payRate != null ? `$${e.payRate} ${e.payType.toLowerCase().replace("_", " ")}` : null, upcoming: upcoming[e.id] ?? 0 }))}
        columns={[{ key: "code", label: "ID" }, { key: "name", label: "Name" }, { key: "position", label: "Position" }, { key: "status", label: "Status" }, { key: "phone", label: "Phone" }, { key: "pay", label: "Pay" }, { key: "licenceExpiry", label: "Licence expiry" }, { key: "upcoming", label: "Upcoming shifts" }]}
        fields={[{ key: "code", label: "Employee ID" }, { key: "name", label: "Name" }, { key: "phone", label: "Phone" }, { key: "email", label: "Email" }, { key: "position", label: "Position" }, { key: "status", label: "Status", options: ["ACTIVE", "INACTIVE"] }, { key: "startDate", label: "Start date", type: "date" }, { key: "payRate", label: "Pay rate ($)", type: "number" }, { key: "payType", label: "Pay type", options: ["HOURLY", "SALARY", "PER_DELIVERY"] }, { key: "licenceClass", label: "Licence class" }, { key: "licenceExpiry", label: "Licence expiry", type: "date" }, { key: "insuranceVerifiedAt", label: "Insurance verified on", type: "date" }, { key: "qualifications", label: "Qualifications / certifications" }, { key: "notes", label: "Notes" }]}
      />
    </div>
  );
}
