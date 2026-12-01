import "../guard";
import { db } from "../../db";
import { notify } from "../activity";
import { financeData } from "./finance";
import { invoiceState, periodReport, periods } from "../../delivery/finance";
import { contractStatus, contractSummary } from "../../delivery/contracts";

/** Overview metrics for Delivery Analytics — every number comes from stored records. */
export async function overview(workspaceId: string) {
  const now = new Date();
  const [leads, qualified, contacted, sentConvs, clients, contracts, f, alerts] = await Promise.all([
    db.deliveryLead.count({ where: { workspaceId } }),
    db.deliveryLead.count({ where: { workspaceId, status: { in: ["QUALIFIED", "CONTACTED", "CLIENT"] } } }),
    db.deliveryLead.count({ where: { workspaceId, materials: { some: { status: "SENT" } } } }),
    db.deliverySalesMaterial.findMany({ where: { workspaceId, status: "SENT", conversationId: { not: null } }, select: { leadId: true, conversationId: true } }),
    db.deliveryClient.findMany({ where: { workspaceId }, select: { id: true } }),
    db.deliveryContract.findMany({ where: { workspaceId } }),
    financeData(workspaceId),
    db.notification.count({ where: { workspaceId, type: "DELIVERY_REMINDER", readAt: null } }),
  ]);
  const replied = sentConvs.length ? await db.emailMessage.findMany({ where: { conversationId: { in: sentConvs.map((s) => s.conversationId!) }, direction: "INBOUND" }, select: { conversationId: true }, distinct: ["conversationId"] }) : [];
  const repliedConv = new Set(replied.map((r) => r.conversationId));
  const interested = new Set(sentConvs.filter((s) => repliedConv.has(s.conversationId)).map((s) => s.leadId)).size;
  const sum = contractSummary(contracts, now);
  const activeClients = new Set(contracts.filter((k) => contractStatus(k, now) === "ACTIVE").map((k) => k.clientId)).size;
  const month = periods("month", 1, now)[0]!;
  const m = periodReport(f.invoices, f.payments, f.expenses, month.from, month.to);
  const states = f.invoices.map((i) => invoiceState(i, f.payments, now));
  return {
    leads, qualified, contacted, interested, clients: clients.length, activeClients, contracts: sum,
    month: m, monthLabel: month.label,
    outstanding: states.reduce((s, x) => s + x.outstanding, 0),
    overdue: states.filter((x) => x.status === "OVERDUE").length,
    alerts,
  };
}

/** Overdue invoices become in-app notifications (once each per 30 days). */
export async function syncInvoiceReminders(workspaceId: string) {
  const f = await financeData(workspaceId);
  const now = new Date();
  const since = new Date(Date.now() - 30 * 86400_000);
  let made = 0;
  for (const row of f.rows.invoices) {
    const s = invoiceState(f.invoices.find((i) => i.id === row.id)!, f.payments, now);
    if (s.status !== "OVERDUE") continue;
    const title = `Invoice ${row.number} is overdue ($${s.outstanding.toFixed(2)} unpaid)`;
    const link = "/delivery/analytics/finances";
    if (await db.notification.findFirst({ where: { workspaceId, type: "DELIVERY_REMINDER", title, createdAt: { gte: since } }, select: { id: true } })) continue;
    await notify({ workspaceId, type: "DELIVERY_REMINDER", title, body: `Due ${row.dueDate.toLocaleDateString("en-CA")}.`, link });
    made++;
  }
  return made;
}
