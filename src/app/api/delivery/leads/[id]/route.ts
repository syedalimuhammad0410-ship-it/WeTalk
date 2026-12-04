import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { assertCan } from "@/lib/server/auth";
import { LeadInput, STAGES, deleteLead, moveLead, saveLead } from "@/lib/server/delivery/crm";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update"), lead: z.unknown() }),
  z.object({ action: z.literal("move"), status: z.enum(STAGES) }),
]);

export const PATCH = api({ permission: "leads.edit" }, async (req, ctx, p) => {
  const b = await parseBody(req, Body);
  const c = { workspaceId: ctx.workspace.id, userId: ctx.user.id };
  return { lead: b.action === "move" ? await moveLead(c, p.id!, b.status) : await saveLead(c, LeadInput.parse(b.lead), p.id!) };
});

export const DELETE = api({ permission: "leads.edit" }, async (req, ctx, p) => {
  assertCan(ctx, "leads.delete");
  const b = await parseBody(req, z.object({ confirmed: z.boolean() }));
  await deleteLead({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, b.confirmed);
  return { ok: true };
});
