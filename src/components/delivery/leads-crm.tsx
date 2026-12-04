"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, KanbanSquare, Plus, Search, Table2 } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { cn, initials } from "@/lib/utils";
import { INDUSTRIES } from "@/lib/delivery/industries";
import { Field, Input, Select, Textarea } from "../ui/form";
import { Button } from "../ui/button";
import { ConfirmDialog, Dialog } from "../ui/dialog";
import { useToast } from "../ui/toast";

export type LeadRow = { id: string; name: string; contactPerson: string | null; phone: string | null; email: string | null; address: string | null; city: string | null; region: string | null; website: string | null; industry: string; potentialMonthlyValue: number | null; source: string; status: string; followUpAt: string | null; notes: string | null; assignedToId: string | null; score: number | null };
type Member = { id: string; name: string };
const STAGES = [
  { key: "NEW", label: "New" }, { key: "QUALIFIED", label: "Qualified" }, { key: "CONTACTED", label: "Contacted" }, { key: "MEETING", label: "Meeting" },
  { key: "PROPOSAL", label: "Proposal" }, { key: "CLIENT", label: "Won · client" }, { key: "LOST", label: "Lost" },
] as const;
const stageLabel = (s: string) => STAGES.find((x) => x.key === s)?.label ?? s.toLowerCase();
const $ = (n: number | null) => (n == null ? "—" : `$${Math.round(n).toLocaleString("en-CA")}`);

