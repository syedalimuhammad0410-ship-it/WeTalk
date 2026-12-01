/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createConnection } from "@/lib/server/claude/connections";
import { createTask } from "@/lib/server/claude/tasks";
import { handleMcpRequest } from "@/lib/server/claude/mcp";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";
import { approveMaterial, editMaterial, saveCosts, sendMaterial } from "@/lib/server/delivery/sales";
import { estimate } from "@/lib/delivery/estimator";
import { makeWorkspace } from "../helpers";

function client(token: string) {
  let id = 0;
  return async (name: string, args: Record<string, unknown> = {}) => {
    const res = await handleMcpRequest(new Request("http://app.test/api/mcp/x", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: args } }) }), token);
    const result = (await res.json()).result as { content: { text: string }[]; structuredContent?: Record<string, any>; isError?: boolean };
    return { error: result.isError ? result.content[0]!.text : null, data: (result.structuredContent ?? {}) as Record<string, any> };
  };
}

const R = (low: number, high: number, basis = "ASSUMPTION" as const) => ({ low, high, basis });
const inputs = { deliveriesPerDay: R(20, 40), serviceDaysPerMonth: R(21, 21), stopsPerRoute: R(20, 25), routeKm: R(100, 120), routeHours: R(7, 8), specialHandling: [] };
const COSTS = { driverHourlyCost: 25, vehicleCostPerKm: 0.4, insurancePerVehicleMonth: 300, overheadPerRouteMonth: 200, targetMarginPct: 20, minimumMonthly: 2000, freeWaitingMinutes: null, fuelSurchargePct: null };

