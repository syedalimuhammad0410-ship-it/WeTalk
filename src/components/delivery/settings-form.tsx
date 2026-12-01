"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/client";
import { Card } from "../ui/misc";
import { Field, Input, Textarea } from "../ui/form";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

export function DeliverySettingsForm({ initial }: { initial: { companyName: string; homeBase: string; serviceArea: string } }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch("/api/delivery/workspace", { method: "PATCH", body: f });
      toast.success("Saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="p-5">
      <form onSubmit={save} className="space-y-4">
        <Field label="Courier company name" htmlFor="dn"><Input id="dn" value={f.companyName} maxLength={120} onChange={(e) => setF({ ...f, companyName: e.target.value })} /></Field>
        <Field label="Home base" hint="City or depot address, e.g. Mississauga, ON" htmlFor="dh"><Input id="dh" value={f.homeBase} maxLength={200} onChange={(e) => setF({ ...f, homeBase: e.target.value })} /></Field>
        <Field label="Service area" hint="Where you deliver, e.g. Greater Toronto Area and Hamilton" htmlFor="ds"><Textarea id="ds" rows={2} value={f.serviceArea} maxLength={500} onChange={(e) => setF({ ...f, serviceArea: e.target.value })} /></Field>
        <Button type="submit" loading={busy}>Save</Button>
      </form>
    </Card>
  );
}
