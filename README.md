# Pedia Clinic Platform

A clinic app for private pediatric clinics in the Philippines, centred on vaccines, growth and parents. Working name; see `docs/DECISIONS.md`.

**Status:** M1 is done: sign-in with two-step codes, clinics, staff invites and roles, doctor profiles and the audit log. Patient registration, guardians, siblings and search are in (M2). Use **fake patient data only** until the pilot is approved.

## Read first

| File | What it's for |
|---|---|
| `CLAUDE.md` | Standing rules: stack, privacy rules, how to work |
| `docs/PRD.md` | What the product does and the MVP feature list |
| `docs/ARCHITECTURE.md` | Stack, data model, security and privacy design |
| `docs/ROADMAP.md` | Milestones M0–M9 as checklists |
| `docs/CLINICAL_DATA.md` | Rules for clinical reference data (needs pediatrician sign-off) |
| `docs/DECISIONS.md` | Decisions on open questions and what still needs sign-off |
| `STARTER_PACK.md` | The original starter-pack notes |

## How to run locally

You need Node.js 22 or newer, pnpm 10, and Docker Desktop (for the local Supabase database).

```bash
pnpm install
pnpm db:start                  # starts local Supabase and applies migrations
pnpm env:local                 # writes .env.local with the local API URL and publishable key
pnpm dev                       # http://localhost:3000
```

## Try it with a fake demo clinic

```
pnpm db:start && pnpm env:local && pnpm db:seed
pnpm dev
```

`pnpm db:seed` prints a sign-in email, a password and a two-step key to add to an authenticator app. Everything it creates is fake. It only works on the local database; `pnpm db:migrate` wipes it.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Run the app locally |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm lint` | ESLint and Prettier check |
| `pnpm format` | Format the code with Prettier |
| `pnpm typecheck` | Generate route types and run TypeScript |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:e2e` | End-to-end tests (Playwright) on tablet, desktop and phone sizes. First time: `pnpm exec playwright install chromium` |
| `pnpm db:start` / `pnpm db:stop` | Start or stop local Supabase |
| `pnpm db:migrate` | Rebuild the local database from `supabase/migrations/` |
| `pnpm db:types` | Regenerate `lib/db/types.ts` from the local database |
| `pnpm db:test` | Database and RLS tests (pgTAP) in `supabase/tests/` |

Before calling a task done: `pnpm lint && pnpm typecheck && pnpm test` (and `pnpm test:e2e` when UI flows changed).

## Project layout

```
app/                 Next.js routes
components/          UI (shadcn/ui components in components/ui)
lib/db/              typed Supabase clients (user session only, so RLS always applies)
lib/i18n/            all user-facing strings
lib/log.ts           the only logger; IDs only, never patient data
lib/time.ts          UTC storage, Asia/Manila display
reference-data/      signed-off clinical data only (see docs/CLINICAL_DATA.md)
supabase/migrations/ SQL migrations (schema and RLS policies)
supabase/tests/      database and RLS tests
tests/unit, tests/e2e
```

## Guardrails built into the project

- **RLS guard test** (`supabase/tests/000_rls_guard.test.sql`): CI fails if any table lacks Row Level Security, a policy, or a `clinic_id` column.
- **No `console.*`**: a lint error everywhere except `lib/log.ts`, which redacts free text.
- **No service-role key in app code**: a lint error; it is not in `.env.example` either.
- **Touch targets**: the end-to-end test fails if a visible button or link is smaller than 44px.

## Adding shadcn/ui components

`pnpm dlx shadcn@latest add <component>`, then check that touch targets stay at 44px or more.
