import "../guard";
import * as z from "zod";
import type { DeliveryLead, DeliveryProspectRun, Prisma } from "@prisma/client";
import { db } from "../../db";
import { AppError, fetchWithTimeout } from "../errors";
import { logActivity } from "../activity";
import { politeFetch } from "../audit/fetcher";
import { resolveAreaWithOsm, type Bounds } from "../discovery/geo";
import { domainOf, leadKey, scoreLead } from "../../delivery/scoring";

/**
 * Autonomous delivery prospecting (free sources only, owner's choice Dec 3 2026):
 * DISCOVER (OpenStreetMap) → VERIFY → BASIC (company website) → FACILITY (OSM footprint, roads, site photos)
 * → PEOPLE (named managers on the company's own pages) → SCORE → DONE. Each lead's stage is stored, several
 * leads advance in parallel per tick, and everything resumes after a refresh or failure. Nothing is invented:
 * every fact carries the page it came from; unavailable imagery is reported as unavailable.
 */
export const CITIES = ["Mississauga", "Brampton", "Toronto", "Vaughan", "Oakville", "Burlington", "Milton", "Etobicoke", "Markham"] as const;
export const SEGMENTS = {
  manufacturers: { label: "Manufacturers", industry: "Industrial", q: ['nwr["man_made"="works"]["name"]', 'nwr["building"="industrial"]["name"]', 'nwr["industrial"]["name"]'] },
  wholesale: { label: "Wholesalers & distributors", industry: "Wholesale and distribution", q: ['nwr["shop"="wholesale"]["name"]', 'nwr["name"~"distribut|wholesale",i]["building"]', 'nwr["name"~"distribut|wholesale",i]["office"]'] },
  warehouses: { label: "Warehouses & logistics", industry: "Wholesale and distribution", q: ['nwr["building"="warehouse"]["name"]', 'nwr["industrial"~"warehouse|logistics"]["name"]'] },
  ecommerce: { label: "E-commerce & fulfilment", industry: "E-commerce and fulfilment", q: ['nwr["name"~"fulfil|e-?commerce",i]'] },
  importexport: { label: "Import / export", industry: "Wholesale and distribution", q: ['nwr["name"~"import|export|trading",i]["building"]', 'nwr["name"~"import|export|trading",i]["office"]'] },
  building: { label: "Building material suppliers", industry: "Construction", q: ['nwr["shop"="trade"]["name"]', 'nwr["name"~"building supply|building supplies|lumber|stone|tile",i]'] },
  industrial: { label: "Industrial suppliers", industry: "Industrial", q: ['nwr["name"~"industrial supply|fastener|bearing|hydraulic",i]'] },
  packaging: { label: "Packaging companies", industry: "Printing and packaging", q: ['nwr["name"~"packag|carton|label",i]'] },
} as const;
export type SegmentKey = keyof typeof SEGMENTS;
export const STAGES = ["DISCOVERED", "VERIFIED", "BASIC", "FACILITY", "PEOPLE", "DONE", "FAILED"] as const;

export const RunInput = z.object({
  cities: z.array(z.enum(CITIES)).min(1),
  industries: z.array(z.enum(Object.keys(SEGMENTS) as [SegmentKey, ...SegmentKey[]])).min(1),
  concurrency: z.coerce.number().int().min(1).max(8).default(4),
});

const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
let overpassStart = 0;
/** Public Overpass mirrors, rotated: a slow or failing mirror falls through to the next one. */
async function overpass<T>(ql: string): Promise<T> {
  let last: unknown;
  for (let i = 0; i < OVERPASS.length; i++) {
    const url = OVERPASS[(overpassStart + i) % OVERPASS.length]!;
    try {
      const res = await fetchWithTimeout(url, { service: "OpenStreetMap Overpass", timeoutMs: url.includes("overpass-api.de") ? 70000 : 20000, method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "DeliveryAI/1.0 (courier prospecting)" }, body: `data=${encodeURIComponent(ql)}` });
      if (!res.ok) throw new AppError("UPSTREAM_ERROR", `OpenStreetMap returned HTTP ${res.status}`);
      const body = await res.text();
      // Some mirrors answer errors with HTTP 200 and an XML/HTML page — treat anything but JSON as a failure.
      if (!body.trimStart().startsWith("{")) throw new AppError("UPSTREAM_ERROR", `OpenStreetMap mirror error: ${body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 120)}`);
      overpassStart = (overpassStart + i) % OVERPASS.length;
      return JSON.parse(body) as T;
    } catch (e) { last = e; }
  }
  overpassStart = (overpassStart + 1) % OVERPASS.length;
  throw last instanceof Error ? last : new AppError("UPSTREAM_ERROR", "OpenStreetMap unavailable");
}
type OsmEl = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] };

