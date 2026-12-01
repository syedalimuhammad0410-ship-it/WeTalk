import { api, parseBody } from "@/lib/server/api";
import { ClientInput, createClient } from "@/lib/server/delivery/contracts";

export const POST = api({ permission: "leads.edit" }, async (req, ctx) => ({ client: await createClient({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, await parseBody(req, ClientInput)) }));
