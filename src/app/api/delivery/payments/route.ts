import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { PaymentInput, recordPayment } from "@/lib/server/delivery/finance";

export const POST = api({ permission: "automation.manage" }, async (req, ctx) => {
  const b = await parseBody(req, z.object({ payment: PaymentInput, confirmed: z.boolean() }));
  return { payment: await recordPayment({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, b.payment, b.confirmed) };
});
