import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { ClientInput, deleteClient, updateClient } from "@/lib/server/delivery/contracts";

export const PATCH = api({ permission: "leads.edit" }, async (req, ctx, p) => ({ client: await updateClient({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, await parseBody(req, ClientInput)) }));
export const DELETE = api({ permission: "leads.delete" }, async (req, ctx, p) => {
  const b = await parseBody(req, z.object({ confirmed: z.boolean() }));
  await deleteClient({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, b.confirmed);
  return { ok: true };
});