describe("Delivery AI — sales preparation (phase 5)", () => {
  it("estimator: no prices without every cost; formulas with real costs", () => {
    const none = estimate(inputs, {});
    expect(none.complete).toBe(false);
    expect(none.lines.some((l) => l.key === "monthlyPrice")).toBe(false);
    expect(none.lines.find((l) => l.key === "routes")).toMatchObject({ low: 1, high: 2 });
    const full = estimate(inputs, COSTS);
    expect(full.complete).toBe(true);
    const total = full.lines.find((l) => l.key === "totalCost")!;
    // low: 1 route × 7h × 21d = 147h × $25 = 3675; 1×100km×21 = 2100km × .4 = 840; +300 +200 = 5015
    expect(total.low).toBe(5015);
    const price = full.lines.find((l) => l.key === "monthlyPrice")!;
    expect(price.low).toBe(Math.ceil(5015 / 0.8 / 10) * 10);
    expect(full.lines.find((l) => l.key === "operatingProfit")!.low).toBeGreaterThan(0);
    expect(price.weakest).toBe("ASSUMPTION");
  });

  it("Claude prepares; owner edits, approves and sends through sendEmail with Delivery rules", async () => {
    const { ws, owner } = await makeWorkspace();
    await ensureDeliveryWorkspace(ws.id, "Fast Courier");
    const c = { workspaceId: ws.id, userId: owner.id };
    const lead = await db.deliveryLead.create({ data: { workspaceId: ws.id, name: "Peel Auto Parts", nameKey: "peel auto parts|mississauga", city: "Mississauga", industry: "Automotive", email: "orders@peelparts.test", emailSourceUrl: "https://peelparts.test/contact", status: "QUALIFIED", score: 70 } });
    const task = await createTask(ws.id, owner.id, { type: "DELIVERY_SALES", params: { leadIds: [], pickBest: 5, estimate: true, email: true, phone: true, notes: "" } });
    expect((task.parameters as any).leadIds).toEqual([lead.id]);
    const { token } = await createConnection(ws.id, owner.id, "Claude");
    const call = client(token);
    const next = await call("get_next_task", { task_id: task.id.slice(-6) });
    expect(next.data.brief).toContain(`lead_id ${lead.id}`);
    expect(next.data.brief).toContain("submit_sales_materials");

    const est = await call("submit_delivery_estimate", { task_id: task.id, idempotency_key: "s-1", lead_id: lead.id, estimate: { deliveries_per_day: { low: 20, high: 40, basis: "ai_estimate", note: "3 branches" }, service_days_per_month: { low: 21, high: 22, basis: "assumption" }, stops_per_route: { low: 20, high: 25, basis: "assumption" }, route_km: { low: 100, high: 120, basis: "assumption" }, route_hours: { low: 7, high: 8, basis: "assumption" } } });
    expect(est.error).toBeNull();
    expect(est.data.complete).toBe(false); // owner hasn't set costs
    await saveCosts(c, COSTS);

    const email = { subject: "Same-day parts runs across Peel", body: "Hi Peel Auto Parts team, I saw you deliver same-day to repair shops across Peel Region. We run scheduled courier routes for parts distributors in Mississauga and could take on your daily shop runs. Could we book 15 minutes next week to see if a scheduled route fits?" };
    const priced = await call("submit_sales_materials", { task_id: task.id, idempotency_key: "s-2", lead_id: lead.id, materials: { email: { ...email, body: `${email.body} Only $450 a month!` } } });
    expect(priced.error).toMatch(/prices/i);
    const ok = await call("submit_sales_materials", { task_id: task.id, idempotency_key: "s-3", lead_id: lead.id, materials: { email, follow_ups: [{ ...email, subject: "Following up", send_after_days: 4 }], phone_script: { contact_person: "Operations manager", phone: "905-555-0100", opener: "Hi, this is Sam from Fast Courier.", reason_for_call: "You deliver same-day to repair shops in Peel.", services: "Scheduled daily routes and same-day runs.", questions: { current_shipping: ["How do parts reach shops today?"], volume: ["How many shop deliveries a day?"], service_area: ["Which cities do you cover?"], current_providers: ["Who runs your deliveries now?"], frequency: ["How many runs per day?"], challenges: ["Where do delays happen?"] }, objections: [{ objection: "We have our own drivers", response: "We can cover peaks and sick days." }, { objection: "Send me an email", response: "Happy to — who should it go to?" }], meeting_request: "Could we meet for 15 minutes next week?", next_action: "Send recap email after the call." } } });
    expect(ok.error).toBeNull();
    expect(ok.data.saved).toEqual(["email", "follow-up 1", "phone script"]);

    const mats = await db.deliverySalesMaterial.findMany({ where: { leadId: lead.id } });
    const first = mats.find((m) => m.kind === "EMAIL")!;
    const fu = mats.find((m) => m.kind === "FOLLOW_UP")!;
    expect(mats.find((m) => m.kind === "PHONE_SCRIPT")!.body).toContain("OBJECTIONS");

    await expect(sendMaterial(c, first.id, { to: "orders@peelparts.test", consentConfirmed: true })).rejects.toThrow(/Approve/);
    await editMaterial(c, first.id, { subject: email.subject, body: `${email.body}\n\nSam` });
    // Claude can't overwrite the owner's edit
    await call("submit_sales_materials", { task_id: task.id, idempotency_key: "s-4", lead_id: lead.id, materials: { email } });
    expect((await db.deliverySalesMaterial.findUniqueOrThrow({ where: { id: first.id } })).body).toContain("Sam");

    await approveMaterial(c, first.id);
    await expect(sendMaterial(c, first.id, { to: "orders@peelparts.test", consentConfirmed: false })).rejects.toThrow(/CASL/);
    await expect(sendMaterial(c, first.id, { to: "someone@else.test", consentConfirmed: true })).rejects.toThrow(/confirmed on the business/);
    await approveMaterial(c, fu.id);
    await expect(sendMaterial(c, fu.id, { to: "orders@peelparts.test", consentConfirmed: true })).rejects.toThrow(/first email/);

    const r = await sendMaterial(c, first.id, { to: "orders@peelparts.test", consentConfirmed: true });
    expect(r.sandbox).toBe(true);
    const msg = await db.emailMessage.findUniqueOrThrow({ where: { id: r.material.emailMessageId! } });
    expect(msg.businessId).toBeNull(); // not a WebScout lead
    expect(msg.kind).toBe("OUTREACH");
    expect((await db.deliveryLead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("CONTACTED");
    await expect(sendMaterial(c, first.id, { to: "orders@peelparts.test", consentConfirmed: true })).rejects.toThrow(/already sent/);
    await expect(sendMaterial(c, fu.id, { to: "orders@peelparts.test", consentConfirmed: true })).rejects.toThrow(/4 days/);

    // Suppressed (unsubscribed) addresses are refused by the shared send path
    await db.deliverySalesMaterial.update({ where: { id: fu.id }, data: { sendAfterDays: null } });
    await db.suppressionEntry.create({ data: { workspaceId: ws.id, value: "orders@peelparts.test", reason: "UNSUBSCRIBED" } });
    await expect(sendMaterial(c, fu.id, { to: "orders@peelparts.test", consentConfirmed: true })).rejects.toThrow(/do-not-contact/);
    expect(await db.business.count({ where: { workspaceId: ws.id } })).toBe(0);
  });
});
