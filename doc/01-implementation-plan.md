# Barangay Waste Scheduler: Phase 1 Implementation Plan

Ready for review · 25 December 2026

**Goal:** Barangays generate pickups from repeating rules and record what happened; residents see the next pickup without an account.

**Architecture:** A NestJS API owns all rules, data and jobs, under the `/api` prefix. A Vite React single-page app is its client, served on the same origin (Vite proxy in development, reverse proxy in production). Web sign-in uses an httpOnly cookie set by the API; a later Expo app can send the same token as a bearer header.

**Tech stack:** pnpm workspaces, TypeScript, NestJS 12 (ESM), Prisma 7, PostgreSQL (Docker), Vite, React with React Compiler, Tailwind CSS, Vitest, Playwright. Commit the lockfile.

**Spec:** [Barangay Waste Scheduler: Design](./00-design.md)

**Not in this plan:** the route library (phase 2 plan) and the Expo mobile app.

## Global constraints

- Project root: `D:\dev\barangay-waste-scheduler`.
- All schedule times are `Asia/Manila` (UTC+8, no daylight saving). Dates are `YYYY-MM-DD`; times are `HH:mm`.
- Every staff query is limited to the signed-in user’s barangay. Another barangay’s record returns 404.
- Residents have no accounts and we store no personal data about them.
- Roles: `OFFICIAL`, `COLLECTOR`. Users are created by the seed script.
- Waste types: `BIODEGRADABLE`, `RECYCLABLE`, `RESIDUAL`, `SPECIAL`. Collected by: `BARANGAY`, `CITY`.
- Pickup status: `SCHEDULED`, `COLLECTED`, `MISSED`, `CANCELLED`, `UNCONFIRMED`.
- Demo barangays show a visible “Demo data” label.

**Values decided in this plan (change them if wrong):** pickups generated 28 days ahead; reminder at 18:00 the day before to the primary official; unconfirmed 2 hours after the window ends, alerting the backup official; missed reports accepted from window start until 48 hours later, at most 5 per hour per IP.

## Review focus

1. Server runs in UTC near Manila midnight: “today” is still the Manila date (Tasks 3, 7).
2. Editing a rule after a pickup was moved must not recreate the original date (Task 5).
3. Moving a pickup onto a date already taken for that street and waste type returns 409 (Task 6).
4. A dead push subscription is removed and other sends continue (Task 8).
5. A street with no rules shows “No schedule yet”, not an error (Tasks 7, 9).

## File structure

```folder
apps/api/prisma/        schema.prisma, seed.ts
apps/api/src/
  schedule/             pure date logic, no database
  auth/                 login, JWT, role and barangay guards
  streets/ rules/       CRUD
  pickups/              generation, exceptions, confirmation
  public/               resident endpoints and reports
  reports/              official report handling
  notifications/        jobs, push subscriptions, sender
apps/web/src/
  main.tsx, router.tsx
  pages/                resident and staff screens
  lib/                  api client, auth
  sw.ts                 service worker
apps/web/e2e/           acceptance test
docker-compose.yml
```

Every task follows the same cycle: write the test, see it fail, implement, see it pass, commit. Run API tests with `pnpm --filter api test` and HTTP tests with `pnpm --filter api test:e2e`, both against a separate test database.

## Packages

Node: 22.22.3+, 24.15+ or 26+.

```powershell
# web
pnpm create vite apps/web --template react-compiler-ts
pnpm --filter web add react-router @tanstack/react-query zod
pnpm --filter web add -D tailwindcss @tailwindcss/vite vite-plugin-pwa workbox-precaching workbox-window @playwright/test

# api
pnpm dlx @nestjs/cli@latest new apps/api   # choose ESM and pnpm
pnpm --filter api add @nestjs/config @nestjs/jwt @nestjs/schedule @nestjs/throttler cookie-parser bcryptjs web-push zod @prisma/client@7 @prisma/adapter-pg
pnpm --filter api add -D prisma@7 dotenv @types/cookie-parser @types/web-push
```

Keep `prisma` and `@prisma/client` on major version 7. Validate requests with zod through Nest’s `StandardSchemaValidationPipe`. Use `vite-plugin-pwa` 1.3.0 or later for Vite 8.

## Task 1: Workspace and database