export function LeadsCRM({ leads, members, openNew, initialView }: { leads: LeadRow[]; members: Member[]; openNew?: boolean; initialView?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState<"pipeline" | "table" | "followups">(initialView === "table" || initialView === "followups" ? initialView : "pipeline");
  const [q, setQ] = useState("");
  const [source, setSource] = useState("");
  const [owner, setOwner] = useState("");
  const [stage, setStage] = useState("");
  const [edit, setEdit] = useState<Partial<LeadRow> | null>(openNew ? {} : null);
  const [convert, setConvert] = useState<LeadRow | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const names = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const now = Date.now();
  const rows = useMemo(() => leads.filter((l) => (!q || `${l.name} ${l.contactPerson ?? ""} ${l.city ?? ""} ${l.email ?? ""}`.toLowerCase().includes(q.toLowerCase())) && (!source || l.source === source) && (!owner || (owner === "none" ? !l.assignedToId : l.assignedToId === owner)) && (!stage || l.status === stage)), [leads, q, source, owner, stage]);
  const openValue = rows.filter((l) => !["CLIENT", "LOST"].includes(l.status)).reduce((s, l) => s + (l.potentialMonthlyValue ?? 0), 0);

  async function move(l: LeadRow, to: string) {
    if (l.status === to) return;
    if (to === "CLIENT") return setConvert(l);
    try { await apiFetch(`/api/delivery/leads/${l.id}`, { method: "PATCH", body: { action: "move", status: to } }); router.refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't move"); }
  }
  const late = (l: LeadRow) => l.followUpAt && +new Date(l.followUpAt) < now && !["CLIENT", "LOST"].includes(l.status);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-2">
        <div className="flex rounded-lg bg-subtle p-0.5">
          {([["pipeline", "Pipeline", KanbanSquare], ["table", "Table", Table2], ["followups", "Follow-ups", CalendarClock]] as const).map(([k, l, I]) => (
            <button key={k} type="button" onClick={() => setView(k)} className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium", view === k ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}><I className="h-4 w-4" />{l}</button>
          ))}
        </div>
        <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-faint" /><input aria-label="Search leads" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search business, contact, city" className="h-9 w-60 rounded-lg border border-border bg-surface pl-8 pr-3 text-sm outline-none focus:border-orange-500" /></div>
        <Select aria-label="Stage" value={stage} onChange={(e) => setStage(e.target.value)} className="w-36"><option value="">All stages</option>{STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select>
        <Select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)} className="w-36"><option value="">All sources</option>{["CLAUDE", "MANUAL", "REFERRAL", "WEBSITE", "OTHER"].map((s) => <option key={s} value={s}>{s === "CLAUDE" ? "Claude research" : s.toLowerCase()}</option>)}</Select>
        <Select aria-label="Salesperson" value={owner} onChange={(e) => setOwner(e.target.value)} className="w-40"><option value="">All salespeople</option><option value="none">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
        <span className="ml-auto text-xs text-muted">{rows.length} lead(s) · open pipeline {$(openValue)}/month</span>
        <Button size="sm" onClick={() => setEdit({})}><Plus className="h-4 w-4" /> Add lead</Button>
      </div>

      {view === "pipeline" && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {STAGES.map((s) => {
            const col = rows.filter((l) => l.status === s.key || (s.key === "LOST" && l.status === "DISQUALIFIED"));
            return (
              <div key={s.key} onDragOver={(e) => e.preventDefault()} onDrop={() => { const l = leads.find((x) => x.id === drag); if (l) move(l, s.key); setDrag(null); }} className={cn("flex w-[272px] shrink-0 flex-col rounded-xl border border-border bg-subtle/50", drag && "ring-1 ring-orange-500/30")}>
                <div className="flex items-center justify-between px-3 py-2.5"><span className="text-[13px] font-semibold">{s.label}</span><span className="text-xs tabular-nums text-muted">{col.length} · {$(col.reduce((t, l) => t + (l.potentialMonthlyValue ?? 0), 0))}</span></div>
                <div className="min-h-[120px] flex-1 space-y-2 px-2 pb-2">
                  {col.map((l) => (
                    <div key={l.id} draggable={l.status !== "CLIENT"} onDragStart={() => setDrag(l.id)} onDragEnd={() => setDrag(null)} className="cursor-grab rounded-lg border border-border bg-surface p-3 shadow-sm hover:border-orange-500/40 active:cursor-grabbing">
                      <div className="flex items-start gap-2"><Link href={`/delivery/leads/${l.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:underline">{l.name}</Link>{l.score != null && <span className="rounded bg-orange-500/10 px-1.5 text-[10px] font-bold text-orange-700 dark:text-orange-300">{l.score}</span>}</div>
                      <p className="truncate text-xs text-muted">{[l.contactPerson, l.city].filter(Boolean).join(" · ") || l.industry}</p>
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        <span className="font-medium tabular-nums">{$(l.potentialMonthlyValue)}<span className="text-muted">/mo</span></span>
                        {l.followUpAt && <span className={cn("ml-auto", late(l) ? "font-semibold text-red-700 dark:text-red-300" : "text-muted")}>↻ {new Date(l.followUpAt).toLocaleDateString("en-CA", { month: "short", day: "numeric" })}</span>}
                        {l.assignedToId && <span title={names[l.assignedToId]} className={cn("flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[9px] font-semibold text-white dark:bg-zinc-600", !l.followUpAt && "ml-auto")}>{initials(names[l.assignedToId] ?? "?")}</span>}
                      </div>
                      <div className="mt-2 flex gap-1.5">
                        <button type="button" onClick={() => setEdit(l)} className="text-[11px] text-muted hover:text-fg">Edit</button>
                        {l.status !== "CLIENT" && <Select aria-label="Move to stage" value={l.status} onChange={(e) => move(l, e.target.value)} className="ml-auto h-6 w-28 px-1.5 text-[11px]">{STAGES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === "table" && (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="border-b border-border bg-subtle/50 text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-4 py-2.5">Business</th><th className="px-3 py-2.5">Contact</th><th className="px-3 py-2.5">Phone</th><th className="px-3 py-2.5">Email</th><th className="px-3 py-2.5">Address</th><th className="px-3 py-2.5 text-right">Potential / mo</th><th className="px-3 py-2.5">Source</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5">Follow-up</th><th className="px-3 py-2.5">Salesperson</th><th className="px-3 py-2.5" /></tr></thead>
            <tbody className="divide-y divide-border">
              {rows.length === 0 && <tr><td colSpan={11} className="px-4 py-10 text-center text-muted">No leads match.</td></tr>}
              {rows.map((l) => (
                <tr key={l.id} className="hover:bg-subtle/40">
                  <td className="px-4 py-2.5"><Link href={`/delivery/leads/${l.id}`} className="font-medium hover:underline">{l.name}</Link><p className="text-xs text-muted">{l.industry}</p></td>
                  <td className="px-3 py-2.5">{l.contactPerson ?? "—"}</td>
                  <td className="px-3 py-2.5">{l.phone ? <a href={`tel:${l.phone}`} className="hover:underline">{l.phone}</a> : "—"}</td>
                  <td className="px-3 py-2.5">{l.email ?? "—"}</td>
                  <td className="max-w-[220px] truncate px-3 py-2.5 text-muted">{[l.address, l.city].filter(Boolean).join(", ") || "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{$(l.potentialMonthlyValue)}</td>
                  <td className="px-3 py-2.5 text-muted">{l.source === "CLAUDE" ? "Claude" : l.source.toLowerCase()}</td>
                  <td className="px-3 py-2.5">{l.status === "CLIENT" ? <span className="text-emerald-700 dark:text-emerald-300">Client</span> : <Select aria-label="Status" value={l.status} onChange={(e) => move(l, e.target.value)} className="h-8 w-32 text-xs">{STAGES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select>}</td>
                  <td className={cn("px-3 py-2.5 tabular-nums", late(l) ? "font-semibold text-red-700 dark:text-red-300" : "text-muted")}>{l.followUpAt ? new Date(l.followUpAt).toLocaleDateString("en-CA") : "—"}</td>
                  <td className="px-3 py-2.5 text-muted">{l.assignedToId ? names[l.assignedToId] ?? "—" : "—"}</td>
                  <td className="px-3 py-2.5 text-right"><button type="button" onClick={() => setEdit(l)} className="text-xs text-muted hover:text-fg">Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === "followups" && (
        <div className="grid gap-4 lg:grid-cols-3">
          {([["Overdue", (l: LeadRow) => +new Date(l.followUpAt!) < new Date().setHours(0, 0, 0, 0)], ["Today", (l: LeadRow) => new Date(l.followUpAt!).toDateString() === new Date().toDateString()], ["Upcoming", (l: LeadRow) => +new Date(l.followUpAt!) >= new Date().setHours(24, 0, 0, 0)]] as const).map(([title, fn]) => {
            const list = rows.filter((l) => l.followUpAt && !["CLIENT", "LOST"].includes(l.status) && fn(l)).sort((a, b) => +new Date(a.followUpAt!) - +new Date(b.followUpAt!));
            return (
              <section key={title} className="rounded-xl border border-border bg-surface">
                <header className={cn("border-b border-border px-4 py-3 text-sm font-semibold", title === "Overdue" && list.length && "text-red-700 dark:text-red-300")}>{title} ({list.length})</header>
                <ul className="divide-y divide-border">
                  {list.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">Nothing here.</li>}
                  {list.map((l) => <li key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm"><div className="min-w-0 flex-1"><Link href={`/delivery/leads/${l.id}`} className="font-medium hover:underline">{l.name}</Link><p className="truncate text-xs text-muted">{stageLabel(l.status)} · {l.contactPerson ?? "no contact"}{l.phone ? ` · ${l.phone}` : ""}</p></div><span className="text-xs tabular-nums text-muted">{new Date(l.followUpAt!).toLocaleDateString("en-CA", { month: "short", day: "numeric" })}</span><button type="button" onClick={() => setEdit(l)} className="text-xs text-orange-700 hover:underline dark:text-orange-300">Update</button></li>)}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {edit && <LeadDialog lead={edit} members={members} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); router.refresh(); toast.success("Saved"); }} />}
      <ConfirmDialog open={Boolean(convert)} onClose={() => setConvert(null)} tone="primary" title={`Make ${convert?.name} a client?`} description="Their details and contacts are copied into a new client record. Only do this once they've agreed to work with you." confirmLabel="Convert to client" onConfirm={async () => {
        try { const r = await apiFetch<{ client: { id: string } }>(`/api/delivery/leads/${convert!.id}/convert`, { body: {} }); setConvert(null); toast.success("Converted"); router.push(`/delivery/operations/clients/${r.client.id}`); }
        catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't convert"); setConvert(null); }
      }} />
    </div>
  );
}

function LeadDialog({ lead, members, onClose, onSaved }: { lead: Partial<LeadRow>; members: Member[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState<Partial<LeadRow>>({ status: "NEW", source: "MANUAL", industry: "Other", ...lead, followUpAt: lead.followUpAt?.slice(0, 10) ?? "" });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const set = (k: keyof LeadRow, v: unknown) => setF({ ...f, [k]: v });
  async function save() {
    setBusy(true);
    const body = { name: f.name ?? "", contactPerson: f.contactPerson, phone: f.phone, email: f.email ?? "", address: f.address, city: f.city, region: f.region, website: f.website, industry: f.industry, potentialMonthlyValue: f.potentialMonthlyValue === null || (f.potentialMonthlyValue as unknown) === "" ? null : f.potentialMonthlyValue, source: f.source, status: f.status, followUpAt: f.followUpAt || null, notes: f.notes, assignedToId: f.assignedToId || null };
    try { if (lead.id) await apiFetch(`/api/delivery/leads/${lead.id}`, { method: "PATCH", body: { action: "update", lead: body } }); else await apiFetch("/api/delivery/leads", { body }); onSaved(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save"); } finally { setBusy(false); }
  }
  const field = (k: keyof LeadRow, l: string, type = "text", span = false) => <Field className={span ? "sm:col-span-2" : undefined} label={l} htmlFor={`l-${k}`}><Input id={`l-${k}`} type={type} value={String(f[k] ?? "")} onChange={(e) => set(k, type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)} /></Field>;
  return (
    <Dialog open onClose={onClose} size="lg" title={lead.id ? `Edit ${lead.name}` : "Add lead"} footer={<>{lead.id && lead.status !== "CLIENT" && <Button variant="ghost" className="mr-auto" onClick={() => setDel(true)}>Delete</Button>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save lead</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name", "Business name *", "text", true)}{field("contactPerson", "Contact person")}{field("phone", "Phone")}{field("email", "Email")}{field("website", "Website")}{field("address", "Business address", "text", true)}{field("city", "City")}{field("region", "Province")}
        <Field label="Industry" htmlFor="l-ind"><Select id="l-ind" value={f.industry} onChange={(e) => set("industry", e.target.value)}><option value="Other">Other</option>{INDUSTRIES.map((i) => <option key={i.key} value={i.name}>{i.name}</option>)}</Select></Field>
        {field("potentialMonthlyValue", "Potential monthly value ($)", "number")}
        <Field label="Lead source" htmlFor="l-src"><Select id="l-src" value={f.source} disabled={lead.source === "CLAUDE"} onChange={(e) => set("source", e.target.value)}>{["MANUAL", "REFERRAL", "WEBSITE", "OTHER", ...(lead.source === "CLAUDE" ? ["CLAUDE"] : [])].map((s) => <option key={s} value={s}>{s === "CLAUDE" ? "Claude research" : s.toLowerCase()}</option>)}</Select></Field>
        <Field label="Status" htmlFor="l-st"><Select id="l-st" value={f.status} onChange={(e) => set("status", e.target.value)}>{STAGES.filter((s) => s.key !== "CLIENT").map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select></Field>
        <Field label="Follow-up date" htmlFor="l-fu"><Input id="l-fu" type="date" value={String(f.followUpAt ?? "")} onChange={(e) => set("followUpAt", e.target.value)} /></Field>
        <Field label="Assigned salesperson" htmlFor="l-as"><Select id="l-as" value={f.assignedToId ?? ""} onChange={(e) => set("assignedToId", e.target.value)}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
        <Field className="sm:col-span-2" label="Notes" htmlFor="l-no"><Textarea id="l-no" rows={3} value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
      <ConfirmDialog open={del} onClose={() => setDel(false)} title="Delete this lead?" description="Its research, estimate and drafts are deleted too. This can't be undone." confirmLabel="Delete" onConfirm={async () => { try { await apiFetch(`/api/delivery/leads/${lead.id}`, { method: "DELETE", body: { confirmed: true } }); setDel(false); onClose(); router.refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); setDel(false); } }} />
    </Dialog>
  );
}
