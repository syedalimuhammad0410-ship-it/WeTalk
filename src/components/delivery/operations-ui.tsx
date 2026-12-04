"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { Card, CardHeader, Badge } from "../ui/misc";
import { Field, Input, Select } from "../ui/form";
import { Button } from "../ui/button";
import { ConfirmDialog, Dialog } from "../ui/dialog";
import { useToast } from "../ui/toast";

const err = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const post = (body: unknown) => apiFetch<Record<string, unknown>>("/api/delivery/operations", { body });
type F = { key: string; label: string; type?: "text" | "date" | "number" | "datetime-local"; options?: string[] };

/** A generic list + edit dialog for employees and vehicles. */
export function ResourceTable({ kind, rows, fields, columns }: { kind: "employee" | "vehicle"; rows: Record<string, string | number | null>[]; fields: F[]; columns: { key: string; label: string }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [edit, setEdit] = useState<Record<string, string | number | null> | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const [away, setAway] = useState<string | null>(null);
  const [pay, setPay] = useState(false);
  const [busy, setBusy] = useState(false);
  async function save() {
    const data = Object.fromEntries(fields.map((f) => [f.key, edit![f.key] === "" ? null : edit![f.key]]));
    setBusy(true);
    try {
      await post({ action: kind, id: edit!.id ?? undefined, data, ...(kind === "employee" ? { confirmPayChange: pay } : {}) });
      toast.success("Saved"); setEdit(null); setPay(false); router.refresh();
    } catch (e) { toast.error(err(e)); } finally { setBusy(false); }
  }
  const blank = Object.fromEntries(fields.map((f) => [f.key, f.options ? f.options[0]! : ""]));
  return (
    <Card>
      <CardHeader title={kind === "employee" ? "Employees" : "Vehicles"} description={kind === "employee" ? "Private records — visible to your workspace members only." : "Fleet, insurance and maintenance."} action={<Button size="sm" onClick={() => setEdit(blank)}><Plus className="h-4 w-4" /> Add {kind}</Button>} />
      {rows.length === 0 ? <p className="px-5 py-6 text-sm text-muted">None yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr>{columns.map((c) => <th key={c.key} className="px-4 py-2">{c.label}</th>)}<th /></tr></thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={String(r.id)} className="hover:bg-subtle/60">
                  {columns.map((c) => <td key={c.key} className="px-4 py-2">{c.key === (kind === "employee" ? "name" : "code") ? <Link href={`/delivery/operations/${kind}s/${r.id}`} className="font-medium text-fg hover:text-orange-700 hover:underline">{String(r[c.key])}</Link> : c.key === "status" ? <Badge tone={r.status === "ACTIVE" ? "emerald" : "slate"}>{String(r.status).toLowerCase().replace(/_/g, " ")}</Badge> : (r[c.key] ?? "—")}</td>)}
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEdit(r)}>Edit</Button>
                    <Button size="sm" variant="ghost" onClick={() => setAway(String(r.id))}>Unavailable…</Button>
                    <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => setDel(String(r.id))}><Trash2 className="h-4 w-4" /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <Dialog open onClose={() => setEdit(null)} title={edit.id ? `Edit ${kind}` : `Add ${kind}`} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((f) => (
              <Field key={f.key} label={f.label} htmlFor={`r-${f.key}`}>
                {f.options ? <Select id={`r-${f.key}`} value={String(edit[f.key] ?? "")} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value })}>{f.options.map((o) => <option key={o} value={o}>{o.toLowerCase().replace(/_/g, " ")}</option>)}</Select>
                  : <Input id={`r-${f.key}`} type={f.type ?? "text"} value={String(edit[f.key] ?? "").slice(0, f.type === "date" ? 10 : undefined)} onChange={(e) => setEdit({ ...edit, [f.key]: f.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value })} />}
              </Field>
            ))}
            {kind === "employee" && Boolean(edit.id) && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={pay} onChange={(e) => setPay(e.target.checked)} /> I&apos;m changing pay on purpose (payroll change)</label>}
          </div>
        </Dialog>
      )}
      {away && <AwayDialog ownerType={kind === "employee" ? "EMPLOYEE" : "VEHICLE"} ownerId={away} onClose={() => setAway(null)} />}
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} title={`Delete this ${kind}?`} description={`Refused while it has upcoming shifts — mark it ${kind === "employee" ? "inactive" : "out of service"} instead. This can't be undone.`} confirmLabel="Delete" onConfirm={async () => { try { await post({ action: "delete", kind, id: del, confirmed: true }); setDel(null); router.refresh(); } catch (e) { toast.error(err(e)); setDel(null); } }} />
    </Card>
  );
}

