# Task 3 Guide — Schedule Logic (manual coding)

Companion to [01-implementation-plan.md](01-implementation-plan.md) §Task 3.
Follow the plan's _contract_; follow this repo's _layout_. Where they differ,
this guide (and the code) wins — see the translation table below.

**As built: exactly two new files, both in `common/utils/`; the
`modules/schedule/` stub triad (controller/service/module) was deleted.**
Schedule is a shared pure helper, not a feature module (see §2b).

```folder
api/src/common/utils/
  schedule.ts        <- CREATE: pure functions, no Nest, no DB, no clock reads
  schedule.spec.ts   <- CREATE: Vitest unit tests beside the code
  unique-violation.ts   (pre-existing, untouched)
```

No edit to `app.module.ts` is needed for the helper itself (pure files are
not registered anywhere); the deleted triad's import/registration was
already removed from `app.module.ts`.

---

## 1. Plan → this repo translation

| Plan says                             | This repo (verified in code)                                                                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/api/src/schedule/schedule.ts`   | `api/src/common/utils/schedule.ts` — shared pure helper (see §2b for why not a feature module)                                                                                             |
| `pnpm --filter api test`              | `cd api` then `bun run test` (Vitest, globals on)                                                                                                                                          |
| Prisma 7 / pnpm / Docker Postgres     | Prisma 8 contract / Bun / Neon — irrelevant to Task 3, do not touch                                                                                                                        |
| `schedule/` is a new top-level folder | No `schedule` folder/module at all: the uniform stub triad in `modules/schedule/` was deleted, which also removes the `ScheduleModule` name alias vs `@nestjs/schedule` in `app.module.ts` |

## 2. The codebase you are working in (only what Task 3 touches)

- `api/src/main.ts` — bootstrap only (`NodeAdapter`, `/api` prefix, URI version `1`,
  global `StandardSchemaValidationPipe`). Task 3 adds no routes, so **nothing here changes**.
- `api/src/app.module.ts` — root wiring; infrastructure `forRoot()` calls live
  here exactly once. No schedule registration exists (pure helper files are
  never registered). **Nothing changes for Task 3.**
- `api/src/modules/<feature>/` — the feature triad: `<name>.module.ts`,
  `<name>.controller.ts`, `<name>.service.ts`. Every real feature (auth,
  streets, pickups, public, reports, notifications) is currently such a stub
  with no routes and no logic. There is **no** `modules/schedule/` — schedule
  date logic is a shared helper in `common/utils/`, not a feature (see §2b).
  No consumer exists yet (Tasks 5–8 consume it).
- `api/src/common/` — cross-cutting primitives (today: `Public()` decorator,
  `AllExceptionsFilter`, `DomainException`, `LoggerMiddleware`) plus
  `common/utils/` pure helpers shared by 2+ modules (`unique-violation.ts`,
  and now `schedule.ts`). There is no `common/time/`; the schedule helper is
  the one date-math home. Single-feature helpers stay in their owning module.
- `api/src/config/env.config.ts`, `src/database/`, `src/health/` — infrastructure.
  Task 3 needs none of them: no env vars, no Prisma, no HTTP.
- `api/prisma/contract.prisma` — source of truth for later tasks. Task 3 input
  semantics come from here: `ScheduleRule.weekdays Int[]` with `0 = Sunday`
  (check constraint `weekdays <@ ARRAY[0..6]`), `startTime`/`endTime` are `Time`
  with `start < end`. Task 3 functions receive those as already-validated
  `number[]` and `"HH:mm"` strings (Task 5 converts `Time` → `"HH:mm"`).

## 2b. Feature-module map — module vs helper vs infrastructure

Not every capability is a module in `src/modules/`. The triad stubs were
created uniformly before classifying them; schedule turned out **not** to be
a feature module at all, so its stub triad was deleted. This is the
classification to build to:

| Folder                                                      | Kind                                 | Task                                                | HTTP surface                                                            | Consumes                                                                     |                          |
| ----------------------------------------------------------- | ------------------------------------ | --------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------ |
| — (no module) `common/utils/schedule.ts`                    | **Shared pure helper, not a module** | 3, used 5–8                                         | **None — ever**                                                         | Nothing (no DB, no clock reads); imported directly by consuming modules      |                          |
| `modules/auth/`                                             | HTTP feature                         | 4                                                   | `POST /auth/login                                                       | `logout`, `GET /auth/me`; owns JWT strategy, guard, `@Roles`, `@CurrentUser` | `User` rows, bcrypt, JWT |
| `modules/streets/`                                          | HTTP feature                         | 5                                                   | `GET/POST/PATCH /streets` (official)                                    | Auth (`barangayId` scoping)                                                  |                          |
| `modules/rules/` — **does not exist yet, create in Task 5** | HTTP feature                         | 5                                                   | `GET/POST/PATCH /rules` (official)                                      | Auth, schedule (generation window)                                           |                          |
| `modules/pickups/`                                          | HTTP feature                         | 5 (generation service), 6 (exceptions/confirmation) | `GET /pickups`, `POST /pickups/exceptions`, `PATCH /pickups/:id/status` | Auth, schedule, pickups generation (`createMany`/`skipDuplicates`)           |                          |
| `modules/public/`                                           | HTTP feature (resident, no account)  | 7                                                   | `GET /public/...`, `POST /public/pickups/:id/reports`                   | Schedule (`todayInManila` for next-6)                                        |                          |
| `modules/reports/`                                          | HTTP feature (staff)                 | 7                                                   | `GET /reports`, `PATCH /reports/:id/resolve`                            | Auth                                                                         |                          |
| `modules/notifications/`                                    | HTTP feature + jobs + gateway stub   | 8                                                   | `POST /push/subscriptions`; `@Cron` reminders/unconfirmed/generation    | Schedule (`confirmDeadline`), pickups, web-push                              |                          |