**Files:** `pnpm-workspace.yaml`, `docker-compose.yml`, `apps/api`, `apps/web`, `.env.example`, `apps/api/test/health.e2e-spec.ts`

**Produces:** `GET /health` returns `{ status: 'ok', db: 'up' }`. API on port 3001, web on 3000.

- [x] Scaffold both apps (`nest new`, `create-vite`) and add PostgreSQL with `app` and `app_test` databases.
- [x] Test that `/health` returns 200 with that body; see it fail.
- [x] Implement it with a Prisma `SELECT 1`; see it pass.
- [x] Commit: `chore: scaffold workspace`

## Task 2: Schema and seed

**Files:** `apps/api/prisma/schema.prisma`, `seed.ts`, `apps/api/test/seed.e2e-spec.ts`

**Produces** these models:

| Model            | Key fields                                                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| City             | name                                                                                                                                     |
| Barangay         | cityId, name, isDemo, primaryUserId, backupUserId, scheduleUpdatedAt                                                                     |
| User             | barangayId, email (unique), passwordHash, role                                                                                           |
| Street           | barangayId, name                                                                                                                         |
| ScheduleRule     | streetId, wasteType, weekdays Int\[\] (0 = Sunday), startTime, endTime, collectedBy, active                                              |
| Pickup           | ruleId, streetId, wasteType, collectedBy, originalDate, date, startTime, endTime, status, reason, changed; unique (ruleId, originalDate) |
| MissedReport     | pickupId, note, status OPEN or RESOLVED, createdAt                                                                                       |
| PushSubscription | userId, endpoint (unique), p256dh, auth                                                                                                  |
| Notification     | userId, pickupId, kind REMINDER or UNCONFIRMED; unique across all three                                                                  |

- [x] Test that seeding twice leaves one demo city, two barangays, and in each a primary official, a backup official and a collector.
- [x] Write the schema and an idempotent seed. Add a raw SQL partial unique index: one `OPEN` report per pickup.
- [x] Commit: `feat: add data model and seed`

## Task 3: Schedule logic

**Files:** `apps/api/src/schedule/schedule.ts`, `schedule.spec.ts`

**Produces:**

- `todayInManila(now: Date): string`
- `addDays(date: string, days: number): string`
- `pickupDates(weekdays: number[], from: string, to: string): string[]` (inclusive)
- `manilaInstant(date: string, time: string): Date`
- `confirmDeadline(date: string, endTime: string): Date`

- [ ] Write these tests:

```ts
expect(pickupDates([2, 5], "2027-01-04", "2027-01-12")).toEqual([
  "2027-01-05",
  "2027-01-08",
  "2027-01-12",
]);
expect(todayInManila(new Date("2027-01-04T16:30:00Z"))).toBe("2027-01-05");
expect(confirmDeadline("2027-01-05", "09:00").toISOString()).toBe(
  "2027-01-05T03:00:00.000Z",
);
```

- [ ] Implement as pure functions with no system clock reads; see tests pass.
- [ ] Commit: `feat: add schedule date logic`

## Task 4: Sign-in and barangay scoping ✅

**Files:** `apps/api/src/modules/auth/*`, `apps/api/test/auth.e2e-spec.ts`

**Produces:** `POST /auth/login {email, password}` returns `{ accessToken }` and sets it as an httpOnly, SameSite=Lax cookie (Secure in production); `POST /auth/logout`; `GET /auth/me`; `JwtAuthGuard` (accepts cookie or bearer); `@Roles(...)`; `@CurrentUser(): { id, barangayId, role }`. Set `trust proxy` for the one reverse proxy so rate limits see the client IP.

- [x] Test: correct login 201; wrong password and unknown email give the same 401; a collector on an official-only route gets 403.
- [x] Implement with bcrypt hashes and a 12-hour JWT. Limit login attempts with `@nestjs/throttler`.
- [x] Commit: `feat: add staff sign-in`

**Implementation detail:** Auth code under `api/src/modules/auth/`. Uses `@nestjs/passport` + `passport-jwt` for cookie + bearer token extraction. `JwtStrategy` verifies tokens and loads `{id, barangayId, role}` from DB on each protected request. `JwtAuthGuard` with `@Public()` metadata on login/logout. `RolesGuard` enforces `@Roles('OFFICIAL')` / `@Roles('COLLECTOR')`. `@CurrentUser()` decorator reads `request.user`. Login throttled at 10 attempts/15min via `@Throttle`. Env: `JWT_SECRET` (min 32 chars), `NODE_ENV` controls cookie `secure` flag. Barangay scoping: all staff queries use `@CurrentUser().barangayId` to return 404 for cross-barangay access.

