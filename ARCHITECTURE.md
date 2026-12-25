# Architecture — Barangay Waste Scheduler

Companion to [README.md](README.md). Design intent lives in
[doc/00-design.md](doc/00-design.md); the build plan in
[doc/01-implementation-plan.md](doc/01-implementation-plan.md). This file
describes what the code actually does today, and clearly separates that from
the Phase 1 / Phase 2 targets.

## Implementation status

| Area                                                           | Status                                                               | Where                                                  |
| -------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------ |
| Workspace: `api/` + `web/` Bun projects                        | Done                                                                 | root, both `package.json` files                        |
| Prisma 8 contract (Phase 1 models, enums, constraints)         | Done                                                                 | `api/prisma/contract.prisma`                           |
| Health endpoints                                               | Done                                                                 | `api/src/health/`                                      |
| Global error envelope, throttling, env validation              | Done                                                                 | `api/src/common/`, `api/src/config/`                   |
| Auth (JWT cookie/bearer, guards, roles)                        | Planned (Phase 1, Task 4)                                            | —                                                      |
| Streets / rules CRUD + pickup generation                       | Planned (Task 5)                                                     | —                                                      |
| Pickup exceptions + confirmation                               | Planned (Task 6)                                                     | —                                                      |
| Public resident endpoints + missed reports                     | Planned (Task 7)                                                     | —                                                      |
| Scheduled jobs (generation, reminders, unconfirmed) + web push | Planned (Task 8)                                                     | —                                                      |
| Resident pages                                                 | Planned (Task 9)                                                     | `web/src/pages/HomePage.tsx` is a scaffold placeholder |
| Staff pages                                                    | Planned (Task 10)                                                    | —                                                      |
| PWA install + push                                             | Planned (Task 11); `vite-plugin-pwa`/workbox installed but not wired | —                                                      |
| Route library (Phase 2)                                        | Designed only                                                        | `doc/00-design.md`                                     |

No feature controller exists yet besides `HealthController`. Treat any
endpoint, job, or page from the plan as a target contract, not current
behavior.

## System overview

```diagram
Resident browser ─┐
Staff browser ────┼─► web (Vite/React SPA) ──/api──► api (NestJS, NodeAdapter)
Collector (later) ─┘        dev: Vite proxy          prefix /api, URI version v1
Expo app (later, same API) ────────────────────────►        │
                                                    PrismaService (prisma.db)
                                                           │
                                                    Neon PostgreSQL
```

- The API owns all rules, data, and scheduled jobs. The web app is a pure
  client; in development Vite proxies `/api` to the API, in production the
  plan assumes the same origin behind a reverse proxy.
- Routing: global prefix `api` + URI versioning (default `1`), so feature
  routes answer under `/api/v1/...`. Only health opts out
  (`VERSION_NEUTRAL` + prefix exclusion in `api/src/main.ts`), answering at
  `/health/live` and `/health/ready`.
- Web sign-in (planned): httpOnly cookie set by the API (the same token can
  later be sent as a bearer header by an Expo app). The token is never stored
  in `localStorage`.

## API structure (as wired today)

`api/src/main.ts` is the only bootstrap: `NestFactory.create` with
`NodeAdapter` (trust-proxy parsed from `TRUST_PROXY` before `ConfigService`
exists), global `StandardSchemaValidationPipe`, CORS with credentials,
`helmet`, `cookie-parser`, Swagger at `/docs`, listen on `PORT`
(fallback `4000`).

`api/src/app.module.ts` registers infrastructure exactly once:

- `ThrottlerModule` — 60 requests/minute, global `ThrottlerGuard`
- `ConfigModule.forRoot({ validate: validateEnv })` — Zod env schema in
  `api/src/config/env.config.ts`
- `EventEmitterModule`, `ScheduleModule`, `IdempotencyModule` (registered,
  not yet used by a handler)
- `PrismaModule` (global), `HealthModule`
- `APP_FILTER` → `AllExceptionsFilter`
- `LoggerMiddleware` on all routes

Request lifecycle (today): library middleware (helmet, cookie-parser) +
`LoggerMiddleware` → `ThrottlerGuard` → pipes (active only where `{ schema }`
is passed) → handler → service → `AllExceptionsFilter` envelope. There is
**no auth guard registered today**: `api/src/common/guards/` contains only an
empty `permissions.guard.ts`, and there is no JWT strategy. `@Public()`
(`api/src/common/decorators/public.decorator.ts`) is metadata only until
auth lands.

