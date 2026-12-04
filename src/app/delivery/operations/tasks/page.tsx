import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DPage } from "@/components/delivery/ui";
import { TasksBoard } from "@/components/delivery/tasks-board";

export const metadata = { title: "Operational Tasks" };

export default async function OperationalTasksPage({ searchParams }: { searchParams: Promise<{ new?: string; task?: string }> }) {
  const ctx = await pageContext();
  const sp = await searchParams;
  const [tasks, employees, contracts] = await Promise.all([
    db.deliveryTask.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: [{ status: "asc" }, { dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }] }),
    db.deliveryEmployee.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.deliveryContract.findMany({ where: { workspaceId: ctx.workspace.id, cancelledAt: null }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);
  return (
    <DPage title="Operational Tasks" description="Everything the business has to get done: who owns it, by when, and how urgent it is.">
      <TasksBoard
        tasks={tasks.map((t) => ({ id: t.id, title: t.title, description: t.description, priority: t.priority, status: t.status, assigneeId: t.assigneeId, dueAt: t.dueAt?.toISOString() ?? null, notes: t.notes, contractId: t.contractId, clientId: t.clientId, completedAt: t.completedAt?.toISOString() ?? null }))}
        employees={employees}
        contracts={contracts.map((k) => ({ id: k.id, name: k.title }))}
        openNew={sp.new === "1"}
        openId={sp.task}
      />
    </DPage>
  );
}
