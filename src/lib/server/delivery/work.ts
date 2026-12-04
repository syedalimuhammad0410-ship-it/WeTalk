import "../guard";
import * as z from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "../../db";
import { AppError } from "../errors";
import { logActivity } from "../activity";
import { resolveAreaWithOsm } from "../discovery/geo";

/**
 * Delivery AI work records: operational tasks (page 14), employee messages (page 15) and delivery jobs
 * (page 17). Every change is audit-logged. Messages are never marked sent unless a person logged it or the
 * owner's Claude confirmed it through the task-ID bridge. Job locations are manual until GPS is connected.
 */
type Ctx = { workspaceId: string; userId: string };
const log = (c: Ctx, action: string, summary: string, details?: Prisma.InputJsonValue) => logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: `delivery.${action}`, summary, details });
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);
const id = z.string().min(5).max(40).optional().nullable().transform((v) => v || null);

// ───────────── Operational tasks ─────────────
export const TaskInput = z.object({
  title: z.string().trim().min(2).max(200), description: z.string().trim().max(4000).default(""),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"), status: z.enum(["OPEN", "IN_PROGRESS", "DONE", "CANCELLED"]).default("OPEN"),
  assigneeId: id, dueAt: z.coerce.date().optional().nullable(), notes: opt(4000), contractId: id, clientId: id,
});

