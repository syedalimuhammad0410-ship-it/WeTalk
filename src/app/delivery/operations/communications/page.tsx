import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { DPage } from "@/components/delivery/ui";
import { Communications } from "@/components/delivery/comms";

export const metadata = { title: "Employee Communications" };

export default async function CommunicationsPage({ searchParams }: { searchParams: Promise<{ employee?: string }> }) {
  const ctx = await pageContext();
  const ws = ctx.workspace.id;
  const sel = (await searchParams).employee;
  const [employees, last, unread, pending] = await Promise.all([
    db.deliveryEmployee.findMany({ where: { workspaceId: ws }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true, phone: true, position: true } }),
    db.deliveryMessage.findMany({ where: { workspaceId: ws }, orderBy: { createdAt: "desc" }, distinct: ["employeeId"], select: { employeeId: true, body: true, createdAt: true } }),
    db.deliveryMessage.groupBy({ by: ["employeeId"], where: { workspaceId: ws, readAt: null, direction: "IN" }, _count: true }),
    db.deliveryMessage.groupBy({ by: ["employeeId"], where: { workspaceId: ws, status: "PENDING_CLAUDE" }, _count: true }),
  ]);
  const lastBy = Object.fromEntries(last.map((m) => [m.employeeId, m]));
  const unreadBy = Object.fromEntries(unread.map((u) => [u.employeeId, u._count]));
  const pendingBy = Object.fromEntries(pending.map((u) => [u.employeeId, u._count]));
  const convs = employees.map((e) => ({ ...e, lastBody: lastBy[e.id]?.body ?? null, lastAt: lastBy[e.id]?.createdAt.toISOString() ?? null, unread: unreadBy[e.id] ?? 0, pending: pendingBy[e.id] ?? 0 }))
    .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || a.name.localeCompare(b.name));
  const selected = convs.find((c) => c.id === sel) ?? null;
  const messages = selected ? await db.deliveryMessage.findMany({ where: { workspaceId: ws, employeeId: selected.id }, orderBy: { createdAt: "asc" }, take: 300 }) : [];
  return (
    <DPage title="Employee Communications" description="Conversations with your drivers and staff. Messages go out through your own Claude (computer use, by task ID) or are logged by you — never marked sent without confirmation.">
      <Communications convs={convs} selected={selected} messages={messages.map((m) => ({ id: m.id, direction: m.direction, channel: m.channel, body: m.body, status: m.status, handledBy: m.handledBy, taskId: m.taskId, createdAt: m.createdAt.toISOString(), sentAt: m.sentAt?.toISOString() ?? null, error: m.error }))} />
    </DPage>
  );
}
