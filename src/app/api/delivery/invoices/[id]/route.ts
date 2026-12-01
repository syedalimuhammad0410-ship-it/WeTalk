import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { assertCan } from "@/lib/server/auth";
import { InvoiceInput, deleteDraftInvoice, issueInvoice, updateInvoice, voidInvoice } from "@/lib/server/delivery/finance";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update"), invoice: z.unknown() }),
  z.object({ action: z.literal("issue"), confirmed: z.boolean() }),
  z.object({ action: z.literal("void"), reason: z.string().trim().max(500).default(""), confirmed: z.boolean() }),
]);

export const PATCH = api({ permission: "leads.edit" }, async (req, ctx, p) => {
  const b = await parseBody(req, Body);
  const c = { workspaceId: ctx.workspace.id, userId: ctx.user.id };
  if (b.action === "update") return { invoice: await updateInvoice(c, p.id!, InvoiceInput.parse(b.invoice)) };
  assertCan(ctx, "automation.manage"); // financial actions: owners and admins
  if (b.action === "issue") return { invoice: await issueInvoice(c, p.id!, b.confirmed) };
  return { invoice: await voidInvoice(c, p.id!, b.reason, b.confirmed) };
});

export const DELETE = api({ permission: "leads.delete" }, async (req, ctx, p) => {
  const b = await parseBody(req, z.object({ confirmed: z.boolean() }));
  await deleteDraftInvoice({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, b.confirmed);
  return { ok: true };
});
