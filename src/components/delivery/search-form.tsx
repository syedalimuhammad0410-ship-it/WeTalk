"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils";
import { INDUSTRIES, REQUIREMENTS, CARGO } from "@/lib/delivery/industries";
import { Card, CardHeader } from "../ui/misc";
import { Checkbox, Field, Input, Textarea } from "../ui/form";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

type Picked = Record<string, Set<string> | "ALL">;

export function DeliverySearchForm() {
  const router = useRouter();
  const toast = useToast();
  const [picked, setPicked] = useState<Picked>({});
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [f, setF] = useState({ locations: "", radiusKm: 0, count: 25, minScore: 50, notes: "" });
  const [req, setReq] = useState<string[]>(["B2B", "RECURRING"]);
  const [cargo, setCargo] = useState<string[]>(["SMALL_PARCELS", "BOXES"]);
  const [busy, setBusy] = useState(false);

  const q = filter.trim().toLowerCase();
  const visible = useMemo(() => INDUSTRIES.map((i) => ({ ...i, subs: q && !i.name.toLowerCase().includes(q) ? i.subcategories.filter((s) => s.toLowerCase().includes(q)) : i.subcategories })).filter((i) => !q || i.name.toLowerCase().includes(q) || i.subs.length), [q]);
  const count = Object.keys(picked).length;

  const toggleAll = (key: string) => setPicked((p) => { const n = { ...p }; if (n[key] === "ALL") delete n[key]; else n[key] = "ALL"; return n; });
  const toggleSub = (key: string, sub: string) => setPicked((p) => {
    const n = { ...p };
    const cur = n[key] === "ALL" ? new Set(INDUSTRIES.find((i) => i.key === key)!.subcategories) : new Set(n[key] ?? []);
    if (cur.has(sub)) cur.delete(sub); else cur.add(sub);
    if (cur.size === 0) delete n[key]; else n[key] = cur;
    return n;
  });
  const flip = (list: string[], set: (v: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const industries = Object.entries(picked).map(([key, v]) => {
      const ind = INDUSTRIES.find((i) => i.key === key)!;
      return { category: ind.name, subcategories: v === "ALL" || v.size === ind.subcategories.length ? [] : [...v] };
    });
    const locations = f.locations.split(/\n|;/).map((s) => s.trim()).filter(Boolean);
    if (!industries.length) return toast.error("Pick at least one industry");
    if (!locations.length) return toast.error("Add at least one location");
    setBusy(true);
    try {
      const r = await apiFetch<{ task: { id: string } }>("/api/delivery/tasks", { body: { industries, locations, radiusKm: f.radiusKm, count: f.count, minScore: f.minScore, requirements: req, cargo, notes: f.notes } });
      router.push(`/delivery/tasks/${r.task.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start the search");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader title="Industries" description={count ? `${count} industr${count === 1 ? "y" : "ies"} selected` : "Choose one or more; open a category to narrow its subcategories."} action={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-faint" />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search industries" aria-label="Search industries" className="h-9 w-52 rounded-lg border border-border bg-surface pl-8 pr-3 text-sm outline-none focus:border-orange-500" />
          </div>
        } />
        <ul className="divide-y divide-border">
          {visible.map((i) => {
            const sel = picked[i.key];
            const n = sel === "ALL" ? i.subcategories.length : sel?.size ?? 0;
            const expanded = open === i.key || Boolean(q);
            return (
              <li key={i.key} className="px-5 py-2.5">
                <div className="flex items-center gap-3">
                  <Checkbox checked={n === i.subcategories.length} indeterminate={n > 0 && n < i.subcategories.length} onChange={() => toggleAll(i.key)} label={<span className="font-medium">{i.name}</span>} />
                  <span className="text-xs text-muted">{n ? `${n}/${i.subcategories.length}` : `${i.subcategories.length} types`}</span>
                  <button type="button" onClick={() => setOpen(open === i.key ? null : i.key)} className="ml-auto rounded p-1 text-muted hover:bg-subtle" aria-label={`Show ${i.name} subcategories`} aria-expanded={expanded}>
                    <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
                  </button>
                </div>
                {expanded && (
                  <div className="mt-2 grid gap-1 pl-7 sm:grid-cols-2">
                    {i.subs.map((s) => (
                      <Checkbox key={s} checked={sel === "ALL" || Boolean(sel?.has(s))} onChange={() => toggleSub(i.key, s)} label={<span className="text-[13px]">{s}</span>} />
                    ))}
                    {i.checks && <p className="col-span-full mt-1 text-xs text-amber-700 dark:text-amber-300">Check: {i.checks}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="space-y-6">
        <Card className="space-y-4 p-5">
          <Field label="Locations" hint="One per line, e.g. Mississauga, ON" htmlFor="loc" required>
            <Textarea id="loc" rows={3} value={f.locations} onChange={(e) => setF({ ...f, locations: e.target.value })} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Radius (km)" htmlFor="rad"><Input id="rad" type="number" min={0} max={500} value={f.radiusKm} onChange={(e) => setF({ ...f, radiusKm: Number(e.target.value) })} /></Field>
            <Field label="Leads" htmlFor="cnt"><Input id="cnt" type="number" min={1} max={500} value={f.count} onChange={(e) => setF({ ...f, count: Number(e.target.value) })} /></Field>
            <Field label="Min score" htmlFor="min"><Input id="min" type="number" min={0} max={100} value={f.minScore} onChange={(e) => setF({ ...f, minScore: Number(e.target.value) })} /></Field>
          </div>
        </Card>
        <Card className="space-y-2 p-5">
          <p className="text-sm font-semibold">Delivery requirements</p>
          {REQUIREMENTS.map((r) => <Checkbox key={r.key} checked={req.includes(r.key)} onChange={() => flip(req, setReq, r.key)} label={r.label} />)}
          <p className="pt-3 text-sm font-semibold">Cargo you can carry</p>
          {CARGO.map((c) => <Checkbox key={c.key} checked={cargo.includes(c.key)} onChange={() => flip(cargo, setCargo, c.key)} label={c.label} />)}
        </Card>
        <Card className="space-y-4 p-5">
          <Field label="Extra instructions for Claude" htmlFor="notes"><Textarea id="notes" rows={3} maxLength={2000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <Button type="submit" loading={busy} className="w-full">Create task ID</Button>
          <p className="text-xs text-muted">No API key is used: you give the task ID to your own Claude, which researches public sources and writes the results back.</p>
        </Card>
      </div>
    </form>
  );
}
