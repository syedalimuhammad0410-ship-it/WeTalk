"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { EXPENSE_CATEGORIES } from "@/lib/delivery/finance";
import { Card, CardHeader, Badge } from "../ui/misc";
import { Field, Input, Select, Textarea } from "../ui/form";
import { Button } from "../ui/button";
import { ConfirmDialog, Dialog } from "../ui/dialog";
import { useToast } from "../ui/toast";

const err = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const $ = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);
const TONE: Record<string, "slate" | "sky" | "amber" | "emerald" | "red" | "zinc"> = { DRAFT: "slate", OPEN: "sky", PARTIAL: "amber", PAID: "emerald", OVERDUE: "red", VOID: "zinc" };

export type InvoiceRow = { id: string; number: string; clientId: string; clientName: string; contractId: string | null; issueDate: string; dueDate: string; amount: number; tax: number; description: string; status: string; paid: number; outstanding: number; total: number; payments: { id: string; date: string; amount: number; method: string; reference: string | null }[] };
export type ExpenseRow = { id: string; date: string; category: string; amount: number; vendor: string; contractId: string | null; notes: string | null };
type Opt = { id: string; name: string };

function useAct() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); router.refresh(); return true; } catch (e) { toast.error(err(e)); return false; } finally { setBusy(false); }
  };
  return { busy, run };
}

