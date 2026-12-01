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
- **Delivery AI must not be built into the `WeTalk` repo**: the owner wants WebScout AI and Delivery AI kept
  in their own folder on their PC (and, for hosting, their own private repository).

## 7. Next: Delivery AI

The owner's full specification is summarised in `docs/DELIVERY_AI_SPEC.md`, with the proposed architecture
and build phases. Start with Phase 1–3 there (inspect, preserve the bridge, shell + app switcher).
