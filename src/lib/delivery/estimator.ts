import * as z from "zod";

/**
 * Contract opportunity estimator (owner's spec Part 6). Volume inputs are ranges, each labelled with how it
 * is known; costs are the owner's real figures. Prices and profit are only calculated when every cost is
 * set, so a contract can never look profitable because a cost was left out. Every output shows its formula.
 */
export const BASES = ["VERIFIED", "CUSTOMER_PROVIDED", "ASSUMPTION", "AI_ESTIMATE"] as const;
export type Basis = (typeof BASES)[number];
export const BASIS_LABEL: Record<Basis | "CALCULATED", string> = { VERIFIED: "Verified", CUSTOMER_PROVIDED: "Customer-provided", ASSUMPTION: "Assumption", AI_ESTIMATE: "AI estimate", CALCULATED: "Calculated" };

const range = (min: number, max: number) =>
  z.object({ low: z.coerce.number().min(min).max(max), high: z.coerce.number().min(min).max(max), basis: z.enum(BASES), note: z.string().trim().max(300).optional() })
    .refine((r) => r.high >= r.low, "high must be ≥ low");

export const EstimateInputs = z.object({
  deliveriesPerDay: range(0, 5000),
  serviceDaysPerMonth: range(1, 31),
  stopsPerRoute: range(1, 200),
  routeKm: range(1, 2000),
  routeHours: range(0.5, 16),
  waitingMinutesPerStop: range(0, 120).optional(),
  specialHandling: z.array(z.string().trim().min(2).max(80)).max(10).default([]),
});
export type EstimateInputsT = z.infer<typeof EstimateInputs>;

export const CostSettings = z.object({
  driverHourlyCost: z.coerce.number().min(0).max(1000).nullable().default(null),
  vehicleCostPerKm: z.coerce.number().min(0).max(50).nullable().default(null),
  insurancePerVehicleMonth: z.coerce.number().min(0).max(100000).nullable().default(null),
  overheadPerRouteMonth: z.coerce.number().min(0).max(100000).nullable().default(null),
  targetMarginPct: z.coerce.number().min(0).max(90).nullable().default(null),
  minimumMonthly: z.coerce.number().min(0).max(10_000_000).nullable().default(null),
  freeWaitingMinutes: z.coerce.number().min(0).max(120).nullable().default(null),
  fuelSurchargePct: z.coerce.number().min(0).max(100).nullable().default(null),
});
export type CostSettingsT = z.infer<typeof CostSettings>;
export const COST_LABELS: Record<keyof CostSettingsT, string> = {
  driverHourlyCost: "Driver cost per hour (wages + payroll costs)",
  vehicleCostPerKm: "Vehicle cost per km (fuel + maintenance)",
  insurancePerVehicleMonth: "Insurance per vehicle per month",
  overheadPerRouteMonth: "Admin, software and other overhead per route per month",
  targetMarginPct: "Target margin (%)",
  minimumMonthly: "Minimum monthly contract value",
  freeWaitingMinutes: "Free waiting minutes per stop",
  fuelSurchargePct: "Fuel surcharge (%)",
};
/** Costs that must be set before any price or profit is shown. */
export const REQUIRED_COSTS: (keyof CostSettingsT)[] = ["driverHourlyCost", "vehicleCostPerKm", "insurancePerVehicleMonth", "overheadPerRouteMonth", "targetMarginPct"];

export type Line = { key: string; label: string; low: number; high: number; unit: string; basis: Basis | "CALCULATED"; weakest?: Basis; formula?: string; note?: string };

const ORDER: Basis[] = ["VERIFIED", "CUSTOMER_PROVIDED", "ASSUMPTION", "AI_ESTIMATE"];
const weakest = (...b: Basis[]) => b.reduce((a, x) => (ORDER.indexOf(x) > ORDER.indexOf(a) ? x : a), "VERIFIED" as Basis);
const r2 = (n: number) => Math.round(n * 100) / 100;
const r10 = (n: number) => Math.ceil(n / 10) * 10;

