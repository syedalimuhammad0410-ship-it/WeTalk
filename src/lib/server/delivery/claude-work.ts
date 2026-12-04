import "../guard";
import * as z from "zod";
import type { ClaudeConnection, ClaudeTask } from "@prisma/client";
import { db } from "../../db";
import { AppError } from "../errors";
import { logActivity, notify } from "../activity";
import { addEvent, shortId } from "../claude/tasks";
import { DeliveryAssistantParams, DeliveryMessageParams } from "../../delivery/params";
import { overview } from "./analytics";
import { contractStatus } from "../../delivery/contracts";

/**
 * Delivery AI work done by the owner's own Claude through the task-ID bridge:
 * DELIVERY_MESSAGE (send one employee message with Claude's computer use, report what really happened) and
 * DELIVERY_ASSISTANT (answer a business question with read access to all Delivery AI data).
 */
export async function workBrief(task: ClaudeTask) {
  const head = `TASK ${shortId(task.id)} (task_id: ${task.id}) — DELIVERY AI — ${task.title}`;
  if (task.type === "DELIVERY_MESSAGE") {
    const p = DeliveryMessageParams.parse(task.parameters);
    const emp = await db.deliveryEmployee.findFirst({ where: { id: p.employeeId, workspaceId: task.workspaceId } });
    return [
      head, "",
      `SEND ONE MESSAGE to employee ${emp?.name ?? "(not found)"} (${emp?.code ?? "?"}) by ${p.channel.toLowerCase()}${emp?.phone ? ` — phone ${emp.phone}` : ""}${emp?.email ? `, email ${emp.email}` : ""}.`,
      "MESSAGE (send exactly this text):", p.body, "",
      "HOW:",
      "1. If you have a WhatsApp-capable messaging connector (e.g. Bird, Inkbox or Twilio) connected and set up with the user's WhatsApp Business number, send through it to this employee's number. Note: business messages to someone who hasn't written in the last 24 hours may need an approved template — if the connector refuses, report that.",
      "   Otherwise use the user's existing, already signed-in WhatsApp (WhatsApp Web or the desktop app) through computer use. Open ONLY the conversation with this employee's number. Never read or touch other chats.",
      "   Report in record_employee_message which way you sent it (say so in the reply text you record, if any, or in complete_task).",
      "2. If WhatsApp isn't signed in, the number isn't found, or anything is unclear, don't improvise — call record_employee_message with outcome \"failed\" and explain.",
      "3. After sending, call record_employee_message with outcome \"sent\". If the employee has already replied in that chat, include the reply text in replies.",
      "4. Never bypass logins or security checks. Never decide management questions (pay, schedule changes, leave) — report them and let the owner answer.",
      "5. complete_task with one sentence.",
    ].join("\n");
  }
  const p = DeliveryAssistantParams.parse(task.parameters);
  return [
    head, "",
    "You are the Delivery AI assistant for the user's courier business. Answer this request using the business data:",
    `REQUEST: ${p.request}`, "",
    "HOW:",
    "1. Call get_delivery_data with the sections you need (overview, leads, clients, contracts, finances, employees, vehicles, schedule, tasks, jobs, messages). Use only that data — never invent numbers.",
    "2. If the request needs a follow-up action, you may create operational tasks with create_operational_task. Don't change money, contracts, pay or schedules — recommend it and let the user do it in Delivery AI.",
    "3. complete_task with your full answer as the summary (clear, structured, with the numbers you used). It is shown on the AI Assistant page.",
  ].join("\n");
}

export const RecordMessageInput = z.object({
  outcome: z.enum(["sent", "failed"]),
  error: z.string().trim().max(500).optional(),
  replies: z.array(z.object({ body: z.string().trim().min(1).max(4000) })).max(20).default([]),
});

export async function recordEmployeeMessage(conn: ClaudeConnection, task: ClaudeTask, r: z.infer<typeof RecordMessageInput>) {
  if (task.type !== "DELIVERY_MESSAGE") throw new AppError("VALIDATION", "record_employee_message is only for DELIVERY_MESSAGE tasks.");
  const p = DeliveryMessageParams.parse(task.parameters);
  const msg = await db.deliveryMessage.findFirst({ where: { workspaceId: conn.workspaceId, taskId: task.id } });
  if (!msg) throw new AppError("NOT_FOUND", "The message for this task wasn't found.");
  if (r.outcome === "failed" && !r.error) throw new AppError("VALIDATION", "Say why it failed (error).");
  await db.deliveryMessage.update({ where: { id: msg.id }, data: r.outcome === "sent" ? { status: "SENT", sentAt: new Date(), error: null } : { status: "FAILED", error: r.error!.slice(0, 500) } });
  for (const rep of r.replies) await db.deliveryMessage.create({ data: { workspaceId: conn.workspaceId, employeeId: p.employeeId, direction: "IN", channel: p.channel, body: rep.body, status: "RECEIVED", handledBy: "CLAUDE", taskId: task.id } });
  const emp = await db.deliveryEmployee.findFirst({ where: { id: p.employeeId }, select: { name: true } });
  await addEvent(task, r.outcome === "sent" ? "MESSAGE_SENT" : "MESSAGE_FAILED", r.outcome === "sent" ? `Claude sent the message to ${emp?.name}` : `Couldn't send: ${r.error}`);
  await logActivity({ workspaceId: conn.workspaceId, action: "delivery.message_claude", summary: `${r.outcome === "sent" ? "Claude sent" : "Claude couldn't send"} a ${p.channel.toLowerCase()} message to ${emp?.name}${r.replies.length ? ` (${r.replies.length} reply/replies recorded)` : ""}`, details: { taskId: task.id } });
  if (r.replies.length) await notify({ workspaceId: conn.workspaceId, type: "NEW_RESPONSE", title: `${emp?.name} replied`, body: r.replies[r.replies.length - 1]!.body.slice(0, 200), link: `/delivery/operations/communications?employee=${p.employeeId}` });
  return { ok: true, status: r.outcome === "sent" ? "SENT" : "FAILED", replies_recorded: r.replies.length };
}