export async function saveTask(c: Ctx, input: z.infer<typeof TaskInput>, taskId?: string) {
  if (input.assigneeId && !(await db.deliveryEmployee.findFirst({ where: { id: input.assigneeId, workspaceId: c.workspaceId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Employee not found.");
  const data = { ...input, dueAt: input.dueAt ?? null, completedAt: input.status === "DONE" ? new Date() : null };
  if (taskId) {
    const cur = await db.deliveryTask.findFirst({ where: { id: taskId, workspaceId: c.workspaceId } });
    if (!cur) throw new AppError("NOT_FOUND", "Task not found.");
    const t = await db.deliveryTask.update({ where: { id: taskId }, data: { ...data, completedAt: input.status === "DONE" ? (cur.completedAt ?? new Date()) : null } });
    await log(c, "task_updated", `Updated task “${t.title}” (${t.status.toLowerCase().replace("_", " ")})`, { taskId });
    return t;
  }
  const t = await db.deliveryTask.create({ data: { ...data, workspaceId: c.workspaceId, createdById: c.userId } });
  await log(c, "task_created", `Created task “${t.title}”`, { taskId: t.id });
  return t;
}

export async function deleteTask(c: Ctx, taskId: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const t = await db.deliveryTask.findFirst({ where: { id: taskId, workspaceId: c.workspaceId } });
  if (!t) throw new AppError("NOT_FOUND", "Task not found.");
  await db.deliveryTask.delete({ where: { id: taskId } });
  await log(c, "task_deleted", `Deleted task “${t.title}”`, { taskId });
}

// ───────────── Employee messages ─────────────
export const MessageInput = z.object({
  employeeId: z.string().min(5).max(40),
  direction: z.enum(["IN", "OUT"]),
  channel: z.enum(["WHATSAPP", "SMS", "EMAIL", "PHONE", "NOTE"]).default("WHATSAPP"),
  body: z.string().trim().min(1).max(4000),
  /** LOG = record something that already happened; CLAUDE = ask the owner's Claude to send it (task ID); DRAFT = save */
  mode: z.enum(["LOG", "CLAUDE", "DRAFT"]),
});

export async function addMessage(c: Ctx, m: z.infer<typeof MessageInput>) {
  const emp = await db.deliveryEmployee.findFirst({ where: { id: m.employeeId, workspaceId: c.workspaceId }, select: { name: true, phone: true } });
  if (!emp) throw new AppError("NOT_FOUND", "Employee not found.");
  if (m.mode === "CLAUDE" && m.direction !== "OUT") throw new AppError("VALIDATION", "Claude can only be asked to send outgoing messages.");
  if (m.mode === "CLAUDE" && !emp.phone && m.channel !== "EMAIL") throw new AppError("VALIDATION", `${emp.name} has no phone number on file.`);
  let taskId: string | null = null;
  if (m.mode === "CLAUDE") {
    const { createTask } = await import("../claude/tasks");
    const t = await createTask(c.workspaceId, c.userId, { type: "DELIVERY_MESSAGE", params: { employeeId: m.employeeId, channel: m.channel, body: m.body } });
    taskId = t.id;
  }
  const status = m.mode === "DRAFT" ? "DRAFT" : m.mode === "CLAUDE" ? "PENDING_CLAUDE" : m.direction === "IN" ? "RECEIVED" : "LOGGED";
  const msg = await db.deliveryMessage.create({ data: { workspaceId: c.workspaceId, employeeId: m.employeeId, direction: m.direction, channel: m.channel, body: m.body, status, handledBy: m.mode === "CLAUDE" ? "CLAUDE" : "HUMAN", taskId, sentAt: m.mode === "LOG" && m.direction === "OUT" ? new Date() : null, readAt: m.direction === "OUT" ? new Date() : null, createdById: c.userId } });
  await log(c, "message_added", `${m.mode === "CLAUDE" ? "Asked Claude to send" : m.mode === "DRAFT" ? "Drafted" : m.direction === "IN" ? "Logged a message from" : "Logged a message to"} ${emp.name} (${m.channel.toLowerCase()})`, { messageId: msg.id, taskId });
  return { message: msg, taskId };
}

export async function markConversationRead(c: Ctx, employeeId: string) {
  await db.deliveryMessage.updateMany({ where: { workspaceId: c.workspaceId, employeeId, readAt: null }, data: { readAt: new Date() } });
}

// ───────────── Delivery jobs ─────────────
export const JOB_STATUSES = ["PLANNED", "ASSIGNED", "READY", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "FAILED", "CANCELLED"] as const;
export const JobInput = z.object({
  reference: z.string().trim().min(1).max(40), contractId: id, clientId: id, employeeId: id, vehicleId: id,
  pickupAddress: z.string().trim().min(3).max(300), dropoffAddress: z.string().trim().min(3).max(300),
  scheduledAt: z.coerce.date(), etaAt: z.coerce.date().optional().nullable(), notes: opt(2000),
});

async function locate(address: string) {
  try { return (await resolveAreaWithOsm(address)).center; } catch { return null; }
}

export async function saveJob(c: Ctx, input: z.infer<typeof JobInput>, jobId?: string) {
  const dup = await db.deliveryJob.findUnique({ where: { workspaceId_reference: { workspaceId: c.workspaceId, reference: input.reference } } });
  if (dup && dup.id !== jobId) throw new AppError("CONFLICT", `Job reference ${input.reference} is already used.`);
  const cur = jobId ? await db.deliveryJob.findFirst({ where: { id: jobId, workspaceId: c.workspaceId } }) : null;
  if (jobId && !cur) throw new AppError("NOT_FOUND", "Job not found.");
  const [p, d] = await Promise.all([cur?.pickupAddress === input.pickupAddress && cur.pickupLat != null ? { lat: cur.pickupLat, lng: cur.pickupLng! } : locate(input.pickupAddress), cur?.dropoffAddress === input.dropoffAddress && cur.dropoffLat != null ? { lat: cur.dropoffLat, lng: cur.dropoffLng! } : locate(input.dropoffAddress)]);
  let clientId = input.clientId;
  if (input.contractId && !clientId) clientId = (await db.deliveryContract.findFirst({ where: { id: input.contractId, workspaceId: c.workspaceId }, select: { clientId: true } }))?.clientId ?? null;
  const data = { ...input, clientId, etaAt: input.etaAt ?? null, pickupLat: p?.lat ?? null, pickupLng: p?.lng ?? null, dropoffLat: d?.lat ?? null, dropoffLng: d?.lng ?? null };
  const assigned = Boolean(input.employeeId || input.vehicleId);
  const job = cur
    ? await db.deliveryJob.update({ where: { id: cur.id }, data: { ...data, ...(cur.status === "PLANNED" && assigned ? { status: "ASSIGNED", history: [...(cur.history as object[]), { status: "ASSIGNED", at: new Date(), note: "Driver/vehicle assigned" }] } : {}) } })
    : await db.deliveryJob.create({ data: { ...data, workspaceId: c.workspaceId, status: assigned ? "ASSIGNED" : "PLANNED", history: [{ status: assigned ? "ASSIGNED" : "PLANNED", at: new Date(), note: "Created" }] } });
  await log(c, jobId ? "job_updated" : "job_created", `${jobId ? "Updated" : "Created"} delivery job ${job.reference}${!p || !d ? " (an address couldn't be placed on the map)" : ""}`, { jobId: job.id });
  return job;
}

/** Status and (manual) location updates — never labelled as GPS. */
export async function updateJobStatus(c: Ctx, jobId: string, u: { status: (typeof JOB_STATUSES)[number]; note?: string; location?: string | null; failedReason?: string | null }) {
  const cur = await db.deliveryJob.findFirst({ where: { id: jobId, workspaceId: c.workspaceId } });
  if (!cur) throw new AppError("NOT_FOUND", "Job not found.");
  if (u.status === "FAILED" && !u.failedReason?.trim()) throw new AppError("VALIDATION", "Say why the delivery failed.");
  const loc = u.location?.trim() ? await locate(u.location.trim()) : null;
  if (u.location?.trim() && !loc) throw new AppError("VALIDATION", "That location couldn't be found on the map.");
  const job = await db.deliveryJob.update({
    where: { id: jobId },
    data: {
      status: u.status, deliveredAt: u.status === "DELIVERED" ? new Date() : null, failedReason: u.status === "FAILED" ? u.failedReason!.slice(0, 500) : null,
      ...(loc ? { lastLat: loc.lat, lastLng: loc.lng, lastLocationAt: new Date(), lastLocationSource: "MANUAL" } : {}),
      history: [...(cur.history as object[]), { status: u.status, at: new Date(), note: [u.note, u.location ? `at ${u.location}` : null].filter(Boolean).join(" · ") || null }],
    },
  });
  await log(c, "job_status", `Delivery ${job.reference}: ${u.status.toLowerCase().replace("_", " ")}${u.location ? ` (manual location: ${u.location})` : ""}`, { jobId });
  return job;
}

export async function deleteJob(c: Ctx, jobId: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const j = await db.deliveryJob.findFirst({ where: { id: jobId, workspaceId: c.workspaceId } });
  if (!j) throw new AppError("NOT_FOUND", "Job not found.");
  if (j.status === "DELIVERED") throw new AppError("CONFLICT", "Delivered jobs are kept for the record — cancel instead.");
  await db.deliveryJob.delete({ where: { id: jobId } });
  await log(c, "job_deleted", `Deleted delivery job ${j.reference}`, { jobId });
}