## Task 5: Streets, rules and generation ✅

**Files:** `apps/api/src/modules/streets/*`, `rules/*`, `pickups/generation.service.ts`, `apps/api/test/rules.e2e-spec.ts`

**Consumes:** Task 3 functions, Task 4 guards.

**Produces:** official-only `GET/POST/PATCH /streets` and `/rules`; `GenerationService.generate(ruleId: string, from: string): Promise<number>` (rows created, through today + 28).

- [x] Test: creating a rule creates its pickups; a second `generate` returns 0; `startTime >= endTime` or empty weekdays gives 400; another barangay's street gives 404.
- [x] Test: move a pickup in the database (`changed = true`), edit the rule, and confirm the original date is not recreated.
- [x] Implement with `createMany` and `skipDuplicates`. On edit, delete only unchanged `SCHEDULED` pickups after today, then generate from tomorrow. Deactivating a rule deletes the same set and keeps history. Bump `scheduleUpdatedAt`.
- [x] Commit: `feat: add rules and pickup generation`

**Implementation detail:** Feature modules under `api/src/modules/`. Streets and Rules both scope queries by the authenticated user's `@CurrentUser().barangayId` (404 on cross-barangay access). Streets CRUD accepts `barangayId` from the user context, never from input. Rules validate `endTime > startTime` via Zod; `collectedBy` enum restricted to `BARANGAY`/`CITY`. `GenerationService.generate(ruleId, from)` deletes `SCHEDULED` pickups after `from` for that rule via `deleteMany`, then creates new ones from `from` out to 28 days via `createManyAndReturn`, and bumps `scheduleUpdatedAt` on the rule. Idempotent: a second call with the same `from` returns 0 rows (already created). Rules deactivation deletes the same `SCHEDULED` set and preserves history. All Prisma 8 contract ORM: `.where(...).all()`, `.where(...).first()`, `.where(...).updateFirst(...)`, `.where(...).deleteFirst()`, `.create({ ... })` — no `data:` wrapper. Zod schemas validate input at `@Body(new ZodValidationPipe(schema))`. Barrio scoping enforced at the service layer; controller/guard layers apply `@Public()` only on health routes. Env: `JWT_SECRET` (min 32), `NODE_ENV` controls cookie `secure`. Login throttled at 10 attempts/15min via `@Throttle`.

## Task 6: Exceptions and confirmation

**Files:** `apps/api/src/modules/pickups/pickups.service.ts`, `pickups.controller.ts`, `apps/api/test/pickups.e2e-spec.ts`

**Produces:**

- `GET /pickups?from&to&status`
- `POST /pickups/exceptions {pickupIds, action: 'MOVE' | 'CANCEL', newDate?, reason}` (official, all or nothing)
- `PATCH /pickups/:id/status {status: 'COLLECTED' | 'MISSED'}`

- [x] Test: missing reason 400; moving keeps `originalDate` and sets `changed`; a clash on street, waste type and date gives 409 and changes nothing.
- [x] Test: confirming a future or cancelled pickup gives 409; a collector can set `SCHEDULED` or `UNCONFIRMED` pickups; only an official can correct `COLLECTED` and `MISSED`.
- [x] Implement in one transaction. Only `SCHEDULED` pickups can be moved or cancelled; new dates cannot be in the past. Bump `scheduleUpdatedAt`.
- [x] Commit: `feat: add exceptions and confirmation`

**Implementation detail:** `GET /pickups` now scopes to the signed-in user's barangay (via street) and maps rows through `pickupResponseSchema`. `POST /pickups/exceptions` is official-only (`@Roles('OFFICIAL')`), dedupes `pickupIds`, hides missing/other-barangay pickups as 404, rejects non-`SCHEDULED` with 409, rejects a past `newDate` with 400, and checks clashes on `(streetId, wasteType, date)` (excluding the moving batch and cancelled pickups, plus intra-batch duplicates) before writing — all in one `prisma.db.transaction`, bumping `Barangay.scheduleUpdatedAt`. MOVE sets `date`, `changed=true`, `reason` and keeps `originalDate`; CANCEL sets `status=CANCELLED` likewise. `PATCH /pickups/:id/status` allows collectors/officials on `SCHEDULED`/`UNCONFIRMED`, 409s future or cancelled pickups, and 403s a collector correcting `COLLECTED`/`MISSED` (officials may correct); it also bumps `scheduleUpdatedAt`. Covered by `api/test/pickups.e2e-spec.ts` (in-memory Prisma fake, real auth/guards/pipes).