Errors: every response error is `{ statusCode, code, message, details? }`.
Business violations throw `DomainException`
(`api/src/common/exceptions/domain.exception.ts`) with a stable `code`;
unknown errors become a generic, logged 500.

### Data access

- `contract.prisma` is hand-edited source of truth; `contract.json` /
  `contract.d.ts` are generated by `bun run contract:emit`. Never edit the
  generated files.
- Inject `PrismaService` (`api/src/database/prisma.service.ts`) and query via
  `prisma.db.orm.<model>` builder chains (`where` / `whereUnique` / `select` /
  `orderBy` / `limit` … `all()`/`first()`). No raw SQL in `src/`, no
  repository layer, no second client — one lazy singleton from
  `api/prisma/db.ts`, closed only on module destroy.
- Multi-write operations that must commit together use
  `prisma.db.transaction(...)`.

## Data model

Defined in `api/prisma/contract.prisma`; enums are Postgres text types.

| Model              | Key fields / constraints                                                                                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `City`             | `name`; has many barangays                                                                                                                                                                          |
| `Barangay`         | `cityId`, `name`, `isDemo`, `primaryUserId`/`backupUserId` (unique), `scheduleUpdatedAt`; unique `(cityId, name)`                                                                                   |
| `User`             | `barangayId`, unique `email`, `passwordHash`, `role` (`OFFICIAL`/`COLLECTOR`)                                                                                                                       |
| `Street`           | `barangayId`, `name`; unique `(barangayId, name)`                                                                                                                                                   |
| `ScheduleRule`     | `streetId`, `wasteType`, `weekdays Int[]` (0 = Sunday, check constraint), `startTime`/`endTime` (`Time`, check `start < end`), `collectedBy`, `active`                                              |
| `Pickup`           | `ruleId`, `streetId`, waste fields snapshot, `originalDate` + `date` (`Date`), window, `status`, `reason`, `changed`; unique `(ruleId, originalDate)`; indexes `(streetId, date)`, `(status, date)` |
| `MissedReport`     | `pickupId`, `note` (≤ 300 chars check), `status` `OPEN`/`RESOLVED`; partial unique index: one `OPEN` report per pickup                                                                              |
| `PushSubscription` | `userId`, unique `endpoint`, `p256dh`, `auth`                                                                                                                                                       |
| `Notification`     | `userId`, `pickupId`, `kind` (`REMINDER`/`UNCONFIRMED`); unique across all three                                                                                                                    |

Enums: `Role`, `WasteType`
(`BIODEGRADABLE`/`RECYCLABLE`/`RESIDUAL`/`SPECIAL`), `CollectedBy`
(`BARANGAY`/`CITY`), `PickupStatus`
(`SCHEDULED`/`COLLECTED`/`MISSED`/`CANCELLED`/`UNCONFIRMED`), `ReportStatus`,
`NotificationKind`.

Ownership chain: every record belongs to a barangay, every barangay to a
city — from the start, so Phase 2's city-wide route reading needs no remodel.

## Domain rules (Phase 1 target behavior)

From `doc/01-implementation-plan.md`; implement and test against these:

- **Time:** all schedule times are `Asia/Manila`. Dates are `YYYY-MM-DD`,
  times `HH:mm`. Pure date logic (no DB, no system clock reads) in
  `api/src/common/utils/schedule.ts` (Task 3 shared helper, see
  `doc/02-task-3-schedule-guide.md`) — `todayInManila`, `addDays`, `pickupDates`,
  `manilaInstant`, `confirmDeadline`. Careful near Manila midnight when the
  server runs in UTC.
- **Generation:** pickups are generated 28 days ahead, idempotently
  (`createMany` + `skipDuplicates` on `(ruleId, originalDate)`). Editing a
  rule deletes only unchanged `SCHEDULED` pickups after today, then
  regenerates — manually moved pickups (`changed = true`) keep their
  `originalDate` and are never recreated on the original date. Deactivating
  a rule deletes the same set, keeps history. Rule edits bump
  `Barangay.scheduleUpdatedAt`.
- **Exceptions:** official-only, all-or-nothing transaction. Only `SCHEDULED`
  pickups can move/cancel; a reason is required (resident-visible); new dates
  cannot be in the past; moving onto an occupied `(street, wasteType, date)`
  returns `409` and changes nothing.
- **Confirmation:** collector may set `COLLECTED`/`MISSED` on `SCHEDULED` or
  `UNCONFIRMED` pickups; confirming a future or cancelled pickup is `409`;
  only an official may correct `COLLECTED`/`MISSED`.
