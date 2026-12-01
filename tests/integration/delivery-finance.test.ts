import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";
import { createInvoice, deleteDraftInvoice, deleteExpense, financeData, issueInvoice, recordPayment, saveExpense, updateInvoice, voidInvoice } from "@/lib/server/delivery/finance";
import { periodReport } from "@/lib/delivery/finance";
import { makeWorkspace } from "../helpers";

describe("Delivery AI — invoices, payments, expenses (phase 7)", () => {
  it("drafts, issues (confirmed), takes payments up to the balance, voids instead of deleting", async () => {
    const { ws, owner } = await makeWorkspace();
    await ensureDeliveryWorkspace(ws.id, "Fast Courier");
    const c = { workspaceId: ws.id, userId: owner.id };
    const client = await db.deliveryClient.create({ data: { workspaceId: ws.id, name: "Peel Auto Parts", nameKey: "peel|m" } });
    const base = { number: "INV-001", clientId: client.id, contractId: null, issueDate: new Date("2026-11-01"), dueDate: new Date("2026-12-01"), amount: 1000, tax: 130, description: "November routes" };
    const inv = await createInvoice(c, base);
    await expect(createInvoice(c, base)).rejects.toThrow(/already used/);
    await updateInvoice(c, inv.id, { ...base, amount: 2000, tax: 260 });
    await expect(recordPayment(c, { invoiceId: inv.id, date: new Date(), amount: 100, method: "e-transfer", reference: null }, true)).rejects.toThrow(/issued/);
    await expect(issueInvoice(c, inv.id, false)).rejects.toThrow(/confirm/);
    await issueInvoice(c, inv.id, true);
    await expect(updateInvoice(c, inv.id, base)).rejects.toThrow(/can't be edited/);
    await expect(deleteDraftInvoice(c, inv.id, true)).rejects.toThrow(/void/);
    await recordPayment(c, { invoiceId: inv.id, date: new Date("2026-11-20"), amount: 1000, method: "cheque", reference: "#55" }, true);
    await expect(recordPayment(c, { invoiceId: inv.id, date: new Date(), amount: 5000, method: "", reference: null }, true)).rejects.toThrow(/still owed/);
    await expect(voidInvoice(c, inv.id, "mistake", true)).rejects.toThrow(/payments/);

    const e = await saveExpense(c, { date: new Date("2026-11-15"), category: "FUEL", amount: 300, vendor: "Esso", contractId: null, notes: null });
    await saveExpense(c, { date: new Date("2026-11-30"), category: "SOFTWARE", amount: 40, vendor: "", contractId: null, notes: null });
    const d = await financeData(ws.id);
    const r = periodReport(d.invoices, d.payments, d.expenses, new Date("2026-11-01"), new Date("2026-12-01"));
    expect(r).toMatchObject({ invoiced: 2000, received: 1000, expenses: 340, grossProfit: 1700, netOperatingProfit: 1660 });
    await deleteExpense(c, e.id, true);

    const draft = await createInvoice(c, { ...base, number: "INV-002" });
    await deleteDraftInvoice(c, draft.id, true);
    expect(await db.activityLog.count({ where: { workspaceId: ws.id, action: { startsWith: "delivery." } } })).toBeGreaterThanOrEqual(7);
  });
});
