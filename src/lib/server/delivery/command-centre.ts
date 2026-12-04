import "../guard";
import { db } from "../../db";
import { financeData } from "./finance";
import { invoiceState, periodReport, periods } from "../../delivery/finance";
import { contractStatus } from "../../delivery/contracts";

/** Workspace command centre (Business Overview page): the whole courier business at a glance, from real records. */
export async function commandCentre(workspaceId: string) {
  const now = new Date();
  const week = new Date(now.getTime() + 7 * 86400_000);
  const soon = new Date(now.getTime() + 30 * 86400_000);
  const [f, contracts, clients, jobs, employees, vehicles, unavailable, shiftsNow, upcomingShifts, upcomingJobs, activity, followUps] = await Promise.all([
    financeData(workspaceId),
    db.deliveryContract.findMany({ where: { workspaceId }, include: { client: { select: { name: true } } } }),
    db.deliveryClient.findMany({ where: { workspaceId }, select: { id: true, name: true } }),
    db.deliveryJob.groupBy({ by: ["status"], where: { workspaceId }, _count: true }),
    db.deliveryEmployee.findMany({ where: { workspaceId }, select: { id: true, name: true, status: true, licenceExpiry: true } }),
    db.deliveryVehicle.findMany({ where: { workspaceId }, select: { id: true, code: true, status: true, insuranceExpiry: true, nextMaintenanceAt: true } }),
    db.deliveryAvailability.findMany({ where: { workspaceId, start: { lte: now }, end: { gt: now } }, select: { ownerId: true } }),
    db.deliveryShift.findMany({ where: { workspaceId, start: { lte: now }, end: { gt: now } }, select: { vehicleId: true } }),
    db.deliveryShift.findMany({ where: { workspaceId, start: { gte: now, lt: week } }, orderBy: { start: "asc" }, take: 8 }),
    db.deliveryJob.findMany({ where: { workspaceId, scheduledAt: { gte: now, lt: week }, status: { notIn: ["DELIVERED", "CANCELLED", "FAILED"] } }, orderBy: { scheduledAt: "asc" }, take: 8 }),
    db.activityLog.findMany({ where: { workspaceId, action: { startsWith: "delivery." } }, orderBy: { createdAt: "desc" }, take: 12, select: { id: true, summary: true, createdAt: true } }),
    db.deliveryLead.count({ where: { workspaceId, followUpAt: { lte: new Date(now.getTime() + 86400_000) }, status: { notIn: ["CLIENT", "LOST"] } } }),
  ]);
  const names: Record<string, string> = { ...Object.fromEntries(employees.map((e) => [e.id, e.name])), ...Object.fromEntries(vehicles.map((v) => [v.id, v.code])), ...Object.fromEntries(contracts.map((k) => [k.id, k.title])), ...Object.fromEntries(clients.map((c) => [c.id, c.name])) };
  const month = periods("month", 1, now)[0]!;
  const m = periodReport(f.invoices, f.payments, f.expenses, month.from, month.to);
  const months = periods("month", 12, now).map((p) => ({ label: p.label, r: periodReport(f.invoices, f.payments, f.expenses, p.from, p.to) }));
  const active = contracts.filter((k) => contractStatus(k, now) === "ACTIVE");
  const away = new Set(unavailable.map((u) => u.ownerId));
  const busy = new Set(shiftsNow.map((s) => s.vehicleId).filter(Boolean));
  const jobCount = Object.fromEntries(jobs.map((j) => [j.status, j._count])) as Record<string, number>;
  const contractPerf = active.map((k) => {
    const inv = f.invoices.filter((i) => i.contractId === k.id && i.issuedAt && !i.voidedAt);
    const ids = new Set(inv.map((i) => i.id));
    return { id: k.id, title: k.title, client: k.client.name, monthlyValue: k.monthlyValue, invoiced: inv.reduce((s, i) => s + i.amount, 0), received: f.payments.filter((p) => ids.has(p.invoiceId)).reduce((s, p) => s + p.amount, 0) };
  }).sort((a, b) => b.monthlyValue - a.monthlyValue).slice(0, 6);
  const overdue = f.invoices.map((i) => invoiceState(i, f.payments, now)).filter((s) => s.status === "OVERDUE");
  const d = (x: Date) => x.toLocaleDateString("en-CA");
  const alerts: { level: "critical" | "warning" | "info"; text: string; href: string }[] = [
    ...(overdue.length ? [{ level: "critical" as const, text: `${overdue.length} overdue invoice(s), $${Math.round(overdue.reduce((s, x) => s + x.outstanding, 0)).toLocaleString("en-CA")} unpaid`, href: "/delivery/analytics/finances" }] : []),
    ...contracts.filter((k) => contractStatus(k, now) === "DRAFT" && k.startDate < soon).map((k) => ({ level: "warning" as const, text: `${k.title} starts ${d(k.startDate)} but isn't approved`, href: `/delivery/operations/contracts/${k.id}` })),
    ...vehicles.filter((v) => v.insuranceExpiry && v.insuranceExpiry < soon).map((v) => ({ level: "warning" as const, text: `${v.code}: insurance expires ${d(v.insuranceExpiry!)}`, href: `/delivery/operations/vehicles/${v.id}` })),
    ...employees.filter((e) => e.licenceExpiry && e.licenceExpiry < soon).map((e) => ({ level: "warning" as const, text: `${e.name}: licence expires ${d(e.licenceExpiry!)}`, href: `/delivery/operations/employees/${e.id}` })),
    ...vehicles.filter((v) => v.nextMaintenanceAt && v.nextMaintenanceAt < soon).map((v) => ({ level: "info" as const, text: `${v.code}: maintenance due ${d(v.nextMaintenanceAt!)}`, href: `/delivery/operations/vehicles/${v.id}` })),
    ...(followUps ? [{ level: "info" as const, text: `${followUps} lead follow-up(s) due`, href: "/delivery/leads?view=followups" }] : []),
  ];
  return {
    kpi: {
      totalRevenue: f.invoices.filter((i) => i.issuedAt && !i.voidedAt).reduce((s, i) => s + i.amount, 0),
      monthRevenue: m.invoiced, monthExpenses: m.expenses, netProfit: m.netOperatingProfit, monthLabel: month.label,
      activeContracts: active.length, activeClients: new Set(active.map((k) => k.clientId)).size,
      totalDeliveries: Object.values(jobCount).reduce((s, n) => s + n, 0), completedDeliveries: jobCount.DELIVERED ?? 0,
      activeEmployees: employees.filter((e) => e.status === "ACTIVE").length, employees: employees.length,
      availableVehicles: vehicles.filter((v) => v.status === "ACTIVE" && !away.has(v.id) && !busy.has(v.id)).length, vehicles: vehicles.length,
    },
    months: months.map((x) => ({ label: x.label, revenue: x.r.invoiced, expenses: x.r.expenses, profit: x.r.netOperatingProfit })),
    upcoming: [
      ...upcomingShifts.map((s) => ({ at: s.start, kind: "Shift", text: `${names[s.contractId] ?? "Contract"} · ${[s.employeeId && names[s.employeeId], s.vehicleId && names[s.vehicleId]].filter(Boolean).join(", ") || "unassigned"}`, href: "/delivery/operations/scheduling" })),
      ...upcomingJobs.map((j) => ({ at: j.scheduledAt, kind: "Delivery", text: `${j.reference}: ${j.pickupAddress} → ${j.dropoffAddress}`, href: `/delivery/tracking?job=${j.id}` })),
    ].sort((a, b) => +a.at - +b.at).slice(0, 10),
    contractPerf,
    activity,
    clientActivity: f.rows.invoices.slice(0, 6).map((i) => ({ client: names[i.clientId] ?? "Client", clientId: i.clientId, text: `Invoice ${i.number} · $${(i.amount + i.tax).toLocaleString("en-CA")}`, at: i.issueDate })),
    alerts,
  };
}
