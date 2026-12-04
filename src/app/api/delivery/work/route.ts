import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { assertCan } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/ratelimit";
import { createTask } from "@/lib/server/claude/tasks";
import { JOB_STATUSES, JobInput, MessageInput, TaskInput, addMessage, deleteJob, deleteTask, markConversationRead, saveJob, saveTask, updateJobStatus } from "@/lib/server/delivery/work";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("task"), id: z.string().optional(), data: TaskInput }),
  z.object({ action: z.literal("deleteTask"), id: z.string(), confirmed: z.boolean() }),
  z.object({ action: z.literal("message"), data: MessageInput }),
  z.object({ action: z.literal("read"), employeeId: z.string() }),
  z.object({ action: z.literal("job"), id: z.string().optional(), data: JobInput }),
  z.object({ action: z.literal("jobStatus"), id: z.string(), status: z.enum(JOB_STATUSES), note: z.string().max(300).optional(), location: z.string().max(300).optional().nullable(), failedReason: z.string().max(500).optional().nullable() }),
  z.object({ action: z.literal("deleteJob"), id: z.string(), confirmed: z.boolean() }),
  z.object({ action: z.literal("ask"), request: z.string().trim().min(3).max(4000) }),
]);

/** Operational tasks, employee messages, delivery jobs and AI Assistant requests. */
export const POST = api({ permission: "leads.edit" }, async (req, ctx) => {
  const b = await parseBody(req, Body);
  const c = { workspaceId: ctx.workspace.id, userId: ctx.user.id };
  switch (b.action) {
    case "task": return { task: await saveTask(c, b.data, b.id) };
    case "deleteTask": assertCan(ctx, "leads.delete"); await deleteTask(c, b.id, b.confirmed); return { ok: true };
    case "message":
      if (b.data.mode === "CLAUDE") await rateLimit(`claude-task:${ctx.workspace.id}`, 60, 3600, "Too many Claude tasks this hour.");
      return await addMessage(c, b.data);
    case "read": await markConversationRead(c, b.employeeId); return { ok: true };
    case "job": return { job: await saveJob(c, b.data, b.id) };
    case "jobStatus": return { job: await updateJobStatus(c, b.id, b) };
    case "deleteJob": assertCan(ctx, "leads.delete"); await deleteJob(c, b.id, b.confirmed); return { ok: true };
    case "ask":
      await rateLimit(`claude-task:${ctx.workspace.id}`, 60, 3600, "Too many Claude tasks this hour.");
      return { task: await createTask(ctx.workspace.id, ctx.user.id, { type: "DELIVERY_ASSISTANT", params: { request: b.request } }) };
  }
});
