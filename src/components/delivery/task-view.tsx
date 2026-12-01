"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/client";
import { taskStatusLabel } from "@/lib/delivery/params";
import { PageHeader, Card, CardHeader, Badge, Progress, ScoreBadge, Alert } from "../ui/misc";
import { Button } from "../ui/button";
import { RelTime } from "../ui/time";
import { useToast } from "../ui/toast";
import { CopyId } from "./copy-id";

type Task = { id: string; title: string; status: string; progress: number; progressMessage: string | null; claimedAt: string | null; createdAt: string; finishedAt: string | null; summary: string | null; error: string | null; stats: Record<string, number> };
type Data = { task: Task; events: { id: string; type: string; message: string; createdAt: string }[]; leads: { id: string; name: string; city: string | null; industry: string; subcategory: string | null; score: number | null; confidence: string | null }[] };

const ACTIVE = ["QUEUED", "RUNNING"];

/** Live view of a Delivery AI task: ID to copy, connection status, progress, results, errors, history. */
export function DeliveryTaskView({ id }: { id: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = useCallback(() => apiFetch<Data>(`/api/delivery/tasks/${id}`, { method: "GET" }).then((r) => { setD(r); setErr(null); }).catch((e: unknown) => setErr(e instanceof Error ? e.message : "Couldn't load the task")), [id]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 4000);
    return () => clearInterval(t);
  }, [load]);

  async function control(action: "pause" | "resume" | "cancel" | "retry") {
    setBusy(true);
    try { await apiFetch(`/api/claude/tasks/${id}`, { method: "PATCH", body: { action } }); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Action failed"); }
    finally { setBusy(false); }
  }

  if (!d) return err ? <Alert tone="danger" title="Couldn't load the task">{err}</Alert> : <p className="text-sm text-muted">Loading…</p>;
  const t = d.task;
  const short = t.id.slice(-6);
  const s = t.stats ?? {};
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/delivery/leads" className="hover:underline">Delivery Leads</Link>} title={t.title} actions={
        <div className="flex gap-2">
          {ACTIVE.includes(t.status) && <Button variant="secondary" size="sm" loading={busy} onClick={() => control("pause")}>Pause</Button>}
          {t.status === "PAUSED" && <Button variant="secondary" size="sm" loading={busy} onClick={() => control("resume")}>Resume</Button>}
          {!["COMPLETED", "FAILED", "CANCELLED"].includes(t.status) && <Button variant="danger" size="sm" loading={busy} onClick={() => { if (confirm("Cancel this task? Claude will be told to stop.")) control("cancel"); }}>Cancel</Button>}
          {["FAILED", "CANCELLED"].includes(t.status) && <Button variant="secondary" size="sm" loading={busy} onClick={() => control("retry")}>Run again</Button>}
        </div>
      } />
      {err && <Alert tone="warning">Live updates paused: {err}</Alert>}
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted">Task ID</span>
          <CopyId id={short} />
          <Badge tone={t.status === "COMPLETED" ? "emerald" : t.status === "FAILED" ? "red" : t.status === "RUNNING" ? "blue" : "slate"}>{taskStatusLabel(t.status, Boolean(t.claimedAt))}</Badge>
          <span className="text-xs text-muted">created <RelTime d={t.createdAt} />{t.finishedAt && <> · finished <RelTime d={t.finishedAt} /></>}</span>
        </div>
        {t.status === "QUEUED" && !t.claimedAt && (
          <p className="mt-3 rounded-lg bg-orange-600/10 px-3 py-2 text-sm text-orange-900 dark:text-orange-100">In your Claude (with the WebScout AI connector), say: <b>“Run my WebScout task {short}”</b>. Progress shows here live.</p>
        )}
        <Progress className="mt-4" value={t.progress} label={t.progressMessage ?? undefined} />
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
          <span>Added {s.created ?? 0}</span><span>Duplicates {s.duplicates ?? 0}</span><span>Rejected {s.rejected ?? 0}</span><span>Verified emails {s.contactsVerified ?? 0}</span><span>Research records {s.facts ?? 0}</span>
        </div>
        {t.summary && <p className="mt-3 text-sm">{t.summary}</p>}
        {t.error && <Alert className="mt-3" tone="danger" title="Claude reported an error">{t.error}</Alert>}
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={`${t.title.startsWith("Delivery sales") ? "Prospects in this task" : "Prospects added"} (${d.leads.length})`} />
          {d.leads.length === 0 ? <p className="px-5 py-4 text-sm text-muted">None yet.</p> : (
            <ul className="divide-y divide-border text-sm">
              {d.leads.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-5 py-2.5">
                  <Link href={`/delivery/leads/${l.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{l.name}</Link>
                  <span className="text-xs text-muted">{l.subcategory ?? l.industry} · {l.city}</span>
                  <ScoreBadge score={l.score} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Activity & audit history" />
          <ul className="max-h-[480px] divide-y divide-border overflow-y-auto text-sm">
            {d.events.map((e) => (
              <li key={e.id} className="flex gap-3 px-5 py-2">
                <span className="w-20 shrink-0 text-xs text-muted"><RelTime d={e.createdAt} /></span>
                <span className={e.type === "ERROR" || e.type === "FAILED" ? "text-red-700 dark:text-red-300" : ""}>{e.message}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
