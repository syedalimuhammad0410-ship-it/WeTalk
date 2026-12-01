import { db } from "@/lib/db";
import { api } from "@/lib/server/api";
import { AppError } from "@/lib/server/errors";

/** A Delivery AI task with its live event feed and the leads it added. Controls use PATCH /api/claude/tasks/:id. */
export const GET = api({ permission: "leads.view" }, async (_req, ctx, p) => {
  const task = await db.claudeTask.findFirst({ where: { id: p.id, workspaceId: ctx.workspace.id, type: { startsWith: "DELIVERY_" } } });
  if (!task) throw new AppError("NOT_FOUND", "Task not found.");
  const [events, leads] = await Promise.all([
    db.claudeTaskEvent.findMany({ where: { taskId: task.id }, orderBy: { createdAt: "desc" }, take: 300 }),
    db.deliveryLead.findMany({ where: { workspaceId: ctx.workspace.id, ...(task.type === "DELIVERY_SALES" ? { id: { in: ((task.parameters as { leadIds?: string[] }).leadIds ?? []) } } : { taskId: task.id }) }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, city: true, industry: true, subcategory: true, score: true, confidence: true } }),
  ]);
  return { task, events, leads };
});