// Shared caches: page fetches and city areas are reused across leads (dedupe before expensive work).
const pageCache = new Map<string, { at: number; text: string; html: string; url: string } | null>();
const areaCache = new Map<string, Bounds>();
async function page(url: string) {
  const hit = pageCache.get(url);
  if (hit !== undefined && (!hit || Date.now() - hit.at < 6 * 3600_000)) return hit;
  try {
    const r = await politeFetch(url, { timeoutMs: 12000 });
    const v = r.status < 400 ? { at: Date.now(), html: r.body.slice(0, 600_000), text: r.body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").slice(0, 300_000), url: r.finalUrl } : null;
    pageCache.set(url, v);
    if (pageCache.size > 500) pageCache.delete(pageCache.keys().next().value!);
    return v;
  } catch { pageCache.set(url, null); return null; }
}
async function cityBounds(city: string) {
  if (!areaCache.has(city)) areaCache.set(city, (await resolveAreaWithOsm(`${city}, Ontario, Canada`)).bounds);
  return areaCache.get(city)!;
}

// ───────── Runs ─────────
type Ctx = { workspaceId: string; userId: string };
export async function startRun(c: Ctx, input: z.infer<typeof RunInput>) {
  await db.deliveryProspectRun.updateMany({ where: { workspaceId: c.workspaceId, status: "RUNNING" }, data: { status: "PAUSED" } });
  const cursor = input.cities.flatMap((city) => input.industries.map((industry) => ({ city, industry, done: false })));
  const run = await db.deliveryProspectRun.create({ data: { workspaceId: c.workspaceId, cities: input.cities, industries: input.industries, concurrency: input.concurrency, cursor, createdById: c.userId } });
  await logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: "delivery.prospecting_started", summary: `Started prospecting: ${input.industries.length} industries × ${input.cities.length} cities` });
  return run;
}
export async function setRunStatus(c: Ctx, runId: string, status: "RUNNING" | "PAUSED" | "COMPLETED") {
  const run = await db.deliveryProspectRun.findFirst({ where: { id: runId, workspaceId: c.workspaceId } });
  if (!run) throw new AppError("NOT_FOUND", "Run not found.");
  if (status === "RUNNING") await db.deliveryProspectRun.updateMany({ where: { workspaceId: c.workspaceId, status: "RUNNING", id: { not: runId } }, data: { status: "PAUSED" } });
  return db.deliveryProspectRun.update({ where: { id: runId }, data: { status, finishedAt: status === "COMPLETED" ? new Date() : null } });
}

