import "../guard";
import * as z from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "../../db";
import { AppError } from "../errors";
import { logActivity, notify } from "../activity";
import { leadKey } from "../../delivery/scoring";
import { contractStatus, dueReminders } from "../../delivery/contracts";
import { BASES } from "../../delivery/estimator";

/**
 * Delivery AI clients and contracts (spec Part 8). A lead becomes a client only when the owner converts it;
 * a contract becomes active only when approved and started. Every change is audit-logged.
 */
type Ctx = { workspaceId: string; userId: string };
const log = (c: Ctx, action: string, summary: string, details?: Prisma.InputJsonValue) => logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: `delivery.${action}`, summary, details });
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);

export const ClientInput = z.object({
  name: z.string().trim().min(2).max(200),
  website: opt(500), address: opt(300), city: opt(120), region: opt(80), postalCode: opt(20), phone: opt(40),
  email: z.string().trim().toLowerCase().email().max(200).optional().nullable().or(z.literal("").transform(() => null)),
  notes: opt(4000),
});

export const ContractInput = z.object({
  clientId: z.string().min(5).max(40),
  title: z.string().trim().min(2).max(200),
  reference: opt(80),
  monthlyValue: z.coerce.number().min(0).max(10_000_000),
  valueBasis: z.enum(BASES).default("CUSTOMER_PROVIDED"),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().optional().nullable(),
  renewalDate: z.coerce.date().optional().nullable(),
  paymentTerms: z.string().trim().max(500).default(""),
  serviceRequirements: z.string().trim().max(4000).default(""),
  locations: z.array(z.object({ label: z.string().trim().min(1).max(120), address: z.string().trim().min(3).max(300) })).max(50).default([]),
  driversRequired: z.coerce.number().int().min(0).max(500).default(0),
  vehiclesRequired: z.coerce.number().int().min(0).max(500).default(0),
  reminderDays: z.coerce.number().int().min(1).max(365).default(30),
  notes: opt(4000),
}).refine((c) => !c.endDate || c.endDate >= c.startDate, { message: "The end date must be on or after the start date.", path: ["endDate"] });
export type ContractInputT = z.infer<typeof ContractInput>;

// ───────────── Clients ─────────────

/** Lead → client without re-typing: company details and public contacts are copied. */
export async function convertLeadToClient(c: Ctx, leadId: string) {
  const lead = await db.deliveryLead.findFirst({ where: { id: leadId, workspaceId: c.workspaceId }, include: { contacts: true, client: true } });
  if (!lead) throw new AppError("NOT_FOUND", "Lead not found.");
  if (lead.client) return lead.client;
  const key = leadKey(lead.name, lead.city);
  const dup = await db.deliveryClient.findUnique({ where: { workspaceId_nameKey: { workspaceId: c.workspaceId, nameKey: key } } });
  if (dup) throw new AppError("CONFLICT", `A client named ${dup.name} already exists. Open it instead of creating a duplicate.`);
  const client = await db.$transaction(async (tx) => {
    const client = await tx.deliveryClient.create({
      data: {
        workspaceId: c.workspaceId, leadId: lead.id, name: lead.name, nameKey: key, website: lead.website, address: lead.address, city: lead.city, region: lead.region, postalCode: lead.postalCode, phone: lead.phone, email: lead.email,
        contacts: lead.contacts.map((x) => ({ name: x.name, role: x.role, title: x.title, email: x.email, phone: x.phone })),
      },
    });
    await tx.deliveryLead.update({ where: { id: lead.id }, data: { status: "CLIENT" } });
    return client;
  });
  await log(c, "lead_converted", `Converted lead ${lead.name} into a client`, { leadId, clientId: client.id });
  return client;
}

export async function createClient(c: Ctx, input: z.infer<typeof ClientInput>) {
  const key = leadKey(input.name, input.city);
  const dup = await db.deliveryClient.findUnique({ where: { workspaceId_nameKey: { workspaceId: c.workspaceId, nameKey: key } } });
  if (dup) throw new AppError("CONFLICT", `A client named ${dup.name} already exists.`);
  const client = await db.deliveryClient.create({ data: { ...input, workspaceId: c.workspaceId, nameKey: key } });
  await log(c, "client_created", `Added client ${client.name}`, { clientId: client.id });
  return client;
}

export async function updateClient(c: Ctx, id: string, input: z.infer<typeof ClientInput>) {
  const cur = await db.deliveryClient.findFirst({ where: { id, workspaceId: c.workspaceId } });
  if (!cur) throw new AppError("NOT_FOUND", "Client not found.");
  const key = leadKey(input.name, input.city);
  if (key !== cur.nameKey && (await db.deliveryClient.findUnique({ where: { workspaceId_nameKey: { workspaceId: c.workspaceId, nameKey: key } } }))) throw new AppError("CONFLICT", "Another client already has that name and city.");
  const client = await db.deliveryClient.update({ where: { id }, data: { ...input, nameKey: key } });
  await log(c, "client_updated", `Updated client ${client.name}`, { clientId: id });
  return client;
}