export const DATA_SECTIONS = ["overview", "leads", "clients", "contracts", "finances", "employees", "vehicles", "schedule", "tasks", "jobs", "messages"] as const;

/** Read-only business data for the assistant (current workspace only). */
export async function deliveryData(workspaceId: string, sections: (typeof DATA_SECTIONS)[number][]) {
  const out: Record<string, unknown> = {};
  const now = new Date();
  for (const s of sections) {
    if (s === "overview") out.overview = await overview(workspaceId);
    if (s === "leads") out.leads = await db.deliveryLead.findMany({ where: { workspaceId }, orderBy: { updatedAt: "desc" }, take: 100, select: { id: true, name: true, city: true, industry: true, status: true, score: true, potentialMonthlyValue: true, followUpAt: true, contactPerson: true, phone: true, email: true } });
    if (s === "clients") out.clients = await db.deliveryClient.findMany({ where: { workspaceId }, take: 100, select: { id: true, name: true, city: true, phone: true, email: true } });
    if (s === "contracts") out.contracts = (await db.deliveryContract.findMany({ where: { workspaceId }, include: { client: { select: { name: true } } } })).map((k) => ({ id: k.id, title: k.title, client: k.client.name, status: contractStatus(k, now), monthlyValue: k.monthlyValue, start: k.startDate, end: k.endDate, driversRequired: k.driversRequired, vehiclesRequired: k.vehiclesRequired }));
    if (s === "finances") {
      const [invoices, expenses] = await Promise.all([db.deliveryInvoice.findMany({ where: { workspaceId }, include: { payments: true }, orderBy: { issueDate: "desc" }, take: 100 }), db.deliveryExpense.findMany({ where: { workspaceId }, orderBy: { date: "desc" }, take: 200 })]);
      out.invoices = invoices.map((i) => ({ number: i.number, clientId: i.clientId, issued: Boolean(i.issuedAt), void: Boolean(i.voidedAt), issueDate: i.issueDate, dueDate: i.dueDate, amount: i.amount, tax: i.tax, paid: i.payments.reduce((t, p) => t + p.amount, 0) }));
      out.expenses = expenses.map((e) => ({ date: e.date, category: e.category, amount: e.amount, vendor: e.vendor }));
    }
    if (s === "employees") out.employees = await db.deliveryEmployee.findMany({ where: { workspaceId }, select: { id: true, code: true, name: true, position: true, status: true, phone: true, licenceExpiry: true, defaultVehicleId: true } });
    if (s === "vehicles") out.vehicles = await db.deliveryVehicle.findMany({ where: { workspaceId }, select: { id: true, code: true, type: true, status: true, insuranceExpiry: true, nextMaintenanceAt: true } });
    if (s === "schedule") out.shifts = await db.deliveryShift.findMany({ where: { workspaceId, end: { gt: new Date(now.getTime() - 7 * 86400_000) } }, orderBy: { start: "asc" }, take: 200, select: { contractId: true, employeeId: true, vehicleId: true, start: true, end: true, overrides: true } });
    if (s === "tasks") out.tasks = await db.deliveryTask.findMany({ where: { workspaceId, status: { in: ["OPEN", "IN_PROGRESS"] } }, take: 100, select: { title: true, priority: true, status: true, dueAt: true, assigneeId: true } });
    if (s === "jobs") out.jobs = await db.deliveryJob.findMany({ where: { workspaceId }, orderBy: { scheduledAt: "desc" }, take: 100, select: { reference: true, status: true, pickupAddress: true, dropoffAddress: true, scheduledAt: true, employeeId: true, vehicleId: true, deliveredAt: true, failedReason: true } });
    if (s === "messages") out.messages = await db.deliveryMessage.findMany({ where: { workspaceId }, orderBy: { createdAt: "desc" }, take: 50, select: { employeeId: true, direction: true, channel: true, body: true, status: true, createdAt: true } });
  }
  return out;
}

export async function createOperationalTask(conn: ClaudeConnection, task: ClaudeTask | null, t: { title: string; description?: string; priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT"; due_at?: string }) {
  const row = await db.deliveryTask.create({ data: { workspaceId: conn.workspaceId, title: t.title.slice(0, 200), description: (t.description ?? "").slice(0, 4000), priority: t.priority ?? "MEDIUM", dueAt: t.due_at ? new Date(t.due_at) : null, notes: task ? `Created by Claude (task ${shortId(task.id)})` : "Created by Claude" } });
  await logActivity({ workspaceId: conn.workspaceId, action: "delivery.task_created", summary: `Claude created task “${row.title}”`, details: { taskId: row.id } });
  if (task) await addEvent(task, "TASK_CREATED", `Created operational task “${row.title}”`);
  return { task_id: row.id, title: row.title };
}