// ───────── Stage 1: discover ─────────
async function discover(run: DeliveryProspectRun) {
  const cursor = run.cursor as { city: string; industry: SegmentKey; done: boolean }[];
  const next = cursor.find((x) => !x.done);
  if (!next) return { found: 0, dup: 0, exhausted: true };
  const seg = SEGMENTS[next.industry];
  const b = await cityBounds(next.city);
  const bbox = `${b.south},${b.west},${b.north},${b.east}`;
  const data = await overpass<{ elements: OsmEl[] }>(`[out:json][timeout:60];(${seg.q.map((q) => `${q}(${bbox});`).join("")});out center tags 80;`);
  const seen = new Set<string>();
  const cands = data.elements.map((e) => ({ e, t: e.tags ?? {} })).filter(({ t }) => t.name && t.name.length > 2 && !(t.shop && !["wholesale", "trade"].includes(t.shop)) && !t.amenity && !t.tourism && !seen.has(t.name.toLowerCase()) && seen.add(t.name.toLowerCase()));
  const keys = cands.map(({ t }) => leadKey(t.name!, t["addr:city"] ?? next.city));
  const domains = cands.map(({ t }) => domainOf(t.website ?? t["contact:website"])).filter(Boolean) as string[];
  const refs = cands.map(({ e }) => `${e.type}/${e.id}`);
  const existing = await db.deliveryLead.findMany({ where: { workspaceId: run.workspaceId, OR: [{ nameKey: { in: keys } }, { domain: { in: domains } }, { osmRef: { in: refs } }] }, select: { nameKey: true, domain: true, osmRef: true } });
  const ex = new Set(existing.flatMap((x) => [x.nameKey, x.domain, x.osmRef].filter(Boolean) as string[]));
  const fresh = cands.filter(({ e, t }, i) => !ex.has(keys[i]!) && !ex.has(`${e.type}/${e.id}`) && !(domainOf(t.website ?? t["contact:website"]) && ex.has(domainOf(t.website ?? t["contact:website"])!)));
  const rows = fresh.map(({ e, t }) => {
    const website = t.website ?? t["contact:website"] ?? null;
    const addr = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ") || null;
    return {
      workspaceId: run.workspaceId, runId: run.id, name: t.name!, nameKey: leadKey(t.name!, t["addr:city"] ?? next.city), domain: domainOf(website), website,
      address: addr, city: t["addr:city"] ?? next.city, region: "ON", postalCode: t["addr:postcode"] ?? null, country: "Canada",
      lat: e.lat ?? e.center?.lat ?? null, lng: e.lon ?? e.center?.lon ?? null, phone: t.phone ?? t["contact:phone"] ?? null,
      industry: seg.industry, subcategory: seg.label, source: "WEBSITE", status: "NEW", researchStage: "DISCOVERED", osmRef: `${e.type}/${e.id}`,
      sources: [`https://www.openstreetmap.org/${e.type}/${e.id}`], facility: { osm: { tags: Object.fromEntries(Object.entries(t).filter(([k]) => /^(building|industrial|shop|craft|man_made|office|landuse|operator)/.test(k))) } },
    };
  });
  const created = rows.length ? (await db.deliveryLead.createMany({ data: rows as Prisma.DeliveryLeadCreateManyInput[], skipDuplicates: true })).count : 0;
  next.done = true;
  await db.deliveryProspectRun.update({ where: { id: run.id }, data: { cursor, discovered: { increment: created }, duplicates: { increment: cands.length - created } } });
  return { found: created, dup: cands.length - created, exhausted: false, label: `${seg.label} in ${next.city}` };
}

