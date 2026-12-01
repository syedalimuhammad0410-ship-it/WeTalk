import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { ExpenseInput, deleteExpense, saveExpense } from "@/lib/server/delivery/finance";

export const PATCH = api({ permission: "leads.edit" }, async (req, ctx, p) => ({ expense: await saveExpense({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, await parseBody(req, ExpenseInput), p.id!) }));
export const DELETE = api({ permission: "leads.delete" }, async (req, ctx, p) => {
  const b = await parseBody(req, z.object({ confirmed: z.boolean() }));
  await deleteExpense({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, b.confirmed);
  return { ok: true };
});
