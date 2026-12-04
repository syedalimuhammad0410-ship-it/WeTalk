import Link from "next/link";
import { Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { shortId } from "@/lib/server/claude/tasks";
import { taskStatusLabel } from "@/lib/delivery/params";
import { DPage, Panel } from "@/components/delivery/ui";
import { ButtonLink } from "@/components/ui/button";
import { CopyId } from "@/components/delivery/copy-id";
import { PrepareBest } from "@/components/delivery/prepare-best";
import { LeadsCRM } from "@/components/delivery/leads-crm";

export const metadata = { title: "Delivery Leads" };

/** Sales › Delivery Leads: CRM pipeline for courier prospects (Claude-researched and manual). */
export default async function DeliveryLeadsPage({ searchParams }: { searchParams: Promise<{ new?: string; view?: string }> }) {
  const ctx = await pageContext();
  const sp = await searchParams;
  const ws = ctx.workspace.id;
  const [leads, members, tasks] = await Promise.all([
    db.deliveryLead.findMany({ where: { workspaceId: ws }, orderBy: [{ updatedAt: "desc" }], take: 1000, select: { id: true, name: true, contactPerson: true, phone: true, email: true, address: true, city: true, region: true, website: true, industry: true, potentialMonthlyValue: true, source: true, status: true, followUpAt: true, notes: true, assignedToId: true, score: true } }),
    db.workspaceMember.findMany({ where: { workspaceId: ws }, include: { user: { select: { id: true, name: true } } } }),
    db.claudeTask.findMany({ where: { workspaceId: ws, type: { in: ["DELIVERY_LEADS", "DELIVERY_SALES"] } }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  return (
    <DPage
      title="Delivery Leads"
      description="Your courier sales pipeline: prospects researched by your Claude and leads you add yourself. Drag cards between stages; win a lead to turn it into a client."
      actions={<>{leads.length > 0 && <PrepareBest />}<ButtonLink href="/delivery/leads/new" variant="secondary"><Sparkles className="h-4 w-4" /> Find leads with Claude</ButtonLink></>}
    >
      <LeadsCRM
        leads={leads.map((l) => ({ ...l, followUpAt: l.followUpAt?.toISOString() ?? null }))}
        members={members.map((m) => ({ id: m.user.id, name: m.user.name }))}
        openNew={sp.new === "1"}
        initialView={sp.view}
      />
      {tasks.length > 0 && (
        <Panel title="Claude research and sales tasks" description="Copy a task ID and tell your Claude: “Run my WebScout task <ID>”." flush>
          <ul className="divide-y divide-border">
            {tasks.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
                <CopyId id={shortId(t.id)} />
                <Link href={`/delivery/tasks/${t.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{t.title}</Link>
                <span className="text-xs text-muted">{taskStatusLabel(t.status, Boolean(t.claimedAt))} · {t.progress}%</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </DPage>
  );
}
