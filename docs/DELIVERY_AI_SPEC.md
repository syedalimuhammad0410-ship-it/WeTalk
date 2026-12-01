# Delivery AI — specification summary and proposed architecture

Delivery AI is a second, separate application for running a courier / delivery business. It must work as
one connected ecosystem with WebScout AI. This is a condensed but complete summary of the owner's
specification; when in doubt, ask the owner for the full original text.

## Non-negotiable rules

1. Inspect before modifying; never assume how existing code works.
2. Preserve every WebScout AI feature, its URL, its data, its email setup and its **Claude task-ID workflow**.
3. **No Claude API integration and no new API key**: Delivery AI uses the same task-ID bridge
   (owner starts a task → unique ID → owner gives the ID to their local Claude → Claude fetches the brief
   through the WebScout MCP connector → works → writes results back → live progress in the app).
4. Two separately reachable apps (own URL, navigation, pages, data) with an app switcher, shared login
   where possible, and a documented, secure integration layer. Courier leads never mix with WebScout leads.
5. Reuse the Gmail accounts already connected to WebScout; no second email connection. CASL compliance
   (consent basis, mailing address, working unsubscribe, suppression) for every message.
6. No fabricated data anywhere: research facts must be marked verified / customer-provided / assumption /
   AI estimate, with sources. No fake live tracking. Demo data only when clearly labelled.
7. Every button works, every form saves, every metric comes from real records. Test each phase before
   moving on; report blockers instead of silent workarounds. Audit-log every change.
8. Confirmation required for: deleting important records, payroll changes, financial transactions,
   binding contracts, and sending external messages (unless that workflow was explicitly authorised).
9. (Superseded Nov 30 2026) Placement is free as long as the spec is followed; Delivery AI now lives in this
   codebase as a separate app — see `docs/HANDOFF.md` §7.

## Navigation (persistent sidebar, each feature on its own page)

1. **Delivery Leads**
2. **Delivery Analytics**: Business overview · Finances · Revenue · Expenses · Profit & reports ·
   Client financial performance · Forecasts
3. **Delivery Operations**: Contracts · Clients · Employees · Vehicles · Scheduling ·
   Employee communications · Operational tasks · Business documents
4. **Delivery Tracking** (own page)
5. **Universal AI Assistant**, available on every page, aware of both apps.

## Delivery Leads (courier-specific prospecting)

- Search form: industries + subcategories (multi-select, searchable library), locations, radius,
  number of leads, minimum score, delivery requirements (B2B, B2C, same-day, scheduled routes, recurring),
  cargo categories, custom instructions.
- Industry library (expandable, searchable): Automotive · Industrial · Construction · Wholesale &
  distribution · Printing & packaging · Medical & dental (non-prescription) · Food service ·
  E-commerce & fulfilment · Electronics · Furniture & interiors · Agriculture · Textiles & apparel ·
  Hospitality · Janitorial & cleaning · Aerospace & marine · Education & institutions · Additional
  (signage, events, lab, optical, pool, sporting, fitness, security, fire protection, water treatment,
  waste/recycling, retail display, packaging machinery, industrial chemicals subject to regulation …).
  Apply cargo, regulatory, insurance, package-size and feasibility checks.
- Research per company (24 points): name, website, main address, verifiable warehouses, industry,
  products, ships products?, serves target region?, B2B/B2C, evidence of recurring deliveries, own fleet,
  third-party couriers, public delivery info, number of locations, decision-maker / operations / logistics /
  purchasing contacts where public, public email, phone, contact page, profile pages, **source links**.
- Qualification score 0–100 with breakdown (shipment evidence, geography, recurring potential, B2B/B2C,
  cargo fit, route density, external-delivery evidence, identifiable decision-maker, commercial fit),
  research confidence, supporting evidence, missing info, recommended qualification questions.
  No duplicate companies or contacts.

## Contract opportunity estimator

Per qualified prospect: deliveries per day/week/month (ranges when evidence is thin), routes, distance,
labour, vehicles, fuel/operating costs, insurance allocation, other costs, suggested monthly price, opening
quote, gross contribution, operating profit (only when cost data exists). Label every number as verified /
customer-provided / assumption / estimate and show the calculation. Pricing models: minimum monthly value,
dedicated route, per stop, per delivery, waiting time, extra stops, distance, delivery windows,
size/weight, special handling, surcharges. Uses the owner's configurable real costs and target margins;
never shows a contract as profitable by leaving costs out.

