import { api, parseBody } from "@/lib/server/api";
import { LeadInput, saveLead } from "@/lib/server/delivery/crm";

/** Create a lead by hand (CRM). Claude-researched leads arrive through the task-ID bridge. */
export const POST = api({ permission: "leads.edit" }, async (req, ctx) => ({ lead: await saveLead({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, await parseBody(req, LeadInput)) }));
