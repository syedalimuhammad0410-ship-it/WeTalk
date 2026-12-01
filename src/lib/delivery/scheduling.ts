/**
 * Delivery AI scheduling checks (owner's spec Part 10) — pure functions, used before any assignment is saved.
 * Never assign silently into a conflict: callers show these and ask for confirmation.
 */
export type Shift = { id?: string; contractId: string; employeeId?: string | null; vehicleId?: string | null; start: Date; end: Date };
export type Unavailable = { ownerId: string; start: Date; end: Date; reason: string };
export type Conflict =
  | { kind: "EMPLOYEE_OVERLAP" | "VEHICLE_OVERLAP"; shiftId?: string; otherShiftId?: string; resourceId: string; message: string }
  | { kind: "EMPLOYEE_UNAVAILABLE" | "VEHICLE_UNAVAILABLE"; resourceId: string; message: string }
  | { kind: "EMPLOYEE_INACTIVE" | "VEHICLE_OUT_OF_SERVICE"; resourceId: string; message: string };

const overlaps = (a: { start: Date; end: Date }, b: { start: Date; end: Date }) => a.start < b.end && b.start < a.end;
const t = (d: Date) => d.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });

/** Conflicts a proposed shift would create against existing shifts and availability. */
export function shiftConflicts(
  proposed: Shift,
  existing: Shift[],
  ctx: { unavailable?: Unavailable[]; inactiveEmployees?: string[]; vehiclesOutOfService?: string[]; names?: Record<string, string> } = {},
): Conflict[] {
  if (proposed.end <= proposed.start) throw new Error("A shift must end after it starts.");
  const n = (id: string) => ctx.names?.[id] ?? id;
  const out: Conflict[] = [];
  for (const s of existing) {
    if (proposed.id && s.id === proposed.id) continue;
    if (!overlaps(proposed, s)) continue;
    if (proposed.employeeId && s.employeeId === proposed.employeeId) out.push({ kind: "EMPLOYEE_OVERLAP", shiftId: proposed.id, otherShiftId: s.id, resourceId: proposed.employeeId, message: `${n(proposed.employeeId)} is already scheduled ${t(s.start)}–${t(s.end)}.` });
    if (proposed.vehicleId && s.vehicleId === proposed.vehicleId) out.push({ kind: "VEHICLE_OVERLAP", shiftId: proposed.id, otherShiftId: s.id, resourceId: proposed.vehicleId, message: `${n(proposed.vehicleId)} is already booked ${t(s.start)}–${t(s.end)}.` });
  }
  for (const u of ctx.unavailable ?? []) {
    if (!overlaps(proposed, u)) continue;
    if (u.ownerId === proposed.employeeId) out.push({ kind: "EMPLOYEE_UNAVAILABLE", resourceId: u.ownerId, message: `${n(u.ownerId)} is unavailable (${u.reason}) ${t(u.start)}–${t(u.end)}.` });
    if (u.ownerId === proposed.vehicleId) out.push({ kind: "VEHICLE_UNAVAILABLE", resourceId: u.ownerId, message: `${n(u.ownerId)} is unavailable (${u.reason}) ${t(u.start)}–${t(u.end)}.` });
  }
  if (proposed.employeeId && ctx.inactiveEmployees?.includes(proposed.employeeId)) out.push({ kind: "EMPLOYEE_INACTIVE", resourceId: proposed.employeeId, message: `${n(proposed.employeeId)} isn't an active employee.` });
  if (proposed.vehicleId && ctx.vehiclesOutOfService?.includes(proposed.vehicleId)) out.push({ kind: "VEHICLE_OUT_OF_SERVICE", resourceId: proposed.vehicleId, message: `${n(proposed.vehicleId)} is out of service.` });
  return out;
}

/** Days where a contract has fewer distinct drivers / vehicles scheduled than it requires. */
export function staffingShortages(
  contracts: { id: string; title: string; driversRequired: number; vehiclesRequired: number; start: Date; end: Date | null }[],
  shifts: Shift[],
  from: Date,
  days: number,
) {
  const out: { contractId: string; title: string; date: string; drivers: number; driversRequired: number; vehicles: number; vehiclesRequired: number }[] = [];
  for (let i = 0; i < days; i++) {
    const dayStart = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + i));
    const dayEnd = new Date(dayStart.getTime() + 86400_000);
    for (const k of contracts) {
      if (k.start >= dayEnd || (k.end && k.end < dayStart)) continue;
      if (!k.driversRequired && !k.vehiclesRequired) continue;
      const today = shifts.filter((s) => s.contractId === k.id && overlaps(s, { start: dayStart, end: dayEnd }));
      const drivers = new Set(today.map((s) => s.employeeId).filter(Boolean)).size;
      const vehicles = new Set(today.map((s) => s.vehicleId).filter(Boolean)).size;
      if (drivers < k.driversRequired || vehicles < k.vehiclesRequired) out.push({ contractId: k.id, title: k.title, date: dayStart.toISOString().slice(0, 10), drivers, driversRequired: k.driversRequired, vehicles, vehiclesRequired: k.vehiclesRequired });
    }
  }
  return out;
}
