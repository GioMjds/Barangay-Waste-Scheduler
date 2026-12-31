# Phase 1 completion plan

**Goal:** ship v0.1 from the existing API.
**Spec:** [00-design.md](./00-design.md), [02-requirements.md](./02-requirements.md), [03-user-flows.md](./03-user-flows.md).
**Cycle:** write the test, see it fail, implement, see it pass, commit.

**Progress last checked:** 2026-12-31, by code inspection of the working tree
(`schedule.spec.ts` re-run: 7 passed; API e2e and Playwright suites not re-run —
they need a database and running servers).

- `[x]` = present in code today (evidence cited). `[ ]` = not done, or done
  differently than written. ⚠️ = partial, superseded, stale test shape, or
  present but not verified passing.

## Status at a glance

| Step                  | Done | Remaining                                                                 |
| --------------------- | ---- | ------------------------------------------------------------------------- |
| 0. Verify the backend | 3/10 | 0.1/0.2/0.3 tests; `jobs.e2e-spec.ts` DB; D1 decision; exact Prisma pin   |
| 1. Resident pages     | 6/8  | UI tests for submitting a report / "Already reported"                     |
| 2. Sign-in and Today  | 3/4  | `GET /pickups` returning street names                                     |
| 3. Official screens   | 3/6  | `Schedule.tsx`; rename-street UI; on-screen clash test                    |
| 4. PWA and push       | 2/4  | Logout unsubscribe (+ API delete endpoint); real-phone HTTPS verification |
| 5. Release            | 1/3  | Deploy; README demo reset/screenshots/walkthrough                         |

## Step 0: verify the backend (before any UI)

### 0.1 Manual moves survive the nightly job

The Task 5 note says `generate` deletes `SCHEDULED` pickups after `from`, then recreates them. It does not say it skips `changed = true`. Task 8 runs `generate` for every rule nightly and at boot. If the delete is unfiltered, **moved pickups silently return to their original date**. The note may simply be wrong, so test it.

**Finding (2026-12-31):** the Task 5 note is outdated — `generate` now only
deletes/updates `SCHEDULED && !changed` rows (`untouched`,
`api/src/modules/pickups/generation.service.ts:58-101`), so moved pickups are
already protected in code. The regression test below is still missing:
`api/test/jobs.e2e-spec.ts` only asserts the generated row **count** (29) after
two runs, never a moved pickup's survival or id stability.

- [ ] In `jobs.e2e-spec.ts`: move a pickup, run `runGeneration(now)` twice, and assert:
  - the same pickup id still has the new date, `changed = true` and its reason
  - the rule has no pickup dated on the original date
- [ ] Also assert that unchanged pickups keep their ids. New ids every night would break notification de-duplication.
- [x] If it fails: delete only `SCHEDULED` and `changed = false` rows, or better, make the nightly job insert only and keep deletion in the rule-edit path. — Not needed: the first option is already implemented (`generation.service.ts:58-79`).

### 0.2 Moving onto a date not yet generated

The unique key is `(ruleId, originalDate)`, so it does not stop two pickups sharing one date.

**Finding (2026-12-31):** likely **fails** as feared. `generate` computes
missing dates as rule weekdays minus existing **`originalDate`**s
(`generation.service.ts:103-106`) and never looks at a moved pickup's current
`date`. Moving a pickup onto a regular weekday beyond the 28-day horizon
passes the clash check at move time (nothing exists there yet), but when the
horizon later reaches that date, generation creates a **second** pickup for
the same street, waste type and date.

- [ ] Test: move a pickup to a regular weekday beyond the 28-day horizon, advance the clock, generate, and expect one pickup for that street, waste type and date.

### 0.3 Reminder catch-up

The Task 8 note says boot catch-up runs generation and, after 18:00, the _unconfirmed_ job. That job already runs every 15 minutes. Reminders are the one that can be missed.

**Finding (2026-12-31):** still true. Boot catch-up
(`api/src/modules/notifications/jobs.cron.ts:13-22`) runs generation always
and unconfirmed after 18:00 Manila, but **not** reminders — a server down at
18:00 misses that day's reminders. `runReminders` is idempotent (Notification
row claimed before push), so adding it to the ≥18:00 boot branch is safe.

- [ ] Test: booting after 18:00 Manila sends tomorrow's reminders once.

### 0.4 Cleanup