// ───────── Stages 2–6 ─────────
const SHIP = /\b(same[- ]day delivery|next[- ]day delivery|local delivery|we deliver|delivery service|free delivery|shipping|we ship|ships? (?:across|to|daily)|distribution cent(?:re|er)|warehouse|logistics|fleet|courier|freight|wholesale|dealers?|distributors?|B2B)\b/gi;
const ROLES: [RegExp, string][] = [[/logistics/i, "LOGISTICS"], [/operations/i, "OPERATIONS"], [/transportation|dispatch/i, "LOGISTICS"], [/supply chain/i, "LOGISTICS"], [/distribution/i, "LOGISTICS"], [/warehouse/i, "OPERATIONS"], [/procurement|purchasing|buyer/i, "PURCHASING"], [/owner|founder|president|ceo|general manager/i, "DECISION_MAKER"]];
const PERSON = /\b([A-Z][a-z]{1,15}(?: [A-Z]\.)? [A-Z][a-zA-Z'’-]{1,20})\s*[,–—|:-]?\s*((?:[A-Z][a-z]+ ){0,3}(?:Logistics|Operations|Transportation|Supply Chain|Distribution|Warehouse|Procurement|Purchasing) (?:Manager|Director|Lead|Supervisor|Coordinator|Specialist)|Owner|Founder|President|CEO|General Manager)\b/g;
const fact = (lead: DeliveryLead, field: string, value: string, url: string | null, kind = "VERIFIED") => ({ workspaceId: lead.workspaceId, leadId: lead.id, field, value: value.slice(0, 1000), kind, sourceUrl: url, onPage: Boolean(url), createdBy: "CLAUDE" });

async function advance(lead: DeliveryLead) {
  const site = lead.website ? (/^https?:/i.test(lead.website) ? lead.website : `https://${lead.website}`) : null;
  switch (lead.researchStage) {
    case "DISCOVERED": {
      let { lat, lng } = lead;
      if ((lat == null || lng == null) && lead.address) { try { const a = await resolveAreaWithOsm(`${lead.address}, ${lead.city}, ON`); lat = a.center.lat; lng = a.center.lng; } catch { /* keep unknown */ } }
      const home = site ? await page(site) : null;
      return { researchStage: "VERIFIED", lat, lng, ...(site && !home ? { researchError: "Website did not respond" } : {}) };
    }
    case "VERIFIED": {
      const home = site ? await page(site) : null;
      if (!home) return { researchStage: "BASIC" };
      const desc = home.html.match(/<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]+content=["']([^"']{20,400})/i)?.[1] ?? null;
      const contactUrl = new URL("/contact", home.url).toString();
      const contact = await page(contactUrl) ?? await page(new URL("/contact-us", home.url).toString());
      const all = `${home.html}\n${contact?.html ?? ""}`;
      const email = (all.match(/mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i)?.[1] ?? null)?.toLowerCase() ?? null;
      const phone = lead.phone ?? all.match(/tel:([+\d][\d\s().-]{7,})/i)?.[1]?.trim() ?? null;
      const hits = [...new Set(`${home.text} ${contact?.text ?? ""}`.match(SHIP) ?? [])].slice(0, 8);
      const facts = [...(desc ? [fact(lead, "description", desc, home.url)] : []), ...hits.map((h) => fact(lead, "shipping_evidence", h, home.url))];
      if (facts.length) await db.deliveryFact.createMany({ data: facts });
      const photos = [...all.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/gi)].map((m) => m[1]!).slice(0, 3).map((u) => ({ url: new URL(u, home.url).toString(), kind: "WEBSITE", source: home.url }));
      return { researchStage: "BASIC", products: desc, email: email && contact?.html.includes(email) ? email : lead.email, emailSourceUrl: email && contact?.html.includes(email) ? contact.url : lead.emailSourceUrl, phone, contactPageUrl: contact?.url ?? null, shipsProducts: hits.length >= 2 ? "YES" : "UNKNOWN", deliveryInfo: hits.length ? `Website mentions: ${hits.join(", ")}` : null, photos: photos as unknown as Prisma.InputJsonValue };
    }
    case "BASIC": {
      if (lead.lat == null || lead.lng == null) return { researchStage: "FACILITY", facility: { ...(lead.facility as object), note: "Location unknown — no footprint" } as Prisma.InputJsonValue };
      const d = await overpass<{ elements: OsmEl[] }>(`[out:json][timeout:25];(way(around:40,${lead.lat},${lead.lng})["building"];)->.b;.b out tags geom 3;way(around:1500,${lead.lat},${lead.lng})["highway"~"motorway|trunk|primary"]["name"];out tags 12;is_in(${lead.lat},${lead.lng})->.a;area.a["landuse"="industrial"];out tags 1;`);
      const bld = d.elements.find((e) => e.tags?.building && e.geometry);
      let area: number | null = null;
      if (bld?.geometry && bld.geometry.length > 2) {
        const R = 6371000, lat0 = (bld.geometry[0]!.lat * Math.PI) / 180;
        const pts = bld.geometry.map((p) => [((p.lon * Math.PI) / 180) * R * Math.cos(lat0), ((p.lat * Math.PI) / 180) * R]);
        area = Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p[0]! * q[1]! - q[0]! * p[1]!; }, 0) / 2);
      }
      const roads = [...new Set(d.elements.filter((e) => e.tags?.highway).map((e) => e.tags!.name!))].slice(0, 5);
      const ind = d.elements.find((e) => e.tags?.landuse === "industrial");
      return { researchStage: "FACILITY", facility: { ...(lead.facility as object), footprintM2: area ? Math.round(area) : null, buildingType: bld?.tags?.building ?? null, buildingLevels: bld?.tags?.["building:levels"] ?? null, roads, industrialArea: ind ? (ind.tags?.name ?? "Industrial zone") : null, streetView: "unavailable (no Google key configured)" } as Prisma.InputJsonValue };
    }
    case "FACILITY": {
      const base = site ? (await page(site))?.url : null;
      const people: { name: string; title: string; role: string; url: string }[] = [];
      if (base) for (const path of ["/about", "/about-us", "/team", "/our-team", "/leadership", "/contact"]) {
        const p = await page(new URL(path, base).toString());
        if (!p) continue;
        for (const m of p.text.matchAll(PERSON)) { const title = m[2]!; const role = ROLES.find(([r]) => r.test(title))?.[1] ?? "GENERAL"; if (!people.some((x) => x.name === m[1])) people.push({ name: m[1]!, title, role, url: p.url }); }
        if (people.length >= 4) break;
      }
      if (people.length) await db.deliveryContact.createMany({ data: people.slice(0, 6).map((x) => ({ workspaceId: lead.workspaceId, leadId: lead.id, name: x.name, title: x.title, role: x.role, sourceUrl: x.url })), skipDuplicates: true });
      return { researchStage: "PEOPLE" };
    }
    case "PEOPLE": {
      const [facts, contacts] = await Promise.all([db.deliveryFact.findMany({ where: { leadId: lead.id } }), db.deliveryContact.findMany({ where: { leadId: lead.id } })]);
      const ship = facts.filter((f) => f.field === "shipping_evidence").length;
      const fac = lead.facility as { footprintM2?: number | null; industrialArea?: string | null; roads?: string[] };
      const big = (fac.footprintM2 ?? 0) > 2000;
      const r = (n: number, why: string) => ({ points: n, reason: why });
      const inputs = [
        { factor: "shipments" as const, ...r(Math.min(20, ship * 5), ship ? `Website mentions ${ship} shipping/distribution term(s)` : "") },
        { factor: "geography" as const, ...r(15, `${lead.city} is in the GTA service area`) },
        { factor: "recurring" as const, ...r(ship >= 2 || big ? 10 : 4, big ? `Large facility (~${fac.footprintM2} m²)` : "Business type usually ships regularly") },
        { factor: "b2b" as const, ...r(8, `${lead.subcategory ?? lead.industry}: business customers`) },
        { factor: "b2c" as const, ...r(0, "") },
        { factor: "cargo" as const, ...r(6, "Typical goods fit boxes/cartons; confirm sizes") },
        { factor: "density" as const, ...r(fac.industrialArea ? 8 : 5, fac.industrialArea ? `In ${fac.industrialArea}` : "Urban GTA location") },
        { factor: "external" as const, ...r(0, "") },
        { factor: "decisionMaker" as const, ...r(contacts.some((x) => x.role !== "GENERAL") ? 5 : 0, contacts.length ? `Named on company website: ${contacts[0]!.name}` : "") },
        { factor: "commercial" as const, ...r(lead.website ? 4 : 2, lead.website ? "Has an active website" : "No website found") },
      ];
      const s = scoreLead(inputs, { shipsProducts: lead.shipsProducts as "YES", shipsSourced: ship > 0, customerType: "B2B", thirdPartyCouriers: "UNKNOWN", namedDecisionMaker: contacts.some((x) => x.name && x.role !== "GENERAL"), suitability: "CHECK", verifiedFacts: facts.length, sourceCount: new Set(facts.map((f) => f.sourceUrl)).size + 1 });
      const missing = [!lead.website && "Website", !lead.phone && "Phone", !lead.email && "Public email", !contacts.length && "Named logistics/operations contact", fac.footprintM2 == null && "Building footprint"].filter(Boolean);
      return { researchStage: "DONE", customerType: "B2B", score: s.score, scoreBreakdown: s.lines as unknown as Prisma.InputJsonValue, confidence: s.confidence, status: s.score >= 50 ? "QUALIFIED" : s.score < 35 ? "LOST" : "NEW", missingInfo: missing as string[], lastVerifiedAt: new Date(), suitability: "CHECK", suitabilityNotes: "Auto-researched: confirm package sizes and volumes on first call." };
    }
  }
  return null;
}

