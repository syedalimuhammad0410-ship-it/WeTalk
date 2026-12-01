import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { EstimateInputs } from "@/lib/delivery/estimator";
import { saveEstimateInputs } from "@/lib/server/delivery/sales";

/** Owner edits an estimate's inputs (Claude won't overwrite it afterwards). */
export const PUT = api({ permission: "leads.edit" }, async (req, ctx, p) => {
  const b = await parseBody(req, z.object({ inputs: EstimateInputs, notes: z.string().trim().max(1000).nullable().optional() }));
  await saveEstimateInputs({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, b.inputs, b.notes);
  return { ok: true };
});
