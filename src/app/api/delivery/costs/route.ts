import { api, parseBody } from "@/lib/server/api";
import { CostSettings } from "@/lib/delivery/estimator";
import { saveCosts } from "@/lib/server/delivery/sales";

/** The owner's real operating costs and target margin, used by every estimate. */
export const PUT = api({ permission: "automation.manage" }, async (req, ctx) => {
  const costs = await parseBody(req, CostSettings);
  await saveCosts({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, costs);
  return { costs };
});
