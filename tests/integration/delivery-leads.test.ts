/* eslint-disable @typescript-eslint/no-explicit-any */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createConnection } from "@/lib/server/claude/connections";
import { createTask } from "@/lib/server/claude/tasks";
import { commandCentre } from "@/lib/server/claude/centre";
import { handleMcpRequest } from "@/lib/server/claude/mcp";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";
import { redeemHandoff, switchTarget } from "@/lib/server/delivery/apps";
import { scoreLead } from "@/lib/delivery/scoring";
import { makeWorkspace } from "../helpers";

let server: http.Server;
let site: string;
beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/robots.txt") return void res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": "text/html" }).end(`<html><body><h1>Peel Auto Parts Distribution</h1><p>Same-day delivery to repair shops across Peel Region.</p><p>Orders: <a href="mailto:orders@peelparts.test">orders@peelparts.test</a></p><p>Warehouse: 100 Parts Way, Mississauga</p></body></html>`);
  });
  await new Promise<void>((r) => server.listen(0, "0.0.0.0", r));
  site = `http://127.0.0.2:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

function client(token: string) {
  let id = 0;
  return async (name: string, args: Record<string, unknown> = {}) => {
    const res = await handleMcpRequest(new Request("http://app.test/api/mcp/x", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: args } }) }), token);
    const result = (await res.json()).result as { content: { text: string }[]; structuredContent?: Record<string, any>; isError?: boolean };
    return { error: result.isError ? result.content[0]!.text : null, data: (result.structuredContent ?? {}) as Record<string, any> };
  };
}

const factors = (pts: number) => ["shipments", "geography", "recurring", "b2b", "b2c", "cargo", "density", "external", "decisionMaker", "commercial"].map((f) => ({ factor: f, points: pts, reason: "Seen on the official site" }));

describe("Delivery AI — Delivery Leads over the existing task-ID bridge", () => {
  it("scores with evidence caps", () => {
    const base = { shipsProducts: "UNKNOWN", shipsSourced: false, customerType: "B2B", thirdPartyCouriers: "UNKNOWN", namedDecisionMaker: false, suitability: "SUITABLE", verifiedFacts: 1, sourceCount: 1 } as const;
    const weak = scoreLead(factors(20) as any, base);
    expect(weak.lines.find((l) => l.key === "shipments")!.points).toBe(8); // unconfirmed shipping capped
    expect(weak.lines.find((l) => l.key === "b2c")!.points).toBe(0); // B2B-only
    expect(weak.lines.find((l) => l.key === "decisionMaker")!.points).toBe(0);
    expect(weak.confidence).toBe("LOW");
    const strong = scoreLead(factors(20) as any, { ...base, shipsProducts: "YES", shipsSourced: true, customerType: "BOTH", thirdPartyCouriers: "YES", namedDecisionMaker: true, verifiedFacts: 6, sourceCount: 3 });
    expect(strong.score).toBe(100);
    expect(strong.confidence).toBe("HIGH");
    expect(scoreLead([{ factor: "geography", points: 15, reason: "" }], base).score).toBe(0); // no reason, no points
  });

  it("creates a task, Claude claims it by short ID, submits researched leads; data stays out of WebScout", async () => {
    const { ws, owner } = await makeWorkspace();
    await ensureDeliveryWorkspace(ws.id, "Fast Courier");
    const task = await createTask(ws.id, owner.id, { type: "DELIVERY_LEADS", params: { industries: [{ category: "Automotive", subcategories: ["Auto parts wholesalers"] }], locations: ["Mississauga, ON"], radiusKm: 0, count: 5, minScore: 40, requirements: ["B2B"], cargo: ["BOXES"], notes: "" } });
    const { token } = await createConnection(ws.id, owner.id, "Claude Desktop");
    const call = client(token);

    const next = await call("get_next_task", { task_id: task.id.slice(-6) });
    expect(next.data.status).toBe("assigned");
    expect(next.data.type).toBe("DELIVERY_LEADS");
    expect(next.data.brief).toContain("Auto parts wholesalers");
    expect(next.data.brief).toContain("submit_delivery_leads");
    expect(next.data.watch_live).toContain(`/delivery/tasks/${task.id}`);

    const lead = {
      name: "Peel Auto Parts Distribution", website: site, city: "Mississauga", region: "ON", industry: "Automotive", subcategory: "Auto parts wholesalers",
      email: "orders@peelparts.test", email_source_url: `${site}/contact`,
      ships_products: "yes", customer_type: "b2b", third_party_couriers: "unknown",
      delivery_info: "Same-day delivery to repair shops across Peel Region",
      contacts: [{ name: "Guessed Person", role: "logistics", email: "made.up@peelparts.test", source_url: `${site}/contact` }],
      facts: [{ field: "delivery_area", value: "Peel Region", kind: "verified", source_url: `${site}/contact` }, { field: "weekly_volume", value: "30–60 deliveries", kind: "ai_estimate" }, { field: "no_source", value: "x", kind: "verified" }],
      score_factors: factors(20), missing_info: ["Current courier provider"], qualification_questions: ["Who handles your same-day runs today?"],
      sources: [site],
    };
    const r1 = await call("submit_delivery_leads", { task_id: task.id, idempotency_key: "d-1", leads: [lead, { ...lead, name: "Tiny Shop", website: undefined, email: undefined, email_source_url: undefined, ships_products: "no", score_factors: factors(1) }] });
    expect(r1.error).toBeNull();
    expect(r1.data.added).toHaveLength(1);
    expect(r1.data.rejected[0].reason).toMatch(/below the minimum 40/);
    const saved = await db.deliveryLead.findUniqueOrThrow({ where: { id: r1.data.added[0].lead_id }, include: { contacts: true, facts: true } });
    expect(saved.email).toBe("orders@peelparts.test");
    expect(saved.contacts).toHaveLength(0); // email not on the page → whole contact dropped
    expect(saved.facts.map((f) => f.kind).sort()).toEqual(["AI_ESTIMATE", "VERIFIED"]);
    expect(saved.facts.find((f) => f.kind === "VERIFIED")!.onPage).toBe(true);
    expect((saved.scoreBreakdown as any[]).find((l) => l.key === "decisionMaker").points).toBe(0);

    // duplicate by domain, and idempotent retry
    const r2 = await call("submit_delivery_leads", { task_id: task.id, idempotency_key: "d-2", leads: [{ ...lead, name: "Peel Auto Parts" }] });
    expect(r2.data.duplicates).toHaveLength(1);
    const again = await call("submit_delivery_leads", { task_id: task.id, idempotency_key: "d-1", leads: [lead] });
    expect(again.data.replayed).toBe(true);
    expect(await db.deliveryLead.count({ where: { workspaceId: ws.id } })).toBe(1);

    const found = await call("search_delivery_leads", { query: "peel" });
    expect(found.data.count).toBe(1);

    // isolation: nothing in WebScout's CRM, and WebScout's Command Centre doesn't list Delivery tasks
    expect(await db.business.count({ where: { workspaceId: ws.id } })).toBe(0);
    expect((await commandCentre(ws.id)).tasks.some((t) => t.id === task.id)).toBe(false);

    // WebScout tools refuse Delivery results the other way round
    const wrong = await call("submit_delivery_leads", { task_id: (await createTask(ws.id, owner.id, { type: "FIND_LEADS", params: { locations: ["Milton"], businessTypes: ["bakery"], count: 1, unlimited: false, contact: "any", websiteFilter: "any", smallOnly: true, findContacts: false, notes: "" } })).id, idempotency_key: "d-3", leads: [lead] });
    expect(wrong.error).toMatch(/only for Delivery AI/);

    const done = await call("complete_task", { task_id: task.id, summary: "Found 1 prospect." });
    expect(done.error).toBeNull();
    const n = await db.notification.findFirst({ where: { workspaceId: ws.id }, orderBy: { createdAt: "desc" } });
    expect(n?.link).toBe(`/delivery/tasks/${task.id}`);
  });

  it("login handoff tokens work once and only once", async () => {
    const { owner } = await makeWorkspace();
    const prev = process.env.DELIVERY_APP_URL;
    process.env.DELIVERY_APP_URL = "https://delivery.example.test";
    try {
      const t = await switchTarget("delivery", owner.id);
      expect(t.local).toBe(false);
      const token = new URL((t as { url: string }).url).searchParams.get("t")!;
      expect(await redeemHandoff(token)).toEqual({ userId: owner.id, path: "/delivery" });
      expect(await redeemHandoff(token)).toBeNull();
      expect(await redeemHandoff("nope")).toBeNull();
    } finally {
      if (prev === undefined) delete process.env.DELIVERY_APP_URL; else process.env.DELIVERY_APP_URL = prev;
    }
    expect((await switchTarget("delivery", owner.id)).local).toBe(true);
  });
});