/** Facility stage for many leads with ONE Overpass request (the public server is rate-limited). */
async function facilityBatch(leads: DeliveryLead[]) {
  const pts = leads.filter((l) => l.lat != null && l.lng != null);
  const out = new Map<string, Prisma.InputJsonValue>();
  for (const l of leads) if (l.lat == null || l.lng == null) out.set(l.id, { ...(l.facility as object), note: "Location unknown — no footprint" });
  if (!pts.length) return out;
  const q = `[out:json][timeout:40];(${pts.map((l) => `way(around:40,${l.lat},${l.lng})["building"];`).join("")});out tags geom;(${pts.map((l) => `way(around:1500,${l.lat},${l.lng})["highway"~"motorway|trunk|primary"]["name"];`).join("")});out tags center;(${pts.map((l) => `way(around:300,${l.lat},${l.lng})["landuse"="industrial"];`).join("")});out tags center;`;
  const d = await overpass<{ elements: OsmEl[] }>(q);
  const cen = (e: OsmEl) => e.center ?? (e.geometry?.length ? { lat: e.geometry.reduce((s, p) => s + p.lat, 0) / e.geometry.length, lon: e.geometry.reduce((s, p) => s + p.lon, 0) / e.geometry.length } : null);
  const dist = (a: { lat: number; lon: number }, l: DeliveryLead) => Math.hypot(a.lat - l.lat!, (a.lon - l.lng!) * Math.cos((l.lat! * Math.PI) / 180)) * 111_000;
  for (const l of pts) {
    const near = (e: OsmEl, m: number) => { const c = cen(e); return c ? dist(c, l) <= m : false; };
    const bld = d.elements.filter((e) => e.tags?.building && e.geometry && near(e, 80)).sort((a, b) => dist(cen(a)!, l) - dist(cen(b)!, l))[0];
    let area: number | null = null;
    if (bld?.geometry && bld.geometry.length > 2) {
      const R = 6371000, lat0 = (bld.geometry[0]!.lat * Math.PI) / 180;
      const p = bld.geometry.map((g) => [((g.lon * Math.PI) / 180) * R * Math.cos(lat0), ((g.lat * Math.PI) / 180) * R]);
      area = Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0]! * b[1]! - b[0]! * a[1]!; }, 0) / 2);
    }
    const roads = [...new Set(d.elements.filter((e) => e.tags?.highway && near(e, 1800)).map((e) => e.tags!.name!))].slice(0, 5);
    const ind = d.elements.find((e) => e.tags?.landuse === "industrial" && near(e, 1500));
    out.set(l.id, { ...(l.facility as object), footprintM2: area ? Math.round(area) : null, buildingType: bld?.tags?.building ?? null, buildingLevels: bld?.tags?.["building:levels"] ?? null, roads, industrialArea: ind ? (ind.tags?.name ?? "Industrial zone") : null, streetView: "unavailable (no Google key configured)" });
  }
  return out;
}