export function Invoices({ invoices, clients, contracts, nextNumber }: { invoices: InvoiceRow[]; clients: Opt[]; contracts: (Opt & { clientId: string; monthlyValue: number })[]; nextNumber: string }) {
  const [editing, setEditing] = useState<InvoiceRow | "new" | null>(null);
  const [paying, setPaying] = useState<InvoiceRow | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "issue" | "void" | "delete" | "unpay"; inv: InvoiceRow; paymentId?: string } | null>(null);
  const [reason, setReason] = useState("");
  const { busy, run } = useAct();
  return (
    <Card>
      <CardHeader title="Invoices" description="Invoiced is not the same as received: an invoice counts as revenue when issued; money counts as received only when a payment is recorded." action={<Button size="sm" onClick={() => setEditing("new")} disabled={!clients.length}><Plus className="h-4 w-4" /> New invoice</Button>} />
      {!clients.length && <p className="px-5 py-4 text-sm text-muted">Add a client first (Delivery Operations → Clients).</p>}
      {invoices.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Number</th><th className="px-3 py-2">Client</th><th className="px-3 py-2">Issued</th><th className="px-3 py-2">Due</th><th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Outstanding</th><th className="px-3 py-2">Status</th><th className="px-3 py-2" /></tr></thead>
            <tbody className="divide-y divide-border">
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="px-5 py-2 font-medium">{i.number}</td>
                  <td className="px-3 py-2 text-muted">{i.clientName}</td>
                  <td className="px-3 py-2 text-muted">{i.issueDate.slice(0, 10)}</td>
                  <td className="px-3 py-2 text-muted">{i.dueDate.slice(0, 10)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{$(i.total)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{$(i.paid)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{$(i.outstanding)}</td>
                  <td className="px-3 py-2"><Badge tone={TONE[i.status] ?? "slate"}>{i.status.toLowerCase()}</Badge></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {i.status === "DRAFT" && <><Button size="sm" variant="ghost" onClick={() => setEditing(i)}>Edit</Button><Button size="sm" variant="secondary" onClick={() => setConfirm({ kind: "issue", inv: i })}>Issue…</Button><Button size="sm" variant="ghost" aria-label={`Delete ${i.number}`} onClick={() => setConfirm({ kind: "delete", inv: i })}><Trash2 className="h-4 w-4" /></Button></>}
                    {["OPEN", "PARTIAL", "OVERDUE"].includes(i.status) && <Button size="sm" variant="secondary" onClick={() => setPaying(i)}>Record payment…</Button>}
                    {i.status !== "DRAFT" && i.status !== "VOID" && i.payments.length === 0 && <Button size="sm" variant="ghost" onClick={() => setConfirm({ kind: "void", inv: i })}>Void…</Button>}
                    {i.payments.map((p) => <button key={p.id} type="button" className="ml-2 text-xs text-muted underline" onClick={() => setConfirm({ kind: "unpay", inv: i, paymentId: p.id })}>remove {$(p.amount)} ({p.date.slice(0, 10)})</button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <InvoiceDialog inv={editing === "new" ? null : editing} clients={clients} contracts={contracts} nextNumber={nextNumber} onClose={() => setEditing(null)} />}
      {paying && <PaymentDialog inv={paying} onClose={() => setPaying(null)} />}
      <ConfirmDialog open={confirm?.kind === "issue"} onClose={() => setConfirm(null)} tone="primary" title={`Issue invoice ${confirm?.inv.number}?`} description={`It becomes revenue for ${confirm?.inv.issueDate.slice(0, 10)} and can no longer be edited — only voided. Total ${confirm ? $(confirm.inv.total) : ""}. This doesn't send anything to the client.`} confirmLabel="Issue invoice" loading={busy} onConfirm={async () => { if (await run(() => apiFetch(`/api/delivery/invoices/${confirm!.inv.id}`, { method: "PATCH", body: { action: "issue", confirmed: true } }), "Issued")) setConfirm(null); }} />
      <ConfirmDialog open={confirm?.kind === "void"} onClose={() => setConfirm(null)} title={`Void invoice ${confirm?.inv.number}?`} description="It stops counting as revenue. The record is kept." confirmLabel="Void invoice" loading={busy} onConfirm={async () => { if (await run(() => apiFetch(`/api/delivery/invoices/${confirm!.inv.id}`, { method: "PATCH", body: { action: "void", reason, confirmed: true } }), "Voided")) setConfirm(null); }}>
        <Input aria-label="Reason" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </ConfirmDialog>
      <ConfirmDialog open={confirm?.kind === "delete"} onClose={() => setConfirm(null)} title={`Delete draft ${confirm?.inv.number}?`} description="The draft is removed permanently." confirmLabel="Delete" loading={busy} onConfirm={async () => { if (await run(() => apiFetch(`/api/delivery/invoices/${confirm!.inv.id}`, { method: "DELETE", body: { confirmed: true } }), "Deleted")) setConfirm(null); }} />
      <ConfirmDialog open={confirm?.kind === "unpay"} onClose={() => setConfirm(null)} title="Remove this payment?" description="Use this only to correct a mistake. The invoice goes back to outstanding." confirmLabel="Remove payment" loading={busy} onConfirm={async () => { if (await run(() => apiFetch(`/api/delivery/payments/${confirm!.paymentId}`, { method: "DELETE", body: { confirmed: true } }), "Payment removed")) setConfirm(null); }} />
    </Card>
  );
}

function InvoiceDialog({ inv, clients, contracts, nextNumber, onClose }: { inv: InvoiceRow | null; clients: Opt[]; contracts: (Opt & { clientId: string; monthlyValue: number })[]; nextNumber: string; onClose: () => void }) {
  const due = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
  const [f, setF] = useState({ number: inv?.number ?? nextNumber, clientId: inv?.clientId ?? clients[0]?.id ?? "", contractId: inv?.contractId ?? "", issueDate: inv?.issueDate.slice(0, 10) ?? today(), dueDate: inv?.dueDate.slice(0, 10) ?? due, amount: inv?.amount ?? 0, tax: inv?.tax ?? 0, description: inv?.description ?? "" });
  const { busy, run } = useAct();
  const own = contracts.filter((k) => k.clientId === f.clientId);
  const body = { ...f, contractId: f.contractId || null };
  return (
    <Dialog open onClose={onClose} title={inv ? `Edit draft ${inv.number}` : "New invoice (draft)"} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={async () => { if (await run(() => inv ? apiFetch(`/api/delivery/invoices/${inv.id}`, { method: "PATCH", body: { action: "update", invoice: body } }) : apiFetch("/api/delivery/invoices", { body }), "Saved")) onClose(); }}>Save draft</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Number" htmlFor="i-num"><Input id="i-num" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></Field>
        <Field label="Client" htmlFor="i-cl"><Select id="i-cl" value={f.clientId} onChange={(e) => setF({ ...f, clientId: e.target.value, contractId: "" })}>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Contract (optional)" htmlFor="i-k"><Select id="i-k" value={f.contractId} onChange={(e) => { const k = own.find((x) => x.id === e.target.value); setF({ ...f, contractId: e.target.value, amount: k && !f.amount ? k.monthlyValue : f.amount }); }}><option value="">—</option>{own.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></Field>
        <div />
        <Field label="Issue date" htmlFor="i-is"><Input id="i-is" type="date" value={f.issueDate} onChange={(e) => setF({ ...f, issueDate: e.target.value })} /></Field>
        <Field label="Due date" htmlFor="i-du"><Input id="i-du" type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
        <Field label="Amount before tax ($)" htmlFor="i-am"><Input id="i-am" type="number" min={0} step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
        <Field label="Tax ($)" hint={<button type="button" className="underline" onClick={() => setF({ ...f, tax: Math.round(f.amount * 13) / 100 })}>Ontario HST 13%</button>} htmlFor="i-tx"><Input id="i-tx" type="number" min={0} step="0.01" value={f.tax} onChange={(e) => setF({ ...f, tax: Number(e.target.value) })} /></Field>
        <Field className="sm:col-span-2" label="Description" htmlFor="i-de"><Textarea id="i-de" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function PaymentDialog({ inv, onClose }: { inv: InvoiceRow; onClose: () => void }) {
  const [f, setF] = useState({ date: today(), amount: inv.outstanding, method: "", reference: "" });
  const [ok, setOk] = useState(false);
  const { busy, run } = useAct();
  return (
    <Dialog open onClose={onClose} title={`Record payment on ${inv.number}`} description={`${$(inv.outstanding)} outstanding. Record only money you have actually received.`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!ok} loading={busy} onClick={async () => { if (await run(() => apiFetch("/api/delivery/payments", { body: { payment: { invoiceId: inv.id, ...f, reference: f.reference || null }, confirmed: true } }), "Payment recorded")) onClose(); }}>Record payment</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date received" htmlFor="p-d"><Input id="p-d" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Amount ($)" htmlFor="p-a"><Input id="p-a" type="number" min={0.01} step="0.01" max={inv.outstanding} value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
        <Field label="Method" htmlFor="p-m"><Input id="p-m" placeholder="e-transfer, cheque…" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} /></Field>
        <Field label="Reference" htmlFor="p-r"><Input id="p-r" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> I confirm this money was received.</label>
      </div>
    </Dialog>
  );
}

export function Expenses({ expenses, contracts }: { expenses: ExpenseRow[]; contracts: Opt[] }) {
  const [editing, setEditing] = useState<ExpenseRow | "new" | null>(null);
  const [del, setDel] = useState<ExpenseRow | null>(null);
  const { busy, run } = useAct();
  return (
    <Card>
      <CardHeader title="Expenses" description="Payroll, fuel and maintenance count as direct service costs (gross profit); everything else is overhead." action={<Button size="sm" onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add expense</Button>} />
      {expenses.length === 0 ? <p className="px-5 py-4 text-sm text-muted">No expenses recorded.</p> : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Date</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Vendor</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2" /></tr></thead>
          <tbody className="divide-y divide-border">
            {expenses.map((e) => (
              <tr key={e.id}>
                <td className="px-5 py-2 text-muted">{e.date.slice(0, 10)}</td>
                <td className="px-3 py-2">{e.category.toLowerCase()}</td>
                <td className="px-3 py-2 text-muted">{e.vendor || "—"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{$(e.amount)}</td>
                <td className="px-3 py-2 text-right"><Button size="sm" variant="ghost" onClick={() => setEditing(e)}>Edit</Button><Button size="sm" variant="ghost" aria-label="Delete expense" onClick={() => setDel(e)}><Trash2 className="h-4 w-4" /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editing && <ExpenseDialog e={editing === "new" ? null : editing} contracts={contracts} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} title="Delete this expense?" description="It's removed from all reports. This can't be undone." confirmLabel="Delete" loading={busy} onConfirm={async () => { if (await run(() => apiFetch(`/api/delivery/expenses/${del!.id}`, { method: "DELETE", body: { confirmed: true } }), "Deleted")) setDel(null); }} />
    </Card>
  );
}

function ExpenseDialog({ e, contracts, onClose }: { e: ExpenseRow | null; contracts: Opt[]; onClose: () => void }) {
  const [f, setF] = useState({ date: e?.date.slice(0, 10) ?? today(), category: e?.category ?? "FUEL", amount: e?.amount ?? 0, vendor: e?.vendor ?? "", contractId: e?.contractId ?? "", notes: e?.notes ?? "" });
  const { busy, run } = useAct();
  const body = { ...f, contractId: f.contractId || null, notes: f.notes || null };
  return (
    <Dialog open onClose={onClose} title={e ? "Edit expense" : "Add expense"} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={async () => { if (await run(() => e ? apiFetch(`/api/delivery/expenses/${e.id}`, { method: "PATCH", body }) : apiFetch("/api/delivery/expenses", { body }), "Saved")) onClose(); }}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date" htmlFor="x-d"><Input id="x-d" type="date" value={f.date} onChange={(ev) => setF({ ...f, date: ev.target.value })} /></Field>
        <Field label="Category" htmlFor="x-c"><Select id="x-c" value={f.category} onChange={(ev) => setF({ ...f, category: ev.target.value })}>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c.toLowerCase()}</option>)}</Select></Field>
        <Field label="Amount ($)" htmlFor="x-a"><Input id="x-a" type="number" min={0.01} step="0.01" value={f.amount} onChange={(ev) => setF({ ...f, amount: Number(ev.target.value) })} /></Field>
        <Field label="Vendor" htmlFor="x-v"><Input id="x-v" value={f.vendor} onChange={(ev) => setF({ ...f, vendor: ev.target.value })} /></Field>
        <Field label="Contract (optional)" htmlFor="x-k"><Select id="x-k" value={f.contractId} onChange={(ev) => setF({ ...f, contractId: ev.target.value })}><option value="">—</option>{contracts.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></Field>
        <Field className="sm:col-span-2" label="Notes" htmlFor="x-n"><Textarea id="x-n" rows={2} value={f.notes} onChange={(ev) => setF({ ...f, notes: ev.target.value })} /></Field>
      </div>
    </Dialog>
  );
}
