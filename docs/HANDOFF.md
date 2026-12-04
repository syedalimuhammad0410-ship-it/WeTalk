# WebScout AI — handoff (state as of Dec 1, 2026)

Read this first if you are a new Claude session (for example one running on the owner's PC) picking up
WebScout AI or starting Delivery AI. The other files in `docs/` go deeper; this one says what exists,
how it runs, and what is in progress.

## 1. What it is and where it runs

- **WebScout AI**: lead generation + outreach SaaS for a small web agency (Ontario, Canada).
  Next.js 15 (App Router) + Prisma + PostgreSQL (Supabase). TypeScript, Tailwind.
- **Live**: Render web service (free plan, `render.yaml`), URL `https://webscout-ai-0yku.onrender.com`.
  Render auto-deploys from git branch **`ccr-61e46531-ctzwtv`** of the `WeTalk` GitHub repo
  (the repo's `main` branch is an unrelated older app, "WeTalk").
- **Database**: Supabase Postgres. Tables are owned by role `webscout_app`.
- **Background jobs**: an in-process runner (`JOB_RUNNER=inline`, `src/lib/server/jobs/runner.ts`)
  inside the Render server. Jobs live in the `Job` table and are claimed with `FOR UPDATE SKIP LOCKED`.
- A forgotten **Cloudflare Workers copy** ("webscout-ai", cron every minute) shares the same database with a
  different `APP_ENCRYPTION_KEY`. It used to grab jobs and fail every Gmail call. Since Nov 28 a server that
  can't decrypt the stored credentials refuses to run jobs (`canReadStoredSecrets()` in `runner.ts`).
  The owner should still delete that worker.

### Run it locally (owner's PC)

```bash
npm install
cp .env.example .env      # fill in values — never commit .env
npx prisma generate
npm run dev               # http://localhost:3000
```

**Important when pointing a local copy at the production database:**
- Set `JOB_RUNNER=external` (and don't start `npm run worker`), so the local copy never takes jobs from the
  live server — two runners with different keys break Gmail sending (see the Cloudflare note above).
- `APP_ENCRYPTION_KEY` must be the live one (Render → Environment) or stored Gmail/API credentials won't
  decrypt. Prefer a separate local database for development.

### Working from the owner's PC (current setup, Nov 30 2026)

WebScout is now controlled from the owner's PC (`C:\Users\syeda\New folder\WebScout AI`), not from cloud sessions.
- Workflow: change → commit → `git push origin ccr-61e46531-ctzwtv` → Render auto-deploys →
  check `https://webscout-ai-0yku.onrender.com/api/ping`: its `commit` must equal `git rev-parse --short HEAD`.
  The owner doesn't want the app run on localhost for them.
- Local tooling only (tests, migration SQL): a portable PostgreSQL 17 in `..\local-db` (`start-db.bat`,
  user/password `webscout`, port 5432, UTF-8, databases `webscout`, `webscout_test`, `webscout_shadow`).
  The local `.env` points at it with a local-only `APP_ENCRYPTION_KEY`; it never touches the live database.

### Database migrations

`prisma/migrations/*`. Locally: `npx prisma migrate deploy`. In production they were applied through the
Supabase SQL editor inside `BEGIN; SET LOCAL ROLE webscout_app; …; RESET ROLE;` followed by an insert into
`_prisma_migrations` (id, checksum = sha256 of `migration.sql`, finished_at, migration_name, applied_steps_count 1).
Generate SQL with `npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url <local shadow db> --script`.

### Tests

`npm test` (vitest, needs a local Postgres: see `docs/TESTING.md`), `npm run typecheck`, `npm run lint`,
`npx next build`. 163 tests passed at handoff.

## 2. Main features and where the code is

| Feature | Pages | Server code |
|---|---|---|
| Leads CRM, lead profiles, statuses | `src/app/(app)/leads` | `src/lib/server/leads.ts` |
| Business Finder (Google Places + OpenStreetMap, map tiling, 30-day "don't re-search") | `discover` | `src/lib/server/discovery/*` |
| AutoProspect (find → public emails → audits → drafts) | `autoprospect` | `src/lib/server/automation/autoprospect.ts` |
| Contact discovery + CASL eligibility (ELIGIBLE / NEEDS_REVIEW / INELIGIBLE) | lead page | `src/lib/server/contacts/*` |
| **Claude Command Centre** (task-ID bridge to the owner's own Claude) | `claude` | `src/lib/server/claude/*`, `/api/mcp/[token]` |
| Emails page: send runs (live window), Replies, **Schedule** | `emails` | `src/lib/server/email/runs.ts`, `replies.ts`, `schedule.ts` |
| Gmail / Postmark / Sandbox sending, inbox sync, threading | Settings → Email, Inbox | `src/lib/server/email/*` |
| Multiple sending inboxes (up to 5 Gmail, rotation, per-inbox caps) | Settings → Email | `src/lib/server/email/inboxes.ts` |
| Follow-ups (automatic, day 4 and 10) | `follow-ups` | `src/lib/server/followups.ts` |
| Search History (every search, replay video/photo, CSV) | `history` | `src/lib/server/history.ts` |
| Website audits, prompts, templates, campaigns, analytics | respective pages | respective modules |

## 3. The Claude task-ID connection (keep this exact workflow)

Documented in `docs/CLAUDE_CONNECTION.md`. In short:
1. Owner creates a connection once (WebScout → Claude → Connect Claude). It gives a secret link
   `https://…/api/mcp/<token>`; only `sha256(token)` is stored (`ClaudeConnection`). The owner adds it to
   their Claude as a custom connector ("WebScout AI"), so their own Claude plan does the work (no API key).
2. Owner starts a task in WebScout (`ClaudeTask`: type, params, status, stats, events). Its **short ID** is
   the last 6 characters of the task id.
3. In Claude: "Run my WebScout task `<short id>`". Claude calls `get_next_task(task_id)` and gets a full
   brief (`taskBrief()` in `src/lib/server/claude/tasks.ts`).
4. Claude reports through MCP tools (`src/lib/server/claude/mcp.ts`): `report_progress`,
   `submit_businesses`, `submit_contacts`, `submit_facts`, `create_email_draft`, `search_leads`, `get_lead`,
   `report_error`, `complete_task`. Every result is validated server-side (`results.ts`): contact rules,
   emails confirmed on the business's own page, small-business check, duplicates, sources.
5. The task's live page (`/claude/live/<id>`) shows the map + event feed while Claude works.

Task types today: `FIND_LEADS`, `RESEARCH_LEADS` (`CreateTaskInput`). New task types are added by extending
that union, `taskBrief()`, and (if needed) new MCP tools.

## 4. Email integration

- `EmailAccount` rows per workspace (Gmail via Google OAuth, Postmark token, or Sandbox). Tokens are
  encrypted with `APP_ENCRYPTION_KEY` (AES-256-GCM).
- **`sendEmail()` (`src/lib/server/email/send.ts`) is the only send path**: CASL checks (eligibility,
  suppression list, do-not-contact), workspace limits, per-inbox caps (`inboxes.ts`), footer with mailing
  address + unsubscribe link, threading, lead status → CONTACTED, follow-up scheduling.
- Inbox sync (`EMAIL_SYNC` job) reads replies for every connected Gmail; replies are classified and listed
  under Emails → Replies.
- Google OAuth app is in **Testing** mode: only Gmail addresses added as test users can connect, and
  connections expire after 7 days. Publishing the app (Google Cloud → Google Auth Platform → Audience →
  Publish app) removes both limits.

## 5. Live operational state at handoff

- **Daily schedule ON** (Emails → Schedule): 80 cleared leads a day, 9:30 AM–4:30 PM Toronto, spread
  evenly; leftovers carry over; when fewer than a day's worth of cleared leads remain, a 30-minute
  AutoProspect search (7 GTA cities × 25 business types, max 40 data requests) finds more.
- **3 Gmail inboxes** connected: main (cap 40/day) + two new ones (cap 20/day for warm-up — raise to 40 after
  about a week, then set the schedule to 120/day).
- Automatic follow-ups are on; they share the per-inbox caps.

## 6. Owner's preferences

- Prefers speed; tests should be quick and targeted; always deploy after changes.
- Commit trailers used so far: `Co-Authored-By` + `Claude-Session` lines.
- Never put model identifiers or secrets in code or commits.
- **Delivery AI placement (decided Nov 30 2026)**: the owner said any placement is fine as long as the
  software follows their full specification. Delivery AI is therefore built in this codebase as a separate app
  (own `/delivery` route tree, layout, sidebar, `Delivery*` tables) and deploys with WebScout on the same push.

## 7. Delivery AI — status

Spec: `docs/DELIVERY_AI_SPEC.md` (summary + the owner's WhatsApp addendum). Architecture as built:
- **Pages**: `src/app/delivery/*` with its own shell (`src/components/delivery/delivery-shell.tsx`), light theme
  with teal accent. Nav and not-yet-built pages: `src/lib/delivery/nav.ts` (honest "not built yet, phase N"
  pages via `src/app/delivery/[...section]`). Live at `https://webscout-ai-0yku.onrender.com/delivery`.
- **App switcher** in both sidebars (`src/components/shell/app-switcher.tsx`) → `/api/apps/switch?to=…`.
  Same URL today, so the login cookie is shared. For a separate Delivery URL later: create a second Render
  service from the same branch with `APP_HOME=delivery` (root opens Delivery AI) and the same `DATABASE_URL`
  and `APP_ENCRYPTION_KEY`; set `DELIVERY_APP_URL` / `WEBSCOUT_APP_URL` on both. The switcher then carries the
  login with a one-time 60-second token (`AppHandoff`, `src/lib/server/delivery/apps.ts`, `/api/apps/handoff`).
- **Linked workspace**: `DeliveryWorkspace` (1:1 with the WebScout workspace: same members, same Gmail accounts,
  same Claude connection). Courier data only in `DeliveryLead` / `DeliveryContact` / `DeliveryFact`.
- **Claude bridge**: task type `DELIVERY_LEADS` on the same `ClaudeTask` table and MCP connector
  (`createTask`/`taskBrief` in `claude/tasks.ts`; brief + validation in `src/lib/server/delivery/leads.ts`).
  MCP tools `submit_delivery_leads`, `search_delivery_leads`. WebScout's Command Centre hides `DELIVERY_*`
  tasks; Delivery task pages are `/delivery/tasks/<id>`. Unclaimed Delivery tasks expire after 14 days.
- **Scoring**: `src/lib/delivery/scoring.ts` (10 factors = 100; server caps unsupported points).
  Industry library: `src/lib/delivery/industries.ts` (full list from the spec + cargo/regulatory checks).
- **Tests**: `tests/integration/delivery-leads.test.ts`.

- **Sales prep (phase 5)**: task type `DELIVERY_SALES` (MCP `submit_delivery_estimate`, `submit_sales_materials`;
  code in `src/lib/server/delivery/sales.ts`). Estimator `src/lib/delivery/estimator.ts`: Claude sends labelled
  volume ranges; routes, labour, vehicles, costs, prices and profit are calculated from the owner's costs
  (Delivery → Settings) and shown only when every required cost is set. Emails/follow-ups/phone scripts are
  drafts (no prices allowed); the owner edits, approves and clicks Send. Sending calls `sendEmail()` with
  `businessId: null` (suppression, CASL-ineligible block, unsubscribe footer, inbox rotation/caps, threading
  all apply; replies show in WebScout's Inbox) plus Delivery rules: verified address only, CASL basis
  confirmation, one first email, follow-ups in order after their wait and only if no reply.
  Claude never overwrites what the owner edited or approved.
- **Tests**: `tests/integration/delivery-sales.test.ts`.

- **Clients & contracts (phase 6)**: `src/lib/server/delivery/contracts.ts`, pages under
  `src/app/delivery/operations/{clients,contracts,documents}`. Lead → client is an explicit "Convert to client"
  (copies details + contacts). Contract status is derived, never stored (`src/lib/delivery/contracts.ts`):
  awaiting approval → upcoming → active (approved and started) → expired; cancelled. Approving is a binding
  step (confirm dialog, owner/admin only); editing value/dates/terms of an approved contract sends it back for
  approval. Renewal drafts a new contract from the day after the end. Approved contracts can't be deleted
  (cancel instead). Documents (PDF/image/Word/text, 5 MB each, 100 MB per workspace) are stored in
  `DeliveryDocument.data`. Start/renewal/end reminders become `DELIVERY_REMINDER` notifications when Delivery
  AI is opened (`syncContractReminders`, once per date). Contracts page: MRR, upcoming value, 12-month forecast
  (estimate), drivers/vehicles needed. Tests: `tests/integration/delivery-contracts.test.ts`.

Phases 1–6 done; live DB has migrations `…_delivery_ai_leads`, `…_delivery_ai_sales`, `…_delivery_ai_contracts`.
**Phase 7 done (Dec 1 2026)** — analytics and finances. Engine `src/lib/delivery/finance.ts` (invoice states
DRAFT/OPEN/PARTIAL/PAID/OVERDUE/VOID; invoiced (accrual, ex-tax) kept apart from received (cash); gross profit =
invoiced − direct costs (payroll, fuel, maintenance); net operating profit = invoiced − all expenses). Tables
`DeliveryInvoice` / `DeliveryPayment` / `DeliveryExpense` (live). Server `src/lib/server/delivery/finance.ts`
(issue/void/payment are confirmed, owner/admin only; issued invoices are voided not deleted; payments capped at
the balance) and `analytics.ts` (overview metrics, overdue-invoice reminders when Delivery AI is opened). Pages
`src/app/delivery/analytics/*`: overview, finances (invoices, payments, expenses), revenue (chart: invoiced vs
received), expenses (by category), reports (month/quarter/year + CSV at `/api/delivery/reports?g=`), client
performance, forecasts (contract revenue + 3-month average costs; labelled estimates). Chart component
`src/components/delivery/bar-chart.tsx` (dataviz reference palette slots 1–2). Employees/vehicles/jobs metrics
say "phase 8 / 10". Tests: `tests/unit/delivery-finance.test.ts`, `tests/integration/delivery-finance.test.ts`.
- **Look (Dec 1 2026)**: owner asked for a WebScout-like white / black / orange look. `.delivery-theme` in
  `globals.css` switches `--accent` to orange only while a Delivery page is open; black sidebar, breadcrumb
  header with orange line (`src/components/delivery/delivery-shell.tsx`). Use orange (not teal) for Delivery UI.

**Phase 8 done (Dec 1 2026)**: tables `DeliveryEmployee`, `DeliveryVehicle`, `DeliveryMaintenance`,
`DeliveryAvailability`, `DeliveryShift` (live). Server `src/lib/server/delivery/operations.ts` (shifts saved
only without conflicts or after "Schedule anyway"; accepted conflicts stored in `overrides`; pay changes need
confirmation, owner/admin; maintenance can create a MAINTENANCE expense; people/vehicles with upcoming shifts
can't be deleted). One API `POST /api/delivery/operations` (action union). Pages
`/delivery/operations/{employees,vehicles,scheduling}`; conflict engine `src/lib/delivery/scheduling.ts`.
Tests: `tests/unit/delivery-scheduling.test.ts`, `tests/integration/delivery-operations.test.ts`.
Not done yet: maintenance-history UI (server `addMaintenance` exists, no form), employee documents,
communication history, attendance/performance, overview employee/vehicle counts, insurance/maintenance
reminders as notifications, drag-and-drop schedule editing.
Then phase 9 (communications via the owner's Claude computer-use WhatsApp, see the spec addendum).

## 8. Delivery AI platform rebuild (Dec 3 2026)

Owner asked for every business function as its own page and route on a full-width, enterprise-style layout.
Live routes (each its own page, `src/app/delivery/...`): `/delivery` (Workspace › Business Overview command
centre), `/delivery/leads` (CRM: pipeline drag-and-drop, table, follow-ups, manual leads, salesperson, convert
to client) + `/leads/[id]`, `/leads/new`; Analytics `/delivery/analytics/{overview,finances,revenue,expenses,
reports,clients,forecasts}`; Operations `/delivery/operations/{contracts,clients,employees,vehicles,scheduling,
tasks,communications,documents}` with profiles `clients/[id]`, `employees/[id]`, `vehicles/[id]`,
`contracts/[id]`; `/delivery/tracking`; `/delivery/assistant`; `/delivery/settings`; `/delivery/search`.
Shell `src/components/delivery/delivery-shell.tsx` (groups in `src/lib/delivery/nav.ts`); page kit
`src/components/delivery/ui.tsx` (DPage, Kpi, Panel). Migration `20261203010000_delivery_ai_platform` (live).
Server: `crm.ts` (leads), `work.ts` (tasks, messages, jobs), `claude-work.ts` (DELIVERY_MESSAGE and
DELIVERY_ASSISTANT task types; MCP `record_employee_message`, `get_delivery_data`, `create_operational_task`),
`command-centre.ts`. One API `POST /api/delivery/work` for tasks/messages/jobs/assistant.
Not done: live GPS (manual locations only, labelled), automatic WhatsApp inbound without a Claude task (replies
arrive when Claude reports them or are logged by hand), employee attendance/performance records beyond
delivery stats, drag-and-drop schedule editing, invoice "Create" quick action doesn't pre-open the dialog.

## 9. Autonomous prospecting (Dec 3 2026) — see docs/DELIVERY_PROSPECTING_PLAN.md
Owner choices: free sources only (no Google/Street View spend), research runs while the Live Research page is open
(Render free plan sleeps), rule-based extraction + the owner's Claude for deeper research (no Gemini).
Live: `/delivery/prospecting` (targeting + history), `/delivery/prospecting/live` (dark animated command
centre; the page calls POST `/api/delivery/prospecting` {action:"tick"} every ~1.5 s), `/delivery/integrations`,
facility panel on `/delivery/leads/[id]`. Engine: `src/lib/server/delivery/prospecting.ts` (stages stored on
`DeliveryLead.researchStage`; `DeliveryProspectRun` counters; batched Overpass with 3 mirrors; 6 h page cache).
Measured locally (Dec 3): 11 Mississauga packaging companies discovered, 9 fully researched in ~4 min — bottleneck
is the public Overpass server (~30–40 s/query). Network smoke test: `RUN_NETWORK_TESTS=1 npx vitest run
tests/integration/delivery-prospecting-live.test.ts`.
Next: (1) many OSM records lack a website → add a website-finding step (owner's Claude/Chrome task per batch,
or a search API if the owner approves one); (2) logos (favicon/og:image) and a richer people extractor
(LinkedIn only via the owner's Claude — never scraped); (3) Google Places/Street View behind a daily cap if the
owner adds a working key; (4) always-on runs if Render is upgraded (move tick into the job runner).
