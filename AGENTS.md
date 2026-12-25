# AGENTS.md — Barangay Waste Scheduler

Guidance for AI coding agents working in this repo. Human overview:
[README.md](README.md). Design: [doc/00-design.md](doc/00-design.md).
Phase 1 plan (Tasks 1–11): [doc/01-implementation-plan.md](doc/01-implementation-plan.md).
Implemented-vs-planned status and known issues:
[ARCHITECTURE.md](ARCHITECTURE.md).

`CLAUDE.md` (root) is just `@AGENTS.md`, following the same pattern as
`api/CLAUDE.md`.

## Reality check — read this first

- **Only the scaffold exists:** health endpoints, global plumbing, the
  Phase 1 Prisma contract, and **empty feature stubs** in
  `api/src/modules/<feature>/` (module/controller/service triads, registered
  in `app.module.ts`, with no routes or logic). Auth, streets/rules, pickups,
  public endpoints, jobs/push, resident/staff pages, and PWA are **planned,
  not built**. Never describe or assume them as working; check
  `ARCHITECTURE.md#implementation-status`. Task 3's pure schedule helpers live
  in `api/src/common/utils/schedule.ts` (see
  `doc/02-task-3-schedule-guide.md`) — shared pure logic, **not** a feature
  module: there is no `modules/schedule/` (its stub triad was deleted).
- **Code wins over the plan.** The plan says pnpm workspaces, `apps/api` +
  `apps/web`, Prisma 7, Docker Postgres, `env.schema.ts`. The repo uses two
  Bun projects (`api/`, `web/`), Prisma 8 contract-first, Neon Postgres, and
  `api/src/config/env.config.ts`. Follow the code and the folder you are in.
- **Nested `api/**/AGENTS.md` facts must be verified against the code.**
  The files governing bootstrap, modules, common, config, guards, decorators,
  and health were corrected to match the code (no registered `JwtAuthGuard`
  or `PermissionsGuard`, no `AdminModule`/`CatalogModule`/etc.,
  `env.config.ts` not `env.schema.ts`). Remaining placeholder-only folders —
  `src/integrations/`, `src/common/{pagination,schemas,swagger,types}/`
  contain only an `AGENTS.md` and no code — are future guidance, not current
  layout; `src/shared/` does not exist. Their *rules* (DI, envelopes, Prisma
  access) still hold. `api/AGENTS.md` remains the NestJS reference.

## Layout

```folder
api/    NestJS 12, ESM, Bun. src/main.ts (bootstrap), src/app.module.ts (root
        module), src/health/, src/database/, src/common/, src/config/,
        src/modules/<feature>/ (auth, streets, pickups, public, reports,
        notifications — empty triad stubs; shared pure helpers live in common/
        utils/, e.g. common/utils/schedule.ts; single-feature helpers colocate
        in the owning module),
        prisma/contract.prisma (source of truth), test/ (e2e)
web/    Vite 8 + React 19 (React Compiler) + Tailwind 4. src/app/ (router),
        src/pages/ (HomePage scaffold, NotFound), src/features/health/,
        src/shared/lib/ (api-client, query-client). Alias: @/ → web/src/
doc/    00-design.md, 01-implementation-plan.md
```

## Commands

```powershell
# api (from api/)
bun run start:dev     # watch, port 4000 fallback (PORT not in env schema yet)
bun run test          # vitest unit (*.spec.ts beside code)
bun run test:e2e      # vitest e2e (test/*.e2e-spec.ts)
bun run lint          # oxlint --type-aware
bun run contract:emit # regenerate contract.json/.d.ts — never edit generated files

# web (from web/)
bun run dev           # Vite, http://localhost:5173, proxies /api → localhost:3000 (see gotcha)
bun run build         # tsc -b && vite build
bun run lint          # eslint .
```

Never use `npm`/`jest` in `api/` — Bun + Vitest (`vi.fn()`, globals on).

## API rules (non-negotiable)

- **Never switch the HTTP adapter.** `main.ts` uses `NodeAdapter` from
  `@nestjs/platform-node` with `NestNodeApplication` typing. No Express/Fastify
  APIs. `@nestjs/platform-express` in `package.json` is not the wired adapter.
- **ESM:** relative imports end in `.js`; no `__dirname` (use
  `import.meta.dirname`).
- **DI is constructor injection, singleton scope.** No `new Service()`, no
  property injection, no `Scope.REQUEST|TRANSIENT` without an explicit task,
  no `forwardRef` (fix the module boundary instead).
- **Module encapsulation:** a provider is private unless exported. Consume
  other modules only via their `exports`. Register new feature modules in
  `app.module.ts` imports — nothing is folder-scanned. Register `APP_*`
  tokens there only, once.
- **Routing:** controllers use plain `@Controller('<name>')`; the `/api`
  prefix + URI version `1` come from `main.ts`. Health is the only
  `VERSION_NEUTRAL`/prefix-excluded escapee — change `main.ts` and
  `health.controller.ts` together or routes silently move.
- **Config:** read settings only through injected `ConfigService`; never
  `process.env` in `src/` (exceptions: `main.ts` `TRUST_PROXY` before
  `ConfigService` exists; outside `src/`: `prisma/db.ts`, `prisma.config.ts`).
  New variables go into `api/src/config/env.config.ts` (`envSchema`) first,
  with an explicit default/optional/required decision. `PORT` and
  `CORS_ORIGIN` are known gaps — add them in the change that needs them.