- **Public:** no resident accounts, no resident personal data stored.
  `GET /public/streets/:id/pickups` returns the next 6 from the Manila date
  (cancelled included, with reason) plus `updatedAt`; a street with no rules
  returns `pickups: []` ("No schedule yet"), not an error. Demo barangays are
  labelled "Demo data".
- **Missed reports:** accepted from window start until 48 h after, ≤ 5/hour
  per IP (429 beyond), second open report `409`, out-of-window `422`. A
  report never changes pickup status by itself. One `OPEN` report per pickup
  is enforced by the partial unique index in the contract.
- **Scoping:** staff queries are limited to the signed-in user's barangay;
  another barangay's record returns `404` (existence hidden), while missing
  permission returns `403`.
- **Jobs (all Manila time, idempotent — safe to run twice):**
  generation at 00:15 daily; reminders at 18:00 the day before to the primary
  official; unconfirmed sweep every 15 min — a pickup still `SCHEDULED`
  2 hours after its window ends becomes `UNCONFIRMED` and alerts the backup
  official. Insert the `Notification` row before sending push (at-most-once);
  a dead (`gone`) subscription is deleted and other sends continue; the
  in-app overdue list is the fallback when push fails (iPhones require the
  installed PWA).

## Web structure (as built)

`web/src/main.tsx` mounts `QueryClientProvider` + `RouterProvider`.
`web/src/app/router.tsx` has two routes: `/` → `HomePage`, `*` → `NotFound`
(layout: `RootLayout`). The `@` alias maps to `web/src/`. Styling is Tailwind
CSS 4 via `@tailwindcss/vite`; React Compiler runs through
`@rolldown/plugin-babel` + `reactCompilerPreset()`.

Data fetching: `web/src/shared/lib/api-client.ts` wraps `fetch` under `/api`
and throws `ApiError` with the HTTP status; features expose TanStack Query
options (see `web/src/features/health/`). Schedule data must not be persisted
offline (Phase 1); Phase 2 caches stop details only.

Installed but not yet wired: `zustand`, `react-hook-form`, `vite-plugin-pwa`,
`workbox-*`, `@playwright/test`.

## Phase 2 direction (not built)

Route library: ordered stops with GeoJSON paths stored in Postgres (no
spatial extension yet), freehand drawing where base maps miss streets,
Leaflet + OpenStreetMap on web, one-stop-at-a-time collector flow, offline
stop details with queued updates, city-wide read for signed-in staff with
owner-barangay-only edits. No `Route`/`Stop` models exist in the contract
yet.

## Known scaffold issues (verified in code)

Fix these when the touching task lands; do not build on them silently:

1. **Web health check mismatch** — `web/src/features/health/api.ts` calls
   `GET /api/health` and expects `{ status, db }`, but the API serves
   Terminus at `/health/live` and `/health/ready` (shape
   `{ status, info, error, details }`). The home page health indicator
   cannot succeed as written.
2. **Port mismatch** — `web/vite.config.ts` proxies `/api` to
   `localhost:3000`, but the API listens on `PORT` with a `4000` fallback.
   Align one side (and add `PORT` to the env schema).
3. **Stale e2e spec** — `api/test/app.e2e-spec.ts` expects `GET /` →
   `200 "Hello World!"`; there is no root controller, so it fails. Replace
   with a `/health/live` assertion.
4. **No auth wired** — `permissions.guard.ts` is empty, no `JwtAuthGuard` or
   JWT strategy exists, and `app.module.ts` registers only `ThrottlerGuard`.
   `@Public()` currently disables nothing.
5. **Swagger copy-paste** — `api/src/main.ts` describes an unrelated "Office
   Attendance System" (auth/employees/leave tags and error codes). Rewrite
   when the first feature module lands.
6. **Env schema gaps** — `PORT`, `CORS_ORIGIN`, `TRUST_PROXY`, JWT and VAPID
   variables are read (or planned) but absent from
   `api/src/config/env.config.ts`; `CORS_ORIGIN` currently resolves
   undefined. Add each variable to the schema in the change that needs it.
7. **Missing seed** — `api/package.json` `seed` runs
   `bun src/database/seed.ts`, which does not exist yet (Phase 1, Task 2).
8. **Stale nested agent docs** — several `api/**/AGENTS.md` files describe
   modules/files that do not exist here (`env.schema.ts`, `AdminModule`,
   `modules/*`, `JwtAuthGuard` registration). The code wins; see the root
   `AGENTS.md`.
9. **`api/.env.example` contains real-looking secret values.** Rotate those
   credentials and replace them with placeholders; never copy values from any
   `.env*` file into code or docs.