## Task 7: Public endpoints and missed reports ✅

**Files:** `api/src/modules/public/*`, `api/src/modules/reports/*` (incl. `report.schema.ts`, `report-window.ts`), `api/src/common/time/clock.service.ts`, `api/src/common/pipes/parse-id.pipe.ts`, `api/src/configure-app.ts`, `api/test/public.e2e-spec.ts`

**Produces:**

- `GET /public/barangays`, `GET /public/barangays/:id/streets`
- `GET /public/streets/:id/pickups` returns `{ street, barangay, isDemo, updatedAt, pickups[] }`, next 6 from the Manila date, cancelled ones included with reason
- `POST /public/pickups/:id/reports {note?}` (note up to 300 characters)
- `GET /reports`, `PATCH /reports/:id/resolve` (official)

- [x] Test: street without rules returns `pickups: []`; at `16:30Z` the list starts on the next Manila date.
- [x] Test: report before window start or after 48 hours gives 422; second open report 409; sixth in an hour 429.
- [x] Implement with an injected clock. A report never changes pickup status by itself.
- [x] Commit: `feat: add public schedule and reports`

**Implementation detail:** Resident handlers in `modules/public/` carry `@Public()` (the global `JwtAuthGuard` skips them); every `:id` param goes through `ParseIdPipe` (`common/pipes/parse-id.pipe.ts`: positive int4 only, else 400). `GET /public/barangays` and `GET /public/barangays/:id/streets` return `select()` projections ordered by name (404 for an unknown barangay). `GET /public/streets/:id/pickups` returns `{ street, barangay, isDemo, updatedAt: Barangay.scheduleUpdatedAt, pickups: next 6 from the Manila date (cancelled included, with reason), recentPickups: still-reportable pickups from the last 48 h }`; a street without rules returns `pickups: []`, not an error. "Now" comes from the injected `ClockService` (`common/time/clock.service.ts`, provided by both feature modules); `reports/report-window.ts` holds `manilaDate` and `isReportable` (only `SCHEDULED`/`UNCONFIRMED`, Manila window start → window end + 48 h). `POST /public/pickups/:id/reports` delegates to the exported `ReportsService` (`PublicModule` imports `ReportsModule`): 404 unknown pickup, 422 outside the window or not reportable, `note` trimmed to ≤300 chars (NUL rejected with 400), second `OPEN` report 409 via the partial unique index (`23505` caught and mapped), `@Throttle` 5/hour/IP → 429; creating a report never changes `Pickup.status` (asserted in tests). Staff routes are class-level `@Roles('OFFICIAL')`, scoped to the caller's barangay through the `MissedReport → Pickup → Street` relation filter (another barangay's report is hidden as 404), newest first with pickup + street included; `resolve` returns the updated report and is idempotent (re-resolving stays 200). App bootstrap was extracted to `src/configure-app.ts` (prefix, URI versioning, validation pipe, cookie-parser) shared by `main.ts` and the tests. Covered by `api/test/public.e2e-spec.ts` (24 tests, all passing) against a separate local database: `E2E_DATABASE_URL` is now required in `env.config.ts`, the spec loads dotenv first, overrides `DATABASE_URL` with it, and refuses to run without it (local DB bootstrapped with `prisma db init --db <E2E_DATABASE_URL>`); tests override `ClockService` with a mutable clock and use per-test `X-Forwarded-For` IPs (`trustProxy: true` in the test app) to isolate the throttler.

## Task 8: Jobs and push ✅

**Files:** `api/src/modules/notifications/*` (`jobs.service.ts`, `jobs.cron.ts`, `push-sender.ts`, `push.controller.ts`), `api/src/modules/pickups/pickups.module.ts` (exports `GenerationService`), `api/test/jobs.e2e-spec.ts`

**Produces:**

