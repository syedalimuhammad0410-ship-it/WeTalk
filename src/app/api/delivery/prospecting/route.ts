import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { RunInput, setRunStatus, snapshot, startRun, tick } from "@/lib/server/delivery/prospecting";

/** GET: live snapshot. POST: start / pause / resume / stop a run, or advance the pipeline one tick. */
export const GET = api({ permission: "leads.view" }, async (_req, ctx) => snapshot(ctx.workspace.id));

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), run: RunInput }),
  z.object({ action: z.literal("status"), runId: z.string(), status: z.enum(["RUNNING", "PAUSED", "COMPLETED"]) }),
  z.object({ action: z.literal("tick") }),
]);
export const POST = api({ permission: "discovery.run" }, async (req, ctx) => {
  const b = await parseBody(req, Body);
  const c = { workspaceId: ctx.workspace.id, userId: ctx.user.id };
  if (b.action === "start") return { run: await startRun(c, b.run) };
  if (b.action === "status") return { run: await setRunStatus(c, b.runId, b.status) };
  const t = await tick(ctx.workspace.id);
  return { ...t, snapshot: await snapshot(ctx.workspace.id) };
});