Infrastructure, **not** feature modules: `src/health/` (Terminus, infra),
`src/database/` (global `PrismaModule`), `src/config/` (env), `src/common/`
(cross-cutting primitives only — `Public()`, filter, `DomainException`;
auth guards/decors owned by `modules/auth/` go there, not in `common/guards/`).

Build order is the plan's task order for a reason: schedule helper (3) →
auth (4, first real HTTP feature; every staff query needs its `barangayId`) →
streets+rules+generation (5) → pickups (6) → public+reports (7) →
notifications (8).

### Why there is no schedule controller/service/module (deleted, not deferred)

- **Controller** is an HTTP adapter: `GET /schedule/...` routes would be
  invented surface — the plan defines none (residents call `/public/...`,
  staff call `/pickups`, `/rules`, `/reports`). A pure helper registers zero
  routes, so `schedule.controller.ts` was **deleted**, not kept.
- **Service** is a DI provider for logic needing injected collaborators
  (Prisma, config). Pure functions need none; a delegating `ScheduleService`
  would be ceremony with no decision to make. Deleted, not deferred.
- **Module** only registers providers/controllers. With neither, there is
  nothing to register — `schedule.module.ts` deleted, its import/registration
  (and the `SchedulesModule` alias vs `@nestjs/schedule`) removed from
  `app.module.ts`.
- **`schedule.ts` is the utility/helper file, in `common/utils/`** — the
  layer for pure helpers shared by 2+ modules (`unique-violation.ts` is the
  precedent). Schedule math is consumed by pickups (Task 5/6), public
  (Task 7), and notifications (Task 8), so it is shared, not single-feature;
  `common/utils/` keeps it visually distinct from the feature-module layer
  (`src/modules/<feature>/` triads). Consumers plain-import it
  (`../../common/utils/schedule.js` from a module folder) — `common/` is the
  sanctioned cross-module import, unlike feature-to-feature file imports.
  The helper encodes calendar semantics only (weekdays, Manila deadlines);
  policy (barangay scoping, roles, status rules) stays in the modules.

## 3. Discipline rules that apply to this task

1. **Pure shared helper in `common/utils/`.** `schedule.ts` has no Nest
   decorators, no DI, no `PrismaService`, no `ConfigService`, no `process.env`,
   and no imports at all.
2. **No clock reads inside.** Never `Date.now()`, never `new Date()` with no
   argument. Callers pass `now: Date` in. This is what makes the tests
   deterministic and lets Task 7/8 inject a fake clock at the call site.
3. **ESM imports end in `.js`** (`import ... from './schedule.js'`), even in specs.
4. **Tests sit beside the code** as `<name>.spec.ts`; Vitest globals are on
   (`describe`/`it`/`expect` need no import — match `api/test/seed.e2e-spec.ts` style).
5. **No new dependencies.** `luxon`/`temporal-polyfill` are installed but unused
   in `src/`; this task needs only `Intl` + UTC arithmetic (~40 lines).
6. **No barrel `index.ts`, no controller/service/module for schedule — ever.**
   It is a `common/utils/` helper; consumers import the functions directly.