- [ ] Move `jobs.e2e-spec.ts` to `E2E_DATABASE_URL`. It currently changes development data. — Still on the default `DATABASE_URL` (far-past fixtures, no cleanup); only `public.e2e-spec.ts` uses the `E2E_DATABASE_URL` pattern.
- [ ] Decide D1 (reports on `COLLECTED`) and update its test. — Undecided in code: `isReportable` accepts only `SCHEDULED`/`UNCONFIRMED` (`api/src/modules/reports/report-window.ts:14`); `doc/02-requirements.md` recommends also accepting `COLLECTED`. No test covers a `COLLECTED` pickup.
- [x] Confirm the real URL prefix. `configure-app.ts` enables URI versioning, so routes may be `/api/v1/...`. — Confirmed: global prefix `api` + URI version `1` (`api/src/configure-app.ts:11-17`); all controllers answer under `/api/v1/...`, health excluded.
- [x] Tick Task 3 in the plan if `schedule.spec.ts` passes. — Verified 2026-12-31: 7/7 passed (`bunx vitest run src/common/utils/schedule.spec.ts`). ⚠️ The Task 3 checkboxes in `doc/01-implementation-plan.md` are still unticked.
- [ ] Update the plan from Prisma 7 to Prisma 8, and pin the exact version. — Partial: `prisma` and `@prisma/orm-*` are pinned `8.0.1` in `api/package.json`, but `@prisma/client` is `^7.10.1` (caret, major 7) and `doc/01-implementation-plan.md` still says Prisma 7 in its stack/task text.

## Step 1: web shell and resident pages (Task 9, extended)

- [x] Vite on port 3000 with a `/api` proxy to 3001. — Superseded: Vite dev runs on its default **5173** (Playwright forces `--port 5173`) and proxies `/api` to **localhost:3000**, which matches the API's `PORT ?? 3000` fallback (`api/src/main.ts:43`, `web/vite.config.ts:52`). Port 3001 was never adopted (see Task 9 detail in `doc/01-implementation-plan.md`).
- [x] Home and Street pages as in Task 9. — `web/src/pages/HomePage.tsx` (barangay → street picker, demo badge) and `web/src/pages/Street.tsx` (next-pickup hero, upcoming list, last-updated).
- [x] **Add the missed-report form**, fed by `recentPickups`. — "Missed a recent pickup?" section with a per-pickup form (`Street.tsx:152-233, 408-458`); `recentPickups` comes from `GET /public/streets/:id/pickups`.
- [x] Tests: schedule shows — `web/e2e/resident.spec.ts` ("resident can pick a barangay and street and see the next pickup").
- [x] Tests: empty street — same spec ("No schedule yet").
- [x] Tests: demo label — same spec asserts "Demo data" on Home and Street.
- [ ] Tests: report succeeds — API-level covered (`public.e2e-spec.ts` expects 201), but no Playwright resident-report submission test.
- [ ] Tests: second report shows "Already reported" — ⚠️ the UI surfaces the API envelope message "This pickup already has an open report" (409), not the literal "Already reported" text, and no UI test covers it.

## Step 2: sign-in and Today (Task 10a)

- [x] `Login.tsx`, `lib/auth.tsx`, `pages/staff/Today.tsx`, logout. — All present, adapted to the repo layout: `web/src/pages/Login.tsx`, auth under `web/src/features/auth/` (`api.ts`, `AuthContext.tsx`, `ProtectedRoute.tsx`) instead of `lib/auth.tsx`, `web/src/pages/staff/Today.tsx`, logout in `StaffNav.tsx` (`POST /v1/auth/logout` + query-cache reset).
- [x] Check that `GET /pickups` allows collectors — `@Roles('OFFICIAL', 'COLLECTOR')` (`pickups.controller.ts:38`); covered by `api/test/pickups.e2e-spec.ts`.
- [ ] Check that `GET /pickups` … returns street names. — It does not: responses carry `streetId` only (`pickupResponseSchema`, `pickups.schema.ts:30-45`). Today resolves names client-side via the public streets endpoint, falling back to `` `Street ${id}` ``.
- [x] Test: collector confirms today's pickup and cannot open `/staff/rules`. — Written in `web/e2e/staff.spec.ts` (confirm + redirect to `/staff` + API 403), backed by `ProtectedRoute roles={['OFFICIAL']}`. ⚠️ That spec still casts `GET /pickups` as a bare array; the API now returns `{ items, total, … }`, so the spec needs its casts fixed and a re-run before it can be trusted.

