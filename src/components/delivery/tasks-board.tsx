"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Field, Input, Select, Textarea } from "../ui/form";
import { Button } from "../ui/button";
import { ConfirmDialog, Dialog } from "../ui/dialog";
import { useToast } from "../ui/toast";

export type TaskRow = { id: string; title: string; description: string; priority: string; status: string; assigneeId: string | null; dueAt: string | null; notes: string | null; contractId: string | null; clientId: string | null; completedAt: string | null };
type Opt = { id: string; name: string };
const PRI: Record<string, string> = { URGENT: "bg-red-500/10 text-red-700 dark:text-red-300", HIGH: "bg-orange-500/10 text-orange-700 dark:text-orange-300", MEDIUM: "bg-sky-500/10 text-sky-700 dark:text-sky-300", LOW: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300" };
const STATUS = ["OPEN", "IN_PROGRESS", "DONE", "CANCELLED"] as const;
const post = (body: unknown) => apiFetch("/api/delivery/work", { body });

export function TasksBoard({ tasks, employees, contracts, openNew, openId }: { tasks: TaskRow[]; employees: Opt[]; contracts: Opt[]; openNew?: boolean; openId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"active" | "DONE" | "all">("active");
  const [q, setQ] = useState("");
  const [pri, setPri] = useState("");
  const [who, setWho] = useState("");
  const [edit, setEdit] = useState<Partial<TaskRow> | null>(openNew ? {} : openId ? tasks.find((t) => t.id === openId) ?? null : null);
  const [del, setDel] = useState<string | null>(null);
  const names = Object.fromEntries(employees.map((e) => [e.id, e.name]));
  const now = Date.now();
  const rows = useMemo(() => tasks.filter((t) => (tab === "all" || (tab === "active" ? ["OPEN", "IN_PROGRESS"].includes(t.status) : t.status === tab)) && (!pri || t.priority === pri) && (!who || t.assigneeId === who) && (!q || `${t.title} ${t.description}`.toLowerCase().includes(q.toLowerCase()))), [tasks, tab, pri, who, q]);
  const counts = { open: tasks.filter((t) => t.status === "OPEN").length, progress: tasks.filter((t) => t.status === "IN_PROGRESS").length, overdue: tasks.filter((t) => ["OPEN", "IN_PROGRESS"].includes(t.status) && t.dueAt && +new Date(t.dueAt) < now).length, done: tasks.filter((t) => t.status === "DONE").length };
  const save = async (t: Partial<TaskRow>, msg = "Saved") => {
    try {
      await post({ action: "task", id: t.id, data: { title: t.title ?? "", description: t.description ?? "", priority: t.priority ?? "MEDIUM", status: t.status ?? "OPEN", assigneeId: t.assigneeId || null, dueAt: t.dueAt || null, notes: t.notes || null, contractId: t.contractId || null, clientId: t.clientId || null } });
      toast.success(msg); setEdit(null); router.refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save"); }
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[["Open", counts.open], ["In progress", counts.progress], ["Overdue", counts.overdue], ["Completed", counts.done]].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-border bg-surface p-4"><p className="text-[12px] font-medium uppercase tracking-wide text-muted">{l}</p><p className={cn("mt-1.5 text-2xl font-semibold tabular-nums", l === "Overdue" && Number(v) > 0 && "text-red-700 dark:text-red-300")}>{v}</p></div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-2">
        {([["active", "Open & in progress"], ["DONE", "Completed"], ["all", "All"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", tab === k ? "bg-orange-600 text-white" : "text-muted hover:bg-subtle")}>{l}</button>)}
        <div className="relative ml-auto"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-faint" /><input aria-label="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks" className="h-9 w-52 rounded-lg border border-border bg-surface pl-8 pr-3 text-sm outline-none focus:border-orange-500" /></div>
        <Select aria-label="Priority" value={pri} onChange={(e) => setPri(e.target.value)} className="w-36"><option value="">All priorities</option>{Object.keys(PRI).map((p) => <option key={p} value={p}>{p.toLowerCase()}</option>)}</Select>
        <Select aria-label="Assignee" value={who} onChange={(e) => setWho(e.target.value)} className="w-44"><option value="">Everyone</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select>
        <Button size="sm" onClick={() => setEdit({})}><Plus className="h-4 w-4" /> New task</Button>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {rows.length === 0 ? <p className="px-5 py-12 text-center text-sm text-muted">{tasks.length ? "No tasks match these filters." : "No operational tasks yet. Create one, or ask the AI Assistant to."}</p> : (
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-subtle/50 text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="w-10 px-4 py-2.5" /><th className="px-2 py-2.5">Task</th><th className="px-3 py-2.5">Priority</th><th className="px-3 py-2.5">Assigned to</th><th className="px-3 py-2.5">Due</th><th className="px-3 py-2.5">Status</th><th className="px-4 py-2.5" /></tr></thead>
            <tbody className="divide-y divide-border">
              {rows.map((t) => {
                const late = ["OPEN", "IN_PROGRESS"].includes(t.status) && t.dueAt && +new Date(t.dueAt) < now;
                return (
                  <tr key={t.id} className="hover:bg-subtle/40">
                    <td className="px-4 py-2.5"><button type="button" aria-label={t.status === "DONE" ? "Reopen" : "Mark done"} onClick={() => save({ ...t, status: t.status === "DONE" ? "OPEN" : "DONE" }, t.status === "DONE" ? "Reopened" : "Done")}>{t.status === "DONE" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5 text-faint hover:text-orange-500" />}</button></td>
                    <td className="max-w-[460px] px-2 py-2.5"><button type="button" onClick={() => setEdit(t)} className={cn("text-left font-medium hover:underline", t.status === "DONE" && "text-muted line-through")}>{t.title}</button>{t.description && <p className="truncate text-xs text-muted">{t.description}</p>}</td>
                    <td className="px-3 py-2.5"><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", PRI[t.priority])}>{t.priority.toLowerCase()}</span></td>
                    <td className="px-3 py-2.5 text-muted">{t.assigneeId ? names[t.assigneeId] ?? "—" : "—"}</td>
                    <td className={cn("px-3 py-2.5 tabular-nums", late ? "font-medium text-red-700 dark:text-red-300" : "text-muted")}>{t.dueAt ? new Date(t.dueAt).toLocaleDateString("en-CA") : "—"}</td>
                    <td className="px-3 py-2.5"><Select aria-label="Status" value={t.status} onChange={(e) => save({ ...t, status: e.target.value }, "Status updated")} className="h-8 w-36 text-xs">{STATUS.map((s) => <option key={s} value={s}>{s.toLowerCase().replace("_", " ")}</option>)}</Select></td>
                    <td className="px-4 py-2.5 text-right"><button type="button" aria-label="Delete task" onClick={() => setDel(t.id)} className="rounded p-1 text-muted hover:text-red-600"><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {edit && <TaskDialog t={edit} employees={employees} contracts={contracts} onClose={() => setEdit(null)} onSave={save} />}
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} title="Delete this task?" description="It's removed permanently." confirmLabel="Delete" onConfirm={async () => { try { await post({ action: "deleteTask", id: del, confirmed: true }); setDel(null); router.refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } }} />
    </div>
  );
}

function TaskDialog({ t, employees, contracts, onClose, onSave }: { t: Partial<TaskRow>; employees: Opt[]; contracts: Opt[]; onClose: () => void; onSave: (t: Partial<TaskRow>) => void }) {
  const [f, setF] = useState<Partial<TaskRow>>({ priority: "MEDIUM", status: "OPEN", ...t, dueAt: t.dueAt?.slice(0, 10) ?? "" });
  return (
    <Dialog open onClose={onClose} title={t.id ? "Edit task" : "New task"} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => onSave(f)}>Save task</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="Title" htmlFor="t-t" required><Input id="t-t" value={f.title ?? ""} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field className="sm:col-span-2" label="Description" htmlFor="t-d"><Textarea id="t-d" rows={3} value={f.description ?? ""} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Priority" htmlFor="t-p"><Select id="t-p" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{Object.keys(PRI).map((p) => <option key={p} value={p}>{p.toLowerCase()}</option>)}</Select></Field>
        <Field label="Status" htmlFor="t-s"><Select id="t-s" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{STATUS.map((s) => <option key={s} value={s}>{s.toLowerCase().replace("_", " ")}</option>)}</Select></Field>
        <Field label="Assigned employee" htmlFor="t-a"><Select id="t-a" value={f.assigneeId ?? ""} onChange={(e) => setF({ ...f, assigneeId: e.target.value || null })}><option value="">—</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></Field>
        <Field label="Due date" htmlFor="t-du"><Input id="t-du" type="date" value={f.dueAt ?? ""} onChange={(e) => setF({ ...f, dueAt: e.target.value })} /></Field>
        <Field className="sm:col-span-2" label="Related contract" htmlFor="t-k"><Select id="t-k" value={f.contractId ?? ""} onChange={(e) => setF({ ...f, contractId: e.target.value || null })}><option value="">—</option>{contracts.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></Field>
        <Field className="sm:col-span-2" label="Notes" htmlFor="t-n"><Textarea id="t-n" rows={2} value={f.notes ?? ""} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}
