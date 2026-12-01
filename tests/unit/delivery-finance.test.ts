import { describe, expect, it } from "vitest";
import { clientPerformance, invoiceState, periodReport, periods, type Expense, type Invoice, type Payment } from "@/lib/delivery/finance";

const D = (s: string) => new Date(`${s}T12:00:00Z`);
const now = D("2026-12-15");
const inv = (id: string, issue: string, due: string, amount: number, extra: Partial<Invoice> = {}): Invoice => ({ id, clientId: "c1", issueDate: D(issue), dueDate: D(due), amount, tax: cents13(amount), issuedAt: D(issue), ...extra });
const cents13 = (n: number) => Math.round(n * 13) / 100;

describe("Delivery AI finance engine", () => {
  const invoices = [
    inv("a", "2026-11-01", "2026-12-01", 1000), // paid in full
    inv("b", "2026-11-15", "2026-12-10", 2000), // partly paid, overdue
    inv("c", "2026-12-01", "2026-12-31", 500, { clientId: "c2", contractId: "k2" }), // open
    inv("d", "2026-12-02", "2026-12-31", 999, { issuedAt: null }), // draft: not revenue
    inv("e", "2026-12-03", "2026-12-31", 777, { voidedAt: D("2026-12-04") }), // void: not revenue
  ];
  const payments: Payment[] = [{ invoiceId: "a", date: D("2026-11-20"), amount: 1130 }, { invoiceId: "b", date: D("2026-12-05"), amount: 500 }];
  const expenses: Expense[] = [
    { date: D("2026-11-30"), category: "PAYROLL", amount: 800 },
    { date: D("2026-11-30"), category: "SOFTWARE", amount: 50 },
    { date: D("2026-12-05"), category: "FUEL", amount: 120, contractId: "k2" },
  ];

  it("invoice states: paid, overdue, open, draft, void", () => {
    expect(invoiceState(invoices[0]!, payments, now)).toMatchObject({ status: "PAID", outstanding: 0, total: 1130 });
    expect(invoiceState(invoices[1]!, payments, now)).toMatchObject({ status: "OVERDUE", paid: 500, outstanding: 1760 });
    expect(invoiceState(invoices[2]!, payments, now).status).toBe("OPEN");
    expect(invoiceState(invoices[3]!, payments, now)).toMatchObject({ status: "DRAFT", outstanding: 0 });
    expect(invoiceState(invoices[4]!, payments, now)).toMatchObject({ status: "VOID", outstanding: 0 });
  });

  it("keeps invoiced and received separate; gross vs net profit", () => {
    const nov = periodReport(invoices, payments, expenses, D("2026-11-01"), D("2026-12-01"));
    expect(nov.invoiced).toBe(3000); // a + b, tax excluded
    expect(nov.received).toBe(1130);
    expect(nov.expenses).toBe(850);
    expect(nov.grossProfit).toBe(2200); // minus payroll only (direct)
    expect(nov.netOperatingProfit).toBe(2150); // minus all expenses
    expect(nov.cashFlow).toBe(280);
    const dec = periodReport(invoices, payments, expenses, D("2026-12-01"), D("2027-01-01"));
    expect(dec.invoiced).toBe(500); // draft and void excluded
    expect(dec.received).toBe(500);
  });

  it("periods and client performance", () => {
    const q = periods("quarter", 2, now);
    expect(q.map((p) => p.label)).toEqual(["Q3 2026", "Q4 2026"]);
    expect(periods("month", 1, now)[0]!.from.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    const perf = clientPerformance(invoices, payments, expenses, { k2: "c2" }, now);
    expect(perf[0]).toMatchObject({ clientId: "c1", invoiced: 3000, received: 1630, overdue: 1760 });
    expect(perf.find((r) => r.clientId === "c2")).toMatchObject({ invoiced: 500, attributedCosts: 120, margin: 380 });
  });
});
