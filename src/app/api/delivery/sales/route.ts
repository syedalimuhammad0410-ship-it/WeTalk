import { api, parseBody } from "@/lib/server/api";
import { rateLimit } from "@/lib/server/ratelimit";
import { createTask } from "@/lib/server/claude/tasks";
import { DeliverySalesParams } from "@/lib/delivery/params";

/** Starts sales preparation (estimate + emails + phone script) as a DELIVERY_SALES Claude task. */
export const POST = api({ permission: "discovery.run" }, async (req, ctx) => {
  await rateLimit(`claude-task:${ctx.workspace.id}`, 60, 3600, "Too many Claude tasks this hour.");
  const params = await parseBody(req, DeliverySalesParams);
  return { task: await createTask(ctx.workspace.id, ctx.user.id, { type: "DELIVERY_SALES", params }) };
});
