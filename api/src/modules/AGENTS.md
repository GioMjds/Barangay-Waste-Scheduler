# AGENTS.md

Scope: `api/src/modules/` - feature modules, one folder per business capability.

## Classification (Phase 1 build order)

- **HTTP features** (controller + service + module triad, registered in
  `app.module.ts`): `auth` (Task 4 — first; owns JWT strategy/guard/`@Roles`/
  `@CurrentUser`, not `common/guards/`), `streets` + `rules` (Task 5; `rules/`
  does not exist yet — create and register it in Task 5), `pickups` (Tasks 5–6),
  `public` (Task 7, resident/no-account), `reports` (Task 7, staff),
  `notifications` (Task 8, HTTP + `@Cron` jobs; has a gateway stub, no controller stub).
- **Not a module: schedule date helpers.** Task 3's pure functions live in
  `src/common/utils/schedule.ts`, shared by pickups/public/notifications
  (plain-imported from there). The uniform `modules/schedule/` stub triad
  was deleted — never recreate a controller/service/module for a helper.
  Rule of thumb: shared-by-2+-modules pure helper -> `common/utils/`;
  single-feature pure logic -> colocate in its module folder. (`common/` is
  the sanctioned cross-module import; feature-to-feature file imports stay
  forbidden.)
- Not features: `src/health/`, `src/database/`, `src/config/`, `src/common/`
  (infrastructure/cross-cutting, see parent AGENTS).

## Feature module recipe

1. Create `modules/<name>/` with `<name>.module.ts`, `<name>.controller.ts`,
   `<name>.service.ts` (`nest g resource <name>`; drop generated DTO/entity
   folders and generated spec files — this repo validates with Zod schemas
   (step 2) and Vitest `*.spec.ts` beside the code. All current features
   (`auth`, `streets`, `schedule`, `pickups`, `public`, `reports`,
   `notifications`) already exist as empty triads registered in
   `app.module.ts`; fill them in place, do not re-scaffold).
2. Validate input with a Zod schema in the module folder
   (`<name>.schema.ts`) bound via `@Body({ schema })` / `@Query({ schema })`,
   the input type exported with `z.infer`.
3. Import the adapter/feature modules whose exported providers you inject.
   Never inject a provider
   whose module you did not import.
4. Register the module in `app.module.ts` imports.
5. Export providers only when another module needs them. **No module exports
   anything today** (all triads are empty stubs; schedule helpers were never
   a module — see Classification). Add the first export in the task whose
   consumer needs it (e.g. Task 4 auth wiring, Task 5 pickups generation).

## Conventions (strict)

- Controller: `@Controller('<name>')` (plain string - the `api` prefix and
  URI version `1` come from `main.ts`; never hardcode them, and never use
  `VERSION_NEUTRAL` outside `health/`). Thin: parse/enrich from the request,
  delegate to the service, return its result.
- Open routes: `@Public()` on every genuinely unauthenticated handler. Today
  it is metadata only — no auth guard is registered yet (Task 4 wires one in
  `modules/auth/`); it never affects throttling. Never put it on a staff route.
- Status codes: POST handlers default to 201 - override with
  `@HttpCode(HttpStatus.OK)` where the action is not a creation (e.g. login,
  status confirmation), and keep explicit `@HttpCode(HttpStatus.CREATED)`
  on true creations.
- Throttling: the global guard allows 60/min. Tighten per route with
  `@Throttle({ default: { limit, ttl } })`; never use `@SkipThrottle()` on a
  feature route (health only).
- Request-context values enter via param decorators only, merged into the
  validated input in the controller - no header reads in services. No param
  decorators exist yet (`common/decorators/` has only `Public()`); add e.g.
  `@ClientIp()` there in the task that first needs it (Task 7).
- Service: `@Injectable()` singleton, constructor-injected `PrismaService` /
  adapter services / exported cross-module services, `new Logger(Class.name)`.
  Business rules, Prisma queries, and transactions live here; responses are
  mapped through the module's Zod response schema before returning.
- Pure logic with no HTTP/DB surface: if shared by 2+ modules it lives in
  `src/common/utils/` (e.g. `schedule.ts`: Manila date math — plain-import
  `../../common/utils/schedule.js`, tested by a colocated `*.spec.ts`); if
  single-feature, colocate it in the owning module folder. No clock reads
  (`Date.now()` / bare `new Date()`) inside — callers pass `now`. Do not
  invent routes or a service wrapper for helpers (see Classification/step 5).
- Cross-module effects: after a transaction commits, `emitAsync` the domain
  event (`<name>.events.ts` payload, `satisfies` the exported interface) and
  swallow+log listener-emit failures in the emitter - never fail a committed
  write because notification failed, and never call another feature's service
  directly to produce a side effect an event models. Listeners are
  `@Injectable()` providers with `@OnEvent(...)` methods in the consuming
  module, never in controllers. (No event listeners exist yet.)
- Scheduled work: `@Cron(...)` methods on an `@Injectable()` provider in the
  owning module, guarded against overlapping runs; logic lives in the
  module's service, the cron class only triggers and logs. (No cron methods
  exist yet; notifications jobs are Task 8. Cron infra `@nestjs/schedule`
  `ScheduleModule.forRoot()` is registered once in `app.module.ts`; no feature
  module shares this name — schedule helpers live in `common/utils/`.)
- WebSocket: `notifications.gateway.ts` is a bare stub today. When gateways
  gain handlers, never reuse HTTP guards/pipes/decorators in a gateway.

## Boundaries

- Business logic here; cross-cutting primitives in `common/`; external
  providers in `integrations/` (placeholder only — no adapters exist yet);
  pure helpers colocated in the owning module (there is no `shared/` folder).
- No cross-imports between feature modules except: importing the owner module
  to inject its **exported** providers, and type-only imports of
  `*.events.ts` payloads. Injecting a non-exported provider across modules
  must fail DI - that failure is the boundary working, not a bug to bypass.

## Reference

- Global NestJS rules: `../../AGENTS.md`.
