import { api, parseBody } from "@/lib/server/api";
import { ContractInput, createContract } from "@/lib/server/delivery/contracts";

export const POST = api({ permission: "leads.edit" }, async (req, ctx) => ({ contract: await createContract({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, await parseBody(req, ContractInput)) }));