## Sales preparation

Per prospect: personalised email (subject, intro, service, proposition, suggested arrangement, meeting ask,
closing) + follow-up sequence; a company-specific phone script (who to ask for, number, opener, reason,
services, questions on current shipping / volume / area / providers / frequency / problems, objection
handling, meeting ask, next action). Editable, approvable, copyable. Sending through WebScout's existing
email integration only when explicitly authorised; reply detection, follow-up tracking, contact history,
status, opt-outs and suppression.

## Operations and analytics

- **Contracts**: totals, active / upcoming / expired / cancelled, monthly recurring value, dates, renewals,
  payment terms, assigned drivers and vehicles, requirements, locations, documents, client contacts.
  Detailed profile; many employees, vehicles, routes and schedules per contract; create, edit, renew,
  status changes, documents, reminders, revenue forecast, staffing needs. Lead → client → contract without
  re-typing. A contract is active only when its start date and approval conditions are met.
- **Analytics overview**: leads, qualified, contacted, interested, active clients, active / upcoming
  contracts, MRR, revenue received, outstanding invoices, expenses, estimated operating profit, employees
  (available), vehicles (available), active jobs, alerts.
- **Finances**: revenue, invoices, payments, outstanding, payroll, fuel, insurance, maintenance, equipment,
  software, admin, other; gross vs net operating profit; cash flow; monthly / quarterly / annual reports.
  Invoiced ≠ received. Not a full accounting/tax system unless proper controls are built.
- **Forecasts** (clearly estimates): contract revenue, payroll, vehicle costs, expenses, profit, staffing and
  vehicle needs.
- **Employees** (private records): contact, position, status, start date, pay rate, schedule, availability,
  assignments, licence, insurance, qualifications, documents, communications, performance, attendance.
- **Vehicles**: id, registration, type, capacity, driver, contracts, insurance + expiry, maintenance history
  and upcoming, fuel costs, availability, status.
- **Scheduling** (visual): assign people / vehicles to contracts, create / edit schedules, detect shortages,
  overlaps, unavailable vehicles, availability conflicts; plan routes; never assign silently into a conflict.

## Employee communications and computer use

- Assistant can be told e.g. "Open WhatsApp and ask Driver 001 if they're free Monday morning": find the
  employee, use the owner's **existing local Claude computer use** (WhatsApp Web or app) to send only when
  authorised, read and report replies when the environment allows, log everything, ask the owner for
  management decisions. Never bypass WhatsApp security, never read unrelated chats, never claim background
  execution or real-time receipt that hasn't been tested. Phone: click-to-call only; never claim a call was
  made without confirmation.
- Communications page: per employee platform, status, latest message, last activity, assigned task,
  waiting-for-reply, needs-owner flags; live conversation panel; in-app notifications.

## Delivery Tracking

Interactive map now (vehicles, drivers, pickups, drop-offs, planned route lines, statuses, contract,
history) with filters (vehicle, driver, contract, date, status). Statuses: planned, assigned, ready for
pickup, picked up, in transit, delivered, failed, cancelled. Distinguish planned route / last manual update /
actual GPS / confirmed status. Manual routes and labelled demo data first; architecture ready for GPS later.
Driver delay reports become notifications tied to the route and contract.

## Universal assistant and alerts

- Works across both apps: start tasks, read, create, edit, delete (with confirmation), search, report,
  prepare and (when authorised) send messages, navigate, run multi-step workflows. Never fake success.
- Notification centre: staffing, contract start dates, unpaid invoices, vehicle maintenance, employee
  requests, route delays, lead replies — dated, sourced, linked, prioritised, dismissible, visible to the
  assistant.

## Data model (core entities)

Users · applications · leads · lead research · contacts · clients · contracts · contract documents ·
employees · availability · communications · vehicles · maintenance · schedules · routes · deliveries (stops) ·
invoices · payments · expenses · financial reports · notifications · AI tasks · AI task results · audit logs.
Lead → client; client → many contracts; contract → many employees, vehicles, routes; route → many stops;
invoices tied to client + contract. Transactions for multi-record changes; no duplicates.

