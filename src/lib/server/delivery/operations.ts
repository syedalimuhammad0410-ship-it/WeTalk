import "../guard";
import * as z from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "../../db";
import { AppError } from "../errors";
import { logActivity } from "../activity";
import { shiftConflicts, type Conflict } from "../../delivery/scheduling";

/**
 * Delivery AI operations (spec Part 10): employees, vehicles, maintenance, availability and shifts.
 * Shifts are never saved into a conflict silently: the owner must confirm each listed conflict.
 * Pay-rate changes are payroll changes and need confirmation. Everything is audit-logged.
 */
type Ctx = { workspaceId: string; userId: string };
const log = (c: Ctx, action: string, summary: string, details?: Prisma.InputJsonValue) => logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: `delivery.${action}`, summary, details });
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);
const optDate = z.coerce.date().optional().nullable();

export const EmployeeInput = z.object({
  code: z.string().trim().min(1).max(20), name: z.string().trim().min(2).max(120), phone: opt(40), email: opt(200), position: z.string().trim().max(80).default("Driver"),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"), startDate: optDate, payRate: z.coerce.number().min(0).max(100000).optional().nullable(), payType: z.enum(["HOURLY", "SALARY", "PER_DELIVERY"]).default("HOURLY"),
  licenceClass: opt(20), licenceExpiry: optDate, insuranceVerifiedAt: optDate, qualifications: z.string().trim().max(1000).default(""), notes: opt(2000),
  defaultVehicleId: opt(40),
});
export const VehicleInput = z.object({
  code: z.string().trim().min(1).max(20), registration: opt(20), type: z.string().trim().max(60).default("Van"), capacity: z.string().trim().max(120).default(""),
  status: z.enum(["ACTIVE", "OUT_OF_SERVICE"]).default("ACTIVE"), insurer: opt(120), insuranceExpiry: optDate, nextMaintenanceAt: optDate, notes: opt(2000),
});
export const ShiftInput = z.object({ contractId: z.string().min(5).max(40), employeeId: z.string().min(5).max(40).optional().nullable(), vehicleId: z.string().min(5).max(40).optional().nullable(), start: z.coerce.date(), end: z.coerce.date(), notes: opt(500) })
  .refine((s) => s.end > s.start, { message: "A shift must end after it starts.", path: ["end"] })
  .refine((s) => s.employeeId || s.vehicleId, { message: "Assign a driver, a vehicle or both." });

