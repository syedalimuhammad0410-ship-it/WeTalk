# Delivery AI — autonomous prospecting platform: audit and plan (Dec 3 2026)

## Audit — why Delivery lead generation is slow today
1. **All research runs through the owner's Claude, one company at a time** (`DELIVERY_LEADS` task-ID bridge,
   `src/lib/server/delivery/leads.ts`). An LLM browses serially and only saves after full research; nothing runs
   unless a Claude chat is open.
2. **Claude caches connector tool lists** — new Delivery tools were invisible to older chats (worked around in
   `mcp.ts` `routeForCachedClients`).
3. **Google Places key on the live site is in ERROR** (`IntegrationCredential.GOOGLE_PLACES`), so discovery uses
   OpenStreetMap only (68 requests on Dec 3). No Street View, no Places photos, no Mapbox token.
4. **Render free plan sleeps after ~15 min idle** — the in-process job runner (`jobs/runner.ts`, CONCURRENCY = 2)
   stops with it, so "continuous" discovery can't run unattended on the free plan.
5. Contact/email checks fetch pages serially per submission; no shared page cache across leads.

## What already exists and will be reused
- Discovery providers (Google Places + OSM Overpass, map tiling, 30-day re-search memory): `src/lib/server/discovery/*`.
- Persistent job queue (`Job` table, `FOR UPDATE SKIP LOCKED`, retries, stale recovery): `src/lib/server/jobs/*`.
- Public-email discovery + CASL checks: `src/lib/server/contacts/discover.ts`.
- Free 3D maps (MapLibre + OpenFreeMap building extrusions): `src/components/map/live-map.tsx`.
- Delivery lead model, scoring, dedupe (`DeliveryLead`, `scoring.ts`), lead profile and CRM pages.

## Pipeline (server-side, parallel, progressive)
`PROSPECT_DISCOVER` job per (city × industry tile) → candidates → **dedupe before research** (name+city key,
domain, address) → save a preliminary lead immediately → independent stage jobs per lead, many leads in
different stages at once:
1. Discover (OSM Overpass; Google Places when a working key and spend cap exist)
2. Verify identity/address (geocode; website reachable)
3. Basic info (website crawl: description, phone, public email, shipping/distribution evidence) — shared page cache
4. Facility imagery (company-site photos labelled as such; Google Street View/Places photos only with key;
   OSM building footprint + 3D model clearly labelled "approximate 3D model")
5. Decision-makers (team/about/contact pages: names + logistics-type titles found on the company's own site,
   each with source URL and "found on company website" status; deeper research via the owner's Claude/Chrome
   by task ID). Never guessed, no private contact details.
6. Score (rules from evidence; estimates labelled) 7. Save/update → next.
Stage concurrency configurable; retries with backoff; throughput metrics from real job/lead counts.

## Pages (separate routes)
`/delivery/prospecting` (discovery + targeting controls), `/delivery/prospecting/live` (animated research
command centre), `/delivery/leads` (saved leads, exists), `/delivery/leads/[id]` (profile: photos, map, 3D,
people, sources, score), `/delivery/prospecting/history` (runs), `/delivery/integrations` (status, missing keys,
usage, setup). Dark "command centre" styling for the prospecting pages.

## Decisions needed from the owner
- Fix/replace the Google key and set a daily spend cap for Places + Street View (paid), or stay free (OSM only).
- Keep Render free (sleeps) or upgrade to an always-on instance for continuous discovery.
- Allow the existing Gemini key for fast server-side extraction, or keep all AI work on the owner's Claude.