function AwayDialog({ ownerType, ownerId, onClose }: { ownerType: "EMPLOYEE" | "VEHICLE"; ownerId: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState({ start: "", end: "", reason: "" });
  return (
    <Dialog open onClose={onClose} title="Mark unavailable" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={async () => { try { await post({ action: "unavailable", ownerType, ownerId, ...f }); toast.success("Saved"); onClose(); router.refresh(); } catch (e) { toast.error(err(e)); } }}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="From" htmlFor="a-s"><Input id="a-s" type="datetime-local" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
        <Field label="Until" htmlFor="a-e"><Input id="a-e" type="datetime-local" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
        <Field className="sm:col-span-2" label="Reason" htmlFor="a-r"><Input id="a-r" value={f.reason} placeholder="vacation, repair…" onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

type Opt = { id: string; name: string };
type Conflict = { kind: string; message: string };

/** Add a shift; conflicts are shown and only saved if the owner confirms them. */
export function ShiftForm({ contracts, employees, vehicles }: { contracts: Opt[]; employees: Opt[]; vehicles: Opt[] }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState({ contractId: contracts[0]?.id ?? "", employeeId: "", vehicleId: "", start: "", end: "" });
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(accept: boolean) {
    setBusy(true);
    try {
      const r = await post({ action: "shift", acceptConflicts: accept, data: { ...f, employeeId: f.employeeId || null, vehicleId: f.vehicleId || null, notes: null } });
      if (r.saved) { toast.success(accept ? "Scheduled with the conflicts you accepted" : "Scheduled"); setConflicts(null); router.refresh(); }
      else setConflicts(r.conflicts as Conflict[]);
    } catch (e) { toast.error(err(e)); } finally { setBusy(false); }
  }
  if (!contracts.length) return <Card className="p-5 text-sm text-muted">Create a contract first — shifts are scheduled against contracts.</Card>;
  return (
    <Card>
      <CardHeader title="Schedule a shift" description="Checked for double-bookings, unavailability, inactive staff and vehicles out of service before saving." />
      <div className="grid gap-3 p-5 sm:grid-cols-5">
        <Field label="Contract" htmlFor="s-k"><Select id="s-k" value={f.contractId} onChange={(e) => setF({ ...f, contractId: e.target.value })}>{contracts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
        <Field label="Driver" htmlFor="s-e"><Select id="s-e" value={f.employeeId} onChange={(e) => setF({ ...f, employeeId: e.target.value })}><option value="">—</option>{employees.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
        <Field label="Vehicle" htmlFor="s-v"><Select id="s-v" value={f.vehicleId} onChange={(e) => setF({ ...f, vehicleId: e.target.value })}><option value="">—</option>{vehicles.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
        <Field label="Start" htmlFor="s-s"><Input id="s-s" type="datetime-local" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
        <Field label="End" htmlFor="s-en"><Input id="s-en" type="datetime-local" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
        <div className="sm:col-span-5"><Button loading={busy} onClick={() => submit(false)}>Check and schedule</Button></div>
      </div>
      {conflicts && (
        <div className="mx-5 mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 text-amber-600" /> Not saved — {conflicts.length} conflict(s)</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">{conflicts.map((c, i) => <li key={i}>{c.message}</li>)}</ul>
          <div className="mt-3 flex gap-2"><Button size="sm" variant="secondary" onClick={() => setConflicts(null)}>Change it</Button><Button size="sm" variant="danger" loading={busy} onClick={() => submit(true)}>Schedule anyway</Button></div>
        </div>
      )}
    </Card>
  );
}

export function RemoveShift({ id }: { id: string }) {
  const router = useRouter();
  return <button type="button" aria-label="Remove shift" className="rounded p-1 text-muted hover:text-red-600" onClick={async () => { await post({ action: "deleteShift", id }).catch(() => {}); router.refresh(); }}><Trash2 className="h-3.5 w-3.5" /></button>;
}
