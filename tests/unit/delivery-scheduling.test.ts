import { describe, expect, it } from "vitest";
import { shiftConflicts, staffingShortages, type Shift } from "@/lib/delivery/scheduling";

const at = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00Z`);

describe("Delivery AI scheduling checks", () => {
  const existing: Shift[] = [{ id: "s1", contractId: "k1", employeeId: "e1", vehicleId: "v1", start: at("2026-12-07", 8), end: at("2026-12-07", 16) }];

  it("finds overlaps, unavailability, inactive staff and out-of-service vehicles", () => {
    const p: Shift = { contractId: "k2", employeeId: "e1", vehicleId: "v1", start: at("2026-12-07", 14), end: at("2026-12-07", 18) };
    const c = shiftConflicts(p, existing, { names: { e1: "Driver 001", v1: "Van 2" } });
    expect(c.map((x) => x.kind).sort()).toEqual(["EMPLOYEE_OVERLAP", "VEHICLE_OVERLAP"]);
    expect(c[0]!.message).toMatch(/Driver 001|Van 2/);
    // back-to-back is fine
    expect(shiftConflicts({ ...p, start: at("2026-12-07", 16), end: at("2026-12-07", 20) }, existing)).toEqual([]);
    // editing the same shift doesn't conflict with itself
    expect(shiftConflicts({ ...existing[0]!, end: at("2026-12-07", 17) }, existing)).toEqual([]);
    const other = shiftConflicts({ contractId: "k2", employeeId: "e2", vehicleId: "v2", start: at("2026-12-08", 8), end: at("2026-12-08", 12) }, existing, {
      unavailable: [{ ownerId: "e2", start: at("2026-12-08", 0), end: at("2026-12-09", 0), reason: "vacation" }],
      inactiveEmployees: ["e2"],
      vehiclesOutOfService: ["v2"],
    });
    expect(other.map((x) => x.kind).sort()).toEqual(["EMPLOYEE_INACTIVE", "EMPLOYEE_UNAVAILABLE", "VEHICLE_OUT_OF_SERVICE"]);
    expect(() => shiftConflicts({ ...p, end: p.start }, existing)).toThrow(/end after/);
  });

  it("reports staffing shortages per contract day", () => {
    const contracts = [{ id: "k1", title: "Daily runs", driversRequired: 2, vehiclesRequired: 1, start: at("2026-12-07", 0), end: null }];
    const s = staffingShortages(contracts, existing, at("2026-12-07", 0), 2);
    expect(s).toEqual([
      { contractId: "k1", title: "Daily runs", date: "2026-12-07", drivers: 1, driversRequired: 2, vehicles: 1, vehiclesRequired: 1 },
      { contractId: "k1", title: "Daily runs", date: "2026-12-08", drivers: 0, driversRequired: 2, vehicles: 0, vehiclesRequired: 1 },
    ]);
  });
});