## 4. Mental model — calendar dates vs instants (the whole task)

| Kind                       | Functions                          | Representation                            | Timezone?                          |
| -------------------------- | ---------------------------------- | ----------------------------------------- | ---------------------------------- |
| Calendar date (no instant) | `addDays`, `pickupDates`           | `"YYYY-MM-DD"` strings                    | None — pure calendar math in UTC   |
| Instant → Manila date      | `todayInManila(now)`               | `Date` in, `"YYYY-MM-DD"` out             | Convert via `Asia/Manila`          |
| Manila date+time → instant | `manilaInstant`, `confirmDeadline` | `"YYYY-MM-DD"` + `"HH:mm"` in, `Date` out | Fixed `+08:00` (Manila has no DST) |

The one bug this design prevents: a UTC server at `16:30Z` is already _tomorrow_
in Manila. `todayInManila` is the only function allowed to look at a real
instant's calendar date; everything downstream works on Manila date strings.

Preconditions (validated at the edge in Task 5, enforced by DB checks):
dates are valid `YYYY-MM-DD`, times are `HH:mm`, weekdays are ints `0–6`.
These functions do not validate or throw HTTP errors — same input, same output.

---

## 5. Step 1 — Write the tests first (red)

Create `api/src/common/utils/schedule.spec.ts`:

```ts
import {
  addDays,
  confirmDeadline,
  manilaInstant,
  pickupDates,
  todayInManila,
} from "./schedule.js";

describe("schedule", () => {
  it("pickupDates returns inclusive matching weekdays", () => {
    expect(pickupDates([2, 5], "2027-01-04", "2027-01-12")).toEqual([
      "2027-01-05",
      "2027-01-08",
      "2027-01-12",
    ]);
  });

  it("pickupDates includes both endpoints and treats 0 as Sunday", () => {
    // 2027-01-03 is a Sunday.
    expect(pickupDates([0], "2027-01-03", "2027-01-03")).toEqual([
      "2027-01-03",
    ]);
    expect(pickupDates([1], "2027-01-04", "2027-01-04")).toEqual([
      "2027-01-04",
    ]);
  });

  it("pickupDates returns [] for empty weekdays or an inverted range", () => {
    expect(pickupDates([], "2027-01-04", "2027-01-12")).toEqual([]);
    expect(pickupDates([1], "2027-01-12", "2027-01-04")).toEqual([]);
  });

  it("todayInManila uses the Manila date, not the UTC date", () => {
    // 16:30Z = 00:30 next day in Manila (UTC+8).
    expect(todayInManila(new Date("2027-01-04T16:30:00Z"))).toBe("2027-01-05");
    // Boundary: before 16:00Z still same Manila date, from 16:00Z next date.
    expect(todayInManila(new Date("2027-01-04T15:59:00Z"))).toBe("2027-01-04");
    expect(todayInManila(new Date("2027-01-04T16:00:00Z"))).toBe("2027-01-05");
  });

  it("addDays crosses month, year and leap boundaries", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29"); // 2028 is a leap year
    expect(addDays("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2027-01-05", 0)).toBe("2027-01-05");
  });

  it("manilaInstant interprets date+time as Asia/Manila (UTC+8)", () => {
    expect(manilaInstant("2027-01-05", "09:00").toISOString()).toBe(
      "2027-01-05T01:00:00.000Z",
    );
    expect(manilaInstant("2027-01-05", "00:00").toISOString()).toBe(
      "2027-01-04T16:00:00.000Z",
    );
  });

  it("confirmDeadline is window end + 2 hours, as an instant", () => {
    expect(confirmDeadline("2027-01-05", "09:00").toISOString()).toBe(
      "2027-01-05T03:00:00.000Z",
    );
    expect(confirmDeadline("2027-01-05", "23:30").toISOString()).toBe(
      "2027-01-05T17:30:00.000Z",
    );
  });
});
```

Run it and **see it fail** (module `./schedule.js` does not exist yet):

```powershell
cd api
bun run test src/common/utils/schedule.spec.ts
```

## 6. Step 2 — Implement (green)

Create `api/src/common/utils/schedule.ts`. Build it in this order; each
function's job and trap:

