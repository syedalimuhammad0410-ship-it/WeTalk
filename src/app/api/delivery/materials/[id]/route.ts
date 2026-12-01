import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { assertCan } from "@/lib/server/auth";
import { approveMaterial, editMaterial, sendMaterial } from "@/lib/server/delivery/sales";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), subject: z.string().trim().max(200).nullable().optional(), body: z.string().trim().min(1).max(10000) }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("send"), to: z.string().trim().email(), consentConfirmed: z.boolean() }),
]);

/** Edit, approve or (explicitly) send a Delivery sales email / phone script. */
export const PATCH = api({ permission: "emails.compose" }, async (req, ctx, p) => {
  const b = await parseBody(req, Body);
  const c = { workspaceId: ctx.workspace.id, userId: ctx.user.id };
  if (b.action === "edit") return { material: await editMaterial(c, p.id!, b) };
  if (b.action === "approve") { assertCan(ctx, "drafts.approve"); return { material: await approveMaterial(c, p.id!) }; }
  assertCan(ctx, "emails.send");
  return await sendMaterial(c, p.id!, b);
});
