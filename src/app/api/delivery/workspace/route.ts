import * as z from "zod";
import { db } from "@/lib/db";
import { api, parseBody } from "@/lib/server/api";
import { logActivity } from "@/lib/server/activity";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";

const Body = z.object({ companyName: z.string().trim().max(120), homeBase: z.string().trim().max(200), serviceArea: z.string().trim().max(500) });

/** Delivery AI company profile (used in every Claude brief). */
export const PATCH = api({ permission: "automation.manage" }, async (req, ctx) => {
  const b = await parseBody(req, Body);
  await ensureDeliveryWorkspace(ctx.workspace.id, ctx.workspace.name);
  const dw = await db.deliveryWorkspace.update({ where: { workspaceId: ctx.workspace.id }, data: b });
  await logActivity({ workspaceId: ctx.workspace.id, userId: ctx.user.id, action: "delivery.settings_updated", summary: "Updated Delivery AI company profile", details: b });
  return { workspace: dw };
});