const discoveryCooldown = new Map<string, number>();

/** One pipeline step, called repeatedly by the Live Research page while it's open. */
export async function tick(workspaceId: string) {
  const run = await db.deliveryProspectRun.findFirst({ where: { workspaceId, status: "RUNNING" }, orderBy: { startedAt: "desc" } });
  if (!run) return { run: null, events: [] as string[] };
  const events: string[] = [];
  const active = await db.deliveryLead.count({ where: { workspaceId, runId: run.id, researchStage: { notIn: ["DONE", "FAILED"] } } });
  const cool = discoveryCooldown.get(run.id) ?? 0;
  if (active < run.concurrency * 2 && Date.now() >= cool) {
    try { const d = await discover(run); if (d.exhausted && !active) { await db.deliveryProspectRun.update({ where: { id: run.id }, data: { status: "COMPLETED", finishedAt: new Date() } }); events.push("All targets searched — run complete"); } else if (!d.exhausted) events.push(`Discovered ${d.found} new (${d.dup} already known) — ${d.label}`); }
    catch (e) { discoveryCooldown.set(run.id, Date.now() + 30_000); events.push(`Discovery error: ${e instanceof Error ? e.message : "failed"} — retrying in 30 s`); }
  }
  const batch = await db.deliveryLead.findMany({ where: { workspaceId, runId: run.id, researchStage: { notIn: ["DONE", "FAILED"] } }, orderBy: { updatedAt: "asc" }, take: run.concurrency });
  const basic = batch.filter((l) => l.researchStage === "BASIC");
  let fac = new Map<string, Prisma.InputJsonValue>();
  if (basic.length) { try { fac = await facilityBatch(basic); } catch (e) { events.push(`Facility lookup: ${e instanceof Error ? e.message : "failed"} — will retry`); } }
  const results = await Promise.allSettled(batch.map(async (l) => {
    const patch = l.researchStage === "BASIC"
      ? (fac.has(l.id) ? { researchStage: "FACILITY", facility: fac.get(l.id)! } : null)
      : await Promise.race([advance(l), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("Stage timed out")), 25000))]);
    if (patch) await db.deliveryLead.update({ where: { id: l.id }, data: { ...(patch as Prisma.DeliveryLeadUpdateInput), researchAttempts: 0 } });
    return { l, patch };
  }));
  let completed = 0, qualified = 0, rejected = 0, failed = 0;
  for (const [i, r] of results.entries()) {
    const l = batch[i]!;
    if (r.status === "fulfilled") {
      const p = r.value.patch as { researchStage?: string; score?: number; status?: string } | null;
      if (p?.researchStage === "DONE") { completed++; if (p.status === "QUALIFIED") qualified++; if (p.status === "LOST") rejected++; events.push(`Saved ${l.name} — score ${p.score}`); }
    } else {
      const attempts = l.researchAttempts + 1;
      const dead = attempts >= 3;
      if (dead) failed++;
      await db.deliveryLead.update({ where: { id: l.id }, data: { researchAttempts: attempts, researchError: String(r.reason?.message ?? r.reason).slice(0, 300), ...(dead ? { researchStage: "FAILED" } : {}) } });
      events.push(`${l.name}: ${dead ? "failed after 3 tries" : "retrying"} (${String(r.reason?.message ?? r.reason).slice(0, 80)})`);
    }
  }
  await db.deliveryProspectRun.update({ where: { id: run.id }, data: { lastTickAt: new Date(), completed: { increment: completed }, qualified: { increment: qualified }, rejected: { increment: rejected }, failed: { increment: failed } } });
  return { run: run.id, events };
}

