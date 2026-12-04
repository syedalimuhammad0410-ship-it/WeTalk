"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, Phone, Search, Send } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { cn, initials } from "@/lib/utils";
import { Select } from "../ui/form";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";
import { CopyId } from "./copy-id";

export type Conv = { id: string; name: string; code: string; phone: string | null; position: string; lastBody: string | null; lastAt: string | null; unread: number; pending: number };
export type Msg = { id: string; direction: string; channel: string; body: string; status: string; handledBy: string; taskId: string | null; createdAt: string; sentAt: string | null; error: string | null };
const STATUS_LABEL: Record<string, string> = { DRAFT: "Draft", PENDING_CLAUDE: "Waiting for your Claude", SENT: "Sent by Claude", RECEIVED: "Received", FAILED: "Failed", LOGGED: "Logged by you" };

export function Communications({ convs, selected, messages }: { convs: Conv[]; selected: Conv | null; messages: Msg[] }) {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [body, setBody] = useState("");
  const [channel, setChannel] = useState("WHATSAPP");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 15000);
    return () => clearInterval(t);
  }, [router]);
  useEffect(() => {
    if (selected && selected.unread) apiFetch("/api/delivery/work", { body: { action: "read", employeeId: selected.id } }).then(() => router.refresh()).catch(() => {});
  }, [selected, router]);
  async function send(mode: "CLAUDE" | "LOG" | "DRAFT", direction: "OUT" | "IN" = "OUT") {
    if (!selected || !body.trim()) return;
    setBusy(true);
    try {
      const r = await apiFetch<{ taskId: string | null }>("/api/delivery/work", { body: { action: "message", data: { employeeId: selected.id, direction, channel, body, mode } } });
      toast.success(mode === "CLAUDE" ? `Task ${r.taskId?.slice(-6)} created — tell your Claude: “Run my WebScout task ${r.taskId?.slice(-6)}”` : mode === "DRAFT" ? "Draft saved" : "Logged");
      setBody("");
      router.refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  const list = convs.filter((c) => !q || `${c.name} ${c.code}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="grid h-[calc(100vh-210px)] min-h-[520px] overflow-hidden rounded-xl border border-border bg-surface lg:grid-cols-[340px_1fr]">
      <aside className="flex min-h-0 flex-col border-b border-border lg:border-b-0 lg:border-r">
        <div className="border-b border-border p-3"><div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-faint" /><input aria-label="Search employees" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employees" className="h-9 w-full rounded-lg border border-border bg-subtle/60 pl-8 pr-3 text-sm outline-none focus:border-orange-500" /></div></div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {list.length === 0 && <li className="p-6 text-center text-sm text-muted">{convs.length ? "No match." : "Add employees first (Operations → Employees)."}</li>}
          {list.map((c) => (
            <li key={c.id}><Link href={`?employee=${c.id}`} className={cn("flex items-center gap-3 border-l-2 px-4 py-3 hover:bg-subtle/60", selected?.id === c.id ? "border-orange-500 bg-orange-500/[0.06]" : "border-transparent")}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white dark:bg-zinc-700">{initials(c.name)}</span>
              <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate text-sm font-semibold">{c.name}</span><span className="ml-auto shrink-0 text-[10px] text-muted">{c.lastAt ? new Date(c.lastAt).toLocaleDateString("en-CA", { month: "short", day: "numeric" }) : ""}</span></span>
                <span className="flex items-center gap-2"><span className="truncate text-xs text-muted">{c.lastBody ?? `${c.position} · no messages yet`}</span>{c.unread > 0 && <span className="ml-auto rounded-full bg-orange-600 px-1.5 text-[10px] font-bold text-white">{c.unread}</span>}{c.pending > 0 && <Bot className="ml-auto h-3.5 w-3.5 shrink-0 text-orange-600" aria-label="Waiting for Claude" />}</span></span>
            </Link></li>
          ))}
        </ul>
      </aside>
      {!selected ? <div className="flex items-center justify-center p-10 text-sm text-muted">Choose an employee to open the conversation.</div> : (
        <section className="flex min-h-0 flex-col">
          <header className="flex items-center gap-3 border-b border-border px-5 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white dark:bg-zinc-700">{initials(selected.name)}</span>
            <div className="min-w-0"><p className="font-semibold">{selected.name} <span className="text-xs font-normal text-muted">{selected.code} · {selected.position}</span></p><p className="text-xs text-muted">{selected.phone ?? "No phone on file"}</p></div>
            <div className="ml-auto flex gap-2">
              {selected.phone && <a href={`tel:${selected.phone}`} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-subtle"><Phone className="h-4 w-4" /> Call</a>}
              <Link href={`/delivery/operations/employees/${selected.id}`} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-subtle">Profile</Link>
            </div>
          </header>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-subtle/40 px-5 py-4">
            {messages.length === 0 && <p className="pt-10 text-center text-sm text-muted">No messages yet.</p>}
            {messages.map((m) => (
              <div key={m.id} className={cn("flex", m.direction === "OUT" ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[70%] rounded-2xl px-3.5 py-2 text-sm shadow-sm", m.direction === "OUT" ? "rounded-br-md bg-orange-600 text-white" : "rounded-bl-md border border-border bg-surface")}>
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  <p className={cn("mt-1 flex flex-wrap items-center gap-1.5 text-[10px]", m.direction === "OUT" ? "text-white/75" : "text-muted")}>
                    {new Date(m.createdAt).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {m.channel.toLowerCase()} · {STATUS_LABEL[m.status] ?? m.status}{m.handledBy === "CLAUDE" && " · via Claude"}
                  </p>
                  {m.status === "PENDING_CLAUDE" && m.taskId && <div className="mt-1.5 flex items-center gap-2 text-[11px] text-white/90">Task <CopyId id={m.taskId.slice(-6)} /></div>}
                  {m.error && <p className="mt-1 text-[11px] font-medium">⚠ {m.error}</p>}
                </div>
              </div>
            ))}
          </div>
          <footer className="space-y-2 border-t border-border p-3">
            <textarea aria-label="Message" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder={`Message ${selected.name}…`} className="w-full resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-orange-500" />
            <div className="flex flex-wrap items-center gap-2">
              <Select aria-label="Channel" value={channel} onChange={(e) => setChannel(e.target.value)} className="h-9 w-36">{["WHATSAPP", "SMS", "EMAIL", "PHONE", "NOTE"].map((c) => <option key={c} value={c}>{c.toLowerCase()}</option>)}</Select>
              <Button size="sm" loading={busy} disabled={!body.trim()} onClick={() => send("CLAUDE")}><Send className="h-4 w-4" /> Send via my Claude</Button>
              <Button size="sm" variant="secondary" disabled={!body.trim() || busy} onClick={() => send("LOG")}>Log as sent</Button>
              <Button size="sm" variant="secondary" disabled={!body.trim() || busy} onClick={() => send("LOG", "IN")}>Log their reply</Button>
              <Button size="sm" variant="ghost" disabled={!body.trim() || busy} onClick={() => send("DRAFT")}>Save draft</Button>
              <p className="ml-auto text-[11px] text-muted">“Send via my Claude” creates a task ID; your Claude sends it in your WhatsApp and reports back. Nothing is marked sent until confirmed.</p>
            </div>
          </footer>
        </section>
      )}
    </div>
  );
}
