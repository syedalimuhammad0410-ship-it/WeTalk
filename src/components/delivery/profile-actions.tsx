"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client";
import { Field, Input, Select } from "../ui/form";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

const post = (body: unknown) => apiFetch("/api/delivery/operations", { body });

/** Change an employee's usual vehicle (sends the full record, as the API expects). */
export function AssignVehicle({ employee, vehicles, label = "Assigned vehicle" }: { employee: Record<string, unknown> & { id: string; defaultVehicleId: string | null }; vehicles: { id: string; name: string }[]; label?: string }) {
  const router = useRouter();
  const toast = useToast();
  return (
    <Field label={label} htmlFor={`av-${employee.id}`}>
      <Select id={`av-${employee.id}`} value={employee.defaultVehicleId ?? ""} onChange={async (e) => {
        const { id, ...data } = employee;
        try { await post({ action: "employee", id, data: { ...data, defaultVehicleId: e.target.value || null } }); toast.success("Vehicle assigned"); router.refresh(); }
        catch (err) { toast.error(err instanceof Error ? err.message : "Failed"); }
      }}>
        <option value="">None</option>
        {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
      </Select>
    </Field>
  );
}

export function MaintenanceForm({ vehicleId }: { vehicleId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState({ date: new Date().toISOString().slice(0, 10), description: "", cost: "", recordExpense: true });
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-3 sm:grid-cols-[150px_1fr_130px_auto] sm:items-end">
      <Field label="Date" htmlFor="m-d"><Input id="m-d" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      <Field label="Work done" htmlFor="m-w"><Input id="m-w" placeholder="Oil change, brakes…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <Field label="Cost ($)" htmlFor="m-c"><Input id="m-c" type="number" min={0} step="0.01" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></Field>
      <Button loading={busy} disabled={f.description.trim().length < 2} onClick={async () => {
        setBusy(true);
        try { await post({ action: "maintenance", vehicleId, date: f.date, description: f.description, cost: Number(f.cost || 0), recordExpense: f.recordExpense }); toast.success("Maintenance recorded"); setF({ ...f, description: "", cost: "" }); router.refresh(); }
        catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
      }}>Add record</Button>
      <label className="flex items-center gap-2 text-xs text-muted sm:col-span-4"><input type="checkbox" checked={f.recordExpense} onChange={(e) => setF({ ...f, recordExpense: e.target.checked })} /> Also record the cost as a maintenance expense in Finances</label>
    </div>
  );
}