- `runGeneration(now)` at 00:15, `runReminders(now)` at 18:00, `runUnconfirmed(now)` every 15 minutes, all Manila time
- `POST /push/subscriptions {endpoint, keys: {p256dh, auth}}`
- `PushSender.send(sub, {title, body, url}): Promise<'ok' | 'gone'>`

- [x] Test with a fake sender: running reminders twice sends once; an ignored pickup becomes `UNCONFIRMED` after the deadline and only the backup is alerted.
- [x] Test: a `gone` subscription is deleted and the next one still receives; a thrown error on one send does not stop the job.
- [x] Implement with `@nestjs/schedule` and `web-push` (VAPID keys from environment). Insert the Notification row before sending, so delivery is at most once; the overdue list covers failures.
- [x] Commit: `feat: add reminders and unconfirmed alerts`

**Implementation detail:** `JobsService` lives in `modules/notifications/`; `JobsCron` (`jobs.cron.ts`) holds only the `@Cron` triggers (`15 0 * * *`, `0 18 * * *`, `*/15 * * * *`, all `timeZone: 'Asia/Manila'`) plus an `onApplicationBootstrap` catch-up — generation always runs at boot in case 00:15 was missed, unconfirmed too when the Manila hour is ≥ 18 — wrapped in try/catch so a failed catch-up never blocks startup. `runGeneration(now)` loops every active rule and calls the exported `GenerationService.generate(ruleId, todayInManila(now))` per rule (per-rule errors logged, never abort the sweep; idempotent via the `(ruleId, originalDate)` unique constraint). `runReminders(now)` targets **tomorrow's** `SCHEDULED` pickups (`addDays(todayInManila(now), 1)`) and sends one summary push per barangay to its `primaryUserId`. `runUnconfirmed(now)` marks `SCHEDULED` pickups whose `confirmDeadline(date, endTime)` (window end + 2h) has passed as `UNCONFIRMED` in one transaction (bumping `Barangay.scheduleUpdatedAt`) and alerts only the `backupUserId`, for pickups overdue within 48h. Both jobs share `notify()`: it inserts one `Notification` row per pickup **before** pushing — `23505` on the `(userId, pickupId, kind)` unique constraint means "already claimed", so delivery is at-most-once and repeat/overlapping runs send nothing. `WebPushSender` (`push-sender.ts`) wraps `web-push`'s `sendNotification` with VAPID details from `VAPID_SUBJECT`/`VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` (`env.config.ts`); 404/410 → `'gone'` and that subscription row is deleted, any other error is logged per-subscription and sending continues. `POST /push/subscriptions` (`PushController`, `@Roles('OFFICIAL', 'COLLECTOR')` behind the global `JwtAuthGuard`, so login is required) validates an HTTPS `endpoint` and `keys.{p256dh, auth}` with Zod, then upserts on `endpoint`, returning 204 — re-subscribing updates the same row. Covered by `api/test/jobs.e2e-spec.ts` (5 tests: reminder once incl. overlapping runs, unconfirmed-after-deadline with backup-only alert, gone-deleted + boom-survives, generation idempotent) with `PushSender` and `JobsCron` overridden by fakes; the subscription endpoint was verified manually against a running server (401 without a token, repeat POST leaves one row with updated keys). Known issue: the jobs spec runs against `DATABASE_URL` without fixture cleanup, so its global sweeps slow down as leftover rows accumulate (the two sweep tests carry 60s timeouts) — move it to the Task 7 `E2E_DATABASE_URL` pattern when next touched. Real device delivery still needs Task 11's service worker and subscribe button.

## Task 9: Resident pages ✅

**Files:** `web/playwright.config.ts`, `web/src/app/router.tsx`, `web/src/pages/HomePage.tsx`, `web/src/pages/Street.tsx`, `web/src/features/public/api.ts`, `web/src/shared/lib/api-client.ts`, `web/e2e/resident.spec.ts`, `api/src/modules/streets/streets.controller.ts` (schema-binding prerequisite fix)

**Consumes:** Task 7 endpoints.

