# Barangay Waste Scheduler

A web app that keeps barangay waste pickup predictable: officials define
repeating pickup rules, the system generates concrete pickups and tracks what
happened to each one, and residents can see the next pickup for their street
without an account.

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the system is put together and
[doc/00-design.md](doc/00-design.md) / [doc/01-implementation-plan.md](doc/01-implementation-plan.md)
for the design and Phase 1 plan.

## Status

**Scaffold + data model.** The workspace, the health endpoints, and the full
Phase 1 Prisma contract (City → Barangay → Street → ScheduleRule → Pickup,
missed reports, push subscriptions, notifications) exist. The feature modules
(auth, rules, pickups, public pages, scheduled jobs, PWA) are **planned, not
yet implemented** — see the status table in
[ARCHITECTURE.md](ARCHITECTURE.md#implementation-status).

## Stack

| Part     | Technology                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------- |
| Web      | Vite 8, React 19 (React Compiler), TypeScript, Tailwind CSS 4, React Router 8, TanStack Query 5 |
| API      | NestJS 12 (ESM, `NodeAdapter`), Zod validation (`StandardSchemaValidationPipe`)                 |
| Database | PostgreSQL on Neon, Prisma 8 contract-first (`@prisma/orm-postgres`)                            |
| Tooling  | Bun (per-app `bun.lock`, no workspace manager), Vitest, oxlint (api), ESLint (web)              |

> The plan in `doc/01-implementation-plan.md` describes pnpm workspaces,
> `apps/api` + `apps/web`, Prisma 7, and Docker Postgres. The repo as built
> uses two Bun projects at `api/` and `web/`, Prisma 8, and Neon. Where they
> disagree, this README, `ARCHITECTURE.md`, and the code win.

## Prerequisites

- [Bun](https://bun.sh) (both apps install and run with it)
- A Neon PostgreSQL branch (`DATABASE_URL`) for the API

## Quick start

API (port **4000** by default — `PORT` fallback in `api/src/main.ts`):

```powershell
cd api
bun install
Copy-Item .env.example .env   # then fill in real values; never commit .env
bun run start:dev
```

Web (Vite dev server on <http://localhost:5173>):

```powershell
cd web
bun install
bun run dev
```

Open <http://localhost:5173>. The home page is still the scaffold health
check; resident and staff pages land with Phase 1 (Tasks 9–10 of the plan).

Health endpoints (no prefix/version):

- `GET /health/live` — liveness, no dependency checks
- `GET /health/ready` — storage + database ping (Terminus)
- Swagger UI at `/docs` (note: its description text is still scaffold copy —
  see Known issues in ARCHITECTURE.md)

## Environment

`api/src/config/env.config.ts` validates the API environment with Zod and
fails fast at boot. Every variable below is currently **required**; copy
`api/.env.example` to `api/.env` and replace the placeholders with your own
Neon values:

| Variable                                                                          | Used for                                                 |
| --------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `DATABASE_URL`                                                                    | Direct Postgres connection (Prisma + `api/prisma/db.ts`) |
| `DATABASE_URL_POOLED`                                                             | Pooled connection string                                 |
| `NEON_BRANCH`, `NEON_BRANCH_ID`                                                   | Neon branch identity                                     |
| `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET`                                       | Neon Realtime                                            |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Neon Object Storage (S3-compatible)                      |
| `NEON_FUNCTION_HOST_SUFFIX`                                                       | Neon Functions host suffix                               |

Planned Phase 1 variables (`PORT`, `CORS_ORIGIN`, `TRUST_PROXY`, JWT secret,
VAPID keys for web push) are **not in the schema yet** — `main.ts` already
reads `PORT` (fallback `4000`) and `CORS_ORIGIN`. Add them to
`env.schema` in `api/src/config/env.config.ts` when the feature that needs
them lands.

## Database

The schema source of truth is `api/prisma/contract.prisma` (Prisma 8
contract-first). `contract.json` / `contract.d.ts` are generated — never edit
them by hand.

```powershell
cd api
bun run contract:emit     # regenerate contract.json/.d.ts from contract.prisma
bun run db:init           # initialize the database from the contract
bun run migration:status
```

## Commands

API (`api/package.json`):

```powershell
bun run start:dev         # watch mode
bun run build             # nest build -b swc
bun run lint              # oxlint --type-aware
bun run test              # vitest (unit, *.spec.ts beside the code)
bun run test:e2e          # vitest e2e (*.e2e-spec.ts under test/)
bun run test:integration
```

Web (`web/package.json`):

```powershell
bun run dev
bun run build             # tsc -b && vite build
bun run lint              # eslint .
bun run preview
```

## How it will work (Phase 1)

1. An official creates a **schedule rule**: street/purok, waste type
   (`BIODEGRADABLE`, `RECYCLABLE`, `RESIDUAL`, `SPECIAL`), weekdays, time
   window, and who collects (`BARANGAY` or `CITY`).
2. The API generates pickups 28 days ahead (all times `Asia/Manila`).
   Generation is idempotent, and manually moved/cancelled pickups are never
   recreated or overwritten when a rule changes.
3. Officials can **move or cancel** a pickup with a resident-visible reason,
   and mark pickups collected/missed (collectors can confirm; only officials
   can correct a confirmed pickup).
4. A scheduled job sends a reminder at 18:00 the day before, and marks
   pickups **UNCONFIRMED** 2 hours after their window ends, alerting the
   backup official.
5. Residents (no account) open the public page, pick a barangay and street,
   and see the next pickups plus when the schedule was last updated. They can
   report a missed pickup; officials resolve reports.

Roles: `OFFICIAL` and `COLLECTOR`. Every staff query is scoped to the
signed-in user's barangay; another barangay's record answers `404`.

Phase 2 (route library — drawn routes with stops, offline stop details,
Leaflet/OpenStreetMap) is designed in `doc/00-design.md` but not in the
Phase 1 plan and not yet built.

## Repository layout

```folder
api/            NestJS API (ESM, Bun)
  prisma/       contract.prisma (source of truth), db.ts, generated contract
  migrations/   Prisma contract snapshots
  src/
    main.ts     bootstrap: /api prefix, URI versioning, CORS, helmet, Swagger
    app.module.ts  root module (config, throttler, events, schedule, idempotency)
    health/     /health/live and /health/ready
    database/   global PrismaService (inject PrismaService, use prisma.db)
    common/     guards, filters, exceptions, decorators
    config/     Zod env schema
  test/         e2e specs
web/            Vite + React app
  src/
    app/        router.tsx, RootLayout
    pages/      HomePage, NotFound
    features/   health (api + component)
    shared/lib/ api-client.ts (fetch wrapper), query-client.ts
doc/            00-design.md, 01-implementation-plan.md
ARCHITECTURE.md
AGENTS.md / CLAUDE.md   guidance for AI coding agents
```

## License

MIT (see `api/package.json`).
