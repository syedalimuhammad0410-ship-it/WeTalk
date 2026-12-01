/**
 * Delivery AI finance engine (owner's spec Part 9) — pure functions over invoice, payment and expense records.
 * Rules: invoiced revenue (accrual, by issue date) is never mixed with money received (cash, by payment date);
 * gross profit = invoiced revenue − direct service costs; net operating profit = invoiced revenue − all
 * operating expenses. This is management reporting, not an accounting or tax system.
 */
export const EXPENSE_CATEGORIES = ["PAYROLL", "FUEL", "INSURANCE", "MAINTENANCE", "EQUIPMENT", "SOFTWARE", "ADMIN", "OTHER"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
/** Costs of actually delivering the service; everything else is overhead. */
export const DIRECT_CATEGORIES: ExpenseCategory[] = ["PAYROLL", "FUEL", "MAINTENANCE"];

export type Invoice = { id: string; clientId: string; contractId?: string | null; issueDate: Date; dueDate: Date; amount: number; tax: number; voidedAt?: Date | null; issuedAt?: Date | null };
export type Payment = { invoiceId: string; date: Date; amount: number };
export type Expense = { date: Date; category: ExpenseCategory; amount: number; contractId?: string | null };
export type InvoiceStatus = "DRAFT" | "OPEN" | "PARTIAL" | "PAID" | "OVERDUE" | "VOID";

const cents = (n: number) => Math.round(n * 100) / 100;
const total = (i: Invoice) => cents(i.amount + i.tax);

export function invoiceState(inv: Invoice, payments: Payment[], now = new Date()) {
  const paid = cents(payments.filter((p) => p.invoiceId === inv.id && p.date <= now).reduce((s, p) => s + p.amount, 0));
  const outstanding = cents(Math.max(0, total(inv) - paid));
  let status: InvoiceStatus;
  if (inv.voidedAt) status = "VOID";
  else if (!inv.issuedAt) status = "DRAFT";
  else if (outstanding === 0) status = "PAID";
  else if (inv.dueDate < now) status = "OVERDUE";
  else status = paid > 0 ? "PARTIAL" : "OPEN";
  return { total: total(inv), paid, outstanding: status === "VOID" || status === "DRAFT" ? 0 : outstanding, status };
}

const inRange = (d: Date, from: Date, to: Date) => d >= from && d < to;
const counts = (i: Invoice) => Boolean(i.issuedAt) && !i.voidedAt;

/** One reporting period. Revenue excludes tax (tax collected isn't income). */
export function periodReport(invoices: Invoice[], payments: Payment[], expenses: Expense[], from: Date, to: Date) {
  const issued = invoices.filter((i) => counts(i) && inRange(i.issueDate, from, to));
  const invoiced = cents(issued.reduce((s, i) => s + i.amount, 0));
  const valid = new Set(invoices.filter(counts).map((i) => i.id));
  const received = cents(payments.filter((p) => valid.has(p.invoiceId) && inRange(p.date, from, to)).reduce((s, p) => s + p.amount, 0));
  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, 0])) as Record<ExpenseCategory, number>;
  for (const e of expenses) if (inRange(e.date, from, to)) byCategory[e.category] = cents(byCategory[e.category] + e.amount);
  const expensesTotal = cents(EXPENSE_CATEGORIES.reduce((s, c) => s + byCategory[c], 0));
  const direct = cents(DIRECT_CATEGORIES.reduce((s, c) => s + byCategory[c], 0));
  return {
    from, to, invoiced, received, expenses: expensesTotal, byCategory,
    grossProfit: cents(invoiced - direct),
    netOperatingProfit: cents(invoiced - expensesTotal),
    /** money in − money out in the period (expenses are treated as paid when recorded) */
    cashFlow: cents(received - expensesTotal),
  };
}

export type Granularity = "month" | "quarter" | "year";
/** Period boundaries (UTC) ending with the period that contains `now`. */
export function periods(g: Granularity, count: number, now = new Date()) {
  const step = g === "month" ? 1 : g === "quarter" ? 3 : 12;
  const y = now.getUTCFullYear();
  const m0 = g === "year" ? 0 : g === "quarter" ? Math.floor(now.getUTCMonth() / 3) * 3 : now.getUTCMonth();
  const out: { from: Date; to: Date; label: string }[] = [];
  for (let k = count - 1; k >= 0; k--) {
    const from = new Date(Date.UTC(y, m0 - k * step, 1));
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + step, 1));
    const label = g === "year" ? String(from.getUTCFullYear()) : g === "quarter" ? `Q${from.getUTCMonth() / 3 + 1} ${from.getUTCFullYear()}` : from.toLocaleDateString("en-CA", { month: "short", year: "numeric", timeZone: "UTC" });
    out.push({ from, to, label });
  }
  return out;
}

/** Revenue, received, outstanding and attributed costs per client. */
export function clientPerformance(invoices: Invoice[], payments: Payment[], expenses: Expense[], contractClient: Record<string, string>, now = new Date()) {
  const rows: Record<string, { clientId: string; invoiced: number; received: number; outstanding: number; overdue: number; attributedCosts: number }> = {};
  const row = (id: string) => (rows[id] ??= { clientId: id, invoiced: 0, received: 0, outstanding: 0, overdue: 0, attributedCosts: 0 });
  for (const i of invoices.filter(counts)) {
    const s = invoiceState(i, payments, now);
    const r = row(i.clientId);
    r.invoiced = cents(r.invoiced + i.amount);
    r.received = cents(r.received + s.paid);
    r.outstanding = cents(r.outstanding + s.outstanding);
    if (s.status === "OVERDUE") r.overdue = cents(r.overdue + s.outstanding);
  }
  for (const e of expenses) {
    const client = e.contractId ? contractClient[e.contractId] : undefined;
    if (client) row(client).attributedCosts = cents(row(client).attributedCosts + e.amount);
  }
  return Object.values(rows).map((r) => ({ ...r, margin: cents(r.invoiced - r.attributedCosts) })).sort((a, b) => b.invoiced - a.invoiced);
}