/** Deleting needs explicit confirmation and is refused while the client has contracts. */
export async function deleteClient(c: Ctx, id: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const cur = await db.deliveryClient.findFirst({ where: { id, workspaceId: c.workspaceId }, include: { _count: { select: { contracts: true } } } });
  if (!cur) throw new AppError("NOT_FOUND", "Client not found.");
  if (cur._count.contracts) throw new AppError("CONFLICT", `${cur.name} has ${cur._count.contracts} contract(s). Cancel or delete those first.`);
  await db.$transaction([db.deliveryClient.delete({ where: { id } }), ...(cur.leadId ? [db.deliveryLead.update({ where: { id: cur.leadId }, data: { status: "QUALIFIED" } })] : [])]);
  await log(c, "client_deleted", `Deleted client ${cur.name}`, { clientId: id });
}

// ───────────── Contracts ─────────────

async function contractFor(c: Ctx, id: string) {
  const k = await db.deliveryContract.findFirst({ where: { id, workspaceId: c.workspaceId }, include: { client: { select: { name: true } } } });
  if (!k) throw new AppError("NOT_FOUND", "Contract not found.");
  return k;
}

export async function createContract(c: Ctx, input: ContractInputT) {
  const client = await db.deliveryClient.findFirst({ where: { id: input.clientId, workspaceId: c.workspaceId } });
  if (!client) throw new AppError("NOT_FOUND", "Client not found.");
  const dup = await db.deliveryContract.findFirst({ where: { workspaceId: c.workspaceId, clientId: client.id, title: input.title, startDate: input.startDate, cancelledAt: null } });
  if (dup) throw new AppError("CONFLICT", "This client already has a contract with that title and start date.");
  const k = await db.deliveryContract.create({ data: { ...input, workspaceId: c.workspaceId } });
  await log(c, "contract_created", `Created contract “${k.title}” for ${client.name} (awaiting approval)`, { contractId: k.id });
  return k;
}

/** Changing money, dates or scope of an approved contract sends it back for approval. */
export async function updateContract(c: Ctx, id: string, input: ContractInputT) {
  const cur = await contractFor(c, id);
  if (cur.cancelledAt) throw new AppError("CONFLICT", "Cancelled contracts can't be edited.");
  if (input.clientId !== cur.clientId) throw new AppError("VALIDATION", "A contract can't be moved to another client.");
  const material = cur.monthlyValue !== input.monthlyValue || +cur.startDate !== +input.startDate || +(cur.endDate ?? 0) !== +(input.endDate ?? 0) || cur.paymentTerms !== input.paymentTerms || cur.serviceRequirements !== input.serviceRequirements;
  const reapprove = Boolean(cur.approvedAt && material);
  const k = await db.deliveryContract.update({ where: { id }, data: { ...input, ...(reapprove ? { approvedAt: null, approvedById: null } : {}) } });
  await log(c, "contract_updated", `Updated contract “${k.title}”${reapprove ? " — terms changed, needs approval again" : ""}`, { contractId: id, reapprove });
  return { contract: k, reapprove };
}

/** Approval is a binding commitment: the API requires an explicit confirmation. */
export async function approveContract(c: Ctx, id: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Approving a contract is a binding commitment — confirm it first.");
  const cur = await contractFor(c, id);
  if (cur.cancelledAt) throw new AppError("CONFLICT", "This contract was cancelled.");
  if (cur.approvedAt) return cur;
  const k = await db.deliveryContract.update({ where: { id }, data: { approvedAt: new Date(), approvedById: c.userId } });
  await log(c, "contract_approved", `Approved contract “${k.title}” with ${cur.client.name} — ${contractStatus(k) === "ACTIVE" ? "active now" : `starts ${k.startDate.toLocaleDateString("en-CA")}`}`, { contractId: id });
  return k;
}

export async function cancelContract(c: Ctx, id: string, reason: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the cancellation first.");
  const cur = await contractFor(c, id);
  if (cur.cancelledAt) return cur;
  const k = await db.deliveryContract.update({ where: { id }, data: { cancelledAt: new Date(), cancelReason: reason.slice(0, 500) || null } });
  await log(c, "contract_cancelled", `Cancelled contract “${k.title}” with ${cur.client.name}${reason ? `: ${reason}` : ""}`, { contractId: id });
  return k;
}