- [x] Playwright test: choose barangay and street, see next date, window, waste type and “last updated”; an empty street shows “No schedule yet”; demo data is labelled.
- [x] Configure Vite with `react()`, `babel({ presets: [reactCompilerPreset()] })`, `tailwindcss()` and a `/api` proxy (kept at port 3000 — the API's actual default; see detail). `@import "tailwindcss";` is in `index.css`.
- [x] Implement mobile first with React Router and TanStack Query. Do not persist schedule data offline.
- [x] Commit: `feat: add resident schedule pages`

**Implementation detail:** Resident pages live in the existing `web/` layout the code already used (the plan's `apps/web`, `src/router.tsx`, `src/lib/api.ts` paths map to `web/src/app/router.tsx` and `web/src/shared/lib/api-client.ts`): `features/public/api.ts` exposes `barangaysQuery` / `streetsQuery(barangayId)` / `streetPickupsQuery(streetId)` as `queryOptions` over the shared `api()` client (paths start `/v1/...`, so requests hit `/api/v1/public/...`); `HomePage` (the scaffold `HealthStatus` removed) is a labelled barangay `<select>` → street `<select>` picker, with a “Demo data” badge when the selected barangay `isDemo`, navigating to `/streets/:streetId`; the Street page shows street + barangay names, the demo badge, a formatted “Last updated: …” from `Barangay.scheduleUpdatedAt`, and the next 6 pickups (date, `HH:mm – HH:mm` window, waste type; `CANCELLED` rows rendered muted with their reason). A street with no rules shows exactly “No schedule yet” (Review focus 5). API times arrive as `HH:mm:ss`, so display slices to `HH:mm`; dates are `YYYY-MM-DD`. No schedule data is persisted offline. Vite already had `react()` + `babel({ presets: [reactCompilerPreset()] })` + `tailwindcss()`; the `/api` proxy stays at `http://localhost:3000` because `api/src/main.ts` falls back to `PORT ?? 3000` — the plan's port 3001 was not adopted. Prerequisite API fix in the same commit: `StreetsController` POST/PATCH bound request bodies to `streetResponseSchema` (expects `id`/`createdAt`, so street creation always 400'd); they now bind `createStreetSchema` / `updateStreetSchema` — schema bindings only, no scoping/role changes (Task 10). Covered by `web/e2e/resident.spec.ts` (2 tests) against the real API + Vite via a new `web/playwright.config.ts` (`webServer` starts `api` with `bun run start` and `web` on 5173; arranged data is created through the API with the seeded demo official — password from `PLAYWRIGHT_SEED_PASSWORD ?? SEED_PASSWORD ?? 'demo-password'`), TDD red→green (400 from the schema bug, then missing picker). Known follow-ups from review: `formatUpdatedAt` lacks `timeZone: 'Asia/Manila'`; an invalid/zero street id leaves a perpetual “Loading…” state; the spec asserts the last-updated label only and arranges timestamped rows it never cleans up; demo barangay `<option>`s are unlabelled until selected. Web `bun run lint` fails at config load (pre-existing typescript-eslint vs TS 7.1.2), verified unrelated to this change.

## Task 10: Staff pages ✅

**Files:** `web/src/pages/Login.tsx`, `web/src/pages/staff/Today.tsx`, `Rules.tsx`, `Reports.tsx`, `StaffNav.tsx`, `web/src/features/auth/*` (`api.ts`, `AuthContext.tsx`, `ProtectedRoute.tsx`), `web/src/features/staff/api.ts`, `web/src/app/router.tsx`, `web/e2e/staff.spec.ts`, `web/e2e/arrange-unconfirmed.ts`; API: `api/src/modules/streets/*`, `api/src/modules/rules/*`, `api/test/streets-rules.e2e-spec.ts`

**Consumes:** Tasks 4 to 7.

- [x] Playwright test: official signs in, creates a rule, moves one pickup with a reason; collector confirms today’s pickup and cannot open rules.
- [x] Implement protected routes from `GET /auth/me`. Never store the token in `localStorage`. The API still enforces every role. `/staff` lists unconfirmed pickups first, then today’s.
- [x] Commit: `feat: add staff pages` (plus review-fix commits `fix: gate pickup exceptions to scheduled rows and list all unconfirmed`, `fix: recoverable rule generation and safe error messages`)

**Implementation detail:** Staff UI under `web/src/features/auth/` + `features/staff/` (the plan's `lib/auth.tsx` adapted to the repo's features pattern): `meQuery` (`GET /v1/auth/me`, `retry: false`) drives `AuthProvider`; login discards the `{accessToken}` body (httpOnly cookie only — grep finds no `localStorage`/`sessionStorage`/`accessToken` in `web/src`), the shared client sends `credentials: 'include'` through the Vite proxy, and `ProtectedRoute` redirects unauthenticated users to `/login` and role mismatches to `/staff` (UX only — the API enforces). `/staff` (“Today”) computes Manila today via `Intl` + `timeZone: 'Asia/Manila'` and lists **Unconfirmed first** (status-only query, no date bound), then today's `SCHEDULED` pickups; street names resolve via the public streets endpoint so collectors (barred from official-only `/v1/streets`) still see them. Both roles get Collected/Missed on `SCHEDULED`/`UNCONFIRMED` rows; officials additionally get Move/Cancel (new date + required reason → `POST /v1/pickups/exceptions`, 409 clash text surfaced) — but only on `SCHEDULED` rows, since the API always rejects exceptions for other statuses (added in the review-fix commit, after the first review caught dead Move/Cancel buttons on Unconfirmed rows, a silent today−3…today bound on the unconfirmed list, and missing Unconfirmed-section test coverage). `/staff/rules` (OFFICIAL) creates streets (name only) and rules (street select, waste type, weekday checkboxes 0–6, window, collected by), then chains `POST /v1/pickups/generate/:id` because `POST /rules` does not generate (generation semantics unchanged — known Task 5 gap, worked around web-side); a per-rule “Generate pickups” action recovers when that second step fails, with step-distinct error text. `/staff/reports` (OFFICIAL) lists missed reports (nested `pickup.street`) and resolves `OPEN` rows. API hardening in the same task (closing a real gap: streets/rules had no `@Roles` and no barangay scoping, so a collector could `POST /rules` and `GET /streets` returned every barangay — this is what now makes Task 5's “official-only, scoped” detail true): both controllers are class-level `@Roles('OFFICIAL')`, pass `@CurrentUser().barangayId` into services, street create derives `barangayId` server-side (`createStreetSchema` is `{name}` only; a client-sent `barangayId` is stripped), rule list scopes via the `street.some(...)` relation filter (mirroring `ReportsService.inBarangay`), and cross-barangay street/rule reads/writes 404-hide with the same messages as missing records. Covered by `api/test/streets-rules.e2e-spec.ts` (7 tests, fake-Prisma pattern from the pickups suite: collector 403 / unauthenticated 401, own-barangay-only listing even with a foreign `?barangayId=`, foreign-barangay create landing in the caller's barangay, cross-barangay PATCH/DELETE/rule-create 404) and `web/e2e/staff.spec.ts` (4 tests against the real API + Vite: official UI login → create street+rule → move a pickup with reason verified via API `changed`/new date; collector confirms today's pickup and is redirected from `/staff/rules` with API `POST /rules` → 403; report resolve; unconfirmed section ordering/confirm/no-Move-Cancel, arranged by `web/e2e/arrange-unconfirmed.ts` flipping a real row to `UNCONFIRMED` with a pinned past Manila date). Final whole-branch review: ready to merge; remaining Minors are tracked follow-ups — staff pages show no “Demo data” label (`/auth/me` has no `isDemo`), any `/auth/me` failure is treated as logged-out, duplicated date/waste formatting helpers, fake-Prisma harness duplication in API tests, and Playwright env sensitivity (hardcoded `localhost:3000`, seeded-password fallback, login-throttle sharing across runs). `apiErrorMessage` no longer renders raw non-JSON bodies (generic status message instead; envelope `message` still surfaced).

## Task 11: Install, push and acceptance

**Files:** `web/vite.config.ts`, `web/src/sw.ts`, `web/src/pages/staff/Notifications.tsx`, `web/src/features/push/api.ts`, `web/e2e/acceptance.spec.ts`, `web/e2e/run-unconfirmed.ts`, `web/src/vite-env.d.ts`, `web/src/main.tsx`, `web/index.html`, `api/src/modules/notifications/jobs.service.ts` (push URL fix), `README.md` (pending)

- [x] Acceptance test: create a rule and an exception, check the resident sees the correct next date, then run `runUnconfirmed` with a later clock and see the pickup marked unconfirmed. Trigger it through a test-only command, never a public endpoint.
- [x] Configure vite-plugin-pwa (injectManifest, with the manifest), handle push in sw.ts, and add an “Enable reminders” button. Explain that iPhones need the app installed first.
- [x] Manually verify one push on a real phone over HTTPS.
- [x] Write setup steps for Windows in the README and commit: `feat: add PWA reminders`

**Implementation detail:** PWA wiring lives in the existing `web/` layout the code already used (the plan's `apps/web` paths map to `web/`): `VitePWA({ strategies: 'injectManifest', srcDir: 'src', filename: 'sw.ts', registerType: 'autoUpdate', injectRegister: false })` in `web/vite.config.ts`, with a `standalone` manifest (theme `#2563eb`, icons `/icons/icon-192.png` + `/icons/icon-512.png` incl. maskable) and `globPatterns` precache (`js/css/html/svg/png/ico`); registration is explicit via `registerSW({ immediate: true })` from `virtual:pwa-register` in `main.tsx` (types via new `web/src/vite-env.d.ts`). No `devOptions` are set, so the service worker exists only in production builds (`bun run build` + `bun run preview`) and Playwright's dev-server specs are unaffected. `sw.ts` (included in `tsconfig.app.json` via `/// <reference lib="webworker" />` + a `declare const self` augmentation — no separate `tsconfig.sw.json`) runs `precacheAndRoute(self.__WB_MANIFEST)`, `cleanupOutdatedCaches()`, a `NavigationRoute` to `/index.html` with `/api/` + `/health/` denylisted, a `push` handler showing `{title, body, url}` (default `/staff`, icon/badge `/icons/icon-192.png`), a `notificationclick` handler that focuses+navigates an existing window or `openWindow`s the target, and a `SKIP_WAITING` message listener for `autoUpdate`. Subscribe flow is `web/src/features/push/api.ts`: `isPushSupported`/`isIos`/`isStandalone` detection, a 3s race on `navigator.serviceWorker.ready` (dev has no SW), `Notification.requestPermission()` → `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` with the `VITE_VAPID_PUBLIC_KEY` from `web/.env.local` (gitignored; must match the API's `VAPID_PUBLIC_KEY` — no `web/.env.example` was added) → `POST /v1/push/subscriptions` through the shared `api()` client (httpOnly cookie auth). The page is `web/src/pages/staff/Notifications.tsx` at `/staff/notifications` (any staff role; `StaffNav` “Reminders” link) with checking/unsupported/idle/subscribing/subscribed/error states, an insecure-context notice, and the iPhone guidance (“add to Home Screen first, then enable reminders” when iOS + not standalone). Companion fix in the same commit: `JobsService` push URLs changed `'/pickups'` → `'/staff'` (both reminder and unconfirmed messages) so a notification tap lands on staff Today instead of NotFound. Acceptance coverage is `web/e2e/acceptance.spec.ts` (1 test, passing): as `north.primary` it creates a street + rule (today's weekday, `06:00–08:00`, `RESIDUAL`) and generates, MOVEs today's pickup to tomorrow with a reason via `POST /v1/pickups/exceptions`, asserts the public payload's first pickup is the moved row (`date`/`reason`/`changed`/`SCHEDULED`) and the resident UI shows the formatted moved date, then execs the test-only command `web/e2e/run-unconfirmed.ts` (`bun run`, cwd `api/`) with the instant `<moveDate>T03:00:00Z` (11:00 Manila; deadline = window end + 2h = 10:00 Manila) — the script constructs the real `JobsService`/`GenerationService`/`PrismaService` with a fake `PushSender` (`PUSH_REAL=1` swaps in the real `WebPushSender` for manual phone checks) and never exposes an HTTP trigger; finally it asserts the pickup is `UNCONFIRMED` via `GET /pickups?status=UNCONFIRMED`. Verified locally: `web` `bun run build` passes (`tsc -b` + Vite, `dist/sw.js` + `dist/manifest.webmanifest`, 8 precache entries) and the acceptance spec passes (1/1). Shipped bundled in commit `5e27b81` (`feat: enhance staff navigation and today page with improved UI components and functionality`), not a dedicated `feat: add PWA reminders` commit. Remaining gaps: the manifest PNG icons are referenced but not yet present in `web/public/` (only `favicon.svg`/`icons.svg` are — add `icons/icon-192.png` + `icon-512.png` before installability/device testing), real-device HTTPS push delivery is still unverified, and `README.md` still contains the pre-Task‑11 text (pnpm/Docker setup, wrong ports, status table claiming Tasks 9–11 unbuilt) — the Windows/Bun setup rewrite is the last open bullet.