export async function saveEmployee(c: Ctx, raw: z.input<typeof EmployeeInput>, id?: string, confirmPayChange = false) {
  const input = EmployeeInput.parse(raw);
  if (input.defaultVehicleId && !(await db.deliveryVehicle.findFirst({ where: { id: input.defaultVehicleId, workspaceId: c.workspaceId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Vehicle not found.");
  const dup = await db.deliveryEmployee.findUnique({ where: { workspaceId_code: { workspaceId: c.workspaceId, code: input.code } } });
  if (dup && dup.id !== id) throw new AppError("CONFLICT", `Employee ID ${input.code} is already used by ${dup.name}.`);
  if (id) {
    const cur = await db.deliveryEmployee.findFirst({ where: { id, workspaceId: c.workspaceId } });
    if (!cur) throw new AppError("NOT_FOUND", "Employee not found.");
    const payChanged = (cur.payRate ?? null) !== (input.payRate ?? null) || cur.payType !== input.payType;
    if (payChanged && !confirmPayChange) throw new AppError("VALIDATION", "Changing pay is a payroll change — confirm it first.");
    const e = await db.deliveryEmployee.update({ where: { id }, data: { ...input, payRate: input.payRate ?? null } });
    await log(c, "employee_updated", `Updated employee ${e.name}${payChanged ? " (pay changed)" : ""}`, { employeeId: id, payChanged });
    return e;
  }
  const e = await db.deliveryEmployee.create({ data: { ...input, payRate: input.payRate ?? null, workspaceId: c.workspaceId } });
  await log(c, "employee_added", `Added employee ${e.name} (${e.code})`, { employeeId: e.id });
  return e;
}

export async function saveVehicle(c: Ctx, input: z.infer<typeof VehicleInput>, id?: string) {
  const dup = await db.deliveryVehicle.findUnique({ where: { workspaceId_code: { workspaceId: c.workspaceId, code: input.code } } });
  if (dup && dup.id !== id) throw new AppError("CONFLICT", `Vehicle ID ${input.code} is already used.`);
  if (id && !(await db.deliveryVehicle.findFirst({ where: { id, workspaceId: c.workspaceId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Vehicle not found.");
  const v = id ? await db.deliveryVehicle.update({ where: { id }, data: input }) : await db.deliveryVehicle.create({ data: { ...input, workspaceId: c.workspaceId } });
  await log(c, id ? "vehicle_updated" : "vehicle_added", `${id ? "Updated" : "Added"} vehicle ${v.code}`, { vehicleId: v.id });
  return v;
}

/** People and vehicles with future shifts can't be deleted (mark them inactive / out of service instead). */
export async function deleteResource(c: Ctx, kind: "employee" | "vehicle", id: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const future = await db.deliveryShift.count({ where: { workspaceId: c.workspaceId, end: { gt: new Date() }, ...(kind === "employee" ? { employeeId: id } : { vehicleId: id }) } });
  if (future) throw new AppError("CONFLICT", `This ${kind} has ${future} upcoming shift(s). Reassign them first, or mark it ${kind === "employee" ? "inactive" : "out of service"}.`);
  const rec = kind === "employee" ? await db.deliveryEmployee.findFirst({ where: { id, workspaceId: c.workspaceId } }) : await db.deliveryVehicle.findFirst({ where: { id, workspaceId: c.workspaceId } });
  if (!rec) throw new AppError("NOT_FOUND", "Not found.");
  await db.$transaction([kind === "employee" ? db.deliveryEmployee.delete({ where: { id } }) : db.deliveryVehicle.delete({ where: { id } }), db.deliveryAvailability.deleteMany({ where: { workspaceId: c.workspaceId, ownerId: id } })]);
  await log(c, `${kind}_deleted`, `Deleted ${kind} ${"name" in rec ? rec.name : rec.code}`, { id });
}

export async function addAvailability(c: Ctx, a: { ownerType: "EMPLOYEE" | "VEHICLE"; ownerId: string; start: Date; end: Date; reason: string }) {
  if (a.end <= a.start) throw new AppError("VALIDATION", "The end must be after the start.");
  const owner = a.ownerType === "EMPLOYEE" ? await db.deliveryEmployee.findFirst({ where: { id: a.ownerId, workspaceId: c.workspaceId }, select: { id: true } }) : await db.deliveryVehicle.findFirst({ where: { id: a.ownerId, workspaceId: c.workspaceId }, select: { id: true } });
  if (!owner) throw new AppError("NOT_FOUND", "Not found.");
  const r = await db.deliveryAvailability.create({ data: { ...a, reason: a.reason.slice(0, 200), workspaceId: c.workspaceId } });
  await log(c, "availability_added", `Marked ${a.ownerType.toLowerCase()} unavailable ${a.start.toLocaleDateString("en-CA")}–${a.end.toLocaleDateString("en-CA")}${a.reason ? ` (${a.reason})` : ""}`, { id: r.id });
  return r;
}

export async function addMaintenance(c: Ctx, vehicleId: string, m: { date: Date; description: string; cost: number; recordExpense: boolean }) {
  const v = await db.deliveryVehicle.findFirst({ where: { id: vehicleId, workspaceId: c.workspaceId } });
  if (!v) throw new AppError("NOT_FOUND", "Vehicle not found.");
  const r = await db.$transaction(async (tx) => {
    const r = await tx.deliveryMaintenance.create({ data: { workspaceId: c.workspaceId, vehicleId, date: m.date, description: m.description.slice(0, 500), cost: m.cost } });
    if (m.recordExpense && m.cost > 0) await tx.deliveryExpense.create({ data: { workspaceId: c.workspaceId, date: m.date, category: "MAINTENANCE", amount: m.cost, vendor: "", notes: `${v.code}: ${m.description}`.slice(0, 2000) } });
    return r;
  });
  await log(c, "maintenance_added", `Recorded maintenance on ${v.code}: ${m.description}${m.cost ? ` ($${m.cost.toFixed(2)})` : ""}`, { vehicleId, maintenanceId: r.id });
  return r;
}

/** Conflicts a proposed shift would create (for the UI to show before saving). */
export async function checkShift(workspaceId: string, s: z.infer<typeof ShiftInput> & { id?: string }) {
  const [contract, existing, unavailable, employees, vehicles] = await Promise.all([
    db.deliveryContract.findFirst({ where: { id: s.contractId, workspaceId }, select: { id: true, cancelledAt: true } }),
    db.deliveryShift.findMany({ where: { workspaceId, start: { lt: s.end }, end: { gt: s.start } } }),
    db.deliveryAvailability.findMany({ where: { workspaceId, start: { lt: s.end }, end: { gt: s.start } } }),
    db.deliveryEmployee.findMany({ where: { workspaceId }, select: { id: true, name: true, status: true } }),
    db.deliveryVehicle.findMany({ where: { workspaceId }, select: { id: true, code: true, status: true } }),
  ]);
  if (!contract) throw new AppError("NOT_FOUND", "Contract not found.");
  if (contract.cancelledAt) throw new AppError("CONFLICT", "That contract was cancelled.");
  if (s.employeeId && !employees.some((e) => e.id === s.employeeId)) throw new AppError("NOT_FOUND", "Employee not found.");
  if (s.vehicleId && !vehicles.some((v) => v.id === s.vehicleId)) throw new AppError("NOT_FOUND", "Vehicle not found.");
  return shiftConflicts({ ...s, employeeId: s.employeeId ?? null, vehicleId: s.vehicleId ?? null }, existing, {
    unavailable: unavailable.map((u) => ({ ownerId: u.ownerId, start: u.start, end: u.end, reason: u.reason || "unavailable" })),
    inactiveEmployees: employees.filter((e) => e.status !== "ACTIVE").map((e) => e.id),
    vehiclesOutOfService: vehicles.filter((v) => v.status !== "ACTIVE").map((v) => v.id),
    names: { ...Object.fromEntries(employees.map((e) => [e.id, e.name])), ...Object.fromEntries(vehicles.map((v) => [v.id, v.code])) },
  });
}

/** Saves a shift only when it has no conflicts, or the owner explicitly accepted exactly these conflicts. */
export async function saveShift(c: Ctx, input: z.infer<typeof ShiftInput>, opts: { id?: string; acceptConflicts?: boolean } = {}) {
  if (opts.id && !(await db.deliveryShift.findFirst({ where: { id: opts.id, workspaceId: c.workspaceId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Shift not found.");
  const conflicts: Conflict[] = await checkShift(c.workspaceId, { ...input, id: opts.id });
  if (conflicts.length && !opts.acceptConflicts) return { saved: false as const, conflicts };
  const data = { ...input, employeeId: input.employeeId ?? null, vehicleId: input.vehicleId ?? null, notes: input.notes ?? null, overrides: conflicts.map((x) => x.message) };
  const shift = opts.id ? await db.deliveryShift.update({ where: { id: opts.id }, data }) : await db.deliveryShift.create({ data: { ...data, workspaceId: c.workspaceId } });
  await log(c, opts.id ? "shift_updated" : "shift_added", `${opts.id ? "Updated" : "Scheduled"} a shift ${input.start.toLocaleString("en-CA")}${conflicts.length ? ` despite ${conflicts.length} conflict(s) you confirmed` : ""}`, { shiftId: shift.id, conflicts: conflicts.map((x) => x.message) });
  return { saved: true as const, shift, conflicts };
}

export async function deleteShift(c: Ctx, id: string) {
  const s = await db.deliveryShift.findFirst({ where: { id, workspaceId: c.workspaceId } });
  if (!s) throw new AppError("NOT_FOUND", "Shift not found.");
  await db.deliveryShift.delete({ where: { id } });
  await log(c, "shift_removed", `Removed a shift on ${s.start.toLocaleDateString("en-CA")}`, { shiftId: id });
}
