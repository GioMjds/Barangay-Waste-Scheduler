# Phase 1 completion plan

**Goal:** ship v0.1 from the existing API.
**Spec:** [00-design.md](./00-design.md), [02-requirements.md](./02-requirements.md), [03-user-flows.md](./03-user-flows.md).
**Cycle:** write the test, see it fail, implement, see it pass, commit.

## Step 0: verify the backend (before any UI)

### 0.1 Manual moves survive the nightly job

The Task 5 note says `generate` deletes `SCHEDULED` pickups after `from`, then recreates them. It does not say it skips `changed = true`. Task 8 runs `generate` for every rule nightly and at boot. If the delete is unfiltered, **moved pickups silently return to their original date**. The note may simply be wrong, so test it.

- [ ] In `jobs.e2e-spec.ts`: move a pickup, run `runGeneration(now)` twice, and assert:
  - the same pickup id still has the new date, `changed = true` and its reason
  - the rule has no pickup dated on the original date
- [ ] Also assert that unchanged pickups keep their ids. New ids every night would break notification de-duplication.
- [ ] If it fails: delete only `SCHEDULED` and `changed = false` rows, or better, make the nightly job insert only and keep deletion in the rule-edit path.

### 0.2 Moving onto a date not yet generated

The unique key is `(ruleId, originalDate)`, so it does not stop two pickups sharing one date.

- [ ] Test: move a pickup to a regular weekday beyond the 28-day horizon, advance the clock, generate, and expect one pickup for that street, waste type and date.

### 0.3 Reminder catch-up

The Task 8 note says boot catch-up runs generation and, after 18:00, the _unconfirmed_ job. That job already runs every 15 minutes. Reminders are the one that can be missed.

- [ ] Test: booting after 18:00 Manila sends tomorrow's reminders once.

### 0.4 Cleanup

- [ ] Move `jobs.e2e-spec.ts` to `E2E_DATABASE_URL`. It currently changes development data.
- [ ] Decide D1 (reports on `COLLECTED`) and update its test.
- [ ] Confirm the real URL prefix. `configure-app.ts` enables URI versioning, so routes may be `/api/v1/...`.
- [ ] Tick Task 3 in the plan if `schedule.spec.ts` passes.
- [ ] Update the plan from Prisma 7 to Prisma 8, and pin the exact version.

## Step 1: web shell and resident pages (Task 9, extended)

- [ ] Vite on port 3000 with a `/api` proxy to 3001.
- [ ] Home and Street pages as in Task 9.
- [ ] **Add the missed-report form**, fed by `recentPickups`.
- [ ] Tests: schedule shows; empty street; demo label; report succeeds; second report shows "Already reported".

## Step 2: sign-in and Today (Task 10a)

- [ ] `Login.tsx`, `lib/auth.tsx`, `pages/staff/Today.tsx`, logout.
- [ ] Check that `GET /pickups` allows collectors and returns street names.
- [ ] Test: collector confirms today's pickup and cannot open `/staff/rules`.

## Step 3: official screens (Task 10b)

- [ ] `Schedule.tsx`: date filter, multi-select move and cancel, correct past status. **New screen.**
- [ ] `Rules.tsx`: rules, plus add and rename street.
- [ ] `Reports.tsx`: list and resolve.
- [ ] Test: official creates a street and a rule, moves one pickup with a reason, and a clash changes nothing on screen.

## Step 4: PWA and push (Task 11)

- [ ] `vite-plugin-pwa` (injectManifest), `sw.ts`, Reminders page.
- [ ] Never cache `/api` responses in the service worker.
- [ ] On logout, unsubscribe this browser. The API has no delete endpoint yet, so add one for shared phones.
- [ ] Verify one push on a real phone over HTTPS.

## Step 5: release

- [ ] Acceptance test from Task 11.
- [ ] Deploy (see [05-architecture.md](./05-architecture.md)).
- [ ] Add a demo data reset, screenshots and a short walkthrough to the README.

## Done when

An official creates a rule and an exception, a resident sees the correct next date, an ignored pickup becomes unconfirmed, and a resident can report a missed pickup from the UI.

## Cut first if time runs short

Push notifications. The in-app overdue list already covers the need. Never cut step 0.
