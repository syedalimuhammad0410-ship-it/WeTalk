import { api, parseBody } from "@/lib/server/api";
import { InvoiceInput, createInvoice } from "@/lib/server/delivery/finance";

export const POST = api({ permission: "leads.edit" }, async (req, ctx) => ({ invoice: await createInvoice({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, await parseBody(req, InvoiceInput)) }));
