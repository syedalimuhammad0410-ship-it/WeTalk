import "../guard";
import * as z from "zod";
import { db } from "../../db";
import { AppError } from "../errors";
import { logActivity } from "../activity";
import { domainOf, leadKey } from "../../delivery/scoring";

/** Delivery Leads CRM: manual leads, pipeline stages, owners and follow-ups (alongside Claude-researched leads). */
type Ctx = { workspaceId: string; userId: string };
export const STAGES = ["NEW", "QUALIFIED", "CONTACTED", "MEETING", "PROPOSAL", "CLIENT", "LOST"] as const;
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);

export const LeadInput = z.object({
  name: z.string().trim().min(2).max(200),
  contactPerson: opt(120), phone: opt(40), email: z.string().trim().toLowerCase().email().max(200).optional().nullable().or(z.literal("").transform(() => null)),
  address: opt(300), city: opt(120), region: opt(80), website: opt(500),
  industry: z.string().trim().min(2).max(80).default("Other"),
  potentialMonthlyValue: z.coerce.number().min(0).max(10_000_000).optional().nullable(),
  source: z.enum(["CLAUDE", "MANUAL", "REFERRAL", "WEBSITE", "OTHER"]).default("MANUAL"),
  status: z.enum(STAGES).default("NEW"),
  followUpAt: z.coerce.date().optional().nullable(),
  notes: opt(4000),
  assignedToId: opt(40),
});

async function checkOwner(workspaceId: string, userId: string | null) {
  if (userId && !(await db.workspaceMember.findFirst({ where: { workspaceId, userId }, select: { id: true } }))) throw new AppError("VALIDATION", "The salesperson must be a member of this workspace.");
}

export async function saveLead(c: Ctx, input: z.infer<typeof LeadInput>, id?: string) {
  await checkOwner(c.workspaceId, input.assignedToId);
  if (input.status === "CLIENT") throw new AppError("VALIDATION", "Use “Convert to client” to win a lead — it creates the client record.");
  const key = leadKey(input.name, input.city);
  const domain = domainOf(input.website);
  const dup = await db.deliveryLead.findFirst({ where: { workspaceId: c.workspaceId, id: id ? { not: id } : undefined, OR: [{ nameKey: key }, ...(domain ? [{ domain }] : [])] }, select: { name: true } });
  if (dup) throw new AppError("CONFLICT", `${dup.name} is already in Delivery Leads.`);
  const data = { ...input, nameKey: key, domain, potentialMonthlyValue: input.potentialMonthlyValue ?? null, followUpAt: input.followUpAt ?? null, email: input.email ?? null };
  if (id) {
    const cur = await db.deliveryLead.findFirst({ where: { id, workspaceId: c.workspaceId } });
    if (!cur) throw new AppError("NOT_FOUND", "Lead not found.");
    if (cur.status === "CLIENT") throw new AppError("CONFLICT", "This lead is already a client — edit the client instead.");
    const lead = await db.deliveryLead.update({ where: { id }, data: { ...data, source: cur.source === "CLAUDE" ? "CLAUDE" : data.source } });
    await logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: "delivery.lead_updated", summary: `Updated lead ${lead.name}${cur.status !== lead.status ? ` (${cur.status.toLowerCase()} → ${lead.status.toLowerCase()})` : ""}` });
    return lead;
  }
  const lead = await db.deliveryLead.create({ data: { ...data, workspaceId: c.workspaceId } });
  await logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: "delivery.lead_created", summary: `Added lead ${lead.name} (${lead.source.toLowerCase()})` });
  return lead;
}

export async function moveLead(c: Ctx, id: string, status: (typeof STAGES)[number]) {
  if (status === "CLIENT") throw new AppError("VALIDATION", "Use “Convert to client” to win a lead.");
  const cur = await db.deliveryLead.findFirst({ where: { id, workspaceId: c.workspaceId } });
  if (!cur) throw new AppError("NOT_FOUND", "Lead not found.");
  if (cur.status === "CLIENT") throw new AppError("CONFLICT", "This lead is already a client.");
  const lead = await db.deliveryLead.update({ where: { id }, data: { status } });
  await logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: "delivery.lead_stage", summary: `Moved ${lead.name}: ${cur.status.toLowerCase()} → ${status.toLowerCase()}` });
  return lead;
}

export async function deleteLead(c: Ctx, id: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const cur = await db.deliveryLead.findFirst({ where: { id, workspaceId: c.workspaceId }, include: { client: { select: { id: true } } } });
  if (!cur) throw new AppError("NOT_FOUND", "Lead not found.");
  if (cur.client) throw new AppError("CONFLICT", "This lead became a client — it's kept for the record.");
  await db.deliveryLead.delete({ where: { id } });
  await logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: "delivery.lead_deleted", summary: `Deleted lead ${cur.name}` });
}
