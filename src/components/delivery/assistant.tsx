"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";
import { CopyId } from "./copy-id";

export type AskRow = { id: string; request: string; status: string; claimed: boolean; summary: string | null; error: string | null; createdAt: string; progressMessage: string | null };
const IDEAS = [
  "Prepare my business for the next 30 days",
  "Which contracts start in the next 60 days, and which have no drivers assigned?",
  "Analyze this month's revenue and operating expenses",
  "Which vehicles need maintenance or have insurance expiring?",
  "Show me all available employees this week",
  "Find operational problems I should fix and create tasks for them",
  "Which clients are the most and least profitable?",
  "Review overdue invoices and suggest what to do",
];

export function Assistant({ asks }: { asks: AskRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const running = asks.some((a) => ["QUEUED", "RUNNING"].includes(a.status));
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 5000);
    return () => clearInterval(t);
  }, [running, router]);
  async function ask(q: string) {
    if (q.trim().length < 3) return;
    setBusy(true);
    try { await apiFetch("/api/delivery/work", { body: { action: "ask", request: q } }); setText(""); router.refresh(); toast.success("Request created — copy its task ID into your Claude"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <div className="space-y-5">
        <div className="relative overflow-hidden rounded-xl border border-border bg-[#111113] p-5 text-white">
          <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-orange-500/20 blur-3xl" aria-hidden />
          <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-orange-400" /> Ask about anything in your courier business</p>
          <textarea aria-label="Your request" rows={3} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask(text); }} placeholder="e.g. Find contracts that don't have drivers assigned and draft a plan" className="relative mt-3 w-full resize-none rounded-lg border border-white/10 bg-white/5 px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-orange-500" />
          <div className="relative mt-3 flex flex-wrap items-center gap-2">
            <Button loading={busy} disabled={text.trim().length < 3} onClick={() => ask(text)}><Bot className="h-4 w-4" /> Ask my Claude</Button>
            <span className="text-xs text-white/50">Creates a task ID. Your own Claude reads your Delivery AI data, answers here, and can add Operational Tasks — no API key.</span>
          </div>
        </div>
        <div className="space-y-3">
          {asks.length === 0 && <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted">No requests yet. Ask something above, or pick a suggestion.</p>}
          {asks.map((a) => (
            <article key={a.id} className="rounded-xl border border-border bg-surface">
              <header className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
                <p className="min-w-0 flex-1 text-sm font-semibold">{a.request}</p>
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", a.status === "COMPLETED" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : a.status === "FAILED" ? "bg-red-500/10 text-red-700" : "bg-orange-500/10 text-orange-700 dark:text-orange-300")}>{a.status === "QUEUED" ? (a.claimed ? "Connected" : "Waiting for your Claude") : a.status.toLowerCase()}</span>
                <CopyId id={a.id.slice(-6)} />
                <Link href={`/delivery/tasks/${a.id}`} className="text-xs text-muted hover:underline">details</Link>
              </header>
              <div className="px-5 py-4 text-sm">
                {a.summary ? <div className="whitespace-pre-wrap leading-relaxed">{a.summary}</div>
                  : a.error ? <p className="text-red-700 dark:text-red-300">{a.error}</p>
                  : <p className="text-muted">{a.status === "QUEUED" && !a.claimed ? <>In Claude, say: <b className="text-fg">“Run my WebScout task {a.id.slice(-6)}”</b></> : a.progressMessage ?? "Working…"}</p>}
              </div>
              <footer className="px-5 pb-3 text-[11px] text-muted">{new Date(a.createdAt).toLocaleString("en-CA")}</footer>
            </article>
          ))}
        </div>
      </div>
      <aside className="space-y-4">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-sm font-semibold">Try asking</p>
          <ul className="mt-2 space-y-1.5">{IDEAS.map((i) => <li key={i}><button type="button" onClick={() => setText(i)} className="w-full rounded-lg border border-border px-3 py-2 text-left text-sm hover:border-orange-500/40 hover:bg-orange-500/5">{i}</button></li>)}</ul>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 text-xs text-muted">
          <p className="mb-1 text-sm font-semibold text-fg">What it can do</p>
          Read every part of Delivery AI (leads, clients, contracts, finances, employees, vehicles, schedule, tasks, jobs, messages), analyse it, prepare reports and plans, and create Operational Tasks. Changes to money, contracts, pay or schedules stay with you — it recommends them.
        </div>
      </aside>
    </div>
  );
}
