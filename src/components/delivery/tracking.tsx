"use client";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Field, Input, Select, Textarea } from "../ui/form";
import { Button } from "../ui/button";
import { ConfirmDialog, Dialog } from "../ui/dialog";
import { useToast } from "../ui/toast";
import { TrackingMap } from "./tracking-map";

export type Job = { id: string; reference: string; status: string; contractId: string | null; clientId: string | null; employeeId: string | null; vehicleId: string | null; pickupAddress: string; dropoffAddress: string; scheduledAt: string; etaAt: string | null; notes: string | null; pickupLat: number | null; pickupLng: number | null; dropoffLat: number | null; dropoffLng: number | null; lastLat: number | null; lastLng: number | null; lastLocationAt: string | null; deliveredAt: string | null; failedReason: string | null; history: { status: string; at: string; note?: string | null }[] };
type Opt = { id: string; name: string };
const STATUSES = ["PLANNED", "ASSIGNED", "READY", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "FAILED", "CANCELLED"];
const TONE: Record<string, string> = { PLANNED: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300", ASSIGNED: "bg-sky-500/10 text-sky-700 dark:text-sky-300", READY: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300", PICKED_UP: "bg-amber-500/10 text-amber-700 dark:text-amber-300", IN_TRANSIT: "bg-orange-500/15 text-orange-700 dark:text-orange-300", DELIVERED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", FAILED: "bg-red-500/10 text-red-700 dark:text-red-300", CANCELLED: "bg-zinc-500/10 text-zinc-500" };
const label = (s: string) => s.toLowerCase().replace("_", " ");
const post = (body: unknown) => apiFetch("/api/delivery/work", { body });

export function Tracking({ jobs, employees, vehicles, contracts, initialJob, initialStatus, openNew }: { jobs: Job[]; employees: Opt[]; vehicles: Opt[]; contracts: Opt[]; initialJob?: string; initialStatus?: string; openNew?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [sel, setSel] = useState<string | null>(initialJob ?? null);
  const [f, setF] = useState({ status: initialStatus ?? "", employee: "", vehicle: "", contract: "", date: "" });
  const [edit, setEdit] = useState<Partial<Job> | null>(openNew ? {} : null);
  const names = Object.fromEntries([...employees, ...vehicles, ...contracts].map((o) => [o.id, o.name]));
  const rows = useMemo(() => jobs.filter((j) => (!f.status || j.status === f.status) && (!f.employee || j.employeeId === f.employee) && (!f.vehicle || j.vehicleId === f.vehicle) && (!f.contract || j.contractId === f.contract) && (!f.date || j.scheduledAt.slice(0, 10) === f.date)), [jobs, f]);
  const today = new Date().toISOString().slice(0, 10);
  const active = jobs.filter((j) => ["PICKED_UP", "IN_TRANSIT"].includes(j.status));
  const stats = [["Active drivers", new Set(active.map((j) => j.employeeId).filter(Boolean)).size], ["In transit", jobs.filter((j) => j.status === "IN_TRANSIT").length], ["Remaining today", jobs.filter((j) => j.scheduledAt.slice(0, 10) === today && !["DELIVERED", "FAILED", "CANCELLED"].includes(j.status)).length], ["Completed today", jobs.filter((j) => j.deliveredAt?.slice(0, 10) === today).length], ["Failed", jobs.filter((j) => j.status === "FAILED").length]] as const;
  const job = jobs.find((j) => j.id === sel) ?? null;
  const onSelect = useCallback((id: string) => setSel(id), []);
  const mapJobs = useMemo(() => rows.map((j) => ({ id: j.id, reference: j.reference, status: j.status, pickup: j.pickupLng != null ? [j.pickupLng, j.pickupLat!] as [number, number] : null, dropoff: j.dropoffLng != null ? [j.dropoffLng, j.dropoffLat!] as [number, number] : null, last: j.lastLng != null ? [j.lastLng, j.lastLat!] as [number, number] : null, lastAt: j.lastLocationAt })), [rows]);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {stats.map(([l, v]) => <div key={l} className="rounded-xl border border-border bg-surface p-4"><p className="text-[12px] font-medium uppercase tracking-wide text-muted">{l}</p><p className="mt-1.5 text-2xl font-semibold tabular-nums">{v}</p></div>)}
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-2">
        <Select aria-label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className="w-40"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
        <Select aria-label="Driver" value={f.employee} onChange={(e) => setF({ ...f, employee: e.target.value })} className="w-44"><option value="">All drivers</option>{employees.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
        <Select aria-label="Vehicle" value={f.vehicle} onChange={(e) => setF({ ...f, vehicle: e.target.value })} className="w-36"><option value="">All vehicles</option>{vehicles.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
        <Select aria-label="Contract" value={f.contract} onChange={(e) => setF({ ...f, contract: e.target.value })} className="w-48"><option value="">All contracts</option>{contracts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
        <Input aria-label="Date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className="w-40" />
        <Button size="sm" className="ml-auto" onClick={() => setEdit({})}><Plus className="h-4 w-4" /> New delivery job</Button>
      </div>
      <div className="grid gap-5 2xl:grid-cols-[1fr_520px] xl:grid-cols-[1fr_440px]">
        <TrackingMap jobs={mapJobs} selectedId={sel} onSelect={onSelect} height={600} />
        <div className="flex max-h-[600px] min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-surface">
          {job ? <JobDetail job={job} names={names} onBack={() => setSel(null)} onEdit={() => setEdit(job)} /> : (
            <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
              {rows.length === 0 && <li className="p-8 text-center text-sm text-muted">{jobs.length ? "No jobs match these filters." : "No delivery jobs yet. Create one to see it on the map."}</li>}
              {rows.map((j) => (
                <li key={j.id}><button type="button" onClick={() => setSel(j.id)} className="block w-full px-4 py-3 text-left hover:bg-subtle/60">
                  <div className="flex items-center gap-2"><span className="font-semibold">{j.reference}</span><span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", TONE[j.status])}>{label(j.status)}</span><span className="ml-auto text-xs tabular-nums text-muted">{new Date(j.scheduledAt).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span></div>
                  <p className="mt-0.5 truncate text-xs text-muted">{j.pickupAddress} → {j.dropoffAddress}</p>
                  <p className="text-xs text-muted">{[j.employeeId && names[j.employeeId], j.vehicleId && names[j.vehicleId], j.contractId && names[j.contractId]].filter(Boolean).join(" · ") || "Unassigned"}{j.etaAt && !["DELIVERED", "FAILED", "CANCELLED"].includes(j.status) ? ` · ETA ${new Date(j.etaAt).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}` : ""}</p>
                </button></li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="text-xs text-muted">Locations are manual updates entered here (marked “manual”). Live GPS isn&apos;t connected yet — nothing on this map is presented as live tracking.</p>
      {edit && <JobDialog job={edit} employees={employees} vehicles={vehicles} contracts={contracts} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); router.refresh(); toast.success("Saved"); }} />}
    </div>
  );
}

function JobDetail({ job, names, onBack, onEdit }: { job: Job; names: Record<string, string>; onBack: () => void; onEdit: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [u, setU] = useState({ status: job.status, note: "", location: "", failedReason: "" });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  async function update() {
    setBusy(true);
    try { await post({ action: "jobStatus", id: job.id, status: u.status, note: u.note || undefined, location: u.location || null, failedReason: u.failedReason || null }); toast.success("Updated"); setU({ ...u, note: "", location: "" }); router.refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3"><button type="button" onClick={onBack} className="text-sm text-muted hover:text-fg">← All jobs</button><span className="ml-auto font-semibold">{job.reference}</span><span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", TONE[job.status])}>{label(job.status)}</span></div>
      <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 px-4 py-3 text-sm">
        <dt className="text-muted">Pickup</dt><dd>{job.pickupAddress}{job.pickupLat == null && <span className="text-xs text-amber-700"> (not on map)</span>}</dd>
        <dt className="text-muted">Drop-off</dt><dd>{job.dropoffAddress}{job.dropoffLat == null && <span className="text-xs text-amber-700"> (not on map)</span>}</dd>
        <dt className="text-muted">Scheduled</dt><dd>{new Date(job.scheduledAt).toLocaleString("en-CA")}</dd>
        <dt className="text-muted">ETA</dt><dd>{job.etaAt ? new Date(job.etaAt).toLocaleString("en-CA") : "—"}</dd>
        <dt className="text-muted">Driver</dt><dd>{job.employeeId ? names[job.employeeId] : "Unassigned"}</dd>
        <dt className="text-muted">Vehicle</dt><dd>{job.vehicleId ? names[job.vehicleId] : "—"}</dd>
        <dt className="text-muted">Contract</dt><dd>{job.contractId ? names[job.contractId] : "—"}</dd>
        <dt className="text-muted">Last location</dt><dd>{job.lastLocationAt ? `Manual update · ${new Date(job.lastLocationAt).toLocaleString("en-CA")}` : "None reported"}</dd>
        {job.failedReason && <><dt className="text-muted">Failed</dt><dd className="text-red-700 dark:text-red-300">{job.failedReason}</dd></>}
      </dl>
      <div className="space-y-2 border-t border-border px-4 py-3">
        <p className="text-sm font-semibold">Update status</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Select aria-label="New status" value={u.status} onChange={(e) => setU({ ...u, status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
          <Input aria-label="Current location (manual)" placeholder="Current location (optional)" value={u.location} onChange={(e) => setU({ ...u, location: e.target.value })} />
          {u.status === "FAILED" && <Input className="sm:col-span-2" aria-label="Failure reason" placeholder="Why did it fail?" value={u.failedReason} onChange={(e) => setU({ ...u, failedReason: e.target.value })} />}
          <Input className="sm:col-span-2" aria-label="Note" placeholder="Note (e.g. driver reported 20 min delay)" value={u.note} onChange={(e) => setU({ ...u, note: e.target.value })} />
        </div>
        <div className="flex gap-2"><Button size="sm" loading={busy} onClick={update}>Save update</Button><Button size="sm" variant="secondary" onClick={onEdit}>Edit job</Button><Button size="sm" variant="ghost" onClick={() => setDel(true)}>Delete</Button></div>
      </div>
      <div className="border-t border-border px-4 py-3">
        <p className="mb-2 text-sm font-semibold">History</p>
        <ol className="space-y-1.5 text-xs">{[...job.history].reverse().map((h, i) => <li key={i} className="flex gap-2"><span className="w-28 shrink-0 text-muted">{new Date(h.at).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span><span className="font-medium">{label(h.status)}</span>{h.note && <span className="text-muted">{h.note}</span>}</li>)}</ol>
      </div>
      <ConfirmDialog open={del} onClose={() => setDel(false)} title={`Delete job ${job.reference}?`} description="Delivered jobs can't be deleted. This can't be undone." confirmLabel="Delete" onConfirm={async () => { try { await post({ action: "deleteJob", id: job.id, confirmed: true }); setDel(false); onBack(); router.refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); setDel(false); } }} />
    </div>
  );
}

function JobDialog({ job, employees, vehicles, contracts, onClose, onSaved }: { job: Partial<Job>; employees: Opt[]; vehicles: Opt[]; contracts: Opt[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const local = (s?: string | null) => (s ? new Date(new Date(s).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
  const [f, setF] = useState({ reference: job.reference ?? `JOB-${Date.now().toString(36).slice(-5).toUpperCase()}`, contractId: job.contractId ?? "", employeeId: job.employeeId ?? "", vehicleId: job.vehicleId ?? "", pickupAddress: job.pickupAddress ?? "", dropoffAddress: job.dropoffAddress ?? "", scheduledAt: local(job.scheduledAt), etaAt: local(job.etaAt), notes: job.notes ?? "" });
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { await post({ action: "job", id: job.id, data: { ...f, contractId: f.contractId || null, employeeId: f.employeeId || null, vehicleId: f.vehicleId || null, clientId: null, etaAt: f.etaAt || null, notes: f.notes || null } }); onSaved(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save"); } finally { setBusy(false); }
  }
  return (
    <Dialog open onClose={onClose} size="lg" title={job.id ? `Edit ${job.reference}` : "New delivery job"} description="Addresses are placed on the map automatically (OpenStreetMap)." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save job</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Reference" htmlFor="j-r"><Input id="j-r" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        <Field label="Contract" htmlFor="j-k"><Select id="j-k" value={f.contractId} onChange={(e) => setF({ ...f, contractId: e.target.value })}><option value="">—</option>{contracts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
        <Field className="sm:col-span-2" label="Pickup address" htmlFor="j-p" required><Input id="j-p" value={f.pickupAddress} onChange={(e) => setF({ ...f, pickupAddress: e.target.value })} /></Field>
        <Field className="sm:col-span-2" label="Drop-off address" htmlFor="j-d" required><Input id="j-d" value={f.dropoffAddress} onChange={(e) => setF({ ...f, dropoffAddress: e.target.value })} /></Field>
        <Field label="Scheduled" htmlFor="j-s" required><Input id="j-s" type="datetime-local" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} /></Field>
        <Field label="Estimated delivery time" htmlFor="j-e"><Input id="j-e" type="datetime-local" value={f.etaAt} onChange={(e) => setF({ ...f, etaAt: e.target.value })} /></Field>
        <Field label="Driver" htmlFor="j-em"><Select id="j-em" value={f.employeeId} onChange={(e) => setF({ ...f, employeeId: e.target.value })}><option value="">Unassigned</option>{employees.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
        <Field label="Vehicle" htmlFor="j-v"><Select id="j-v" value={f.vehicleId} onChange={(e) => setF({ ...f, vehicleId: e.target.value })}><option value="">—</option>{vehicles.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
        <Field className="sm:col-span-2" label="Notes" htmlFor="j-n"><Textarea id="j-n" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}
