import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DeliveryAssistantParams } from "@/lib/delivery/params";
import { DPage } from "@/components/delivery/ui";
import { Assistant } from "@/components/delivery/assistant";

export const metadata = { title: "AI Assistant" };

export default async function AssistantPage() {
  const ctx = await pageContext();
  const asks = await db.claudeTask.findMany({ where: { workspaceId: ctx.workspace.id, type: "DELIVERY_ASSISTANT" }, orderBy: { createdAt: "desc" }, take: 30 });
  return (
    <DPage title="AI Assistant" description="Your business command centre powered by your own Claude through task IDs. It understands all Delivery AI data across every page.">
      <Assistant asks={asks.map((t) => ({ id: t.id, request: DeliveryAssistantParams.safeParse(t.parameters).data?.request ?? t.title, status: t.status, claimed: Boolean(t.claimedAt), summary: t.summary, error: t.error, createdAt: t.createdAt.toISOString(), progressMessage: t.progressMessage }))} />
    </DPage>
  );
}
