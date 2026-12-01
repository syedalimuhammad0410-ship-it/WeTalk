import Link from "next/link";
import { Plus, Target } from "lucide-react";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { shortId } from "@/lib/server/claude/tasks";
import { taskStatusLabel } from "@/lib/delivery/params";
import { PageHeader, Card, CardHeader, EmptyState, Badge, ScoreBadge } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { CopyId } from "@/components/delivery/copy-id";
import { LeadFilter } from "@/components/delivery/lead-filter";
import { PrepareBest } from "@/components/delivery/prepare-best";

export const metadata = { title: "Delivery Leads" };

export default async function DeliveryLeadsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await pageContext();
  const q = (await searchParams).q?.trim().slice(0, 120);
  const [leads, tasks, total] = await Promise.all([
    db.deliveryLead.findMany({
      where: { workspaceId: ctx.workspace.id, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }, { industry: { contains: q, mode: "insensitive" } }, { subcategory: { contains: q, mode: "insensitive" } }] } : {}) },
      orderBy: [{ score: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }], take: 200,
      select: { id: true, name: true, city: true, industry: true, subcategory: true, score: true, confidence: true, status: true, email: true, phone: true, _count: { select: { contacts: true } } },
    }),
    db.claudeTask.findMany({ where: { workspaceId: ctx.workspace.id, type: { startsWith: "DELIVERY_" } }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.deliveryLead.count({ where: { workspaceId: ctx.workspace.id } }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery AI" title="Delivery Leads" description="Courier prospects with evidence of shipping or distribution, researched by your own Claude through task IDs. Kept separate from WebScout leads." actions={<div className="flex gap-2">{total > 0 && <PrepareBest />}<ButtonLink href="/delivery/leads/new"><Plus className="h-4 w-4" /> New search</ButtonLink></div>} />

      {tasks.length > 0 && (
        <Card>
          <CardHeader title="Claude tasks" description="Copy a task ID and tell your Claude: “Run my WebScout task <ID>”." />
          <ul className="divide-y divide-border">
            {tasks.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <CopyId id={shortId(t.id)} />
                <Link href={`/delivery/tasks/${t.id}`} className="min-w-0 flex-1 truncate font-medium text-fg hover:underline">{t.title}</Link>
                <Badge tone={t.status === "COMPLETED" ? "emerald" : t.status === "FAILED" ? "red" : t.status === "RUNNING" ? "blue" : "slate"}>{taskStatusLabel(t.status, Boolean(t.claimedAt))}</Badge>
                <span className="text-xs tabular-nums text-muted">{t.progress}%</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader title={`Prospects (${total})`} action={<LeadFilter initial={q ?? ""} />} />
        {leads.length === 0 ? (
          <EmptyState className="m-5" icon={<Target className="h-6 w-6" />} title={q ? "No matches" : "No courier prospects yet"} description={q ? "Try another name, city or industry." : "Start a search, copy its task ID into your Claude, and researched prospects appear here."} action={q ? undefined : <ButtonLink href="/delivery/leads/new">New search</ButtonLink>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-5 py-2">Company</th><th className="px-3 py-2">Industry</th><th className="px-3 py-2">City</th><th className="px-3 py-2">Score</th><th className="px-3 py-2">Confidence</th><th className="px-3 py-2">Contacts</th><th className="px-3 py-2">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {leads.map((l) => (
                  <tr key={l.id} className="hover:bg-subtle/60">
                    <td className="px-5 py-2.5"><Link href={`/delivery/leads/${l.id}`} className="font-medium text-fg hover:underline">{l.name}</Link></td>
                    <td className="px-3 py-2.5 text-muted">{l.subcategory ?? l.industry}</td>
                    <td className="px-3 py-2.5 text-muted">{l.city}</td>
                    <td className="px-3 py-2.5"><ScoreBadge score={l.score} /></td>
                    <td className="px-3 py-2.5 text-muted">{l.confidence?.toLowerCase() ?? "—"}</td>
                    <td className="px-3 py-2.5 text-muted">{[l.email && "email", l.phone && "phone", l._count.contacts && `${l._count.contacts} people`].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="px-3 py-2.5"><Badge tone={l.status === "QUALIFIED" ? "orange" : "slate"}>{l.status.toLowerCase()}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