## Proposed architecture (to confirm with the owner)

- **Same login, separate data**: Delivery AI gets its own workspace linked to the owner's WebScout workspace
  (e.g. `Workspace.app = "delivery"`, `parentWorkspaceId`). Everything in it is isolated from WebScout by
  the existing workspace boundary, so courier leads can reuse WebScout's proven Business / Contact /
  CASL / email machinery without mixing into WebScout lists.
- **Email**: the Delivery workspace sends through the parent workspace's Gmail accounts (no new
  connection); per-inbox caps count per account across both apps; replies are matched to their conversation
  by thread, whichever app sent the first message.
- **Claude bridge**: the same connection serves tasks from both linked workspaces. New task types such as
  `DELIVERY_LEADS` (research + qualification), `DELIVERY_SALES` (emails + phone scripts),
  `DELIVERY_OPS` (admin) and `DELIVERY_MESSAGE` (computer-use messaging), plus new MCP tools for courier
  research, sales materials and operations records.
- **Separate site**: Delivery AI's pages live in their own route tree with their own layout and look; a second
  deployment (same code, `APP_HOME=delivery`, same database and the same `APP_ENCRYPTION_KEY`) gives it its
  own URL. Switching apps passes the login with a short-lived one-time token.

## Build phases

1. Inspect WebScout and document it (done: `docs/HANDOFF.md`, `docs/ARCHITECTURE.md`).
2. Confirm the bridge, email and auth reuse points.
3. App shell, app switcher, linked workspace, login handoff.
4. Delivery Leads: industry library, search, Claude task type + MCP tools, research records, scoring.
5. Estimator + sales materials + outreach through the existing email path.
6. Clients and contracts (lead → client → contract).
7. Analytics and finances (costs, invoices, payments, expenses, reports, forecasts).
8. Employees, vehicles, scheduling with conflict checks.
9. Employee communications via local Claude computer use.
10. Tracking map (manual routes, labelled demo data).
11. Universal assistant across both apps; notification centre.
12. End-to-end tests of both apps (WebScout regressions first).

## Owner's additions (from the full original text, Nov 30 2026)

- Task statuses shown to the owner: Created · Awaiting Claude connection · Connected · Running · Waiting for
  approval · Completed · Failed · Cancelled. Every task: unique ID, type, times, requested actions, progress,
  results, errors, audit history; copy-ID button. Task IDs are unpredictable, workspace-scoped, expire, and are
  never login credentials (the connector token is).
- Task types to support over time: lead research, lead qualification, email prep, phone scripts, contract
  opportunity analysis, business research, employee admin, financial reporting, scheduling, operations,
  tracking admin, cross-application tasks.
- Before implementing, the owner asked for: a summary of WebScout's architecture, how the random-ID connection
  works, how email is configured, what is reusable, limitations, and the proposed architecture
  (`docs/HANDOFF.md`, `docs/ARCHITECTURE.md`, `docs/CLAUDE_CONNECTION.md` and §7 of the handoff cover these).
- UI: professional logistics software, not excessively dark or futuristic; loading / empty / error states;
  interactive charts; persistent assistant access.
- **WhatsApp live conversations (addendum)**: reuse the owner's existing Claude computer-use WhatsApp session
  (no second integration). Detect incoming messages via that session, match them to employees by verified
  contact identifiers, show WhatsApp-style toasts (photo, name, logo, preview, time, unread) on every Delivery
  page; clicking opens the conversation. Conversation panel with history, statuses, current handler, input and
  AI controls. Modes: (1) Claude handles (drafts, sends when authorised, escalates), (2) human takeover (pauses
  Claude until control is returned explicitly), (3) management approval (approve / edit / reject Claude's
  recommendation; never decide schedule, pay or leave alone). Read state, unread counts, multiple
  conversations, no duplicate toasts, ordered history, preferences, connection status, "Claude is handling"
  indicator. Never fake background operation or live connectivity; report disconnects; never bypass WhatsApp
  security or read unrelated chats.