1. **`todayInManila(now)`** — format the given instant in `Asia/Manila` and
   reassemble `YYYY-MM-DD` from `formatToParts` (locale-proof; do not parse a
   locale string, do not use `toISOString().slice(0, 10)` — that's the UTC date).
2. **Private helpers** — parse `"YYYY-MM-DD"` with `Date.UTC(y, m - 1, d)` and
   format back from UTC getters with zero-padding. Never `new Date(dateString)`
   - local `setDate()` (server-timezone drift), never mutate a `Date`.
3. **`addDays(date, days)`** — parsed UTC ms + `days * 86_400_000`, formatted back.
   Handles month/year/leap rollovers for free.
4. **`pickupDates(weekdays, from, to)`** — step day-by-day in UTC ms from `from`
   to `to` **inclusive**; keep days where `getUTCDay()` (0 = Sunday, matching the
   DB check) is in a `Set` of `weekdays`. Empty weekdays / `from > to` naturally
   yield `[]`.
5. **`manilaInstant(date, time)`** — `new Date(\`${date}T${time}:00+08:00\`)`.
   The fixed offset is safe: Asia/Manila is permanently UTC+8, no DST.
6. **`confirmDeadline(date, endTime)`** — reuse `manilaInstant`, add 2 hours in ms.
   Do not duplicate the offset logic.

Reference implementation (type it yourself; keep the helpers unexported):

```ts
const MANILA_TIME_ZONE = "Asia/Manila";
const DAY_MS = 86_400_000;

function parseDateToUtcMs(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year!, month! - 1, day!);
}

function formatUtcMsToDate(ms: number): string {
  const d = new Date(ms);
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${month}-${day}`;
}

export function todayInManila(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MANILA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const byType = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

export function addDays(date: string, days: number): string {
  return formatUtcMsToDate(parseDateToUtcMs(date) + days * DAY_MS);
}

export function pickupDates(
  weekdays: number[],
  from: string,
  to: string,
): string[] {
  const wanted = new Set(weekdays);
  const result: string[] = [];
  for (
    let ms = parseDateToUtcMs(from);
    ms <= parseDateToUtcMs(to);
    ms += DAY_MS
  ) {
    if (wanted.has(new Date(ms).getUTCDay())) {
      result.push(formatUtcMsToDate(ms));
    }
  }
  return result;
}

export function manilaInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+08:00`);
}

export function confirmDeadline(date: string, endTime: string): Date {
  return new Date(manilaInstant(date, endTime).getTime() + 2 * 60 * 60 * 1000);
}
```

Self-checks before running: no `Date.now(`, no bare `new Date()` (grep your
file), no imports at all in `schedule.ts`, no `console.log`.

## 7. Step 3 — Verify

```powershell
cd api
bun run test src/common/utils/schedule.spec.ts   # your spec: all green
bun run test                                          # full unit suite (yours is the only spec today)
bun run lint                                          # oxlint --type-aware
bunx tsc --noEmit -p tsconfig.json                    # strict typecheck
```

Do **not** run `bun run typecheck` (that script boots the server) and do not
chase `bun run test:e2e` — `test/app.e2e-spec.ts` is a known-stale scaffold
expectation, unrelated to Task 3.

## 8. Explicitly do NOT do in Task 3

- No `api/src/schedule/`, no `apps/` anything, no `common/time/`, no `shared/`,
  and no `modules/schedule/` — do not resurrect the deleted stub triad.
- No `GET /schedule` routes, no `ScheduleService`/`ScheduleModule` — this
  helper has no HTTP surface and nothing to register (see §2b).
- No `luxon`/`temporal-polyfill`, no new packages, no barrel files.
- No clock injection framework — callers pass `now` (Task 7/8); a `ClockService`
  is a later task's decision, not Task 3.

## 9. Handoff contract (Tasks 5–8 consume exactly this)

- Task 5 generation: `todayInManila(now)` at the call site → `pickupDates(rule.weekdays, from, addDays(today, 28))`.
- Task 5/6 windows: `startTime`/`endTime` arrive as Prisma `Time` — slice to `"HH:mm"` before calling `manilaInstant`/`confirmDeadline`.
- Task 8 unconfirmed sweep: pickup is overdue when `now > confirmDeadline(pickup.date, pickup.endTime)`.
- Boundary rule (final, no Task 5 wiring change): consumers plain-import the
  pure functions from `common/utils/schedule.js` (e.g.
  `../../common/utils/schedule.js` from `src/modules/<feature>/`). `common/`
  is the sanctioned cross-module import; feature-to-feature file imports stay
  forbidden. No service, module, or controller is ever created for schedule.

## 10. Commit

```powershell
git add api/src/common/utils/schedule.ts api/src/common/utils/schedule.spec.ts
git commit -m "feat: add schedule date logic"
```
