"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Upload } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { BASES, BASIS_LABEL } from "@/lib/delivery/estimator";
import { Card } from "../ui/misc";
import { Field, Input, Select, Textarea } from "../ui/form";
import { Button } from "../ui/button";
import { ConfirmDialog } from "../ui/dialog";
import { useToast } from "../ui/toast";

const err = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const dateIn = (v: string | null | undefined) => (v ? v.slice(0, 10) : "");

export type ContractValues = { clientId: string; title: string; reference: string | null; monthlyValue: number; valueBasis: string; startDate: string; endDate: string | null; renewalDate: string | null; paymentTerms: string; serviceRequirements: string; locations: { label: string; address: string }[]; driversRequired: number; vehiclesRequired: number; reminderDays: number; notes: string | null };

/** Create or edit a contract. */
export function ContractForm({ clients, initial, contractId, valueHint }: { clients: { id: string; name: string }[]; initial: ContractValues; contractId?: string; valueHint?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState(initial);
  const [locs, setLocs] = useState(initial.locations.map((l) => `${l.label}: ${l.address}`).join("\n"));
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ContractValues>(k: K, v: ContractValues[K]) => setF({ ...f, [k]: v });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const locations = locs.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(":"); return i > 0 ? { label: l.slice(0, i).trim(), address: l.slice(i + 1).trim() } : { label: "Location", address: l }; });
    const contract = { ...f, locations, endDate: f.endDate || null, renewalDate: f.renewalDate || null, reference: f.reference || null, notes: f.notes || null };
    setBusy(true);
    try {
      if (contractId) {
        const r = await apiFetch<{ reapprove: boolean }>(`/api/delivery/contracts/${contractId}`, { method: "PATCH", body: { action: "update", contract } });
        toast.success(r.reapprove ? "Saved — terms changed, so it needs approval again" : "Saved");
        router.refresh();
      } else {
        const r = await apiFetch<{ contract: { id: string } }>("/api/delivery/contracts", { body: contract });
        router.push(`/delivery/operations/contracts/${r.contract.id}`);
      }
    } catch (e2) { toast.error(err(e2)); } finally { setBusy(false); }
  }
  return (
    <Card className="p-5">
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="Client" htmlFor="k-client" required><Select id="k-client" value={f.clientId} disabled={Boolean(contractId)} onChange={(e) => set("clientId", e.target.value)}>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Title" htmlFor="k-title" required><Input id="k-title" value={f.title} maxLength={200} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Monthly value ($)" hint={valueHint} htmlFor="k-val" required><Input id="k-val" type="number" min={0} step="any" value={f.monthlyValue} onChange={(e) => set("monthlyValue", Number(e.target.value))} /></Field>
        <Field label="How the value is known" htmlFor="k-basis"><Select id="k-basis" value={f.valueBasis} onChange={(e) => set("valueBasis", e.target.value)}>{BASES.map((b) => <option key={b} value={b}>{BASIS_LABEL[b]}</option>)}</Select></Field>
        <Field label="Start date" htmlFor="k-start" required><Input id="k-start" type="date" value={dateIn(f.startDate)} onChange={(e) => set("startDate", e.target.value)} /></Field>
        <Field label="End date" htmlFor="k-end"><Input id="k-end" type="date" value={dateIn(f.endDate)} onChange={(e) => set("endDate", e.target.value || null)} /></Field>
        <Field label="Renewal date" htmlFor="k-ren"><Input id="k-ren" type="date" value={dateIn(f.renewalDate)} onChange={(e) => set("renewalDate", e.target.value || null)} /></Field>
        <Field label="Reminder (days before dates)" htmlFor="k-rem"><Input id="k-rem" type="number" min={1} max={365} value={f.reminderDays} onChange={(e) => set("reminderDays", Number(e.target.value))} /></Field>
        <Field label="Drivers required" htmlFor="k-drv"><Input id="k-drv" type="number" min={0} value={f.driversRequired} onChange={(e) => set("driversRequired", Number(e.target.value))} /></Field>
        <Field label="Vehicles required" htmlFor="k-veh"><Input id="k-veh" type="number" min={0} value={f.vehiclesRequired} onChange={(e) => set("vehiclesRequired", Number(e.target.value))} /></Field>
        <Field label="Payment terms" htmlFor="k-pay"><Input id="k-pay" value={f.paymentTerms} maxLength={500} placeholder="e.g. Net 30, invoiced monthly" onChange={(e) => set("paymentTerms", e.target.value)} /></Field>
        <Field label="Reference" htmlFor="k-ref"><Input id="k-ref" value={f.reference ?? ""} maxLength={80} onChange={(e) => set("reference", e.target.value)} /></Field>
        <Field className="sm:col-span-2" label="Service requirements" htmlFor="k-req"><Textarea id="k-req" rows={3} value={f.serviceRequirements} onChange={(e) => set("serviceRequirements", e.target.value)} /></Field>
        <Field className="sm:col-span-2" label="Delivery locations" hint="One per line, “Label: address”" htmlFor="k-loc"><Textarea id="k-loc" rows={3} value={locs} onChange={(e) => setLocs(e.target.value)} /></Field>
        <Field className="sm:col-span-2" label="Notes" htmlFor="k-notes"><Textarea id="k-notes" rows={2} value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
        <div className="sm:col-span-2"><Button type="submit" loading={busy}>{contractId ? "Save changes" : "Create contract (awaiting approval)"}</Button></div>
      </form>
    </Card>
  );
}

