import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { assertCan } from "@/lib/server/auth";
import { ContractInput, approveContract, cancelContract, deleteContract, renewContract, updateContract } from "@/lib/server/delivery/contracts";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update"), contract: z.unknown() }),
  z.object({ action: z.literal("approve"), confirmed: z.boolean() }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().max(500).default(""), confirmed: z.boolean() }),
  z.object({ action: z.literal("renew") }),
]);

export const PATCH = api({ permission: "leads.edit" }, async (req, ctx, p) => {
  const b = await parseBody(req, Body);
  const c = { workspaceId: ctx.workspace.id, userId: ctx.user.id };
  if (b.action === "update") return await updateContract(c, p.id!, ContractInput.parse(b.contract));
  if (b.action === "renew") return { contract: await renewContract(c, p.id!) };
  // Binding commitments: owners and admins only.
  assertCan(ctx, "automation.manage");
  if (b.action === "approve") return { contract: await approveContract(c, p.id!, b.confirmed) };
  return { contract: await cancelContract(c, p.id!, b.reason, b.confirmed) };
});

export const DELETE = api({ permission: "leads.delete" }, async (req, ctx, p) => {
  const b = await parseBody(req, z.object({ confirmed: z.boolean() }));
  await deleteContract({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, b.confirmed);
  return { ok: true };
});
