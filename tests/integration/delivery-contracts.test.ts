import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";
import { addDocument, approveContract, cancelContract, convertLeadToClient, createContract, deleteClient, deleteContract, renewContract, syncContractReminders, updateContract } from "@/lib/server/delivery/contracts";
import { contractStatus, contractSummary } from "@/lib/delivery/contracts";
import { makeWorkspace } from "../helpers";

const day = 86400_000;

describe("Delivery AI — clients and contracts (phase 6)", () => {
  it("derives status: active only when approved and started", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const past = new Date("2026-11-01"), future = new Date("2027-01-01");
    expect(contractStatus({ approvedAt: null, cancelledAt: null, startDate: past, endDate: null }, now)).toBe("DRAFT");
    expect(contractStatus({ approvedAt: past, cancelledAt: null, startDate: future, endDate: null }, now)).toBe("UPCOMING");
    expect(contractStatus({ approvedAt: past, cancelledAt: null, startDate: past, endDate: future }, now)).toBe("ACTIVE");
    expect(contractStatus({ approvedAt: past, cancelledAt: null, startDate: past, endDate: new Date("2026-11-20") }, now)).toBe("EXPIRED");
    expect(contractStatus({ approvedAt: past, cancelledAt: past, startDate: past, endDate: null }, now)).toBe("CANCELLED");
    const s = contractSummary([
      { approvedAt: past, cancelledAt: null, startDate: past, endDate: null, monthlyValue: 4000, driversRequired: 2, vehiclesRequired: 2 },
      { approvedAt: past, cancelledAt: null, startDate: future, endDate: null, monthlyValue: 1000, driversRequired: 1, vehiclesRequired: 1 },
      { approvedAt: null, cancelledAt: null, startDate: past, endDate: null, monthlyValue: 9999, driversRequired: 5, vehiclesRequired: 5 },
    ], now);
    expect(s).toMatchObject({ mrr: 4000, upcomingMrr: 1000, drivers: 3, vehicles: 3 });
    expect(s.by.DRAFT).toBe(1);
  });

  it("lead → client → contract, approval, edits, renewal, cancellation, documents, reminders", async () => {
    const { ws, owner } = await makeWorkspace();
    await ensureDeliveryWorkspace(ws.id, "Fast Courier");
    const c = { workspaceId: ws.id, userId: owner.id };
    const lead = await db.deliveryLead.create({ data: { workspaceId: ws.id, name: "Peel Auto Parts", nameKey: "peel auto parts|mississauga", city: "Mississauga", phone: "905-555-0100", industry: "Automotive", status: "QUALIFIED", contacts: { create: { workspaceId: ws.id, name: "Dana Ops", role: "OPERATIONS", sourceUrl: "https://peel.test/team" } } } });

    const client = await convertLeadToClient(c, lead.id);
    expect(client).toMatchObject({ name: "Peel Auto Parts", phone: "905-555-0100", leadId: lead.id });
    expect((client.contacts as { name: string }[])[0]!.name).toBe("Dana Ops");
    expect((await db.deliveryLead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("CLIENT");
    expect((await convertLeadToClient(c, lead.id)).id).toBe(client.id); // idempotent

    const start = new Date(Date.now() + 10 * day);
    const input = { clientId: client.id, title: "Daily shop runs", reference: null, monthlyValue: 6500, valueBasis: "CUSTOMER_PROVIDED" as const, startDate: start, endDate: new Date(start.getTime() + 365 * day), renewalDate: null, paymentTerms: "Net 30", serviceRequirements: "2 routes, 8am–4pm", locations: [{ label: "Warehouse", address: "100 Parts Way, Mississauga" }], driversRequired: 2, vehiclesRequired: 2, reminderDays: 30, notes: null };
    const k = await createContract(c, input);
    expect(contractStatus(k)).toBe("DRAFT");
    await expect(createContract(c, input)).rejects.toThrow(/already has a contract/);
    await expect(approveContract(c, k.id, false)).rejects.toThrow(/binding/);
    const approved = await approveContract(c, k.id, true);
    expect(contractStatus(approved)).toBe("UPCOMING");

    // Changing the money on an approved contract needs approval again
    const u = await updateContract(c, k.id, { ...input, monthlyValue: 7000 });
    expect(u.reapprove).toBe(true);
    expect(u.contract.approvedAt).toBeNull();
    await approveContract(c, k.id, true);

    // Reminder: starts within 30 days → one notification, not duplicated
    expect(await syncContractReminders(ws.id)).toBe(1);
    expect(await syncContractReminders(ws.id)).toBe(0);
    expect(await db.notification.count({ where: { workspaceId: ws.id, type: "DELIVERY_REMINDER" } })).toBeGreaterThan(0);

    const renewal = await renewContract(c, k.id);
    expect(renewal.renewedFromId).toBe(k.id);
    expect(renewal.approvedAt).toBeNull();
    expect(renewal.startDate.getTime()).toBe(input.endDate.getTime() + day);
    await expect(renewContract(c, k.id)).rejects.toThrow(/already has a renewal/);
    await deleteContract(c, renewal.id, true);

    await expect(deleteContract(c, k.id, true)).rejects.toThrow(/cancel it instead/);
    await expect(deleteClient(c, client.id, true)).rejects.toThrow(/contract/);

    const doc = await addDocument(c, { contractId: k.id, name: "signed.pdf", kind: "CONTRACT", mimeType: "application/pdf", data: Buffer.from("%PDF-1.4 test") });
    expect(doc.name).toBe("signed.pdf");
    await expect(addDocument(c, { contractId: k.id, name: "x.exe", kind: "OTHER", mimeType: "application/x-msdownload", data: Buffer.from("MZ") })).rejects.toThrow(/PDF/);

    const cancelled = await cancelContract(c, k.id, "Client moved warehouses", true);
    expect(contractStatus(cancelled)).toBe("CANCELLED");
    expect(await db.activityLog.count({ where: { workspaceId: ws.id, action: { startsWith: "delivery." } } })).toBeGreaterThanOrEqual(8);

    // WebScout's "delete workspace" must still work when Delivery contracts exist
    await db.workspace.delete({ where: { id: ws.id } });
    expect(await db.deliveryContract.count({ where: { workspaceId: ws.id } })).toBe(0);
  });
});
