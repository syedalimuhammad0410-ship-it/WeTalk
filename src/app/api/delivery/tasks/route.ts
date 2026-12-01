import { api, parseBody } from "@/lib/server/api";
import { rateLimit } from "@/lib/server/ratelimit";
import { createTask } from "@/lib/server/claude/tasks";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";
import { DeliveryLeadsParams } from "@/lib/delivery/params";
import { db } from "@/lib/db";

export const GET = api({ permission: "leads.view" }, async (_req, ctx) => ({ tasks: await db.claudeTask.findMany({ where: { workspaceId: ctx.workspace.id, type: { startsWith: "DELIVERY_" } }, orderBy: { createdAt: "desc" }, take: 50 }) }));

/** Starts a Delivery Leads search: a DELIVERY_LEADS task on the existing Claude task-ID bridge. */
export const POST = api({ permission: "discovery.run" }, async (req, ctx) => {
  await rateLimit(`claude-task:${ctx.workspace.id}`, 60, 3600, "Too many Claude tasks this hour.");
  const params = await parseBody(req, DeliveryLeadsParams);
  await ensureDeliveryWorkspace(ctx.workspace.id, ctx.workspace.name);
  return { task: await createTask(ctx.workspace.id, ctx.user.id, { type: "DELIVERY_LEADS", params }) };
});
