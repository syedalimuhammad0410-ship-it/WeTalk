# WebScout AI

Lead generation + outreach SaaS (Next.js 15, Prisma, PostgreSQL). Before doing anything, read:

1. `docs/HANDOFF.md` — what exists, how it runs and deploys, live state, the owner's preferences.
2. `docs/DELIVERY_AI_SPEC.md` — the next project (Delivery AI), its rules and the proposed architecture.
3. `docs/CLAUDE_CONNECTION.md` — the task-ID bridge to the owner's own Claude. Never replace it with a
   Claude API integration.

Rules that matter most:
- Don't break existing WebScout features, its Claude task-ID workflow or its email setup.
- If this copy points at the production database, keep `JOB_RUNNER=external` so it never takes background jobs
  from the live server.
- No secrets, model identifiers or personal details in code or commits.
- Delivery AI lives in this codebase (owner's decision, Nov 30 2026) as a separate app: its own `/delivery`
  route tree, layout, navigation and `Delivery*` tables. Never mix its data into WebScout's tables or pages.