/** Approve (binding), renew, cancel, delete — each confirmed. */
export function ContractActions({ id, status, approved, hasEnd }: { id: string; status: string; approved: boolean; hasEnd: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [dlg, setDlg] = useState<null | "approve" | "cancel" | "delete">(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string, then?: () => void) => {
    setBusy(true);
    try { await fn(); toast.success(ok); setDlg(null); then ? then() : router.refresh(); } catch (e) { toast.error(err(e)); } finally { setBusy(false); }
  };
  const live = status !== "CANCELLED";
  return (
    <div className="flex flex-wrap gap-2">
      {live && !approved && <Button size="sm" onClick={() => setDlg("approve")}>Approve…</Button>}
      {live && hasEnd && <Button size="sm" variant="secondary" loading={busy} onClick={() => run(async () => { const r = await apiFetch<{ contract: { id: string } }>(`/api/delivery/contracts/${id}`, { method: "PATCH", body: { action: "renew" } }); router.push(`/delivery/operations/contracts/${r.contract.id}`); }, "Renewal drafted", () => {})}>Draft renewal</Button>}
      {live && <Button size="sm" variant="secondary" onClick={() => setDlg("cancel")}>Cancel contract…</Button>}
      {!approved && <Button size="sm" variant="ghost" onClick={() => setDlg("delete")}><Trash2 className="h-4 w-4" /> Delete</Button>}
      <ConfirmDialog open={dlg === "approve"} onClose={() => setDlg(null)} tone="primary" title="Approve this contract?" description="Approval is a binding commitment. The contract becomes active on its start date and counts toward revenue, forecasts and staffing." confirmLabel="Approve contract" loading={busy} onConfirm={() => run(() => apiFetch(`/api/delivery/contracts/${id}`, { method: "PATCH", body: { action: "approve", confirmed: true } }), "Approved")} />
      <ConfirmDialog open={dlg === "cancel"} onClose={() => setDlg(null)} title="Cancel this contract?" description="It stops counting toward revenue and staffing. The record and its history are kept." confirmLabel="Cancel contract" loading={busy} onConfirm={() => run(() => apiFetch(`/api/delivery/contracts/${id}`, { method: "PATCH", body: { action: "cancel", reason, confirmed: true } }), "Cancelled")}>
        <Input aria-label="Reason" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </ConfirmDialog>
      <ConfirmDialog open={dlg === "delete"} onClose={() => setDlg(null)} title="Delete this draft contract?" description="This permanently deletes the draft and its documents. It can't be undone." confirmLabel="Delete" loading={busy} onConfirm={() => run(() => apiFetch(`/api/delivery/contracts/${id}`, { method: "DELETE", body: { confirmed: true } }), "Deleted", () => router.push("/delivery/operations/contracts"))} />
    </div>
  );
}

/** Upload a document (optionally to a contract) and list/delete them. */
export function Documents({ contractId, employeeId, vehicleId, docs }: { contractId?: string; employeeId?: string; vehicleId?: string; docs: { id: string; name: string; kind: string; size: number; createdAt: string; contractTitle?: string | null }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [kind, setKind] = useState("CONTRACT");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  async function upload(file: File) {
    const fd = new FormData();
    fd.set("file", file);
    fd.set("kind", kind);
    if (contractId) fd.set("contractId", contractId);
    if (employeeId) fd.set("employeeId", employeeId);
    if (vehicleId) fd.set("vehicleId", vehicleId);
    setBusy(true);
    try {
      const res = await fetch("/api/delivery/documents", { method: "POST", body: fd, headers: { "X-Requested-With": "webscout" } });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error?.message ?? j?.error ?? "Upload failed");
      toast.success("Uploaded");
      router.refresh();
    } catch (e) { toast.error(err(e)); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Document type" value={kind} onChange={(e) => setKind(e.target.value)} className="w-40">{["CONTRACT", "INSURANCE", "LICENCE", "INVOICE", "EMPLOYEE", "VEHICLE", "OTHER"].map((k) => <option key={k} value={k}>{k.toLowerCase()}</option>)}</Select>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 font-medium hover:bg-subtle">
          <Upload className="h-4 w-4" /> {busy ? "Uploading…" : "Upload file"}
          <input type="file" className="sr-only" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </label>
        <span className="text-xs text-muted">PDF, image, Word or text · max 5 MB</span>
      </div>
      {docs.length === 0 ? <p className="text-muted">No documents yet.</p> : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2">
              <a href={`/api/delivery/documents/${d.id}`} className="min-w-0 flex-1 truncate font-medium text-orange-700 hover:underline dark:text-orange-300">{d.name}</a>
              {d.contractTitle && <span className="text-xs text-muted">{d.contractTitle}</span>}
              <span className="text-xs text-muted">{d.kind.toLowerCase()} · {Math.max(1, Math.round(d.size / 1024))} KB · {new Date(d.createdAt).toLocaleDateString("en-CA")}</span>
              <button type="button" aria-label={`Delete ${d.name}`} className="rounded p-1 text-muted hover:bg-subtle hover:text-red-600" onClick={() => setDel(d.id)}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} title="Delete this document?" description="It is removed permanently and can't be recovered." confirmLabel="Delete" onConfirm={async () => { try { await apiFetch(`/api/delivery/documents/${del}`, { method: "DELETE", body: { confirmed: true } }); setDel(null); router.refresh(); } catch (e) { toast.error(err(e)); } }} />
    </div>
  );
}

/** Lead → client (explicit). */
export function ConvertLead({ leadId }: { leadId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>Convert to client…</Button>
      <ConfirmDialog open={open} onClose={() => setOpen(false)} tone="primary" title="Make this lead a client?" description="Company details and public contacts are copied into a new client record. Only do this once they have actually agreed to work with you." confirmLabel="Convert" loading={busy} onConfirm={async () => {
        setBusy(true);
        try { const r = await apiFetch<{ client: { id: string } }>(`/api/delivery/leads/${leadId}/convert`, { body: {} }); router.push(`/delivery/operations/clients/${r.client.id}`); } catch (e) { toast.error(err(e)); setBusy(false); }
      }} />
    </>
  );
}

export type ClientValues = { name: string; website: string | null; address: string | null; city: string | null; region: string | null; postalCode: string | null; phone: string | null; email: string | null; notes: string | null };

/** Add or edit a client; delete (confirmed) when editing. */
export function ClientForm({ initial, clientId }: { initial?: ClientValues; clientId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState<ClientValues>(initial ?? { name: "", website: null, address: null, city: null, region: null, postalCode: null, phone: null, email: null, notes: null });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const field = (k: keyof ClientValues, label: string) => <Field label={label} htmlFor={`cl-${k}`}><Input id={`cl-${k}`} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value || null })} /></Field>;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (clientId) { await apiFetch(`/api/delivery/clients/${clientId}`, { method: "PATCH", body: f }); toast.success("Saved"); router.refresh(); }
      else { const r = await apiFetch<{ client: { id: string } }>("/api/delivery/clients", { body: f }); router.push(`/delivery/operations/clients/${r.client.id}`); }
    } catch (e2) { toast.error(err(e2)); } finally { setBusy(false); }
  }
  return (
    <Card className="p-5">
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        {field("name", "Company name *")}{field("phone", "Phone")}{field("email", "Email")}{field("website", "Website")}{field("address", "Address")}{field("city", "City")}{field("region", "Province")}{field("postalCode", "Postal code")}
        <Field className="sm:col-span-2" label="Notes" htmlFor="cl-notes"><Textarea id="cl-notes" rows={2} value={f.notes ?? ""} onChange={(e) => setF({ ...f, notes: e.target.value || null })} /></Field>
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" loading={busy}>{clientId ? "Save" : "Add client"}</Button>
          {clientId && <Button type="button" variant="ghost" onClick={() => setDel(true)}><Trash2 className="h-4 w-4" /> Delete client</Button>}
        </div>
      </form>
      {clientId && <ConfirmDialog open={del} onClose={() => setDel(false)} title="Delete this client?" description="Only possible when it has no contracts. This can't be undone." confirmLabel="Delete" onConfirm={async () => { try { await apiFetch(`/api/delivery/clients/${clientId}`, { method: "DELETE", body: { confirmed: true } }); router.push("/delivery/operations/clients"); } catch (e) { toast.error(err(e)); setDel(false); } }} />}
    </Card>
  );
}
