import * as z from "zod";
import { api, parseBody } from "@/lib/server/api";
import { assertCan } from "@/lib/server/auth";
import { EmployeeInput, ShiftInput, VehicleInput, addAvailability, addMaintenance, deleteResource, deleteShift, saveEmployee, saveShift, saveVehicle } from "@/lib/server/delivery/operations";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("employee"), id: z.string().optional(), data: EmployeeInput, confirmPayChange: z.boolean().default(false) }),
  z.object({ action: z.literal("vehicle"), id: z.string().optional(), data: VehicleInput }),
  z.object({ action: z.literal("delete"), kind: z.enum(["employee", "vehicle"]), id: z.string(), confirmed: z.boolean() }),
  z.object({ action: z.literal("unavailable"), ownerType: z.enum(["EMPLOYEE", "VEHICLE"]), ownerId: z.string(), start: z.coerce.date(), end: z.coerce.date(), reason: z.string().max(200).default("") }),
  z.object({ action: z.literal("maintenance"), vehicleId: z.string(), date: z.coerce.date(), description: z.string().trim().min(2).max(500), cost: z.coerce.number().min(0).max(1_000_000), recordExpense: z.boolean().default(true) }),
  z.object({ action: z.literal("shift"), id: z.string().optional(), data: ShiftInput, acceptConflicts: z.boolean().default(false) }),
  z.object({ action: z.literal("deleteShift"), id: z.string() }),
]);

/** Employees, vehicles, availability, maintenance and shifts (Delivery Operations). */
export const POST = api({ permission: "leads.edit" }, async (req, ctx) => {
  const b = await parseBody(req, Body);
  const c = { workspaceId: ctx.workspace.id, userId: ctx.user.id };
  switch (b.action) {
    case "employee":
      if (b.confirmPayChange) assertCan(ctx, "automation.manage"); // payroll: owners/admins
      return { employee: await saveEmployee(c, b.data, b.id, b.confirmPayChange) };
    case "vehicle": return { vehicle: await saveVehicle(c, b.data, b.id) };
    case "delete": assertCan(ctx, "leads.delete"); await deleteResource(c, b.kind, b.id, b.confirmed); return { ok: true };
    case "unavailable": return { availability: await addAvailability(c, b) };
    case "maintenance": return { maintenance: await addMaintenance(c, b.vehicleId, b) };
    case "shift": return await saveShift(c, b.data, { id: b.id, acceptConflicts: b.acceptConflicts });
    case "deleteShift": await deleteShift(c, b.id); return { ok: true };
  }
});