/** Renewal: a new draft starting the day after this one ends, for the same length. */
export async function renewContract(c: Ctx, id: string) {
  const cur = await contractFor(c, id);
  if (!cur.endDate) throw new AppError("VALIDATION", "Only contracts with an end date can be renewed.");
  const existing = await db.deliveryContract.findFirst({ where: { renewedFromId: id, cancelledAt: null } });
  if (existing) throw new AppError("CONFLICT", "This contract already has a renewal.");
  const len = cur.endDate.getTime() - cur.startDate.getTime();
  const start = new Date(cur.endDate.getTime() + 86400_000);
  const { id: _id, createdAt: _c, updatedAt: _u, approvedAt: _a, approvedById: _b, cancelledAt: _x, cancelReason: _r, client: _cl, ...rest } = cur;
  const k = await db.deliveryContract.create({ data: { ...rest, locations: rest.locations as Prisma.InputJsonValue, startDate: start, endDate: new Date(start.getTime() + len), renewalDate: null, renewedFromId: id } });
  await log(c, "contract_renewed", `Drafted renewal of “${cur.title}” from ${start.toLocaleDateString("en-CA")} (awaiting approval)`, { contractId: k.id, renewedFromId: id });
  return k;
}

/** Only contracts that were never approved can be deleted (with confirmation); others are cancelled. */
export async function deleteContract(c: Ctx, id: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const cur = await contractFor(c, id);
  if (cur.approvedAt) throw new AppError("CONFLICT", "Approved contracts can't be deleted — cancel it instead so the history is kept.");
  await db.deliveryContract.delete({ where: { id } });
  await log(c, "contract_deleted", `Deleted draft contract “${cur.title}”`, { contractId: id });
}

// ───────────── Documents ─────────────

const MAX_FILE = 5 * 1024 * 1024;
const MAX_TOTAL = 100 * 1024 * 1024;
const TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword"];

export async function addDocument(c: Ctx, f: { contractId: string | null; employeeId?: string | null; vehicleId?: string | null; clientId?: string | null; name: string; kind: string; mimeType: string; data: Buffer }) {
  if (!TYPES.includes(f.mimeType)) throw new AppError("VALIDATION", "Upload a PDF, image, Word or text file.");
  if (f.data.length > MAX_FILE) throw new AppError("VALIDATION", "Files can be at most 5 MB.");
  if (f.contractId) await contractFor(c, f.contractId);
  if (f.employeeId && !(await db.deliveryEmployee.findFirst({ where: { id: f.employeeId, workspaceId: c.workspaceId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Employee not found.");
  if (f.vehicleId && !(await db.deliveryVehicle.findFirst({ where: { id: f.vehicleId, workspaceId: c.workspaceId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Vehicle not found.");
  const used = await db.deliveryDocument.aggregate({ where: { workspaceId: c.workspaceId }, _sum: { size: true } });
  if ((used._sum.size ?? 0) + f.data.length > MAX_TOTAL) throw new AppError("VALIDATION", "Document storage is full (100 MB). Delete old documents first.");
  const kind = ["CONTRACT", "INSURANCE", "LICENCE", "INVOICE", "EMPLOYEE", "VEHICLE", "OTHER"].includes(f.kind) ? f.kind : "OTHER";
  const doc = await db.deliveryDocument.create({ data: { workspaceId: c.workspaceId, contractId: f.contractId, employeeId: f.employeeId ?? null, vehicleId: f.vehicleId ?? null, clientId: f.clientId ?? null, name: f.name.slice(0, 200), kind, mimeType: f.mimeType, size: f.data.length, data: new Uint8Array(f.data), uploadedById: c.userId }, select: { id: true, name: true } });
  await log(c, "document_uploaded", `Uploaded ${doc.name}`, { documentId: doc.id, contractId: f.contractId });
  return doc;
}

export async function deleteDocument(c: Ctx, id: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const doc = await db.deliveryDocument.findFirst({ where: { id, workspaceId: c.workspaceId }, select: { id: true, name: true } });
  if (!doc) throw new AppError("NOT_FOUND", "Document not found.");
  await db.deliveryDocument.delete({ where: { id } });
  await log(c, "document_deleted", `Deleted document ${doc.name}`, { documentId: id });
}

// ───────────── Reminders ─────────────

/** Creates in-app notifications for contract dates inside their reminder window (once per date). */
export async function syncContractReminders(workspaceId: string) {
  const open = await db.deliveryContract.findMany({ where: { workspaceId, cancelledAt: null }, select: { id: true, title: true, approvedAt: true, cancelledAt: true, startDate: true, endDate: true, renewalDate: true, reminderDays: true } });
  const due = dueReminders(open);
  if (!due.length) return 0;
  const since = new Date(Date.now() - 45 * 86400_000);
  let made = 0;
  for (const r of due) {
    const link = `/delivery/operations/contracts/${r.contractId}`;
    const seen = await db.notification.findFirst({ where: { workspaceId, type: "DELIVERY_REMINDER", link, title: r.title, createdAt: { gte: since } }, select: { id: true } });
    if (seen) continue;
    await notify({ workspaceId, type: "DELIVERY_REMINDER", title: r.title, body: r.kind === "APPROVAL" ? "Approve it or move the start date — it can't become active until it's approved." : "Delivery AI contract reminder.", link });
    made++;
  }
  return made;
}
