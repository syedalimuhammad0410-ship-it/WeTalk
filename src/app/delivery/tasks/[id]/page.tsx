import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DeliveryTaskView } from "@/components/delivery/task-view";

export const metadata = { title: "Claude task" };

export default async function DeliveryTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await pageContext();
  const { id } = await params;
  const task = await db.claudeTask.findFirst({ where: { id, workspaceId: ctx.workspace.id, type: { startsWith: "DELIVERY_" } }, select: { id: true } });
  if (!task) notFound();
  return <DeliveryTaskView id={task.id} />;
}
