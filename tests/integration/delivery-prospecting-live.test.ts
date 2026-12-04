import { writeFileSync } from "node:fs";
import { it, expect } from "vitest";
import { db } from "@/lib/db";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";
import { startRun, tick, snapshot } from "@/lib/server/delivery/prospecting";
import { makeWorkspace } from "../helpers";

it.skipIf(!process.env.RUN_NETWORK_TESTS)("runs the real pipeline (network: OSM + company sites)", async () => {
  const { ws, owner } = await makeWorkspace();
  await ensureDeliveryWorkspace(ws.id, "Fast Courier");
  await startRun({ workspaceId: ws.id, userId: owner.id }, { cities: ["Mississauga"], industries: ["packaging"], concurrency: 4 });
  const log: string[] = [];
  const t0 = Date.now();
  for (let i = 0; i < 14; i++) { const r = await tick(ws.id); log.push(`[${Math.round((Date.now() - t0) / 1000)}s] ` + r.events.join(" | ")); }
  const s = await snapshot(ws.id);
  const done = await db.deliveryLead.findMany({ where: { workspaceId: ws.id, researchStage: "DONE" }, include: { contacts: true, facts: true } });
  writeFileSync(process.env.PROSPECT_OUT ?? "prospect.txt", [log.join("\n"), JSON.stringify(s.stages), JSON.stringify({ d: s.run?.discovered, dup: s.run?.duplicates, c: s.run?.completed, q: s.run?.qualified, f: s.run?.failed }), ...done.slice(0, 5).map((l) => JSON.stringify({ name: l.name, site: l.website, score: l.score, status: l.status, phone: l.phone, email: l.email, facility: l.facility, photos: l.photos, facts: l.facts.map((f) => f.value).slice(0, 4), people: l.contacts.map((c) => `${c.name} / ${c.title}`) }))].join("\n"));
  expect(s.run?.discovered).toBeGreaterThan(0);
}, 600_000);
