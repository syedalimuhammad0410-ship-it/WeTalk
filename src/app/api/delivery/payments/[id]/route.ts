import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { deletePayment } from "@/lib/server/delivery/finance";

export const DELETE = api({ permission: "automation.manage" }, async (req, ctx, p) => {
  const b = await parseBody(req, z.object({ confirmed: z.boolean() }));
  await deletePayment({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, b.confirmed);
  return { ok: true };
});