export function estimate(inp: EstimateInputsT, costsRaw: Partial<CostSettingsT> | null | undefined) {
  const c = CostSettings.parse(costsRaw ?? {});
  const d = inp.deliveriesPerDay, days = inp.serviceDaysPerMonth, stops = inp.stopsPerRoute, km = inp.routeKm, hrs = inp.routeHours;
  const wait = inp.waitingMinutesPerStop ?? { low: 0, high: 0, basis: "ASSUMPTION" as Basis };
  const w = weakest(d.basis, days.basis, stops.basis, km.basis, hrs.basis, wait.basis);
  const lines: Line[] = [];
  const add = (l: Line) => (lines.push(l), l);

  add({ key: "perWeek", label: "Deliveries per week", low: Math.round((d.low * days.low * 12) / 52), high: Math.round((d.high * days.high * 12) / 52), unit: "deliveries", basis: "CALCULATED", weakest: weakest(d.basis, days.basis), formula: "per day × service days per month × 12 ÷ 52" });
  const perMonth = add({ key: "perMonth", label: "Deliveries per month", low: Math.round(d.low * days.low), high: Math.round(d.high * days.high), unit: "deliveries", basis: "CALCULATED", weakest: weakest(d.basis, days.basis), formula: "per day × service days per month" });
  const routes = add({ key: "routes", label: "Routes (and vehicles) needed per day", low: Math.max(d.low > 0 ? 1 : 0, Math.ceil(d.low / stops.high)), high: Math.max(d.high > 0 ? 1 : 0, Math.ceil(d.high / stops.low)), unit: "routes", basis: "CALCULATED", weakest: weakest(d.basis, stops.basis), formula: "deliveries per day ÷ stops per route, rounded up" });
  const kmMonth = add({ key: "kmMonth", label: "Distance per month", low: Math.round(routes.low * km.low * days.low), high: Math.round(routes.high * km.high * days.high), unit: "km", basis: "CALCULATED", weakest: weakest(routes.weakest!, km.basis, days.basis), formula: "routes × km per route × service days" });
  const labour = add({ key: "labourHours", label: "Driver hours per month", low: r2(routes.low * hrs.low * days.low + (perMonth.low * wait.low) / 60), high: r2(routes.high * hrs.high * days.high + (perMonth.high * wait.high) / 60), unit: "hours", basis: "CALCULATED", weakest: w, formula: "routes × hours per route × service days + deliveries × waiting minutes ÷ 60" });

  const missing = REQUIRED_COSTS.filter((k) => c[k] == null);
  if (missing.length) {
    return { lines, complete: false as const, missingCosts: missing.map((k) => COST_LABELS[k]), weakestInput: w };
  }
  const C = c as Required<{ [K in keyof CostSettingsT]: number }> & CostSettingsT;
  const fuel = 1 + (c.fuelSurchargePct ?? 0) / 100;
  const labourCost = add({ key: "labourCost", label: "Labour cost per month", low: r2(labour.low * C.driverHourlyCost), high: r2(labour.high * C.driverHourlyCost), unit: "$", basis: "CALCULATED", weakest: w, formula: `driver hours × $${C.driverHourlyCost}/h` });
  const vehicleCost = add({ key: "vehicleCost", label: "Fuel and vehicle operating cost per month", low: r2(kmMonth.low * C.vehicleCostPerKm), high: r2(kmMonth.high * C.vehicleCostPerKm), unit: "$", basis: "CALCULATED", weakest: kmMonth.weakest, formula: `km per month × $${C.vehicleCostPerKm}/km` });
  const insurance = add({ key: "insurance", label: "Insurance allocation per month", low: r2(routes.low * C.insurancePerVehicleMonth), high: r2(routes.high * C.insurancePerVehicleMonth), unit: "$", basis: "CALCULATED", weakest: routes.weakest, formula: `vehicles × $${C.insurancePerVehicleMonth}/vehicle/month` });
  const overhead = add({ key: "overhead", label: "Other operating costs per month", low: r2(routes.low * C.overheadPerRouteMonth), high: r2(routes.high * C.overheadPerRouteMonth), unit: "$", basis: "CALCULATED", weakest: routes.weakest, formula: `routes × $${C.overheadPerRouteMonth}/route/month` });
  const total = add({ key: "totalCost", label: "Total operating cost per month", low: r2(labourCost.low + vehicleCost.low + insurance.low + overhead.low), high: r2(labourCost.high + vehicleCost.high + insurance.high + overhead.high), unit: "$", basis: "CALCULATED", weakest: w, formula: "labour + fuel/vehicle + insurance + other" });
  const m = C.targetMarginPct / 100;
  const min = c.minimumMonthly ?? 0;
  const price = add({ key: "monthlyPrice", label: "Suggested monthly contract price", low: r10(Math.max(min, total.low / (1 - m))), high: r10(Math.max(min, total.high / (1 - m))), unit: "$", basis: "CALCULATED", weakest: w, formula: `max(minimum $${min}, total cost ÷ (1 − ${C.targetMarginPct}% margin)), rounded up to $10`, note: c.fuelSurchargePct ? `Plus ${c.fuelSurchargePct}% fuel surcharge if billed separately` : undefined });
  add({ key: "openingQuote", label: "Suggested opening quote", low: r10(price.low * 1.1), high: r10(price.high * 1.1), unit: "$", basis: "CALCULATED", weakest: w, formula: "suggested price + 10% negotiating room" });
  const pd = [price.low / Math.max(1, perMonth.low), price.high / Math.max(1, perMonth.high)];
  add({ key: "perDelivery", label: "Equivalent price per delivery / stop", low: r2(Math.min(...pd)), high: r2(Math.max(...pd)), unit: "$", basis: "CALCULATED", weakest: w, formula: "monthly price ÷ deliveries per month" });
  const prd = [price.low / Math.max(1, routes.low * days.low), price.high / Math.max(1, routes.high * days.high)];
  add({ key: "perRouteDay", label: "Dedicated route price per day", low: r2(Math.min(...prd)), high: r2(Math.max(...prd)), unit: "$", basis: "CALCULATED", weakest: w, formula: "monthly price ÷ (routes × service days)" });
  add({ key: "waitingPerMin", label: "Waiting time charge per minute", low: r2((C.driverHourlyCost / 60 / (1 - m)) * fuel), high: r2((C.driverHourlyCost / 60 / (1 - m)) * fuel), unit: "$", basis: "CALCULATED", formula: `driver cost per minute at target margin${c.freeWaitingMinutes != null ? `, after ${c.freeWaitingMinutes} free minutes` : ""}` });
  add({ key: "grossContribution", label: "Estimated gross contribution per month", low: r2(price.low - labourCost.low - vehicleCost.low), high: r2(price.high - labourCost.high - vehicleCost.high), unit: "$", basis: "CALCULATED", weakest: w, formula: "price − labour − fuel/vehicle" });
  add({ key: "operatingProfit", label: "Estimated operating profit per month", low: r2(price.low - total.low), high: r2(price.high - total.high), unit: "$", basis: "CALCULATED", weakest: w, formula: "price − total operating cost" });
  return { lines, complete: true as const, missingCosts: [] as string[], weakestInput: w, specialHandling: inp.specialHandling };
}

export const INPUT_LABELS: Record<Exclude<keyof EstimateInputsT, "specialHandling">, { label: string; unit: string }> = {
  deliveriesPerDay: { label: "Deliveries per day", unit: "deliveries" },
  serviceDaysPerMonth: { label: "Service days per month", unit: "days" },
  stopsPerRoute: { label: "Stops one route can handle", unit: "stops" },
  routeKm: { label: "Distance per route per day", unit: "km" },
  routeHours: { label: "Hours per route per day", unit: "hours" },
  waitingMinutesPerStop: { label: "Waiting time per stop", unit: "minutes" },
};
