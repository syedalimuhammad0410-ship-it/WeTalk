"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/client";
import { COST_LABELS, REQUIRED_COSTS, type CostSettingsT } from "@/lib/delivery/estimator";
import { Card, CardHeader } from "../ui/misc";
import { Field, Input } from "../ui/form";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

/** The owner's real costs. Estimates show prices and profit only when every required cost is set. */
export function CostsForm({ initial }: { initial: CostSettingsT }) {
  const [f, setF] = useState<Record<string, string>>(Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v == null ? "" : String(v)])));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch("/api/delivery/costs", { method: "PUT", body: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() === "" ? null : Number(v)])) });
      toast.success("Costs saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader title="Operating costs and margins" description="Your real figures. Opportunity estimates show prices and profit only when every required cost (*) is set — nothing is assumed." />
      <form onSubmit={save} className="grid gap-4 p-5 sm:grid-cols-2">
        {(Object.keys(COST_LABELS) as (keyof CostSettingsT)[]).map((k) => (
          <Field key={k} label={`${COST_LABELS[k]}${REQUIRED_COSTS.includes(k) ? " *" : ""}`} htmlFor={`c-${k}`}>
            <Input id={`c-${k}`} type="number" step="any" min={0} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </Field>
        ))}
        <div className="sm:col-span-2"><Button type="submit" loading={busy}>Save costs</Button></div>
      </form>
    </Card>
  );
}