- **Validation:** global `StandardSchemaValidationPipe` — active only where
  `{ schema }` is passed (e.g. `@Body({ schema })`). Validate at the edge
  with Zod; map rows to Zod response schemas; never return raw Prisma rows.
- **Errors:** `{ statusCode, code, message, details? }` via
  `AllExceptionsFilter` (global `APP_FILTER`). Business violations throw
  `DomainException` with a stable `code` (`notFound`/`conflict`/
  `unprocessable` helpers in `api/src/common/exceptions/domain.exception.ts`).
  Plain `Error` only in non-HTTP internals. Never put codes, tokens, secrets,
  SQL, or stacks in client-visible messages.
- **Logging:** `new Logger(ClassName.name)` per provider; never `console.log`
  in `src/`; never log bodies/tokens/query strings.
- **Data:** inject `PrismaService`, query `prisma.db.orm.*` builder chains
  only — no raw SQL in `src/`, no repository layer, one shared client from
  `api/prisma/db.ts` (lazy connect, close only in `OnModuleDestroy`). Use
  `prisma.db.transaction(...)` for multi-write atomicity. `contract.prisma`
  is hand-edited; `contract.json`/`.d.ts` are generated (`contract:emit`) —
  never edit generated output.
- **Events/jobs:** cross-feature side effects via `EventEmitterModule`
  (`emitAsync` after commit, `@OnEvent`); scheduled work via
  `@nestjs/schedule` (`@Cron`). Both registered once in `app.module.ts` —
  never a second root instance. Jobs must be idempotent (safe to run twice).
- **Auth reality:** no guard/strategy is registered today
  (`permissions.guard.ts` is empty). `@Public()` is metadata only. Wire
  `JwtAuthGuard` + Passport strategy + registration in the *same* change —
  never register a guard that breaks every route.
- **Secrets:** never copy values from any `.env*` file into code, tests, or
  docs. `api/.env.example` currently holds real-looking values — treat as
  compromised, use placeholders everywhere.

## Domain invariants (Phase 1 targets — implement + test to these)

Full list in [ARCHITECTURE.md](ARCHITECTURE.md#domain-rules-phase-1-target-behavior)
and `doc/01-implementation-plan.md`. The load-bearing ones:

- All schedule times `Asia/Manila`; dates `YYYY-MM-DD`, times `HH:mm`. Pure
  date logic only (`api/src/common/utils/schedule.ts`, Task 3) — no DB,
  no clock reads (callers pass `now`). Beware UTC servers near Manila
  midnight: `todayInManila` converts the instant, everything else is
  timezone-free calendar-date math.
- Every staff query scoped to the user's barangay; other barangay → `404`
  (existence hidden). Residents: no accounts, no personal data stored.
- Generation 28 days ahead, idempotent; manual moves (`changed`,
  `originalDate`) are never recreated/overwritten by rule edits. Exceptions
  are official-only, transactional, reason-required; clashes → `409`.
- Roles `OFFICIAL`/`COLLECTOR`; waste types and pickup statuses are the enums
  in `contract.prisma` — do not invent new spellings.
- Missed reports: window-start → +48 h, ≤ 5/hour/IP, one `OPEN` per pickup
  (partial unique index), never mutate pickup status.
- Reminders 18:00 day-before (primary official); `UNCONFIRMED` 2 h after
  window end (backup official). Insert `Notification` before push send.
- Demo barangays must be visibly labelled "Demo data".

## Web rules

- `@/` alias = `web/src/`. Fetch via `api()` in `web/src/shared/lib/api-client.ts`
  (prefixes `/api`, throws `ApiError`); server state via TanStack Query
  `queryOptions` in `features/<name>/api.ts` (pattern: `features/health/`).
- React Compiler is on — do not hand-roll memoization the compiler owns, and
  keep components pure.
- Never store auth tokens in `localStorage` (planned Phase 1). The API
  enforces every role; route guards in the web app are UX only.
- Do not persist schedule data offline in Phase 1. PWA (`vite-plugin-pwa`)
  is installed but not wired — wire it in Task 11, don't assume it works.

## Testing

- API: unit `*.spec.ts` beside code (`bun run test`); e2e `test/*.e2e-spec.ts`
  (`bun run test:e2e`). Follow the plan's per-task tests (red → green).
  Known failure: `test/app.e2e-spec.ts` still expects scaffold
  `GET / → "Hello World!"` — replace with health assertions when touched.
- Web: `bun run build` (typecheck) + `bun run lint`. Playwright is a
  dependency only — no config/tests yet.
- When a task says how to test, follow it. Otherwise cover changed behavior
  with focused tests; don't add broad suites unasked.

## Known traps (verified — fix in the touching change, don't build on them)

1. Web health query calls `GET /api/health` expecting `{status, db}`; API
   serves Terminus `/health/live` + `/health/ready` — cannot succeed as-is.
2. Vite proxy targets `localhost:3000`; API default port is `4000`.
3. Swagger text in `main.ts` describes an unrelated attendance system.
4. `seed` script points at missing `api/src/database/seed.ts`.
5. Nested `api/**/AGENTS.md` facts drift from code — verify before citing.
