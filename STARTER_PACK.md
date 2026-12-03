# Pedia Clinic Platform — Starter Pack

Planning files for building a pediatric clinic system for the Philippines with Claude Code.

## What's inside
| File | What it's for |
|---|---|
| `CLAUDE.md` | Rules Claude Code reads automatically every session (stack, privacy rules, how to work) |
| `docs/PRD.md` | What the product does, for whom, and the MVP feature list with acceptance criteria |
| `docs/ARCHITECTURE.md` | Tech stack, database tables, security and privacy design |
| `docs/ROADMAP.md` | Milestones M0–M9 and phases 2–3, as checklists |
| `docs/CLINICAL_DATA.md` | Rules for vaccine schedules, growth tables and dosing data (needs pediatrician sign-off) |
| `KICKOFF_PROMPT.md` | The first message to paste into Claude Code |
| `reference-data/` | Where signed-off clinical data will go |

## Before you start
Install / create:
- Node.js (LTS) and pnpm
- Git and a **private** GitHub repository
- Supabase account (create projects in the **Singapore** region)
- Vercel account (or decide on Cloudflare)
- Docker Desktop (needed for local Supabase)
- Claude Code

## Steps
1. Unzip this folder where you keep your projects and rename it to your product name.
2. Open a terminal in the folder and run `git init`, then make a first commit.
3. Run `claude` in the folder.
4. Paste the prompt from `KICKOFF_PROMPT.md`.
5. Review Claude Code's plan for M0, approve, and continue milestone by milestone.

## Things only you can do
- Pick the product name, pricing and hosting (see "Open decisions" in `docs/PRD.md`)
- Get a pediatrician to supply and sign off the clinical data in `docs/CLINICAL_DATA.md`
- Get a lawyer/privacy adviser to review the Data Privacy Act setup, the Data Processing Agreement and patient privacy notice
- Register your company's DPO and data processing systems with the National Privacy Commission before handling real patient data
- Use **fake** patient data only until the pilot is approved