/** Live snapshot for the UI. */
export async function snapshot(workspaceId: string) {
  const run = await db.deliveryProspectRun.findFirst({ where: { workspaceId }, orderBy: { startedAt: "desc" } });
  if (!run) return { run: null, stages: {}, active: [], recent: [] };
  const [stages, active, recent] = await Promise.all([
    db.deliveryLead.groupBy({ by: ["researchStage"], where: { workspaceId, runId: run.id }, _count: true }),
    db.deliveryLead.findMany({ where: { workspaceId, runId: run.id, researchStage: { notIn: ["DONE", "FAILED"] } }, orderBy: { updatedAt: "desc" }, take: 8, include: { contacts: true, facts: { take: 6, orderBy: { createdAt: "desc" } } } }),
    db.deliveryLead.findMany({ where: { workspaceId, runId: run.id, researchStage: "DONE" }, orderBy: { updatedAt: "desc" }, take: 12, select: { id: true, name: true, city: true, score: true, status: true, subcategory: true, updatedAt: true } }),
  ]);
  const minutes = Math.max(1, (Date.now() - run.startedAt.getTime()) / 60000);
  return { run: { ...run, perMinute: Math.round((run.completed / minutes) * 10) / 10 }, stages: Object.fromEntries(stages.map((s) => [s.researchStage, s._count])), active, recent };
}
