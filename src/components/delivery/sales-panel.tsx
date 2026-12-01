"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Send, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { BASES, BASIS_LABEL, INPUT_LABELS, estimate, type Basis, type CostSettingsT, type EstimateInputsT } from "@/lib/delivery/estimator";
import { Card, CardHeader, Badge, Alert } from "../ui/misc";
import { Input, Textarea, Select, Checkbox } from "../ui/form";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { useToast } from "../ui/toast";
import { CopyId } from "./copy-id";

type Material = { id: string; kind: string; step: number; subject: string | null; body: string; sendAfterDays: number | null; status: string; sentAt: string | null; sentTo: string | null; updatedBy: string };
type Address = { email: string; label: string; sourceUrl: string; suppressed: string | null };
type History = { sent: { id: string; kind: string; step: number; subject: string | null; sentAt: string | null; sentTo: string | null; conversationId: string | null }[]; replies: { conversationId: string | null; createdAt: string; subject: string | null }[]; optOuts: { email: string; suppressed: string | null }[] };
type Props = { leadId: string; leadName: string; costs: CostSettingsT; estimateRow: { inputs: EstimateInputsT; notes: string | null; updatedBy: string } | null; materials: Material[]; addresses: Address[]; history: History; activeTask: { id: string; status: string } | null };

const TONE: Record<string, "slate" | "amber" | "emerald" | "violet" | "sky"> = { VERIFIED: "emerald", CUSTOMER_PROVIDED: "sky", ASSUMPTION: "amber", AI_ESTIMATE: "violet", CALCULATED: "slate" };
const money = (n: number, unit: string) => (unit === "$" ? `$${n.toLocaleString("en-CA", { maximumFractionDigits: n < 100 ? 2 : 0 })}` : `${n.toLocaleString("en-CA")} ${unit}`);
const BLANK: EstimateInputsT = { deliveriesPerDay: { low: 0, high: 0, basis: "ASSUMPTION" }, serviceDaysPerMonth: { low: 21, high: 22, basis: "ASSUMPTION" }, stopsPerRoute: { low: 15, high: 25, basis: "ASSUMPTION" }, routeKm: { low: 80, high: 150, basis: "ASSUMPTION" }, routeHours: { low: 6, high: 8, basis: "ASSUMPTION" }, specialHandling: [] };

export function SalesPanel(p: Props) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function prepare() {
    setBusy(true);
    try {
      const r = await apiFetch<{ task: { id: string } }>("/api/delivery/sales", { body: { leadIds: [p.leadId] } });
      router.push(`/delivery/tasks/${r.task.id}`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't start"); setBusy(false); }
  }
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center gap-3 p-5">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Sales preparation</p>
          <p className="text-sm text-muted">Claude prepares an opportunity estimate, an email sequence and a phone script for {p.leadName}. You review, approve and send.</p>
        </div>
        {p.activeTask ? <span className="flex items-center gap-2 text-sm">Task in progress <CopyId id={p.activeTask.id.slice(-6)} /> <Link className="text-orange-700 hover:underline dark:text-orange-300" href={`/delivery/tasks/${p.activeTask.id}`}>open</Link></span> : <Button onClick={prepare} loading={busy}><Sparkles className="h-4 w-4" /> Prepare with Claude</Button>}
      </Card>
      <EstimateCard {...p} />
      <MaterialsCard {...p} />
      <HistoryCard history={p.history} />
    </div>
  );
}

