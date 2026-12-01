import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";
import { addAvailability, addMaintenance, deleteResource, saveEmployee, saveShift, saveVehicle } from "@/lib/server/delivery/operations";
import { makeWorkspace } from "../helpers";

const at = (h: number, d = "2027-01-11") => new Date(`${d}T${String(h).padStart(2, "0")}:00:00Z`);

describe("Delivery AI — employees, vehicles, scheduling (phase 8)", () => {
  it("never saves a conflicting shift silently; pay changes need confirmation", async () => {
    const { ws, owner } = await makeWorkspace();
    await ensureDeliveryWorkspace(ws.id, "Fast Courier");
    const c = { workspaceId: ws.id, userId: owner.id };
    const client = await db.deliveryClient.create({ data: { workspaceId: ws.id, name: "Peel", nameKey: "peel|" } });
    const k = await db.deliveryContract.create({ data: { workspaceId: ws.id, clientId: client.id, title: "Runs", monthlyValue: 5000, startDate: at(0, "2027-01-01") } });
    const e = await saveEmployee(c, { code: "001", name: "Driver 001", phone: null, email: null, position: "Driver", status: "ACTIVE", startDate: null, payRate: 22, payType: "HOURLY", licenceClass: "G", licenceExpiry: null, insuranceVerifiedAt: null, qualifications: "", notes: null });
    await expect(saveEmployee(c, { code: "001", name: "Dup", phone: null, email: null, position: "Driver", status: "ACTIVE", startDate: null, payRate: null, payType: "HOURLY", licenceClass: null, licenceExpiry: null, insuranceVerifiedAt: null, qualifications: "", notes: null })).rejects.toThrow(/already used/);
    const base = { code: "001", name: "Driver 001", phone: null, email: null, position: "Driver", status: "ACTIVE" as const, startDate: null, payType: "HOURLY" as const, licenceClass: "G", licenceExpiry: null, insuranceVerifiedAt: null, qualifications: "", notes: null };
    await expect(saveEmployee(c, { ...base, payRate: 25 }, e.id)).rejects.toThrow(/payroll/);
    await saveEmployee(c, { ...base, payRate: 25 }, e.id, true);
    const v = await saveVehicle(c, { code: "V2", registration: null, type: "Van", capacity: "", status: "ACTIVE", insurer: null, insuranceExpiry: null, nextMaintenanceAt: null, notes: null });

    const s1 = await saveShift(c, { contractId: k.id, employeeId: e.id, vehicleId: v.id, start: at(8), end: at(16), notes: null });
    expect(s1.saved).toBe(true);
    const clash = await saveShift(c, { contractId: k.id, employeeId: e.id, vehicleId: v.id, start: at(14), end: at(18), notes: null });
    expect(clash.saved).toBe(false);
    expect(clash.conflicts.map((x) => x.kind).sort()).toEqual(["EMPLOYEE_OVERLAP", "VEHICLE_OVERLAP"]);
    expect(await db.deliveryShift.count({ where: { workspaceId: ws.id } })).toBe(1);
    const forced = await saveShift(c, { contractId: k.id, employeeId: e.id, vehicleId: null, start: at(14), end: at(18), notes: null }, { acceptConflicts: true });
    expect(forced.saved && (forced.shift.overrides as string[]).length).toBe(1);

    await addAvailability(c, { ownerType: "EMPLOYEE", ownerId: e.id, start: at(0, "2027-01-12"), end: at(0, "2027-01-13"), reason: "vacation" });
    const leave = await saveShift(c, { contractId: k.id, employeeId: e.id, vehicleId: null, start: at(8, "2027-01-12"), end: at(12, "2027-01-12"), notes: null });
    expect(leave.conflicts[0]!.kind).toBe("EMPLOYEE_UNAVAILABLE");

    await addMaintenance(c, v.id, { date: at(9, "2026-12-01"), description: "Oil change", cost: 120, recordExpense: true });
    expect(await db.deliveryExpense.count({ where: { workspaceId: ws.id, category: "MAINTENANCE" } })).toBe(1);
    await expect(deleteResource(c, "employee", e.id, true)).rejects.toThrow(/upcoming shift/);
    expect(await db.activityLog.count({ where: { workspaceId: ws.id, action: { startsWith: "delivery." } } })).toBeGreaterThanOrEqual(6);
  });
});
