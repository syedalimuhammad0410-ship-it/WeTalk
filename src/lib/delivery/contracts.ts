/**
 * Contract status is derived, never stored, so it can't drift: a contract is ACTIVE only when it is
 * approved and its start date has arrived (owner's spec Part 8).
 */
export type ContractStatus = "DRAFT" | "UPCOMING" | "ACTIVE" | "EXPIRED" | "CANCELLED";
export const STATUS_LABEL: Record<ContractStatus, string> = { DRAFT: "Awaiting approval", UPCOMING: "Upcoming", ACTIVE: "Active", EXPIRED: "Expired", CANCELLED: "Cancelled" };

type C = { approvedAt: Date | string | null; cancelledAt: Date | string | null; startDate: Date | string; endDate: Date | string | null };
const d = (v: Date | string) => (v instanceof Date ? v : new Date(v));

export function contractStatus(c: C, now = new Date()): ContractStatus {
  if (c.cancelledAt) return "CANCELLED";
  if (!c.approvedAt) return "DRAFT";
  if (c.endDate && d(c.endDate) < now) return "EXPIRED";
  if (d(c.startDate) > now) return "UPCOMING";
  return "ACTIVE";
}

/** Months (fractional) a contract earns within [from, to). */
function monthsWithin(c: C, from: Date, to: Date) {
  const s = Math.max(d(c.startDate).getTime(), from.getTime());
  const e = Math.min(c.endDate ? d(c.endDate).getTime() : Infinity, to.getTime());
  return e > s ? (e - s) / (30.44 * 86400_000) : 0;
}

/** Totals for the contracts dashboard: counts, monthly recurring value, staffing, 12-month revenue forecast. */
export function contractSummary<T extends C & { monthlyValue: number; driversRequired: number; vehiclesRequired: number }>(list: T[], now = new Date()) {
  const by: Record<ContractStatus, number> = { DRAFT: 0, UPCOMING: 0, ACTIVE: 0, EXPIRED: 0, CANCELLED: 0 };
  let mrr = 0, upcomingMrr = 0, drivers = 0, vehicles = 0;
  for (const c of list) {
    const s = contractStatus(c, now);
    by[s]++;
    if (s === "ACTIVE") mrr += c.monthlyValue;
    if (s === "UPCOMING") upcomingMrr += c.monthlyValue;
    if (s === "ACTIVE" || s === "UPCOMING") { drivers += c.driversRequired; vehicles += c.vehiclesRequired; }
  }
  const yearAhead = new Date(now.getTime() + 365.25 * 86400_000);
  const forecast12 = list.filter((c) => ["ACTIVE", "UPCOMING"].includes(contractStatus(c, now))).reduce((s, c) => s + c.monthlyValue * monthsWithin(c, now, yearAhead), 0);
  return { total: list.length, by, mrr, upcomingMrr, drivers, vehicles, forecast12: Math.round(forecast12) };
}

/** Reminders due within each contract's reminder window: start, renewal and end dates. */
export function dueReminders<T extends C & { id: string; title: string; renewalDate: Date | string | null; reminderDays: number }>(list: T[], now = new Date()) {
  const out: { contractId: string; kind: "START" | "RENEWAL" | "END" | "APPROVAL"; date: Date; title: string }[] = [];
  for (const c of list) {
    const s = contractStatus(c, now);
    if (s === "CANCELLED" || s === "EXPIRED") continue;
    const within = (x: Date | string | null) => x != null && d(x) >= now && d(x).getTime() - now.getTime() <= c.reminderDays * 86400_000;
    if (s === "DRAFT" && within(c.startDate)) out.push({ contractId: c.id, kind: "APPROVAL", date: d(c.startDate), title: `${c.title} starts ${d(c.startDate).toLocaleDateString("en-CA")} but isn't approved yet` });
    else if (s === "UPCOMING" && within(c.startDate)) out.push({ contractId: c.id, kind: "START", date: d(c.startDate), title: `${c.title} begins ${d(c.startDate).toLocaleDateString("en-CA")}` });
    if (within(c.renewalDate)) out.push({ contractId: c.id, kind: "RENEWAL", date: d(c.renewalDate!), title: `${c.title} renewal due ${d(c.renewalDate!).toLocaleDateString("en-CA")}` });
    if (within(c.endDate)) out.push({ contractId: c.id, kind: "END", date: d(c.endDate!), title: `${c.title} ends ${d(c.endDate!).toLocaleDateString("en-CA")}` });
  }
  return out;
}