## Step 3: official screens (Task 10b)

- [ ] `Schedule.tsx`: date filter, multi-select move and cancel, correct past status. **New screen.** — No such page or route (`/staff/schedule` does not exist). Today offers **single-row** move/cancel for officials on `SCHEDULED` rows only and lists unconfirmed + today's pickups; the API already supports multi-select (`pickupIds[]`) and clash `409`s (`pickups.e2e-spec.ts`).
- [x] `Rules.tsx`: rules, plus add … street. — `web/src/pages/staff/Rules.tsx`: create street, create rule (then generate), per-rule "Generate pickups".
- [ ] `Rules.tsx`: … rename street. — API supports it (`PATCH /streets/:id`, official-only, barangay-scoped) but the UI has no rename control; street chips are read-only.
- [x] `Reports.tsx`: list and resolve. — `web/src/pages/staff/Reports.tsx` (All/Open/Resolved filter + Resolve).
- [x] Test: official creates a street and a rule, moves one pickup with a reason — `web/e2e/staff.spec.ts` first test (subject to the ⚠️ stale-shape note above).
- [ ] Test: … and a clash changes nothing on screen. — Clash-changes-nothing is covered at API level (`pickups.e2e-spec.ts`, 409 + rows unchanged); Today surfaces the 409 message in code, but no UI test drives a clash.

## Step 4: PWA and push (Task 11)

- [x] `vite-plugin-pwa` (injectManifest), `sw.ts`, Reminders page. — `web/vite.config.ts:16-46`, `web/src/sw.ts`, `web/src/pages/staff/Notifications.tsx` at `/staff/notifications`, registered in `web/src/main.tsx`. ⚠️ The manifest references `/icons/icon-192.png` and `/icons/icon-512.png`, which do not exist in `web/public/` (only `favicon.svg`/`icons.svg`) — add them before installability/device testing.
- [x] Never cache `/api` responses in the service worker. — Precache is static assets only; the navigation route denylists `/api/` and `/health/` (`sw.ts:17-21`); no runtime API caching.
- [ ] On logout, unsubscribe this browser. The API has no delete endpoint yet, so add one for shared phones. — Neither exists: `PushController` only `POST`s subscriptions, the web push helper has no unsubscribe, and logout (`StaffNav.tsx`) only clears the session. A shared phone keeps receiving the previous user's reminders until a `gone` response cleans the row up.
- [ ] Verify one push on a real phone over HTTPS. — ⚠️ `doc/01-implementation-plan.md` ticks this, but its own Task 11 detail note says real-device HTTPS delivery is still unverified.

## Step 5: release

- [x] Acceptance test from Task 11. — `web/e2e/acceptance.spec.ts` (rule + exception → resident sees moved date → sweep marks `UNCONFIRMED`). ⚠️ Same stale bare-array `GET /pickups` casts as `staff.spec.ts`; fix and re-run.
- [ ] Deploy (see [05-architecture.md](./05-architecture.md)). — ⚠️ Configs exist (`api/Dockerfile`, `web/Dockerfile`, root `docker-compose.yml`, `web/Caddyfile`, `web/vercel.json`, added 2026-12-28), but `doc/05-architecture.md` is currently a duplicate copy of this plan, and there is no evidence of an actual deploy.
- [ ] Add a demo data reset, screenshots and a short walkthrough to the README. — README still predates Tasks 9–11: it claims the web app is "Not yet built", documents pnpm/Docker setup and ports 3001/3000, and links `docs/` paths. The seed script exists and is idempotent (`api/prisma/seed.ts`), but there is no documented demo reset, screenshots, or walkthrough.

## Done when

An official creates a rule and an exception, a resident sees the correct next date, an ignored pickup becomes unconfirmed, and a resident can report a missed pickup from the UI.

**Progress against this (2026-12-31):** all four flows exist end-to-end —
official create/move in `Rules.tsx`/`Today.tsx`, resident next date on the
Street page, the unconfirmed sweep + Today list, and the resident report form.
Open risks before calling v0.1 done: the 0.2 duplicate-generation bug, boot
reminder catch-up (0.3), stale Playwright casts, missing PWA icons, and the
unverified real-device push.

## Cut first if time runs short

Push notifications. The in-app overdue list already covers the need. Never cut step 0.