function EstimateCard({ leadId, costs, estimateRow }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [inp, setInp] = useState<EstimateInputsT>(estimateRow?.inputs ?? BLANK);
  const [busy, setBusy] = useState(false);
  const result = useMemo(() => (estimateRow || edit ? estimate(inp, costs) : null), [inp, costs, estimateRow, edit]);
  const keys = Object.keys(INPUT_LABELS) as (keyof typeof INPUT_LABELS)[];
  async function save() {
    setBusy(true);
    try {
      await apiFetch(`/api/delivery/leads/${leadId}/estimate`, { method: "PUT", body: { inputs: inp } });
      toast.success("Estimate saved");
      setEdit(false);
      router.refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save"); } finally { setBusy(false); }
  }
  const setRange = (k: keyof typeof INPUT_LABELS, field: "low" | "high" | "basis", v: string) => setInp((cur) => {
    const base = cur[k] ?? { low: 0, high: 0, basis: "ASSUMPTION" as Basis };
    return { ...cur, [k]: { ...base, [field]: field === "basis" ? (v as Basis) : Number(v) } };
  });
  return (
    <Card>
      <CardHeader title="Contract opportunity estimate" description={estimateRow ? `Inputs by ${estimateRow.updatedBy === "USER" ? "you" : "Claude"}. Every number shows how it is known; prices use your own costs.` : "No estimate yet."} action={!edit && <Button size="sm" variant="secondary" onClick={() => setEdit(true)}>{estimateRow ? "Edit inputs" : "Enter manually"}</Button>} />
      {(estimateRow || edit) && (
        <div className="space-y-4 p-5 text-sm">
          <table className="w-full">
            <thead className="text-left text-xs uppercase text-muted"><tr><th className="py-1">Input</th><th>Low</th><th>High</th><th>How it is known</th></tr></thead>
            <tbody className="divide-y divide-border">
              {keys.map((k) => {
                const r = inp[k];
                return (
                  <tr key={k}>
                    <td className="py-1.5 pr-2">{INPUT_LABELS[k].label}{r?.note && <p className="text-xs text-muted">{r.note}</p>}</td>
                    {edit ? (
                      <>
                        <td className="pr-2"><Input type="number" step="any" min={0} aria-label={`${INPUT_LABELS[k].label} low`} value={r?.low ?? ""} onChange={(e) => setRange(k, "low", e.target.value)} /></td>
                        <td className="pr-2"><Input type="number" step="any" min={0} aria-label={`${INPUT_LABELS[k].label} high`} value={r?.high ?? ""} onChange={(e) => setRange(k, "high", e.target.value)} /></td>
                        <td><Select aria-label={`${INPUT_LABELS[k].label} basis`} value={r?.basis ?? "ASSUMPTION"} onChange={(e) => setRange(k, "basis", e.target.value)}>{BASES.map((b) => <option key={b} value={b}>{BASIS_LABEL[b]}</option>)}</Select></td>
                      </>
                    ) : (
                      <>
                        <td>{r ? r.low : "—"}</td><td>{r ? r.high : "—"}</td>
                        <td>{r ? <Badge tone={TONE[r.basis]}>{BASIS_LABEL[r.basis]}</Badge> : "—"}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {edit && <div className="flex gap-2"><Button size="sm" onClick={save} loading={busy}>Save estimate</Button><Button size="sm" variant="ghost" onClick={() => { setEdit(false); setInp(estimateRow?.inputs ?? BLANK); }}>Cancel</Button></div>}
          {result && (
            <>
              {!result.complete && <Alert tone="warning" title="Prices and profit not calculated">Set these in <Link href="/delivery/settings" className="underline">Delivery settings</Link> first: {result.missingCosts.join("; ")}. Nothing is assumed for missing costs.</Alert>}
              <ul className="divide-y divide-border rounded-lg border border-border">
                {result.lines.map((l) => (
                  <li key={l.key} className="grid gap-1 px-3 py-2 sm:grid-cols-[1fr_auto]">
                    <div><span className="font-medium">{l.label}</span>{l.formula && <p className="text-xs text-muted">= {l.formula}{l.note ? ` · ${l.note}` : ""}</p>}</div>
                    <div className="flex items-center gap-2 tabular-nums sm:justify-end">{l.low === l.high ? money(l.low, l.unit) : `${money(l.low, l.unit)} – ${money(l.high, l.unit)}`}{l.weakest && l.weakest !== "VERIFIED" && <Badge tone={TONE[l.weakest]}>{`from ${BASIS_LABEL[l.weakest].toLowerCase()}`}</Badge>}</div>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted">Estimates, not quotes. Per-stop, per-delivery, dedicated-route and waiting-time figures are the same monthly price expressed differently; adjust for delivery windows, package size/weight and special handling{inp.specialHandling.length ? ` (${inp.specialHandling.join(", ")})` : ""}.</p>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function MaterialsCard({ materials, addresses }: Props) {
  if (!materials.length) return <Card><CardHeader title="Emails and phone script" description="None yet — use “Prepare with Claude”." /></Card>;
  const order = (m: Material) => (m.kind === "EMAIL" ? 0 : m.kind === "FOLLOW_UP" ? m.step : 99);
  return (
    <Card>
      <CardHeader title="Emails and phone script" description="Edit, approve, copy. Emails are sent only when you click Send, through your connected inboxes with the unsubscribe footer and do-not-contact checks." />
      <div className="divide-y divide-border">{[...materials].sort((a, b) => order(a) - order(b)).map((m) => <MaterialRow key={m.id} m={m} addresses={addresses} />)}</div>
    </Card>
  );
}

function MaterialRow({ m, addresses }: { m: Material; addresses: Address[] }) {
  const router = useRouter();
  const toast = useToast();
  const [subject, setSubject] = useState(m.subject ?? "");
  const [body, setBody] = useState(m.body);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const dirty = subject !== (m.subject ?? "") || body !== m.body;
  const title = m.kind === "EMAIL" ? "First email" : m.kind === "FOLLOW_UP" ? `Follow-up ${m.step}${m.sendAfterDays ? ` · ${m.sendAfterDays} days after the previous email` : ""}` : "Phone script";
  const act = async (b: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      const r = await apiFetch<{ sandbox?: boolean }>(`/api/delivery/materials/${m.id}`, { method: "PATCH", body: b });
      toast.success(r.sandbox ? `${ok} (sandbox — not delivered)` : ok);
      setSending(false);
      router.refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Action failed"); } finally { setBusy(false); }
  };
  const locked = m.status === "SENT";
  return (
    <div className="space-y-2 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{title}</span>
        <Badge tone={m.status === "SENT" ? "emerald" : m.status === "APPROVED" ? "orange" : "slate"}>{m.status === "SENT" ? `sent ${m.sentAt ? new Date(m.sentAt).toLocaleDateString("en-CA") : ""} to ${m.sentTo}` : m.status.toLowerCase()}</Badge>
        {m.updatedBy === "CLAUDE" && !locked && <span className="text-xs text-muted">drafted by Claude</span>}
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" onClick={async () => { await navigator.clipboard.writeText(m.kind === "PHONE_SCRIPT" ? body : `Subject: ${subject}\n\n${body}`).catch(() => {}); toast.success("Copied"); }}><Copy className="h-4 w-4" /> Copy</Button>
          {!locked && dirty && <Button size="sm" variant="secondary" loading={busy} onClick={() => act({ action: "edit", subject: m.kind === "PHONE_SCRIPT" ? null : subject, body }, "Saved")}>Save</Button>}
          {!locked && !dirty && m.status === "DRAFT" && <Button size="sm" variant="secondary" loading={busy} onClick={() => act({ action: "approve" }, "Approved")}>Approve</Button>}
          {m.kind !== "PHONE_SCRIPT" && m.status === "APPROVED" && !dirty && <Button size="sm" onClick={() => setSending(true)}><Send className="h-4 w-4" /> Send…</Button>}
        </div>
      </div>
      {m.kind !== "PHONE_SCRIPT" && <Input aria-label="Subject" value={subject} disabled={locked} onChange={(e) => setSubject(e.target.value)} />}
      <Textarea aria-label={m.kind === "PHONE_SCRIPT" ? "Phone script" : "Email body"} rows={m.kind === "PHONE_SCRIPT" ? 16 : 8} value={body} disabled={locked} onChange={(e) => setBody(e.target.value)} className="font-[inherit]" />
      {sending && <SendDialog addresses={addresses} busy={busy} onClose={() => setSending(false)} onSend={(to) => act({ action: "send", to, consentConfirmed: true }, "Sent")} />}
    </div>
  );
}

function SendDialog({ addresses, busy, onClose, onSend }: { addresses: Address[]; busy: boolean; onClose: () => void; onSend: (to: string) => void }) {
  const usable = addresses.filter((a) => !a.suppressed);
  const [to, setTo] = useState(usable[0]?.email ?? "");
  const [consent, setConsent] = useState(false);
  return (
    <Dialog open onClose={onClose} title="Send this email?" description="It goes from your connected inbox (rotation and daily caps apply) with your mailing address and a working unsubscribe link." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!to || !consent} loading={busy} onClick={() => onSend(to)}>Send now</Button></>}>
      {usable.length === 0 ? <Alert tone="warning">No address can be used: only emails confirmed on the business&apos;s own published pages, not on the do-not-contact list, can receive outreach.</Alert> : (
        <div className="space-y-4 text-sm">
          <Select aria-label="Recipient" value={to} onChange={(e) => setTo(e.target.value)}>{usable.map((a) => <option key={a.email} value={a.email}>{a.email} — {a.label}</option>)}</Select>
          <Checkbox checked={consent} onChange={setConsent} label={<span>I confirm the CASL basis: this business address is conspicuously published by the business, its pages don&apos;t refuse commercial email, and this message relates to their business role.</span>} />
        </div>
      )}
    </Dialog>
  );
}

function HistoryCard({ history }: { history: History }) {
  if (!history.sent.length) return null;
  return (
    <Card>
      <CardHeader title="Contact history" />
      <ul className="divide-y divide-border text-sm">
        {history.sent.map((s) => (
          <li key={s.id} className="flex flex-wrap gap-2 px-5 py-2">
            <span className="text-muted">{s.sentAt ? new Date(s.sentAt).toLocaleString("en-CA") : ""}</span>
            <span>{s.kind === "EMAIL" ? "First email" : `Follow-up ${s.step}`} to {s.sentTo}</span>
            {s.conversationId && <Link href={`/inbox/${s.conversationId}`} className="ml-auto text-orange-700 hover:underline dark:text-orange-300">conversation</Link>}
          </li>
        ))}
        {history.replies.map((r, i) => <li key={`r${i}`} className="px-5 py-2 text-emerald-700 dark:text-emerald-300">Reply received {new Date(r.createdAt).toLocaleString("en-CA")}{r.subject ? `: ${r.subject}` : ""} — answer it from the Inbox.</li>)}
        {history.optOuts.map((o) => <li key={o.email} className="px-5 py-2 text-red-700 dark:text-red-300">{o.email} opted out / is on the do-not-contact list ({o.suppressed}).</li>)}
      </ul>
    </Card>
  );
}
