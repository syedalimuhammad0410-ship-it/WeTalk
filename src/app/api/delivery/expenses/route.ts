import { api, parseBody } from "@/lib/server/api";
import { ExpenseInput, saveExpense } from "@/lib/server/delivery/finance";

export const POST = api({ permission: "leads.edit" }, async (req, ctx) => ({ expense: await saveExpense({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, await parseBody(req, ExpenseInput)) }));
