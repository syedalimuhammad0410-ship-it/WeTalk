"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Radar } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

/** Targeting controls: cities, industries, parallel research lanes. */
export function ProspectStart({ cities, segments }: { cities: string[]; segments: { key: string; label: string }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [c, setC] = useState<string[]>(cities.slice(0, 3));
  const [s, setS] = useState<string[]>(["wholesale", "warehouses", "manufacturers"]);
  const [n, setN] = useState(4);
  const [busy, setBusy] = useState(false);
  const chip = (on: boolean) => cn("rounded-full border px-3 py-1.5 text-sm transition-colors", on ? "border-orange-500 bg-orange-500/10 font-medium text-orange-800 dark:text-orange-200" : "border-border text-muted hover:border-orange-500/40");
  const flip = (list: string[], set: (v: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  return (
    <div className="space-y-5">
      <div><p className="mb-2 text-sm font-semibold">Cities</p><div className="flex flex-wrap gap-2">{cities.map((x) => <button key={x} type="button" className={chip(c.includes(x))} onClick={() => flip(c, setC, x)}>{x}</button>)}</div></div>
      <div><p className="mb-2 text-sm font-semibold">Industries</p><div className="flex flex-wrap gap-2">{segments.map((x) => <button key={x.key} type="button" className={chip(s.includes(x.key))} onClick={() => flip(s, setS, x.key)}>{x.label}</button>)}</div></div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="text-sm">Companies researched in parallel <input type="number" min={1} max={8} value={n} onChange={(e) => setN(Number(e.target.value))} className="ml-2 h-9 w-16 rounded-lg border border-border bg-surface px-2" /></label>
        <Button loading={busy} disabled={!c.length || !s.length} onClick={async () => {
          setBusy(true);
          try { await apiFetch("/api/delivery/prospecting", { body: { action: "start", run: { cities: c, industries: s, concurrency: n } } }); router.push("/delivery/prospecting/live"); }
          catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't start"); setBusy(false); }
        }}><Radar className="h-4 w-4" /> Start autonomous research</Button>
        <span className="text-xs text-muted">{c.length * s.length} city × industry searches · runs while the Live Research page is open</span>
      </div>
    </div>
  );
}
