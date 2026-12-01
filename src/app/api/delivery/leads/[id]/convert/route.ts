import { api } from "@/lib/server/api";
import { convertLeadToClient } from "@/lib/server/delivery/contracts";

/** Explicit lead → client conversion (never automatic). */
export const POST = api({ permission: "leads.edit" }, async (_req, ctx, p) => ({ client: await convertLeadToClient({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!) }));
